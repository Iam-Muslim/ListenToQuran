import { findReciter, loadLiveCatalog } from "../../api/v1/_catalog.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Accept",
};

export function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  const rawSurah = String(context.params.surah || "").trim();
  const match = rawSurah.match(/^(\d{1,3})(?:\.(flac|m4a|mp3|opus))?$/i);
  if (!match) {
    return new Response("Invalid surah (expected 1-114, optionally .flac, .opus, .m4a, or .mp3)", { status: 400, headers: CORS });
  }
  const num = Number(match[1]);
  const ext = (match[2] || "").toLowerCase();
  if (num < 1 || num > 114) {
    return new Response("Surah must be between 1 and 114", { status: 400, headers: CORS });
  }

  const { catalog } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) return new Response("Reciter not found", { status: 404, headers: CORS });

  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length ? rec.available_surahs : null;
  if (avail && !avail.includes(num)) {
    return new Response("Surah not available for this reciter yet", { status: 404, headers: CORS });
  }

  const pad = String(num).padStart(3, "0");
  const reqUrl = new URL(context.request.url);
  const forceMaster = ext === "flac" || reqUrl.searchParams.get("quality") === "master" || reqUrl.searchParams.get("download") === "1";

  let targetUrl;
  if (!forceMaster && rec.stream_base_url) {
    targetUrl = `${rec.stream_base_url.replace(/\/$/, "")}/${pad}.${rec.stream_format || "m4a"}`;
  } else {
    targetUrl = `${(rec.master_base_url || rec.base_url || "").replace(/\/$/, "")}/${pad}.${rec.master_format || "flac"}`;
  }

  return new Response(null, {
    status: 302,
    headers: {
      ...CORS,
      Location: targetUrl,
      "Cache-Control": "public, max-age=300",
    },
  });
}
