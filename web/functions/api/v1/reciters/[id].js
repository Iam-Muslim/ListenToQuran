import { API_CORS, SOURCE_DATASET, buildSurahPayload, corsPreflight, findReciter, formatReciterSummary, loadLiveCatalog, resolveApiOrigin, withEdgeCache } from "../_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 600, () => _handleGet(context), ["lang"]);
}

async function _handleGet(context) {
  const url = new URL(context.request.url);
  const lang = url.searchParams.get("lang") === "ar" ? "ar" : "en";
  const origin = resolveApiOrigin(context);
  const { catalog, source } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.id);
  if (!rec) {
    return new Response(JSON.stringify({ error: "Reciter not found" }), { status: 404, headers: API_CORS });
  }
  const summary = formatReciterSummary(rec, origin, lang);
  const audio_files = summary.available_surahs.map((num) => {
    const p = buildSurahPayload(rec, num, origin);
    return {
      surah_number: num,
      name_ar: p.surah?.name_ar || "",
      name_en: p.surah?.name_en || "",
      ayahs: p.surah?.ayahs || 0,
      audio_url: p.audio_url,
      download_url: p.download_url,
      stream_url: p.stream_url,
    };
  });

  return new Response(
    JSON.stringify({ ...summary, base_url: origin, source_dataset: SOURCE_DATASET, audio_files }, null, 2),
    { status: 200, headers: { ...API_CORS, "X-Catalog-Source": source } }
  );
}
