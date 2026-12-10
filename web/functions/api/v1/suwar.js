import { corsPreflight, jsonResponse, listAllSuwar, makeWeakEtag, withEdgeCache } from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 86400, async () => {
    const suwar = listAllSuwar();
    return jsonResponse(
      { total: suwar.length, suwar },
      {
        cacheControl: "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
        etag: makeWeakEtag("suwar", suwar.length),
        request: context.request,
      }
    );
  });
}
