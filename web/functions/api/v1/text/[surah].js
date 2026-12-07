import { API_CORS, corsPreflight , withEdgeCache } from "../_catalog.js";

const TEXT_CACHE_HEADERS = {
  ...API_CORS,
  "Cache-Control": "public, max-age=604800, stale-while-revalidate=2592000, stale-if-error=2592000",
};

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 604800, () => _handleGet(context), []);
}

async function _handleGet(context) {
  const num = Number(context.params.surah);
  if (!Number.isInteger(num) || num < 1 || num > 114) {
    return new Response(
      JSON.stringify({ error: "invalid_surah", message: "Surah must be an integer between 1 and 114." }, null, 2),
      { status: 400, headers: API_CORS }
    );
  }

  const upstreamUrl = `https://api-staging.mp3quran.net/v4/surahs/${num}/text?riwayah=hafs`;
  try {
    const upstream = await fetch(upstreamUrl, {
      cf: { cacheTtl: 604800, cacheEverything: true },
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) {
      return new Response(
        JSON.stringify({ error: "text_upstream_error", surah: num, upstream_status: upstream.status }, null, 2),
        { status: 502, headers: API_CORS }
      );
    }
    const payload = await upstream.json();
    return new Response(
      JSON.stringify({
        surah: num,
        riwayah: "hafs",
        provider: "mp3quran_v4",
        data: payload.data || payload,
      }),
      { status: 200, headers: TEXT_CACHE_HEADERS }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "text_fetch_failed", surah: num, message: String(err) }, null, 2),
      { status: 502, headers: API_CORS }
    );
  }
}
