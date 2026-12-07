import { API_CORS, API_ORIGIN, SOURCE_DATASET, corsPreflight, loadLiveCatalog, withEdgeCache } from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 300, async () => {
    const { catalog, source } = await loadLiveCatalog(context);
    const reciters = catalog.reciters || [];
    const total_surahs = reciters.reduce((sum, r) => sum + (Array.isArray(r.available_surahs) ? r.available_surahs.length : 114), 0);
    return new Response(
      JSON.stringify({
        status: "ok",
        base_url: API_ORIGIN,
        version: catalog.version || "1.5",
        updated: catalog.updated || "",
        catalog_source: source,
        total_reciters: reciters.length,
        total_surahs,
        source_dataset: SOURCE_DATASET,
      }, null, 2),
      { status: 200, headers: { ...API_CORS, "X-Catalog-Source": source } }
    );
  });
}
