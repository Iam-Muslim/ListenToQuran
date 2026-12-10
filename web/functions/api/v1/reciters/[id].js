import {
  SOURCE_DATASET,
  buildSurahPayload,
  corsPreflight,
  findReciter,
  formatReciterSummary,
  getCatalogUpdated,
  getCatalogVersion,
  jsonError,
  jsonResponse,
  loadLiveCatalog,
  makeWeakEtag,
  resolveApiOrigin,
  resolveLang,
  validateQueryParams,
  withEdgeCache,
} from "../_catalog.js";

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
  return withEdgeCache(context, 600, () => _handleGet(context), ["lang"], { varyLang: true });
}

async function _handleGet(context) {
  const lang = resolveLang(context.request);
  const origin = resolveApiOrigin(context);
  const { catalog, source } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.id);
  if (!rec) {
    return jsonError(404, "reciter_not_found", "Unknown reciter slug or id.", {}, context.request);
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
      master_audio_url: p.master_audio_url,
      download_url: p.download_url,
      stream_url: p.stream_url,
    };
  });

  const etag = makeWeakEtag(
    "reciter",
    summary.slug,
    getCatalogVersion(catalog),
    getCatalogUpdated(catalog),
    lang,
    audio_files.length
  );

  return jsonResponse(
    { ...summary, base_url: origin, source_dataset: SOURCE_DATASET, audio_files },
    {
      cacheControl: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400",
      etag,
      headers: { "X-Catalog-Source": source },
      request: context.request,
    }
  );
}
