import { findReciter, hasStreamForSurah, loadLiveCatalog } from "../../api/v1/_catalog.js";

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

async function resolveDirectCdnUrl(targetUrl) {
  try {
    const res = await fetch(targetUrl, {
      method: "HEAD",
      redirect: "manual",
      headers: { "User-Agent": "Listen2Quran-Edge/1.0" },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("Location");
      if (loc) return new URL(loc, targetUrl).toString();
    }
  } catch (_) {}
  return targetUrl;
}

async function handleAudioRedirect(context, isHead) {
  const rawSurah = String(context.params.surah || "").trim();
  const match = rawSurah.match(/^(\d{1,3})(?:\.(flac|m4a|mp3|opus))?$/i);
  if (!match) {
    return new Response("Invalid surah (expected 1-114, optionally .flac, .m4a, .opus, or .mp3)", { status: 400, headers: CORS });
  }
  const num = Number(match[1]);
  const ext = (match[2] || "").toLowerCase();
  if (num < 1 || num > 114) {
    return new Response("Surah must be between 1 and 114", { status: 400, headers: CORS });
  }

  const reqUrl = new URL(context.request.url);
  const quality = reqUrl.searchParams.get("quality") || "";
  const download = reqUrl.searchParams.get("download") || "";

  // Edge-cache the resolved 302 Location for 5 minutes (safely below HF's ~60-min signed TTL)
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let cacheKey = null;
  if (cache) {
    const clean = new URL(reqUrl.origin + reqUrl.pathname);
    if (quality) clean.searchParams.set("quality", quality);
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

  const pad = String(num).padStart(3, "0");
  const forceMaster = ext === "flac" || quality === "master" || download === "1";

  let targetUrl;
  if (!forceMaster && hasStreamForSurah(rec, num)) {
    targetUrl = `${rec.stream_base_url.replace(/\/$/, "")}/${pad}.${rec.stream_format || "m4a"}`;
  } else {
    targetUrl = `${(rec.master_base_url || rec.base_url || "").replace(/\/$/, "")}/${pad}.${rec.master_format || "flac"}`;
  }

  const finalLocation = download === "1"
    ? targetUrl
    : await resolveDirectCdnUrl(targetUrl);

  const response = new Response(null, {
    status: 302,
    headers: {
      ...CORS,
      Location: finalLocation,
      "Cache-Control": "public, max-age=300, s-maxage=300",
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
