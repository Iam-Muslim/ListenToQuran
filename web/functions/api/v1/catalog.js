import {
  SOURCE_DATASET,
  corsPreflight,
  formatReciterSummary,
  getCatalogPipeline,
  getCatalogUpdated,
  getCatalogVersion,
  getPublishedReciters,
  jsonResponse,
  listAllSuwar,
  loadLiveCatalog,
  makeWeakEtag,
  resolveApiOrigin,
  resolveLang,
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
  const invalid = validateQueryParams(url, ["lang"], context.request);
  if (invalid) return invalid;

  return withEdgeCache(
    context,
    600,
    async () => {
      const lang = resolveLang(context.request);
      const origin = resolveApiOrigin(context);

      const { catalog, source } = await loadLiveCatalog(context);
      const version = getCatalogVersion(catalog);
      const updated = getCatalogUpdated(catalog);
      const pipeline = getCatalogPipeline(catalog);
      const reciters = getPublishedReciters(catalog).map((r) => formatReciterSummary(r, origin, lang));
      const suwar = listAllSuwar();
      const total_surahs = reciters.reduce((sum, r) => sum + (r.surah_total || 0), 0);
      const etag = makeWeakEtag("catalog", version, updated, lang, reciters.length, total_surahs);

      return jsonResponse(
        {
          version,
          updated,
          pipeline,
          base_url: origin,
          source_dataset: SOURCE_DATASET,
          catalog_source: source,
          total_reciters: reciters.length,
          total_surahs,
          url_templates: {
            stream: "{stream_base_url}/{surah_padded}.{stream_format}",
            audio: `${origin}/audio/{slug}/{surah_padded}`,
            master_audio: `${origin}/audio/{slug}/{surah_padded}.{master_format}`,
            download: `${origin}/audio/{slug}/{surah_padded}?download=1`,
            timing: `${origin}/api/v1/timing/{slug}/{surah}`,
            text: `${origin}/api/v1/text/{surah}`,
          },
          reciters,
          suwar,
        },
        {
          cacheControl: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400",
          etag,
          headers: { "X-Catalog-Source": source },
          request: context.request,
        }
      );
    },
    ["lang"],
    { varyLang: true }
  );
}
