import { findReciter, loadLiveCatalog, resolveBestAudioTarget } from "../../api/v1/_catalog.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Accept",
};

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
  try {
    for (let hop = 0; hop < maxHops; hop++) {
      if (isTerminalSignedCdn(current)) break;
      const res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        headers: { "User-Agent": "Listen2Quran-Edge/1.1" },
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("Location");
        if (!loc) break;
        current = new URL(loc, current).toString();
      } else {
        break;
      }
    }
  } catch (_) {}
  return current;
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

  // Edge-cache the resolved 302 Location for 5 minutes (safely below HF's ~60-min signed TTL)
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let cacheKey = null;
  if (cache) {
    const clean = new URL(reqUrl.origin + reqUrl.pathname);
    if (download) clean.searchParams.set("download", download);
    cacheKey = new Request(clean.toString(), { method: "GET" });
    try {
      const cached = await cache.match(cacheKey);
      if (cached) {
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

  // Always resolve M4A first -> flac_refined fallback -> raw flac fallback (both streaming & downloading)
  const resolved = resolveBestAudioTarget(rec, num);
  const targetUrl = download === "1"
    ? withAttachmentParam(resolved.url)
    : await resolveDirectCdnUrl(resolved.url);

  const response = new Response(null, {
    status: 302,
    headers: {
      ...CORS,
      Location: targetUrl,
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "X-Audio-Tier": resolved.tier,
      "X-Edge-Cache": "MISS",
    },
  });

  if (cache && cacheKey) {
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
