import {
  MP3QURAN_API_ORIGIN,
  corsPreflight,
  fetchWithTimeout,
  jsonError,
  jsonResponse,
  makeWeakEtag,
  validateQueryParams,
  withEdgeCache,
} from "../_catalog.js";

const TEXT_CACHE_CONTROL = "public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000, stale-if-error=2592000";
const UPSTREAM_TIMEOUT_MS = 5000;
const ALLOWED_PARAMS = ["riwayah", "ayah", "coordinates"];

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const invalid = validateQueryParams(url, ALLOWED_PARAMS, context.request);
  if (invalid) return invalid;
  return withEdgeCache(context, 604800, () => _handleGet(context), ALLOWED_PARAMS);
}

async function _handleGet(context) {
  const num = Number(context.params.surah);
  if (!Number.isInteger(num) || num < 1 || num > 114) {
    return jsonError(400, "invalid_surah", "Surah must be an integer between 1 and 114.", { field: "surah" }, context.request);
  }

  const reqUrl = new URL(context.request.url);
  const riwayah = (reqUrl.searchParams.get("riwayah") || "hafs").trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,24}$/.test(riwayah)) {
    return jsonError(400, "invalid_riwayah", "Invalid riwayah parameter.", { field: "riwayah", riwayah }, context.request);
  }

  const ayah = (reqUrl.searchParams.get("ayah") || "").trim();
  if (ayah) {
    const m = ayah.match(/^(\d{1,3})(?:-(\d{1,3}))?$/);
    const start = m ? Number(m[1]) : 0;
    const end = m && m[2] ? Number(m[2]) : start;
    if (!m || start < 1 || end < start) {
      return jsonError(400, "invalid_parameter", "ayah must be a positive number (e.g. 1) or valid range (e.g. 1-5).", { field: "ayah" }, context.request);
    }
  }

  const coordinates = (reqUrl.searchParams.get("coordinates") || "").trim().toLowerCase();
  if (coordinates && !["own", "hafs"].includes(coordinates)) {
    return jsonError(400, "invalid_parameter", "coordinates must be 'own' or 'hafs'.", { field: "coordinates" }, context.request);
  }

  const upstream = new URL(`${MP3QURAN_API_ORIGIN}/v4/surahs/${num}/text`);
  upstream.searchParams.set("riwayah", riwayah);
  if (ayah) upstream.searchParams.set("ayah", ayah);
  if (coordinates) upstream.searchParams.set("coordinates", coordinates);

  try {
    const res = await fetchWithTimeout(
      upstream.toString(),
      {
        cf: { cacheTtl: 604800, cacheEverything: true },
        headers: { Accept: "application/json" },
      },
      UPSTREAM_TIMEOUT_MS
    );
    if (!res.ok) {
      return jsonError(
        res.status === 404 ? 404 : 502,
        "text_upstream_error",
        "Upstream Quran text provider returned an error.",
        { surah: num, riwayah, upstream_status: res.status },
        context.request
      );
    }
    const payload = await res.json();
    return jsonResponse(
      {
        surah: num,
        riwayah,
        ...(ayah ? { ayah } : {}),
        ...(coordinates ? { coordinates } : {}),
        provider: "mp3quran_v4",
        data: payload.data || payload,
      },
      {
        cacheControl: TEXT_CACHE_CONTROL,
        etag: makeWeakEtag("text", num, riwayah, ayah, coordinates, "mp3quran_v4"),
        request: context.request,
      }
    );
  } catch (err) {
    console.error("[listen2quran] Text upstream fetch failed", { surah: num, riwayah, error: err?.message || String(err) });
    return jsonError(
      502,
      "text_fetch_failed",
      "Failed to fetch Quran text from upstream provider.",
      { surah: num, riwayah },
      context.request
    );
  }
}
