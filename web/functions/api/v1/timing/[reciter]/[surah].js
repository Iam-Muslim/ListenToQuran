import {
  MP3QURAN_API_ORIGIN,
  corsPreflight,
  fetchWithTimeout,
  findReciter,
  jsonError,
  jsonResponse,
  loadLiveCatalog,
  makeWeakEtag,
  normalizeTimingBaseUrl,
  validateQueryParams,
  withEdgeCache,
} from "../../_catalog.js";

const TIMING_CACHE_CONTROL = "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800";
const UPSTREAM_TIMEOUT_MS = 5000;
const ALLOWED_PARAMS = ["level", "format", "ayah", "from_ms", "to_ms", "at_ms", "include"];

const MP3QURAN_LEVELS = {
  letter:  { path: "letter-timings",  schema: "data.letters[] -> [ayah, word_idx, letter_idx, start_ms, end_ms, aligned, conf]" },
  word:    { path: "word-timings",    schema: "data.words[] -> [ayah, word_idx, start_ms, end_ms, aligned]" },
  ayah:    { path: "ayah-timings",    schema: "data.ayahs[] -> [ayah, start_ms, end_ms]" },
  phoneme: { path: "phoneme-timings", schema: "data.phonemes[] -> [ayah, word_idx, phoneme_idx, start_ms, end_ms, ...]" },
};

const CANONICAL_SCHEMAS = {
  letter:  "data.letters[] -> [ayah, word_idx, letter_idx, start_ms, end_ms, aligned, conf]",
  word:    "data.words[] -> [ayah, word_idx, start_ms, end_ms]",
  ayah:    "data.ayahs[] -> [ayah, start_ms, end_ms]",
  phoneme: "data.phonemes[] -> [ayah, word_idx, phoneme_idx, start_ms, end_ms, ...]",
};

function parseAyahRange(raw) {
  if (!raw) return null;
  const m = raw.match(/^(\d{1,3})(?:-(\d{1,3}))?$/);
  if (!m) return null;
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : start;
  if (start < 1 || end < start) return null;
  return { start, end };
}

function parseNonNegInt(raw) {
  if (raw === null || raw === "") return null;
  if (!/^\d+$/.test(raw)) return NaN;
  return Number(raw);
}

function parseAyahNumber(verseKey, fallbackIdx) {
  if (typeof verseKey === "string" && verseKey.includes(":")) {
    const n = Number(verseKey.split(":")[1]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return fallbackIdx + 1;
}

function filterEntry(ayah, startMs, endMs, filters) {
  if (filters.ayahRange && (ayah < filters.ayahRange.start || ayah > filters.ayahRange.end)) return false;
  if (filters.fromMs !== null && endMs <= filters.fromMs) return false;
  if (filters.toMs !== null && startMs >= filters.toMs) return false;
  if (filters.atMs !== null && !(startMs <= filters.atMs && filters.atMs < endMs)) return false;
  return true;
}

function normalizeToCanonical(provider, granularity, surahNum, rawData, filters, includedText = null) {
  let out;
  if (provider === "mp3quran_v4") {
    if (granularity === "letter") {
      const letters = Array.isArray(rawData?.letters)
        ? rawData.letters
            .map((row) => [
              Number(row[0]),
              Number(row[1]),
              Number(row[2]),
              Math.round(Number(row[3])),
              Math.round(Number(row[4])),
              row.length > 5 ? Number(row[5]) : 1,
              row.length > 6 ? Number(row[6]) : 1,
            ])
            .filter((r) => filterEntry(r[0], r[3], r[4], filters))
        : [];
      out = { surah: surahNum, letters };
    } else if (granularity === "phoneme") {
      const phonemes = Array.isArray(rawData?.phonemes)
        ? rawData.phonemes.filter((row) => Array.isArray(row) && row.length >= 5 && filterEntry(Number(row[0]), Number(row[3]), Number(row[4]), filters))
        : [];
      out = { surah: surahNum, phonemes };
    } else if (granularity === "word") {
      const words = Array.isArray(rawData?.words)
        ? rawData.words
            .map((row) => [
              Number(row[0]),
              Number(row[1]),
              Math.round(Number(row[2])),
              Math.round(Number(row[3])),
            ])
            .filter((r) => filterEntry(r[0], r[2], r[3], filters))
        : [];
      out = { surah: surahNum, words };
    } else {
      const ayahs = Array.isArray(rawData?.ayahs)
        ? rawData.ayahs
            .map((row) => [
              Number(row[0]),
              Math.round(Number(row[1])),
              Math.round(Number(row[2])),
            ])
            .filter((r) => filterEntry(r[0], r[1], r[2], filters))
        : [];
      out = { surah: surahNum, ayahs };
    }
    const textObj = includedText || rawData?.text || null;
    if (textObj) out.text = textObj;
    return out;
  }

  if (provider === "quran_com_v4") {
    const timestamps = Array.isArray(rawData?.timestamps) ? rawData.timestamps : [];
    const ayahs = [];
    const words = [];
    for (let i = 0; i < timestamps.length; i++) {
      const ts = timestamps[i];
      const ayah = parseAyahNumber(ts?.verse_key, i);
      const fromMs = Math.round(Number(ts?.timestamp_from ?? 0));
      const toMs = Math.round(Number(ts?.timestamp_to ?? 0));
      if (filterEntry(ayah, fromMs, toMs, filters)) {
        ayahs.push([ayah, fromMs, toMs]);
      }
      if (granularity !== "ayah" && Array.isArray(ts?.segments)) {
        for (const seg of ts.segments) {
          if (!Array.isArray(seg) || seg.length < 3) continue;
          const wordIdx = Number(seg[0]);
          const startMs = Math.round(Number(seg[1]));
          const endMs = Math.round(Number(seg[2]));
          if (
            Number.isInteger(wordIdx) &&
            wordIdx > 0 &&
            Number.isFinite(startMs) &&
            Number.isFinite(endMs) &&
            filterEntry(ayah, startMs, endMs, filters)
          ) {
            words.push([ayah, wordIdx, startMs, endMs]);
          }
        }
      }
    }
    out = granularity === "ayah" ? { surah: surahNum, ayahs } : { surah: surahNum, words, ayahs };
    if (includedText) out.text = includedText;
    return out;
  }

  if (includedText && rawData && typeof rawData === "object") {
    return { ...rawData, text: includedText };
  }
  return rawData;
}

async function fetchSurahTextSafe(surahNum, ayahRaw) {
  const u = new URL(`${MP3QURAN_API_ORIGIN}/v4/surahs/${surahNum}/text`);
  u.searchParams.set("riwayah", "hafs");
  if (ayahRaw) u.searchParams.set("ayah", ayahRaw);
  try {
    const res = await fetchWithTimeout(
      u.toString(),
      { cf: { cacheTtl: 604800, cacheEverything: true }, headers: { Accept: "application/json" } },
      UPSTREAM_TIMEOUT_MS
    );
    if (!res.ok) return null;
    const payload = await res.json();
    return payload?.data || payload || null;
  } catch (err) {
    console.warn("[listen2quran] Included text fetch failed", { surah: surahNum, error: err?.message });
    return null;
  }
}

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
  return withEdgeCache(context, 86400, () => _handleGet(context), ALLOWED_PARAMS);
}

async function _handleGet(context) {
  const num = Number(context.params.surah);
  if (!Number.isInteger(num) || num < 1 || num > 114) {
    return jsonError(400, "invalid_surah", "Surah must be an integer between 1 and 114.", { field: "surah" }, context.request);
  }

  const reqUrl = new URL(context.request.url);
  const reqLevel = (reqUrl.searchParams.get("level") || "letter").toLowerCase();
  if (!["letter", "word", "ayah", "phoneme"].includes(reqLevel)) {
    return jsonError(400, "invalid_level", "level must be 'letter', 'word', 'ayah', or 'phoneme'.", { field: "level" }, context.request);
  }

  const reqFormat = (reqUrl.searchParams.get("format") || "raw").toLowerCase();
  if (!["raw", "canonical"].includes(reqFormat)) {
    return jsonError(400, "invalid_format", "format must be 'raw' or 'canonical'.", { field: "format" }, context.request);
  }

  const includeRaw = (reqUrl.searchParams.get("include") || "").trim().toLowerCase();
  if (includeRaw && includeRaw !== "text") {
    return jsonError(400, "invalid_parameter", "include currently only supports 'text'.", { field: "include" }, context.request);
  }
  const includeText = includeRaw === "text";

  const ayahRaw = (reqUrl.searchParams.get("ayah") || "").trim();
  const ayahRange = ayahRaw ? parseAyahRange(ayahRaw) : null;
  if (ayahRaw && !ayahRange) {
    return jsonError(400, "invalid_parameter", "ayah must be a number (e.g. 1) or range (e.g. 1-3).", { field: "ayah" }, context.request);
  }

  const fromMs = parseNonNegInt(reqUrl.searchParams.get("from_ms"));
  const toMs = parseNonNegInt(reqUrl.searchParams.get("to_ms"));
  const atMs = parseNonNegInt(reqUrl.searchParams.get("at_ms"));
  if (Number.isNaN(fromMs)) return jsonError(400, "invalid_parameter", "from_ms must be a non-negative integer.", { field: "from_ms" }, context.request);
  if (Number.isNaN(toMs)) return jsonError(400, "invalid_parameter", "to_ms must be a non-negative integer.", { field: "to_ms" }, context.request);
  if (Number.isNaN(atMs)) return jsonError(400, "invalid_parameter", "at_ms must be a non-negative integer.", { field: "at_ms" }, context.request);
  if (fromMs !== null && toMs !== null && fromMs > toMs) return jsonError(400, "invalid_parameter", "from_ms must be less than or equal to to_ms.", { field: "to_ms" }, context.request);

  const filters = { ayahRange, fromMs, toMs, atMs };

  const { catalog } = await loadLiveCatalog(context);
  const rec = findReciter(catalog, context.params.reciter);
  if (!rec) {
    return jsonError(404, "reciter_not_found", "Unknown reciter slug or id.", {}, context.request);
  }

  const slug = rec.slug || rec.id;
  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length ? rec.available_surahs : null;
  if (avail && !avail.includes(num)) {
    return jsonError(404, "surah_unavailable", "Surah not available for this reciter yet.", { has_timing: false, reciter: slug, surah: num }, context.request);
  }

  const timingBase = normalizeTimingBaseUrl(rec.timing_base_url);
  if (!timingBase) {
    return jsonError(
      404,
      "timing_unavailable",
      "Timing data is not available for this reciter yet.",
      { has_timing: false, reciter: slug, surah: num },
      context.request
    );
  }

  const pad = String(num).padStart(3, "0");
  let upstreamUrl;
  let provider;
  let granularity;
  let rawSchema;

  if (timingBase.includes("mp3quran.net")) {
    provider = "mp3quran_v4";
    granularity = reqLevel;
    const cfg = MP3QURAN_LEVELS[reqLevel];
    rawSchema = cfg.schema;
    const u = new URL(`${timingBase}/surahs/${num}/${cfg.path}`);
    if (ayahRaw) u.searchParams.set("ayah", ayahRaw);
    if (includeText && reqLevel === "word") u.searchParams.set("include", "text");
    if (reqLevel !== "ayah") {
      if (fromMs !== null) u.searchParams.set("from_ms", String(fromMs));
      if (toMs !== null) u.searchParams.set("to_ms", String(toMs));
      if (atMs !== null) u.searchParams.set("at_ms", String(atMs));
    }
    upstreamUrl = u.toString();
  } else if (timingBase.includes("quran.com")) {
    if (reqLevel === "phoneme") {
      return jsonError(
        404,
        "level_unavailable",
        "Phoneme timing is not available for this reciter's timing provider.",
        { has_timing: true, provider: "quran_com_v4", reciter: slug, surah: num },
        context.request
      );
    }
    provider = "quran_com_v4";
    granularity = reqLevel === "ayah" ? "ayah" : "word";
    rawSchema = "data.timestamps[].segments[] -> [word_idx, start_ms, end_ms]";
    upstreamUrl = `${timingBase}/${num}?segments=true`;
  } else {
    provider = "custom";
    granularity = reqLevel;
    rawSchema = "custom";
    upstreamUrl = `${timingBase}/${pad}.json`;
  }

  try {
    const needParallelText = includeText && !(provider === "mp3quran_v4" && reqLevel === "word");
    const [upstream, sideText] = await Promise.all([
      fetchWithTimeout(
        upstreamUrl,
        {
          cf: { cacheTtl: 86400, cacheEverything: true },
          headers: { Accept: "application/json" },
        },
        UPSTREAM_TIMEOUT_MS
      ),
      needParallelText ? fetchSurahTextSafe(num, ayahRaw) : Promise.resolve(null),
    ]);

    if (!upstream.ok) {
      return jsonError(
        upstream.status === 404 ? 404 : 502,
        "timing_upstream_error",
        "Upstream timing provider returned an error.",
        {
          has_timing: false,
          provider,
          reciter: slug,
          surah: num,
          upstream_status: upstream.status,
        },
        context.request
      );
    }

    const payload = await upstream.json();
    let rawData = provider === "mp3quran_v4"
      ? (payload.data || payload)
      : (provider === "quran_com_v4" ? (payload.audio_file || payload) : payload);

    if (needParallelText && sideText && rawData && typeof rawData === "object") {
      rawData = { ...rawData, text: sideText };
    }

    const isCanonical = reqFormat === "canonical";
    const data = isCanonical ? normalizeToCanonical(provider, granularity, num, rawData, filters, sideText) : rawData;
    const schema = isCanonical ? (CANONICAL_SCHEMAS[granularity] || rawSchema) : rawSchema;

    return jsonResponse(
      {
        reciter: slug,
        surah: num,
        has_timing: true,
        provider,
        format: reqFormat,
        granularity,
        schema,
        source_url: upstreamUrl,
        data,
      },
      {
        cacheControl: TIMING_CACHE_CONTROL,
        etag: makeWeakEtag("timing", slug, num, provider, granularity, reqFormat, ayahRaw, fromMs, toMs, atMs, includeRaw),
        headers: {
          "X-Timing-Provider": provider,
          "X-Timing-Level": granularity,
          "X-Timing-Format": reqFormat,
        },
        request: context.request,
      }
    );
  } catch (err) {
    console.error("[listen2quran] Timing upstream fetch failed", { reciter: slug, surah: num, provider, error: err?.message || String(err) });
    return jsonError(
      502,
      "timing_fetch_failed",
      "Failed to fetch timing data from upstream provider.",
      { has_timing: false, reciter: slug, surah: num, provider },
      context.request
    );
  }
}
