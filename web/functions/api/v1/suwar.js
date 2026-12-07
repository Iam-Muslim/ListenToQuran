import { API_CORS, corsPreflight, listAllSuwar, withEdgeCache } from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 86400, async () => {
    const suwar = listAllSuwar();
    return new Response(
      JSON.stringify({ total: suwar.length, suwar }, null, 2),
      { status: 200, headers: { ...API_CORS, "Cache-Control": "public, max-age=86400, s-maxage=86400" } }
    );
  });
}
