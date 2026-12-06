import { API_CORS, corsPreflight, listAllSuwar } from "./_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet() {
  const suwar = listAllSuwar();
  return new Response(
    JSON.stringify({ total: suwar.length, suwar }, null, 2),
    { status: 200, headers: API_CORS }
  );
}
