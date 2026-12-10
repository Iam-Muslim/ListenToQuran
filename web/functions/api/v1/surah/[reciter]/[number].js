import {
  SOURCE_DATASET,
  buildSurahPayload,
  corsPreflight,
  findReciter,
  getCatalogUpdated,
  getCatalogVersion,
  jsonError,
  jsonResponse,
  loadLiveCatalog,
  makeWeakEtag,
  resolveApiOrigin,
  validateQueryParams,
  withEdgeCache,
} from "../../_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  const invalid = validateQueryParams(new URL(context.request.url), [], context.request);
  if (invalid) return invalid;
  return withEdgeCache(context, 600, () => _handleGet(context), []);
}

async function _handleGet(context) {
  const num = Number(context.params.number);
  if (!Number.isInteger(num) || num < 1 || num > 114) {
    return jsonError(400, "invalid_surah", "Surah number must be an integer between 1 and 114.", {}, context.request);
  }
  const origin = resolveApiOrigin(context);
  const { catalog, source } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) {
    return jsonError(404, "reciter_not_found", "Unknown reciter slug or id.", {}, context.request);
  }
  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length ? rec.available_surahs : null;
  if (avail && !avail.includes(num)) {
    return jsonError(404, "surah_unavailable", "Surah not available for this reciter yet.", { reciter: rec.slug || rec.id, surah: num }, context.request);
  }
  const payload = buildSurahPayload(rec, num, origin);
  const etag = makeWeakEtag(
    "surah",
    payload.reciter_slug,
    num,
    getCatalogVersion(catalog),
    getCatalogUpdated(catalog)
  );
  return jsonResponse(
    { ...payload, base_url: origin, source_dataset: SOURCE_DATASET },
    {
      cacheControl: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400",
      etag,
      headers: { "X-Catalog-Source": source },
      request: context.request,
    }
  );
}
