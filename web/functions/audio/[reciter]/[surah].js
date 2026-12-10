import {
  findReciter,
  getRequestId,
  hasRefinedForSurah,
  hasStreamForSurah,
  jsonError,
  loadLiveCatalog,
  resolveBestAudioTarget,
} from "../../api/v1/_catalog.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Accept",
  "Access-Control-Expose-Headers": "X-Audio-Tier, X-Audio-Format, X-Edge-Cache, X-Request-Id, Location",
  "X-Content-Type-Options": "nosniff",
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
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS,
      "Access-Control-Max-Age": "86400",
    },
  });
}

export async function onRequestHead(context) {
  return handleAudioRedirect(context);
}

export async function onRequestGet(context) {
  return handleAudioRedirect(context);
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
      headers: { "User-Agent": "Listen2Quran-Edge/1.4" },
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
  } catch (err) {
    console.warn("[listen2quran] Audio HEAD resolve failed", { targetUrl, error: err?.message });
  }
  return { url: current, ok, status };
}

function buildRestoredCandidates(rec, num, requestedFmt = "") {
  const pad = String(num).padStart(3, "0");
  const streamBase = (rec?.stream_base_url || "").trim().replace(/\/$/, "");
  const streamFmt = (rec?.stream_format || "m4a").replace(/^\./, "").toLowerCase();
  const refinedBase = (rec?.refined_base_url || "").trim().replace(/\/$/, "");
  const masterBase = (rec?.master_base_url || rec?.base_url || "").trim().replace(/\/$/, "");
  const masterFmt = (rec?.master_format || "flac").replace(/^\./, "").toLowerCase();

  const candidates = [];
  const seen = new Set();
  const pushUnique = (item) => {
    if (!item?.url || seen.has(item.url)) return;
    seen.add(item.url);
    candidates.push(item);
  };

  if (requestedFmt) {
    if (requestedFmt === masterFmt) {
      if (refinedBase && hasRefinedForSurah(rec, num)) {
        pushUnique({ url: `${refinedBase}/${pad}.${masterFmt}`, format: masterFmt, tier: `${masterFmt}_refined` });
      }
      if (masterBase) {
        pushUnique({ url: `${masterBase}/${pad}.${masterFmt}`, format: masterFmt, tier: masterFmt });
      }
      return candidates;
    }
    if (requestedFmt === streamFmt) {
      if (streamBase && hasStreamForSurah(rec, num)) {
        pushUnique({ url: `${streamBase}/${pad}.${streamFmt}`, format: streamFmt, tier: streamFmt });
      }
      return candidates;
    }
    // Requested format does not match any configured format for this reciter
    return [];
  }

  // Auto mode: best available tier -> refined -> master
  pushUnique(resolveBestAudioTarget(rec, num));
  if (refinedBase) {
    pushUnique({ url: `${refinedBase}/${pad}.${masterFmt}`, format: masterFmt, tier: `${masterFmt}_refined` });
  }
  if (masterBase) {
    pushUnique({ url: `${masterBase}/${pad}.${masterFmt}`, format: masterFmt, tier: masterFmt });
  }
  return candidates;
}

async function resolveWithTierFallback(rec, num, requestedFmt = "", asAttachment = false) {
  const candidates = buildRestoredCandidates(rec, num, requestedFmt);
  if (!candidates.length) {
    return { url: "", tier: "", format: requestedFmt, ok: false, unavailable: true };
  }
  let last = { url: candidates[0].url, tier: candidates[0].tier, format: candidates[0].format, ok: false, unavailable: false };
  for (const cand of candidates) {
    const candUrl = asAttachment ? withAttachmentParam(cand.url) : cand.url;
    const res = await resolveDirectCdnUrl(candUrl);
    last = { url: res.url, tier: cand.tier, format: cand.format, ok: res.ok, unavailable: false };
    if (res.ok) return last;
    // Only fall back to the next tier on 404/410/5xx; if network timed out (status 0), keep primary URL
    if (res.status === 0) return { url: candUrl, tier: cand.tier, format: cand.format, ok: false, unavailable: false };
  }
  return last;
}

function resolveOriginalAudioTarget(rec, num) {
  const base = (rec?.original_base_url || "").trim().replace(/\/$/, "");
  if (!base) return null;
  const pad = rec.original_pad ?? 3;
  const fname = pad === 3 ? String(num).padStart(3, "0") : String(num);
  const fmt = (rec.original_format || "mp3").replace(/^\./, "").toLowerCase();
  return { url: `${base}/${fname}.${fmt}`, format: fmt, tier: "original" };
}

function withAttachmentParam(url) {
  if (!url) return url;
  if (url.includes("huggingface.co") && !url.includes("download=true")) {
    return url + (url.includes("?") ? "&download=true" : "?download=true");
  }
  return url;
}

async function handleAudioRedirect(context) {
  const reqId = getRequestId(context.request);
  const rawSurah = String(context.params.surah || "").trim();
  const match = rawSurah.match(/^(\d{1,3})(?:\.([a-z0-9]+))?$/i);
  if (!match) {
    return jsonError(400, "invalid_surah", "Surah must be an integer between 1 and 114 (optional format extension).", {}, context.request);
  }
  const num = Number(match[1]);
  if (num < 1 || num > 114) {
    return jsonError(400, "invalid_surah", "Surah must be an integer between 1 and 114.", {}, context.request);
  }
  const requestedFmt = (match[2] || "").toLowerCase();

  const reqUrl = new URL(context.request.url);
  const download = reqUrl.searchParams.get("download") === "1" ? "1" : "";
  const source = (reqUrl.searchParams.get("source") || "").toLowerCase() === "original" ? "original" : "restored";

  const { catalog } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) {
    return jsonError(404, "reciter_not_found", "Unknown reciter slug or id.", {}, context.request);
  }

  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length ? rec.available_surahs : null;
  if (avail && !avail.includes(num)) {
    return jsonError(404, "surah_unavailable", "Surah not available for this reciter yet.", { reciter: rec.slug || rec.id, surah: num }, context.request);
  }

  const slug = rec.slug || rec.id;
  const pad = String(num).padStart(3, "0");
  const fmtKey = requestedFmt || "auto";
  const memKey = `${slug}:${pad}:${fmtKey}:${source}:${download}`;

  // 1. Fast in-isolate RAM cache (keyed by canonical slug + padded surah + requested format)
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
        "X-Audio-Format": memHit.format || "",
        "X-Edge-Cache": "MEM-HIT",
        "X-Request-Id": reqId,
      },
    });
  }
  if (memHit) _memRedirectCache.delete(memKey);

  // 2. Cloudflare Edge Cache (canonical key)
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let cacheKey = null;
  if (cache) {
    const cleanPath = `/audio/${encodeURIComponent(slug)}/${pad}${requestedFmt ? `.${requestedFmt}` : ""}`;
    const clean = new URL(reqUrl.origin + cleanPath);
    if (source === "original") clean.searchParams.set("source", "original");
    if (download) clean.searchParams.set("download", download);
    cacheKey = new Request(clean.toString(), { method: "GET" });
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
        const loc = cached.headers.get("Location");
        const tier = cached.headers.get("X-Audio-Tier") || "unknown";
        const fmt = cached.headers.get("X-Audio-Format") || "";
        const remTtlSec = loc ? computeRedirectTtlSec(loc) : 0;
        if (loc && remTtlSec > 0) {
          putMemRedirect(memKey, { location: loc, tier, format: fmt, expiresAt: Date.now() + remTtlSec * 1000 });
          const hit = new Response(null, { status: cached.status, headers: new Headers(cached.headers) });
          hit.headers.set("Cache-Control", `public, max-age=${remTtlSec}, s-maxage=${remTtlSec}`);
          hit.headers.set("X-Edge-Cache", "HIT");
          hit.headers.set("X-Request-Id", reqId);
          return hit;
        }
      }
    } catch (err) {
      console.warn("[listen2quran] Audio edge cache match failed", { memKey, error: err?.message });
    }
  }

  let targetUrl = "";
  let tier = "";
  let format = "";
  let cacheable = true;

  if (source === "original") {
    const orig = resolveOriginalAudioTarget(rec, num);
    if (!orig) {
      return jsonError(404, "original_unavailable", "Original recording is not available for this reciter.", { reciter: slug, surah: num }, context.request);
    }
    targetUrl = orig.url;
    tier = orig.tier;
    format = orig.format;
  } else {
    let pending = _inFlightRedirect.get(memKey);
    if (!pending) {
      pending = resolveWithTierFallback(rec, num, requestedFmt, download === "1");
      _inFlightRedirect.set(memKey, pending);
    }
    try {
      const result = await pending;
      if (result.unavailable) {
        return jsonError(
          404,
          "format_unavailable",
          `Requested format '.${requestedFmt}' is not available for this reciter/surah.`,
          {
            reciter: slug,
            surah: num,
            requested_format: requestedFmt,
            available_formats: [
              ...(hasStreamForSurah(rec, num) ? [(rec.stream_format || "m4a").replace(/^\./, "").toLowerCase()] : []),
              (rec.master_format || "flac").replace(/^\./, "").toLowerCase(),
            ].filter((v, i, a) => v && a.indexOf(v) === i),
          },
          context.request
        );
      }
      targetUrl = result.url;
      tier = result.tier;
      format = result.format;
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
      format,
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
      "X-Audio-Format": format,
      "X-Edge-Cache": shouldCache ? "MISS" : "BYPASS",
      "X-Request-Id": reqId,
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
    } catch (err) {
      console.warn("[listen2quran] Audio edge cache put failed", { memKey, error: err?.message });
    }
  }

  return response;
}
