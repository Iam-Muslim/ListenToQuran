import {
  SOURCE_DATASET,
  corsPreflight,
  formatReciterSummary,
  getCatalogPipeline,
  getCatalogUpdated,
  getCatalogVersion,
  getPublishedReciters,
  jsonError,
  jsonResponse,
  loadLiveCatalog,
  makeWeakEtag,
  normalizeSearchText,
  resolveApiOrigin,
  resolveLang,
  validateQueryParams,
  withEdgeCache,
} from "./_catalog.js";

const ALLOWED_PARAMS = ["lang", "recommended", "rewayah", "has", "country", "surah", "q"];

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

  const surahParam = url.searchParams.get("surah");
  if (surahParam !== null && surahParam !== "") {
    const sNum = Number(surahParam);
    if (!Number.isInteger(sNum) || sNum < 1 || sNum > 114) {
      return jsonError(400, "invalid_parameter", "surah must be an integer between 1 and 114.", { field: "surah" }, context.request);
    }
  }

  const hasParam = (url.searchParams.get("has") || "").trim().toLowerCase();
  if (hasParam && !["timing", "original"].includes(hasParam)) {
    return jsonError(400, "invalid_parameter", "has must be 'timing' or 'original'.", { field: "has" }, context.request);
  }

  return withEdgeCache(
    context,
    600,
    async () => {
      const lang = resolveLang(context.request);
      const onlyRec = url.searchParams.get("recommended") === "true";
      const rewayah = normalizeSearchText(url.searchParams.get("rewayah"));
      const country = normalizeSearchText(url.searchParams.get("country"));
      const q = normalizeSearchText(url.searchParams.get("q"));
      const surahFilter = surahParam !== null && surahParam !== "" ? Number(surahParam) : null;
      const origin = resolveApiOrigin(context);

      const { catalog, source } = await loadLiveCatalog(context);
      const version = getCatalogVersion(catalog);
      const updated = getCatalogUpdated(catalog);
      const pipeline = getCatalogPipeline(catalog);

      let reciters = getPublishedReciters(catalog).map((r) => formatReciterSummary(r, origin, lang));
      if (onlyRec) reciters = reciters.filter((r) => r.recommended);
      if (rewayah) {
        reciters = reciters.filter(
          (r) =>
            normalizeSearchText(r.rewayah).includes(rewayah) ||
            normalizeSearchText(r.rewayah_ar).includes(rewayah)
        );
      }
      if (country) {
        reciters = reciters.filter(
          (r) =>
            normalizeSearchText(r.country_en).includes(country) ||
            normalizeSearchText(r.country_ar).includes(country)
        );
      }
      if (hasParam === "timing") reciters = reciters.filter((r) => r.has_timing);
      if (hasParam === "original") reciters = reciters.filter((r) => Boolean(r.original_base_url));
      if (surahFilter !== null) {
        reciters = reciters.filter((r) => Array.isArray(r.available_surahs) && r.available_surahs.includes(surahFilter));
      }
      if (q) {
        reciters = reciters.filter((r) =>
          normalizeSearchText(`${r.name_en} ${r.name_ar} ${r.slug} ${r.country_en} ${r.country_ar}`).includes(q)
        );
      }

      const etag = makeWeakEtag("reciters", version, updated, lang, onlyRec, rewayah, country, hasParam, surahFilter, q, reciters.length);

      return jsonResponse(
        {
          version,
          updated,
          pipeline,
          base_url: origin,
          source_dataset: SOURCE_DATASET,
          total_reciters: reciters.length,
          reciters,
        },
        {
          cacheControl: "public, max-age=300, s-maxage=600, stale-while-revalidate=3600, stale-if-error=86400",
          etag,
          headers: { "X-Catalog-Source": source },
          request: context.request,
        }
      );
    },
    ALLOWED_PARAMS,
    { varyLang: true }
  );
}
