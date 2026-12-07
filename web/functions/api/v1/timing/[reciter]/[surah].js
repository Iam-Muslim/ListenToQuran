import { API_CORS, corsPreflight, findReciter, loadLiveCatalog , withEdgeCache } from "../../_catalog.js";

const TIMING_CACHE_HEADERS = {
  ...API_CORS,
  "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800, stale-if-error=604800",
};

const MP3QURAN_LEVELS = {
  letter: { path: "letter-timings", schema: "data.letters[] -> [ayah, word_idx, letter_idx, start_ms, end_ms, aligned, conf]" },
  word:   { path: "word-timings",   schema: "data.words[] -> [ayah, word_idx, start_ms, end_ms, aligned]" },
  ayah:   { path: "ayah-timings",   schema: "data.ayahs[] -> [ayah, start_ms, end_ms]" },
};

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 86400, () => _handleGet(context), ["level"]);
}

async function _handleGet(context) {
  const num = Number(context.params.surah);
  if (!Number.isInteger(num) || num < 1 || num > 114) {
    return new Response(
      JSON.stringify({ error: "invalid_surah", message: "Surah must be an integer between 1 and 114." }, null, 2),
      { status: 400, headers: API_CORS }
    );
  }

  const reqUrl = new URL(context.request.url);
  const reqLevel = (reqUrl.searchParams.get("level") || "letter").toLowerCase();
  if (!["letter", "word", "ayah"].includes(reqLevel)) {
    return new Response(
      JSON.stringify({ error: "invalid_level", message: "level must be 'letter', 'word', or 'ayah'." }, null, 2),
      { status: 400, headers: API_CORS }
    );
  }

  const { catalog } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) {
    return new Response(
      JSON.stringify({ error: "reciter_not_found", message: "Unknown reciter slug or id." }, null, 2),
      { status: 404, headers: API_CORS }
    );
  }

  const slug = rec.slug || rec.id;
  const timingBase = (rec.timing_base_url || "").trim().replace(/\/$/, "");
  if (!timingBase) {
    return new Response(
      JSON.stringify({
        error: "timing_unavailable",
        has_timing: false,
        reciter: slug,
        surah: num,
        message: "Timing data is not available for this reciter yet.",
      }, null, 2),
      { status: 404, headers: API_CORS }
    );
  }

  const pad = String(num).padStart(3, "0");
  let upstreamUrl;
  let provider;
  let granularity;
  let schema;

  if (timingBase.includes("mp3quran.net")) {
    provider = "mp3quran_v4";
    granularity = reqLevel;
    const cfg = MP3QURAN_LEVELS[reqLevel];
    schema = cfg.schema;
    upstreamUrl = `${timingBase}/surahs/${num}/${cfg.path}`;
  } else if (timingBase.includes("quran.com")) {
    provider = "quran_com_v4";
    granularity = reqLevel === "ayah" ? "ayah" : "word";
    schema = "data.timestamps[].segments[] -> [word_idx, start_ms, end_ms]";
    upstreamUrl = `${timingBase}/${num}?segments=true`;
  } else {
    provider = "custom";
    granularity = reqLevel;
    schema = "custom";
    upstreamUrl = `${timingBase}/${pad}.json`;
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      cf: { cacheTtl: 86400, cacheEverything: true },
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) {
      return new Response(
        JSON.stringify({
          error: "timing_upstream_error",
          has_timing: false,
          provider,
          reciter: slug,
          surah: num,
          upstream_status: upstream.status,
        }, null, 2),
        { status: upstream.status === 404 ? 404 : 502, headers: API_CORS }
      );
    }

    const payload = await upstream.json();
    return new Response(
      JSON.stringify({
        reciter: slug,
        surah: num,
        has_timing: true,
        provider,
        granularity,
        schema,
        source_url: upstreamUrl,
        data: provider === "mp3quran_v4"
          ? (payload.data || payload)
          : (provider === "quran_com_v4" ? (payload.audio_file || payload) : payload),
      }),
      {
        status: 200,
        headers: {
          ...TIMING_CACHE_HEADERS,
          "X-Timing-Provider": provider,
          "X-Timing-Level": granularity,
        },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "timing_fetch_failed", reciter: slug, surah: num, message: String(err) }, null, 2),
      { status: 502, headers: API_CORS }
    );
  }
}
