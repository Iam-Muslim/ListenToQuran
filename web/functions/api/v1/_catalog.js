const HF_CATALOG_URL = "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/catalog.json";
export const API_ORIGIN = "https://listen2quraan.pages.dev";
export const SOURCE_DATASET = "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text";
export const MP3QURAN_API_ORIGIN = "https://api.mp3quran.net";

export function normalizeTimingBaseUrl(url) {
  const s = String(url || "").trim().replace(/\/$/, "");
  if (!s) return "";
  return s.replace(/^https?:\/\/api-staging\.mp3quran\.net\b/i, MP3QURAN_API_ORIGIN);
}

export function resolveApiOrigin(context) {
  try {
    if (context?.request?.url) {
      const origin = new URL(context.request.url).origin;
      if (origin && origin.startsWith("https://")) return origin;
    }
  } catch (_) {}
  return API_ORIGIN;
}

export function resolveLang(request) {
  try {
    const url = new URL(request.url);
    const param = (url.searchParams.get("lang") || "").trim().toLowerCase();
    if (param === "ar" || param.startsWith("ar-")) return "ar";
    if (param === "en" || param.startsWith("en-")) return "en";
  } catch (_) {}
  const header = (request?.headers?.get("accept-language") || "").toLowerCase();
  if (!header) return "en";
  let arQ = -1;
  let enQ = -1;
  for (const part of header.split(",")) {
    const [tagRaw, ...params] = part.trim().split(";");
    const tag = (tagRaw || "").trim();
    if (!tag) continue;
    let q = 1;
    for (const p of params) {
      const m = p.trim().match(/^q=([0-9.]+)$/);
      if (m) q = Number(m[1]);
    }
    if ((tag === "ar" || tag.startsWith("ar-")) && q > arQ) arQ = q;
    if ((tag === "en" || tag.startsWith("en-")) && q > enQ) enQ = q;
  }
  return arQ > 0 && arQ >= enQ ? "ar" : "en";
}

export function validateQueryParams(url, allowedParams, request = null) {
  const allowed = new Set(allowedParams);
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) {
      return jsonError(
        400,
        "unknown_parameter",
        `Unknown query parameter: ${key}`,
        { field: key, allowed_parameters: [...allowed] },
        request
      );
    }
  }
  return null;
}

export function normalizeSearchText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

export function getRequestId(request) {
  const cfRay = request?.headers?.get("cf-ray");
  if (cfRay) return cfRay;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Pure CORS + security headers (intentionally excludes Cache-Control so errors are never cached publicly)
export const API_CORS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Range, If-None-Match",
  "Access-Control-Expose-Headers": "ETag, X-Catalog-Source, X-Edge-Cache, X-Request-Id, X-Timing-Provider, X-Timing-Level, X-Timing-Format",
  "X-Content-Type-Options": "nosniff",
};

export const API_DEFAULT_CACHE = "public, max-age=300, stale-while-revalidate=3600, stale-if-error=86400";

export function corsPreflight() {
  return new Response(null, {
    status: 204,
    headers: {
      ...API_CORS,
      "Access-Control-Max-Age": "86400",
    },
  });
}

export function jsonResponse(body, { status = 200, cacheControl = API_DEFAULT_CACHE, etag = null, headers = {}, request = null } = {}) {
  const outHeaders = {
    ...API_CORS,
    "Cache-Control": cacheControl,
    ...headers,
  };
  if (etag) outHeaders["ETag"] = etag;
  if (request) outHeaders["X-Request-Id"] = getRequestId(request);
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Response(payload, { status, headers: outHeaders });
}

export function jsonError(status, code, message, extra = {}, request = null) {
  const requestId = request ? getRequestId(request) : undefined;
  return new Response(
    JSON.stringify({
      error: code,
      message,
      status,
      ...(requestId ? { request_id: requestId } : {}),
      ...extra,
    }),
    {
      status,
      headers: {
        ...API_CORS,
        "Cache-Control": "no-store",
        ...(requestId ? { "X-Request-Id": requestId } : {}),
      },
    }
  );
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...options,
      signal: ctrl ? ctrl.signal : options.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function makeWeakEtag(...parts) {
  const raw = parts.map((p) => String(p ?? "")).join("|");
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `W/"${(hash >>> 0).toString(16)}-${raw.length}"`;
}

function etagMatches(ifNoneMatch, etag) {
  if (!ifNoneMatch || !etag) return false;
  if (ifNoneMatch.trim() === "*") return true;
  const norm = (s) => s.trim().replace(/^W\//i, "");
  const target = norm(etag);
  return ifNoneMatch.split(",").some((tag) => norm(tag) === target);
}

const SURAHS = [
  [1,"الفاتحة","Al-Fatihah",7],[2,"البقرة","Al-Baqarah",286],[3,"آل عمران","Ali 'Imran",200],
  [4,"النساء","An-Nisa",176],[5,"المائدة","Al-Ma'idah",120],[6,"الأنعام","Al-An'am",165],
  [7,"الأعراف","Al-A'raf",206],[8,"الأنفال","Al-Anfal",75],[9,"التوبة","At-Tawbah",129],
  [10,"يونس","Yunus",109],[11,"هود","Hud",123],[12,"يوسف","Yusuf",111],
  [13,"الرعد","Ar-Ra'd",43],[14,"إبراهيم","Ibrahim",52],[15,"الحجر","Al-Hijr",99],
  [16,"النحل","An-Nahl",128],[17,"الإسراء","Al-Isra",111],[18,"الكهف","Al-Kahf",110],
  [19,"مريم","Maryam",98],[20,"طه","Taha",135],[21,"الأنبياء","Al-Anbiya",112],
  [22,"الحج","Al-Hajj",78],[23,"المؤمنون","Al-Mu'minun",118],[24,"النور","An-Nur",64],
  [25,"الفرقان","Al-Furqan",77],[26,"الشعراء","Ash-Shu'ara",227],[27,"النمل","An-Naml",93],
  [28,"القصص","Al-Qasas",88],[29,"العنكبوت","Al-'Ankabut",69],[30,"الروم","Ar-Rum",60],
  [31,"لقمان","Luqman",34],[32,"السجدة","As-Sajdah",30],[33,"الأحزاب","Al-Ahzab",73],
  [34,"سبأ","Saba",54],[35,"فاطر","Fatir",45],[36,"يس","Ya-Sin",83],
  [37,"الصافات","As-Saffat",182],[38,"ص","Sad",88],[39,"الزمر","Az-Zumar",75],
  [40,"غافر","Ghafir",85],[41,"فصلت","Fussilat",54],[42,"الشورى","Ash-Shuraa",53],
  [43,"الزخرف","Az-Zukhruf",89],[44,"الدخان","Ad-Dukhan",59],[45,"الجاثية","Al-Jathiyah",37],
  [46,"الأحقاف","Al-Ahqaf",35],[47,"محمد","Muhammad",38],[48,"الفتح","Al-Fath",29],
  [49,"الحجرات","Al-Hujurat",18],[50,"ق","Qaf",45],[51,"الذاريات","Adh-Dhariyat",60],
  [52,"الطور","At-Tur",49],[53,"النجم","An-Najm",62],[54,"القمر","Al-Qamar",55],
  [55,"الرحمن","Ar-Rahman",78],[56,"الواقعة","Al-Waqi'ah",96],[57,"الحديد","Al-Hadid",29],
  [58,"المجادلة","Al-Mujadila",22],[59,"الحشر","Al-Hashr",24],[60,"الممتحنة","Al-Mumtahanah",13],
  [61,"الصف","As-Saf",14],[62,"الجمعة","Al-Jumu'ah",11],[63,"المنافقون","Al-Munafiqun",11],
  [64,"التغابن","At-Taghabun",18],[65,"الطلاق","At-Talaq",12],[66,"التحريم","At-Tahrim",12],
  [67,"الملك","Al-Mulk",30],[68,"القلم","Al-Qalam",52],[69,"الحاقة","Al-Haqqah",52],
  [70,"المعارج","Al-Ma'arij",44],[71,"نوح","Nuh",28],[72,"الجن","Al-Jinn",28],
  [73,"المزمل","Al-Muzzammil",20],[74,"المدثر","Al-Muddaththir",56],[75,"القيامة","Al-Qiyamah",40],
  [76,"الإنسان","Al-Insan",31],[77,"المرسلات","Al-Mursalat",50],[78,"النبأ","An-Naba",40],
  [79,"النازعات","An-Nazi'at",46],[80,"عبس","'Abasa",42],[81,"التكوير","At-Takwir",29],
  [82,"الانفطار","Al-Infitar",19],[83,"المطففين","Al-Mutaffifin",36],[84,"الانشقاق","Al-Inshiqaq",25],
  [85,"البروج","Al-Buruj",22],[86,"الطارق","At-Tariq",17],[87,"الأعلى","Al-A'la",19],
  [88,"الغاشية","Al-Ghashiyah",26],[89,"الفجر","Al-Fajr",30],[90,"البلد","Al-Balad",20],
  [91,"الشمس","Ash-Shams",15],[92,"الليل","Al-Layl",21],[93,"الضحى","Ad-Duhaa",11],
  [94,"الشرح","Ash-Sharh",8],[95,"التين","At-Tin",8],[96,"العلق","Al-'Alaq",19],
  [97,"القدر","Al-Qadr",5],[98,"البينة","Al-Bayyinah",8],[99,"الزلزلة","Az-Zalzalah",8],
  [100,"العاديات","Al-'Adiyat",11],[101,"القارعة","Al-Qari'ah",11],[102,"التكاثر","At-Takathur",8],
  [103,"العصر","Al-'Asr",3],[104,"الهمزة","Al-Humazah",9],[105,"الفيل","Al-Fil",5],
  [106,"قريش","Quraysh",4],[107,"الماعون","Al-Ma'un",7],[108,"الكوثر","Al-Kawthar",3],
  [109,"الكافرون","Al-Kafirun",6],[110,"النصر","An-Nasr",3],[111,"المسد","Al-Masad",5],
  [112,"الإخلاص","Al-Ikhlas",4],[113,"الفلق","Al-Falaq",5],[114,"الناس","An-Nas",6]
];

export function getSurahMeta(num) {
  const row = SURAHS[num - 1];
  if (!row) return null;
  return { number: row[0], name_ar: row[1], name_en: row[2], ayahs: row[3] };
}

export function listAllSuwar() {
  return SURAHS.map(([number, name_ar, name_en, ayahs]) => ({ number, name_ar, name_en, ayahs }));
}

export function getPublishedReciters(catalog) {
  return (catalog?.reciters || []).filter((r) => r && r.published !== false);
}

export function getCatalogVersion(catalog) {
  return String(catalog?.version || catalog?.api_version || "");
}

export function getCatalogUpdated(catalog) {
  return String(catalog?.updated || catalog?.updated_at || "");
}

export function getCatalogPipeline(catalog) {
  if (catalog?.pipeline) return String(catalog.pipeline);
  const firstEngine = getPublishedReciters(catalog).find((r) => r.restoration_engine)?.restoration_engine;
  return firstEngine ? String(firstEngine) : "";
}

export function findReciter(catalog, idOrSlug) {
  const key = String(idOrSlug || "").trim().toLowerCase();
  if (!key) return null;
  const list = getPublishedReciters(catalog);
  const exact = list.find(
    (r) =>
      String(r.id || "").toLowerCase() === key ||
      (r.slug && String(r.slug).toLowerCase() === key)
  );
  if (exact) return exact;
  return list.find((r) => String(r.id || "").toLowerCase().startsWith(key + "-")) || null;
}

export function hasStreamForSurah(rec, num) {
  const streamBase = (rec?.stream_base_url || "").trim();
  if (!streamBase) return false;
  if (Array.isArray(rec?.stream_available_surahs)) {
    return rec.stream_available_surahs.includes(num);
  }
  return true;
}

export function hasRefinedForSurah(rec, num) {
  const refinedBase = (rec?.refined_base_url || "").trim();
  if (!refinedBase) return false;
  if (Array.isArray(rec?.refined_available_surahs)) {
    return rec.refined_available_surahs.includes(num);
  }
  return false;
}

export function resolveBestAudioTarget(rec, num) {
  const pad = String(num).padStart(3, "0");
  const streamBase = (rec?.stream_base_url || "").trim().replace(/\/$/, "");
  const refinedBase = (rec?.refined_base_url || "").trim().replace(/\/$/, "");
  const masterBase = (rec?.master_base_url || rec?.base_url || "").trim().replace(/\/$/, "");
  const masterFmt = (rec?.master_format || "flac").replace(/^\./, "").toLowerCase();

  if (hasStreamForSurah(rec, num) && streamBase) {
    const fmt = (rec.stream_format || "m4a").replace(/^\./, "").toLowerCase();
    return { url: `${streamBase}/${pad}.${fmt}`, format: fmt, tier: fmt };
  }
  if (hasRefinedForSurah(rec, num) && refinedBase) {
    return { url: `${refinedBase}/${pad}.${masterFmt}`, format: masterFmt, tier: `${masterFmt}_refined` };
  }
  return { url: `${masterBase}/${pad}.${masterFmt}`, format: masterFmt, tier: masterFmt };
}

export function normalizeDisplayNameEn(name) {
  const s = String(name || "").trim();
  if (!s || s !== s.toLowerCase()) return s;
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function formatReciterSummary(rec, origin = API_ORIGIN, lang = "en") {
  const nameEn = normalizeDisplayNameEn(rec.name_en);
  const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length
    ? rec.available_surahs
    : Array.from({ length: 114 }, (_, i) => i + 1);
  const slug = rec.slug || rec.id;
  const rewayahEn = rec.rewayah || rec.rewaya_en || "";
  const rewayahAr = rec.rewayah_ar || rec.rewaya_ar || "";
  const styleVal = rec.style || rec.style_en || "";
  const streamBase = (rec.stream_base_url || "").replace(/\/$/, "");
  const refinedBase = (rec.refined_base_url || "").replace(/\/$/, "");
  const masterBase = (rec.master_base_url || rec.base_url || "").replace(/\/$/, "");
  const hfTree = (rec.hf_tree_url || "").replace(/\/$/, "");
  const streamFmt = (rec.stream_format || "m4a").replace(/^\./, "").toLowerCase();
  const masterFmt = (rec.master_format || "flac").replace(/^\./, "").toLowerCase();
  const m4aTreeUrl = streamBase && hfTree ? `${hfTree}/${streamFmt}` : hfTree;
  const timingBase = normalizeTimingBaseUrl(rec.timing_base_url);

  return {
    id: rec.id,
    slug,
    name: lang === "ar" ? rec.name_ar : nameEn,
    name_en: nameEn,
    name_ar: rec.name_ar,
    country: lang === "ar" ? (rec.country_ar || rec.country_en || "") : (rec.country_en || rec.country_ar || ""),
    country_en: rec.country_en || "",
    country_ar: rec.country_ar || "",
    rewayah: lang === "ar" ? rewayahAr : rewayahEn,
    rewayah_ar: rewayahAr,
    style: styleVal,
    theme: rec.theme || rec.tone || "emerald",
    recommended: !!rec.recommended,
    is_default: !!rec.is_default,
    server: `${origin}/audio/${slug}/`,
    stream_base_url: streamBase,
    refined_base_url: refinedBase || null,
    refined_available_surahs: Array.isArray(rec.refined_available_surahs) ? rec.refined_available_surahs : [],
    master_base_url: masterBase,
    master_format: masterFmt,
    hf_tree_url: m4aTreeUrl,
    download_all_zip_url: rec.download_all_zip_url || null,
    timing_base_url: timingBase || null,
    has_timing: Boolean(timingBase),
    timing_provider: !timingBase
      ? null
      : (timingBase.includes("mp3quran.net")
          ? "mp3quran_v4"
          : (timingBase.includes("quran.com") ? "quran_com_v4" : "custom")),
    surah_total: avail.length,
    surah_list: avail.join(","),
    available_surahs: avail,
    stream_available_surahs: Array.isArray(rec.stream_available_surahs)
      ? rec.stream_available_surahs
      : (streamBase ? avail : []),
    stream_format: streamFmt,
    sample_rate_hz: rec.sample_rate_hz || 48000,
    channels: rec.channels || 1,
    original_source_name: rec.original_source_name || null,
    original_source_page: rec.original_source_page || null,
    original_base_url: rec.original_base_url || null,
    original_format: rec.original_format || "mp3",
    original_pad: rec.original_pad ?? 3,
  };
}

export function buildSurahPayload(rec, num, origin = API_ORIGIN) {
  const pad = String(num).padStart(3, "0");
  const slug = rec.slug || rec.id;
  const streamBase = (rec.stream_base_url || "").replace(/\/$/, "");
  const hasStream = hasStreamForSurah(rec, num);
  const streamFmt = (rec.stream_format || "m4a").replace(/^\./, "").toLowerCase();
  const masterFmt = (rec.master_format || "flac").replace(/^\./, "").toLowerCase();
  const audioEndpoint = `${origin}/audio/${slug}/${pad}`;
  const streamUrl = hasStream && streamBase ? `${streamBase}/${pad}.${streamFmt}` : audioEndpoint;
  const meta = getSurahMeta(num);
  const timingBase = normalizeTimingBaseUrl(rec.timing_base_url);
  return {
    reciter_id: rec.id,
    reciter_slug: slug,
    reciter_name_en: normalizeDisplayNameEn(rec.name_en),
    reciter_name_ar: rec.name_ar,
    surah_number: num,
    surah: meta,
    audio_url: audioEndpoint,
    master_audio_url: `${audioEndpoint}.${masterFmt}`,
    download_url: `${audioEndpoint}?download=1`,
    stream_url: streamUrl,
    has_timing: Boolean(timingBase),
    timing_url: timingBase ? `${origin}/api/v1/timing/${slug}/${num}` : null,
    stream_format: streamFmt,
    master_format: masterFmt,
    sample_rate_hz: rec.sample_rate_hz || 48000,
    channels: rec.channels || 1,
  };
}

const CATALOG_MEM_TTL_MS = 300_000;
const CATALOG_FETCH_TIMEOUT_MS = 5000;
let _memCatalog = null;
let _inFlightCatalog = null;

export async function loadLiveCatalog(context) {
  const now = Date.now();
  if (_memCatalog && now < _memCatalog.expiresAt) {
    return { catalog: _memCatalog.catalog, source: `${_memCatalog.source}-mem` };
  }
  if (_inFlightCatalog) {
    return _inFlightCatalog;
  }

  _inFlightCatalog = (async () => {
    try {
      const res = await fetchWithTimeout(
        HF_CATALOG_URL,
        { cf: { cacheTtl: 300, cacheEverything: true } },
        CATALOG_FETCH_TIMEOUT_MS
      );
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.reciters) && data.reciters.length > 0) {
          _memCatalog = { catalog: data, source: "huggingface-live", expiresAt: Date.now() + CATALOG_MEM_TTL_MS };
          return { catalog: data, source: "huggingface-live" };
        }
      } else {
        console.warn("[listen2quran] HF catalog fetch non-OK", { status: res.status });
      }
    } catch (err) {
      console.warn("[listen2quran] HF catalog fetch failed", { error: err?.message || String(err) });
    }

    if (_memCatalog) {
      return { catalog: _memCatalog.catalog, source: `${_memCatalog.source}-stale` };
    }

    try {
      const reqUrl = new URL(context.request.url);
      const fallbackRes = await context.env.ASSETS.fetch(new Request(`${reqUrl.origin}/api/v1/reciters.json`));
      if (fallbackRes.ok) {
        const data = await fallbackRes.json();
        _memCatalog = { catalog: data, source: "bundled-fallback", expiresAt: Date.now() + 60_000 };
        return { catalog: data, source: "bundled-fallback" };
      }
    } catch (err) {
      console.error("[listen2quran] Bundled fallback catalog failed", { error: err?.message || String(err) });
    }

    return { catalog: { version: "", updated: "", reciters: [] }, source: "empty" };
  })();

  try {
    return await _inFlightCatalog;
  } finally {
    _inFlightCatalog = null;
  }
}

export async function withEdgeCache(context, sMaxAge, producer, allowedParams = [], { varyLang = false } = {}) {
  const req = context.request;
  const isHead = req.method === "HEAD";
  const ifNoneMatch = req.headers.get("if-none-match");
  const reqId = getRequestId(req);

  const finalize = (res, cacheStatus) => {
    const headers = new Headers(res.headers);
    if (cacheStatus) headers.set("X-Edge-Cache", cacheStatus);
    if (!headers.has("X-Request-Id")) headers.set("X-Request-Id", reqId);
    if (varyLang && !headers.has("Vary")) headers.set("Vary", "Accept-Language");

    const etag = headers.get("ETag");
    if (res.status === 200 && etag && etagMatches(ifNoneMatch, etag)) {
      return new Response(null, { status: 304, headers });
    }
    if (isHead) {
      return new Response(null, { status: res.status, headers });
    }
    return new Response(res.body, { status: res.status, headers });
  };

  if ((req.method !== "GET" && !isHead) || typeof caches === "undefined" || !caches.default) {
    const fresh = await producer();
    return finalize(fresh, "BYPASS");
  }

  const url = new URL(req.url);
  const cleanUrl = new URL(url.origin + url.pathname);
  for (const key of allowedParams) {
    const val = url.searchParams.get(key);
    if (val !== null && val !== "") cleanUrl.searchParams.set(key, val);
  }
  if (varyLang && !cleanUrl.searchParams.has("lang")) {
    cleanUrl.searchParams.set("_lang", resolveLang(req));
  }
  const cache = caches.default;
  const cacheKey = new Request(cleanUrl.toString(), { method: "GET" });

  try {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return finalize(cached, "HIT");
    }
  } catch (err) {
    console.warn("[listen2quran] Edge cache match failed", { path: url.pathname, error: err?.message });
  }

  const fresh = await producer();
  if (fresh && fresh.status === 200) {
    const headers = new Headers(fresh.headers);
    if (!headers.has("Cache-Control")) {
      headers.set("Cache-Control", `public, max-age=300, s-maxage=${sMaxAge}, stale-while-revalidate=3600, stale-if-error=86400`);
    }
    headers.set("X-Edge-Cache", "MISS");
    const wrapped = new Response(fresh.body, { status: fresh.status, headers });
    try {
      const toStore = wrapped.clone();
      if (typeof context.waitUntil === "function") {
        context.waitUntil(cache.put(cacheKey, toStore));
      } else {
        await cache.put(cacheKey, toStore);
      }
    } catch (err) {
      console.warn("[listen2quran] Edge cache put failed", { path: url.pathname, error: err?.message });
    }
    return finalize(wrapped, "MISS");
  }
  return finalize(fresh, "BYPASS");
}
