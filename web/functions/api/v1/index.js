import {
  SOURCE_DATASET,
  corsPreflight,
  getCatalogPipeline,
  getCatalogUpdated,
  getCatalogVersion,
  getPublishedReciters,
  jsonResponse,
  loadLiveCatalog,
  makeWeakEtag,
  resolveApiOrigin,
  validateQueryParams,
  withEdgeCache,
} from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const invalid = validateQueryParams(url, [], context.request);
  if (invalid) return invalid;

  return withEdgeCache(context, 600, async () => {
    const origin = resolveApiOrigin(context);
    const { catalog, source } = await loadLiveCatalog(context);
    const version = getCatalogVersion(catalog);
    const updated = getCatalogUpdated(catalog);
    const pipeline = getCatalogPipeline(catalog);
    const reciters = getPublishedReciters(catalog);
    const total_surahs = reciters.reduce(
      (sum, r) => sum + (Array.isArray(r.available_surahs) && r.available_surahs.length ? r.available_surahs.length : 114),
      0
    );

    return jsonResponse(
      {
        name: "Listen2Quran API",
        version,
        updated,
        pipeline,
        base_url: origin,
        source_dataset: SOURCE_DATASET,
        total_reciters: reciters.length,
        total_surahs,
        docs: {
          openapi: `${origin}/openapi.json`,
          llms: `${origin}/llms.txt`,
        },
        endpoints: {
          catalog: `${origin}/api/v1/catalog`,
          reciters: `${origin}/api/v1/reciters`,
          reciter: `${origin}/api/v1/reciters/{slug}`,
          suwar: `${origin}/api/v1/suwar`,
          surah: `${origin}/api/v1/surah/{slug}/{number}`,
          audio: `${origin}/audio/{slug}/{surah_padded}`,
          timing: `${origin}/api/v1/timing/{slug}/{surah}`,
          text: `${origin}/api/v1/text/{surah}`,
          health: `${origin}/api/v1/health`,
        },
      },
      {
        cacheControl: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
        etag: makeWeakEtag("index", version, updated, origin, reciters.length, total_surahs),
        headers: { "X-Catalog-Source": source },
        request: context.request,
      }
    );
  });
}
