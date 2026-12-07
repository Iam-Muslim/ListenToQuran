import {
  API_CORS,
  SOURCE_DATASET,
  corsPreflight,
  formatReciterSummary,
  listAllSuwar,
  loadLiveCatalog,
  resolveApiOrigin,
  withEdgeCache,
} from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 600, async () => {
    const url = new URL(context.request.url);
    const lang = url.searchParams.get("lang") === "ar" ? "ar" : "en";
    const origin = resolveApiOrigin(context);

    const { catalog, source } = await loadLiveCatalog(context);
    const reciters = (catalog.reciters || [])
      .filter((r) => r && r.published !== false)
      .map((r) => formatReciterSummary(r, origin, lang));
    const suwar = listAllSuwar();
    const total_surahs = reciters.reduce((sum, r) => sum + (r.surah_total || 0), 0);

    return new Response(
      JSON.stringify({
        version: catalog.version || "1.7",
        updated: catalog.updated || "",
        pipeline: catalog.pipeline || "SAWT V6.2 Pro",
        base_url: origin,
        source_dataset: SOURCE_DATASET,
        catalog_source: source,
        total_reciters: reciters.length,
        total_surahs,
        url_templates: {
          stream: "{stream_base_url}/{surah_padded}.{stream_format}",
          audio: `${origin}/audio/{slug}/{surah_padded}`,
          download: `${origin}/audio/{slug}/{surah_padded}?download=1`,
          timing: `${origin}/api/v1/timing/{slug}/{surah}`,
          text: `${origin}/api/v1/text/{surah}`,
        },
        reciters,
        suwar,
      }),
      {
        status: 200,
        headers: {
          ...API_CORS,
          "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400",
          "X-Catalog-Source": source,
        },
      }
    );
  }, ["lang"]);
}
