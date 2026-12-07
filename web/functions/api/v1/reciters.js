import { API_CORS, SOURCE_DATASET, corsPreflight, formatReciterSummary, loadLiveCatalog, resolveApiOrigin, withEdgeCache } from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 600, async () => {
    const url = new URL(context.request.url);
    const lang = url.searchParams.get("lang") === "ar" ? "ar" : "en";
    const onlyRec = url.searchParams.get("recommended") === "true";
    const rewayah = (url.searchParams.get("rewayah") || "").trim().toLowerCase();
    const origin = resolveApiOrigin(context);

    const { catalog, source } = await loadLiveCatalog(context);
    let reciters = (catalog.reciters || []).map((r) => formatReciterSummary(r, origin, lang));
    if (onlyRec) reciters = reciters.filter((r) => r.recommended);
    if (rewayah) reciters = reciters.filter((r) => String(r.rewayah || "").toLowerCase().includes(rewayah));

    return new Response(
      JSON.stringify({
        version: catalog.version || "1.7",
        updated: catalog.updated || "",
        pipeline: catalog.pipeline || "SAWT V6.2 Pro",
        base_url: origin,
        source_dataset: SOURCE_DATASET,
        total_reciters: reciters.length,
        reciters,
      }, null, 2),
      { status: 200, headers: { ...API_CORS, "X-Catalog-Source": source } }
    );
  }, ["lang", "recommended", "rewayah"]);
}
