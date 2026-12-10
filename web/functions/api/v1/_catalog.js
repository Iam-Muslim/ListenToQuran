const HF_CATALOG_URL = "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/catalog.json";
export const API_ORIGIN = "https://listen2quraan.pages.dev";
export const SOURCE_DATASET = "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text";

export function resolveApiOrigin(context) {
  try {
    if (context?.request?.url) {
      const origin = new URL(context.request.url).origin;
      if (origin && origin.startsWith("https://")) return origin;
    }
  } catch (_) {}
  return API_ORIGIN;
}

export const API_CORS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Range",
  "Cache-Control": "public, max-age=300, stale-while-revalidate=3600, stale-if-error=86400",
};

export function corsPreflight() {
  return new Response(null, { status: 204, headers: API_CORS });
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

export function findReciter(catalog, idOrSlug) {
  const key = String(idOrSlug || "").trim().toLowerCase();
  if (!key) return null;
  return (catalog.reciters || []).find(
    (r) =>
      r.id.toLowerCase() === key ||
      (r.slug && r.slug.toLowerCase() === key) ||
      r.id.toLowerCase().startsWith(key + "-")
  ) || null;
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

/**
 * Unified 3-tier audio resolution for BOTH streaming and downloading:
 *   1. Fast-start M4A (`m4a/001.m4a`) whenever available
 *   2. Refined FLAC (`flac_refined/001.flac`) if M4A is missing
 *   3. Raw FLAC (`001.flac`) if both M4A and refined FLAC are missing
 */
export function resolveBestAudioTarget(rec, num) {
  const pad = String(num).padStart(3, "0");
  const streamBase = (rec?.stream_base_url || "").trim().replace(/\/$/, "");
  const refinedBase = (rec?.refined_base_url || "").trim().replace(/\/$/, "");
  const masterBase = (rec?.master_base_url || rec?.base_url || "").trim().replace(/\/$/, "");

  if (hasStreamForSurah(rec, num) && streamBase) {
    const fmt = (rec.stream_format || "m4a").replace(/^\./, "");
    return { url: `${streamBase}/${pad}.${fmt}`, format: fmt, tier: "m4a" };
  }
  if (hasRefinedForSurah(rec, num) && refinedBase) {
    return { url: `${refinedBase}/${pad}.flac`, format: "flac", tier: "flac_refined" };
  }
  const masterFmt = (rec?.master_format || "flac").replace(/^\./, "");
  return { url: `${masterBase}/${pad}.${masterFmt}`, format: masterFmt, tier: "flac" };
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
  const rewayahEn = rec.rewayah || rec.rewaya_en || "Hafs";
  const rewayahAr = rec.rewayah_ar || rec.rewaya_ar || "حفص عن عاصم";
  const styleVal = rec.style || rec.style_en || "Murattal";
  const streamBase = (rec.stream_base_url || "").replace(/\/$/, "");
  const refinedBase = (rec.refined_base_url || "").replace(/\/$/, "");
  const masterBase = (rec.master_base_url || rec.base_url || "").replace(/\/$/, "");
  const hfTree = (rec.hf_tree_url || "").replace(/\/$/, "");
  const m4aTreeUrl = streamBase && hfTree ? `${hfTree}/m4a` : hfTree;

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
    master_format: (rec.master_format || "flac").replace(/^\./, ""),
    hf_tree_url: m4aTreeUrl,
    download_all_zip_url: rec.download_all_zip_url || null,
    timing_base_url: rec.timing_base_url || null,
    has_timing: Boolean(rec.timing_base_url),
    timing_provider: !rec.timing_base_url
      ? null
      : (rec.timing_base_url.includes("mp3quran.net")
          ? "mp3quran_v4"
          : (rec.timing_base_url.includes("quran.com") ? "quran_com_v4" : "custom")),
    surah_total: avail.length,
    surah_list: avail.join(","),
    available_surahs: avail,
    stream_available_surahs: Array.isArray(rec.stream_available_surahs)
      ? rec.stream_available_surahs
      : (streamBase ? avail : []),
    stream_format: streamBase ? (rec.stream_format || "m4a") : "m4a",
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
  const streamFmt = (rec.stream_format || "m4a").replace(/^\./, "");
  const audioEndpoint = `${origin}/audio/${slug}/${pad}`;
  const streamUrl = hasStream && streamBase ? `${streamBase}/${pad}.${streamFmt}` : audioEndpoint;
  const meta = getSurahMeta(num);
  return {
    reciter_id: rec.id,
    reciter_slug: slug,
    reciter_name_en: normalizeDisplayNameEn(rec.name_en),
    reciter_name_ar: rec.name_ar,
    surah_number: num,
    surah: meta,
    audio_url: audioEndpoint,
    download_url: `${audioEndpoint}?download=1`,
    stream_url: streamUrl,
    has_timing: Boolean(rec.timing_base_url),
    timing_url: rec.timing_base_url ? `${origin}/api/v1/timing/${slug}/${num}` : null,
    stream_format: streamFmt,
    sample_rate_hz: rec.sample_rate_hz || 48000,
    channels: rec.channels || 1,
  };
}

const CATALOG_MEM_TTL_MS = 300_000;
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
      const res = await fetch(HF_CATALOG_URL, { cf: { cacheTtl: 300, cacheEverything: true } });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.reciters) && data.reciters.length > 0) {
          _memCatalog = { catalog: data, source: "huggingface-live", expiresAt: Date.now() + CATALOG_MEM_TTL_MS };
          return { catalog: data, source: "huggingface-live" };
        }
      }
    } catch (_) {}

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
    } catch (_) {}

    return { catalog: { version: "", updated: "", reciters: [] }, source: "empty" };
  })();

  try {
    return await _inFlightCatalog;
  } finally {
    _inFlightCatalog = null;
  }
}

export async function withEdgeCache(context, sMaxAge, producer, allowedParams = []) {
  const req = context.request;
  if (req.method !== "GET" || typeof caches === "undefined" || !caches.default) {
    return producer();
  }
  const url = new URL(req.url);
  const cleanUrl = new URL(url.origin + url.pathname);
  for (const key of allowedParams) {
    const val = url.searchParams.get(key);
    if (val !== null && val !== "") cleanUrl.searchParams.set(key, val);
  }
  const cache = caches.default;
  const cacheKey = new Request(cleanUrl.toString(), { method: "GET" });
  try {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hit = new Response(cached.body, cached);
      hit.headers.set("X-Edge-Cache", "HIT");
      return hit;
    }
  } catch (_) {}

  const fresh = await producer();
  if (fresh && fresh.status === 200) {
    const headers = new Headers(fresh.headers);
    if (!headers.has("Cache-Control")) {
      headers.set("Cache-Control", `public, max-age=300, s-maxage=${sMaxAge}, stale-while-revalidate=3600, stale-if-error=86400`);
    }
    headers.set("X-Edge-Cache", "MISS");
    const wrapped = new Response(fresh.body, { status: fresh.status, headers });
    try {
      if (typeof context.waitUntil === "function") {
        context.waitUntil(cache.put(cacheKey, wrapped.clone()));
      } else {
        await cache.put(cacheKey, wrapped.clone());
      }
    } catch (_) {}
    return wrapped;
  }
  return fresh;
}
