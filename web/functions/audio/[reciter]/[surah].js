import { findReciter, loadLiveCatalog, resolveBestAudioTarget } from "../../api/v1/_catalog.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Accept",
  "Access-Control-Expose-Headers": "X-Audio-Tier, X-Edge-Cache, Location",
  "Vary": "Origin",
};

const DEFAULT_REDIRECT_TTL_SEC = 300;
const MAX_REDIRECT_TTL_SEC = 2700; // 45 min cap (safely under HF's 60 min signed URL lifetime)
const SIGNED_URL_SAFETY_MARGIN_SEC = 300;
const MEM_REDIRECT_MAX = 512;
const HEAD_TIMEOUT_MS = 4500;

function computeRedirectTtlSec(targetUrl) {
  try {
    const u = new URL(targetUrl);
    const expParam = u.searchParams.get("Expires");
    if (expParam && /^\d+$/.test(expParam)) {
      const remaining = Number(expParam) - Math.floor(Date.now() / 1000) - SIGNED_URL_SAFETY_MARGIN_SEC;
      if (remaining <= 0) return 0;
      return Math.max(60, Math.min(MAX_REDIRECT_TTL_SEC, remaining));
    }
    const amzExp = u.searchParams.get("X-Amz-Expires");
    if (amzExp && /^\d+$/.test(amzExp)) {
      const remaining = Number(amzExp) - SIGNED_URL_SAFETY_MARGIN_SEC;
      if (remaining > 0) return Math.max(60, Math.min(MAX_REDIRECT_TTL_SEC, remaining));
    }
  } catch (_) {}
  return DEFAULT_REDIRECT_TTL_SEC;
}
const _memRedirectCache = new Map();
const _inFlightRedirect = new Map();

function putMemRedirect(key, entry) {
  if (_memRedirectCache.size >= MEM_REDIRECT_MAX && !_memRedirectCache.has(key)) {
    const oldestKey = _memRedirectCache.keys().next().value;
    if (oldestKey !== undefined) _memRedirectCache.delete(oldestKey);
  }
  _memRedirectCache.set(key, entry);
}

export function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestHead(context) {
  return handleAudioRedirect(context, true);
}

export async function onRequestGet(context) {
  return handleAudioRedirect(context, false);
}

function isTerminalSignedCdn(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    if (host.includes("cdn.hf.co") || host.includes("cas-bridge")) return true;
    return u.searchParams.has("Expires") || u.searchParams.has("Signature") || u.searchParams.has("X-Amz-Signature");
  } catch (_) {
    return false;
  }
}

async function fetchHeadWithTimeout(url, timeoutMs = HEAD_TIMEOUT_MS) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      method: "HEAD",
      redirect: "manual",
      signal: ctrl ? ctrl.signal : undefined,
      headers: { "User-Agent": "Listen2Quran-Edge/1.3" },
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function resolveDirectCdnUrl(targetUrl, maxHops = 3) {
  let current = targetUrl;
  let ok = false;
  let status = 0;
  try {
    for (let hop = 0; hop < maxHops; hop++) {
      if (isTerminalSignedCdn(current)) {
        ok = true;
        status = 200;
        break;
      }
      const res = await fetchHeadWithTimeout(current);
      status = res.status;
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("Location");
        if (!loc) break;
        current = new URL(loc, current).toString();
        if (isTerminalSignedCdn(current)) {
          ok = true;
          status = 200;
          break;
        }
      } else {
        ok = res.status >= 200 && res.status < 300;
        break;
      }
    }
  } catch (_) {}
  return { url: current, ok, status };
}

function buildRestoredCandidates(rec, num) {
  const primary = resolveBestAudioTarget(rec, num);
  const pad = String(num).padStart(3, "0");
  const candidates = [primary];
  const seen = new Set([primary.url]);

  const refinedBase = (rec?.refined_base_url || "").trim().replace(/\/$/, "");
  if (refinedBase) {
    const u = `${refinedBase}/${pad}.flac`;
    if (!seen.has(u)) {
      seen.add(u);
      candidates.push({ url: u, format: "flac", tier: "flac_refined" });
    }
  }
  const masterBase = (rec?.master_base_url || rec?.base_url || "").trim().replace(/\/$/, "");
  if (masterBase) {
    const fmt = (rec?.master_format || "flac").replace(/^\./, "");
    const u = `${masterBase}/${pad}.${fmt}`;
    if (!seen.has(u)) {
      seen.add(u);
      candidates.push({ url: u, format: fmt, tier: "flac" });
    }
  }
  return candidates;
}

async function resolveWithTierFallback(rec, num) {
  const candidates = buildRestoredCandidates(rec, num);
  let last = { url: candidates[0].url, tier: candidates[0].tier, ok: false };
  for (const cand of candidates) {
    const res = await resolveDirectCdnUrl(cand.url);
    last = { url: res.url, tier: cand.tier, ok: res.ok };
    if (res.ok) return last;
    // Only fall back to the next tier on 404/410/5xx; if network timed out (status 0), keep primary URL
    if (res.status === 0) return { url: cand.url, tier: cand.tier, ok: false };
  }
  return last;
}

function resolveOriginalAudioTarget(rec, num) {
  const base = (rec?.original_base_url || "").trim().replace(/\/$/, "");
  if (!base) return null;
  const pad = rec.original_pad ?? 3;
  const fname = pad === 3 ? String(num).padStart(3, "0") : String(num);
  const fmt = (rec.original_format || "mp3").replace(/^\./, "");
  return { url: `${base}/${fname}.${fmt}`, format: fmt, tier: "original" };
}

function withAttachmentParam(url) {
  if (!url) return url;
  if (url.includes("huggingface.co") && !url.includes("download=true")) {
    return url + (url.includes("?") ? "&download=true" : "?download=true");
  }
  return url;
}

async function handleAudioRedirect(context, isHead) {
  const rawSurah = String(context.params.surah || "").trim();
  const match = rawSurah.match(/^(\d{1,3})(?:\.(m4a|flac|mp3|opus))?$/i);
  if (!match) {
    return new Response("Invalid surah (expected 1-114)", { status: 400, headers: CORS });
  }
  const num = Number(match[1]);
  if (num < 1 || num > 114) {
    return new Response("Surah must be between 1 and 114", { status: 400, headers: CORS });
  }

  const reqUrl = new URL(context.request.url);
  const download = reqUrl.searchParams.get("download") || "";
  const source = (reqUrl.searchParams.get("source") || "").toLowerCase() === "original" ? "original" : "restored";
  const memKey = `${String(context.params.reciter || "").toLowerCase()}:${num}:${source}:${download}`;

  // 1. Fast in-isolate RAM cache
  const memHit = _memRedirectCache.get(memKey);
  if (memHit && Date.now() < memHit.expiresAt) {
    const remSec = Math.max(30, Math.floor((memHit.expiresAt - Date.now()) / 1000));
    return new Response(null, {
      status: 302,
      headers: {
        ...CORS,
        Location: memHit.location,
        "Cache-Control": `public, max-age=${remSec}, s-maxage=${remSec}`,
        "X-Audio-Tier": memHit.tier,
        "X-Edge-Cache": "MEM-HIT",
      },
    });
  }
  if (memHit) _memRedirectCache.delete(memKey);

  // 2. Cloudflare Edge Cache
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let cacheKey = null;
  if (cache) {
    const clean = new URL(reqUrl.origin + reqUrl.pathname);
    if (source === "original") clean.searchParams.set("source", "original");
    if (download) clean.searchParams.set("download", download);
    cacheKey = new Request(clean.toString(), { method: "GET" });
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const loc = cached.headers.get("Location");
        const tier = cached.headers.get("X-Audio-Tier") || "unknown";
        const remTtlSec = loc ? computeRedirectTtlSec(loc) : 0;
        if (loc && remTtlSec > 0) {
          putMemRedirect(memKey, { location: loc, tier, expiresAt: Date.now() + remTtlSec * 1000 });
          const hit = new Response(null, { status: cached.status, headers: new Headers(cached.headers) });
          hit.headers.set("Cache-Control", `public, max-age=${remTtlSec}, s-maxage=${remTtlSec}`);
          hit.headers.set("X-Edge-Cache", "HIT");
          return hit;
        }
      }
    } catch (_) {}
  }

  const { catalog } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) return new Response("Reciter not found", { status: 404, headers: CORS });

  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length ? rec.available_surahs : null;
  if (avail && !avail.includes(num)) {
    return new Response("Surah not available for this reciter yet", { status: 404, headers: CORS });
  }

  let targetUrl = "";
  let tier = "m4a";
  let cacheable = true;

  if (source === "original") {
    const orig = resolveOriginalAudioTarget(rec, num);
    if (!orig) {
      return new Response(JSON.stringify({ error: "original_unavailable" }), {
        status: 404,
        headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
      });
    }
    targetUrl = orig.url;
    tier = orig.tier;
  } else if (download === "1") {
    const best = resolveBestAudioTarget(rec, num);
    targetUrl = withAttachmentParam(best.url);
    tier = best.tier;
  } else {
    let pending = _inFlightRedirect.get(memKey);
    if (!pending) {
      pending = resolveWithTierFallback(rec, num);
      _inFlightRedirect.set(memKey, pending);
    }
    try {
      const result = await pending;
      targetUrl = result.url;
      tier = result.tier;
      cacheable = result.ok;
    } finally {
      _inFlightRedirect.delete(memKey);
    }
  }

  const ttlSec = cacheable ? computeRedirectTtlSec(targetUrl) : 0;
  const shouldCache = cacheable && ttlSec > 0;

  if (shouldCache) {
    putMemRedirect(memKey, {
      location: targetUrl,
      tier,
      expiresAt: Date.now() + ttlSec * 1000,
    });
  }

  const response = new Response(null, {
    status: 302,
    headers: {
      ...CORS,
      Location: targetUrl,
      "Cache-Control": shouldCache ? `public, max-age=${ttlSec}, s-maxage=${ttlSec}` : "no-store",
      "X-Audio-Tier": tier,
      "X-Edge-Cache": shouldCache ? "MISS" : "BYPASS",
    },
  });

  if (shouldCache && cache && cacheKey) {
    try {
      const toStore = response.clone();
      if (typeof context.waitUntil === "function") {
        context.waitUntil(cache.put(cacheKey, toStore));
      } else {
        await cache.put(cacheKey, toStore);
      }
    } catch (_) {}
  }

  return response;
}
