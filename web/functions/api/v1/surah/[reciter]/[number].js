import { API_CORS, SOURCE_DATASET, buildSurahPayload, corsPreflight, findReciter, loadLiveCatalog, resolveApiOrigin, withEdgeCache } from "../../_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 600, () => _handleGet(context), []);
}

async function _handleGet(context) {
  const num = Number(context.params.number);
  if (!Number.isInteger(num) || num < 1 || num > 114) {
    return new Response(JSON.stringify({ error: "Surah number must be an integer between 1 and 114" }), { status: 400, headers: API_CORS });
  }
  const origin = resolveApiOrigin(context);
  const { catalog, source } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) {
    return new Response(JSON.stringify({ error: "Reciter not found" }), { status: 404, headers: API_CORS });
  }
  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length ? rec.available_surahs : null;
  if (avail && !avail.includes(num)) {
    return new Response(JSON.stringify({ error: "Surah not available for this reciter yet" }), { status: 404, headers: API_CORS });
  }
  return new Response(
    JSON.stringify({ ...buildSurahPayload(rec, num, origin), base_url: origin, source_dataset: SOURCE_DATASET }, null, 2),
    { status: 200, headers: { ...API_CORS, "X-Catalog-Source": source } }
  );
}
