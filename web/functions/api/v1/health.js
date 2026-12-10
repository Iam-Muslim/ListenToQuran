import {
  SOURCE_DATASET,
  corsPreflight,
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

async function buildHealthResponse(context, isLiveProbe) {
  const origin = resolveApiOrigin(context);
  const { catalog, source } = await loadLiveCatalog(context);
  const reciters = getPublishedReciters(catalog);
  const version = getCatalogVersion(catalog);
  const updated = getCatalogUpdated(catalog);
  const total_surahs = reciters.reduce(
    (sum, r) => sum + (Array.isArray(r.available_surahs) && r.available_surahs.length ? r.available_surahs.length : 114),
    0
  );

  const isEmpty = reciters.length === 0 || source === "empty";
  const isDegraded = !isEmpty && !source.startsWith("huggingface-live");
  const statusText = isEmpty ? "unavailable" : (isDegraded ? "degraded" : "ok");
  const httpStatus = isEmpty ? 503 : 200;
  const cacheControl = isLiveProbe || isEmpty || isDegraded
    ? "no-store"
    : "public, max-age=300, s-maxage=300, stale-while-revalidate=600";
  const etag = !isLiveProbe && httpStatus === 200
    ? makeWeakEtag("health", version, updated, reciters.length, total_surahs, source)
    : null;

  return jsonResponse(
    {
      status: statusText,
      base_url: origin,
      version,
      updated,
      catalog_source: source,
      total_reciters: reciters.length,
      total_surahs,
      source_dataset: SOURCE_DATASET,
    },
    {
      status: httpStatus,
      cacheControl,
      etag,
      headers: { "X-Catalog-Source": source },
      request: context.request,
    }
  );
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const invalid = validateQueryParams(url, ["live"], context.request);
  if (invalid) return invalid;
  const isLiveProbe = url.searchParams.get("live") === "1";
  if (isLiveProbe) {
    return buildHealthResponse(context, true);
  }
  return withEdgeCache(context, 300, () => buildHealthResponse(context, false), []);
}
