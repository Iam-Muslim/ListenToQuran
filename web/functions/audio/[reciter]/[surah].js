import { findReciter, loadLiveCatalog, resolveBestAudioTarget } from "../../api/v1/_catalog.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Accept",
  "Access-Control-Expose-Headers": "X-Audio-Tier, X-Edge-Cache, Location",
};

const MEM_REDIRECT_TTL_MS = 300_000;
const MEM_REDIRECT_MAX = 512;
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

async function resolveDirectCdnUrl(targetUrl, maxHops = 3) {
  let current = targetUrl;
  let ok = false;
  try {
    for (let hop = 0; hop < maxHops; hop++) {
      if (isTerminalSignedCdn(current)) {
        ok = true;
        break;
      }
      const res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        headers: { "User-Agent": "Listen2Quran-Edge/1.2" },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("Location");
        if (!loc) break;
        current = new URL(loc, current).toString();
        if (isTerminalSignedCdn(current)) {
          ok = true;
          break;
        }
      } else {
        ok = res.status >= 200 && res.status < 300;
        break;
      }
    }
  } catch (_) {}
  return { url: current, ok };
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

  // 1. Fast in-isolate RAM cache (works on both custom domains and *.pages.dev)
  const memHit = _memRedirectCache.get(memKey);
  if (memHit && Date.now() < memHit.expiresAt) {
    return new Response(null, {
      status: 302,
      headers: {
        ...CORS,
        Location: memHit.location,
        "Cache-Control": "public, max-age=300, s-maxage=300",
        "X-Audio-Tier": memHit.tier,
        "X-Edge-Cache": "MEM-HIT",
      },
    });
  }
  if (memHit) _memRedirectCache.delete(memKey);

  // 2. Cloudflare Edge Cache (custom domains)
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
        if (loc) {
          putMemRedirect(memKey, { location: loc, tier, expiresAt: Date.now() + MEM_REDIRECT_TTL_MS });
        }
        const hit = new Response(null, { status: cached.status, headers: new Headers(cached.headers) });
        hit.headers.set("X-Edge-Cache", "HIT");
        return hit;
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

  let resolved;
  if (source === "original") {
    resolved = resolveOriginalAudioTarget(rec, num);
    if (!resolved) {
      return new Response("Original source audio is not available for this reciter", { status: 404, headers: CORS });
    }
  } else {
    // Always resolve M4A first -> flac_refined fallback -> raw flac fallback (both streaming & downloading)
    resolved = resolveBestAudioTarget(rec, num);
  }

  let targetUrl = resolved.url;
  let cacheable = true;

  if (download === "1") {
    targetUrl = withAttachmentParam(resolved.url);
  } else if (source === "restored") {
    let pending = _inFlightRedirect.get(memKey);
    if (!pending) {
      pending = resolveDirectCdnUrl(resolved.url);
      _inFlightRedirect.set(memKey, pending);
    }
    try {
      const result = await pending;
      targetUrl = result.url;
      cacheable = result.ok;
    } finally {
      _inFlightRedirect.delete(memKey);
    }
  }

  if (cacheable) {
    putMemRedirect(memKey, {
      location: targetUrl,
      tier: resolved.tier,
      expiresAt: Date.now() + MEM_REDIRECT_TTL_MS,
    });
  }

  const response = new Response(null, {
    status: 302,
    headers: {
      ...CORS,
      Location: targetUrl,
      "Cache-Control": cacheable ? "public, max-age=300, s-maxage=300" : "no-store",
      "X-Audio-Tier": resolved.tier,
      "X-Edge-Cache": cacheable ? "MISS" : "BYPASS",
    },
  });

  if (cacheable && cache && cacheKey) {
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
