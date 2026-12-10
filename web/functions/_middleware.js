import { API_ORIGIN, findReciter, getCatalogPipeline, getSurahMeta, loadLiveCatalog, normalizeDisplayNameEn, resolveBestAudioTarget } from "./api/v1/_catalog.js";

const SITE_ORIGIN = "https://listen2quran.app";
const SKIP_PREFIXES = ["/api/v1/", "/audio/", "/css/", "/js/", "/assets/"];

function shouldSkipPath(pathname) {
  if (!pathname || pathname === "/") return true;
  const lower = pathname.toLowerCase();
  if (SKIP_PREFIXES.some((p) => lower.startsWith(p))) return true;
  const lastSeg = lower.slice(lower.lastIndexOf("/") + 1);
  if (lastSeg.includes(".")) return true;
  return false;
}

function prefersArabic(request) {
  const header = (request.headers.get("accept-language") || "").toLowerCase();
  if (!header) return false;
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
  return arQ > 0 && arQ >= enQ;
}

function escapeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function buildPageMeta(pathname, catalog, isAr) {
  const pipeline = getCatalogPipeline(catalog);
  const clean = pathname.replace(/\/+$/, "") || "/";
  const segments = clean.slice(1).split("/").map((s) => {
    try { return decodeURIComponent(s); } catch (_) { return s; }
  });
  const first = (segments[0] || "").toLowerCase();

  if (first === "compare") {
    const rec = segments[1] ? findReciter(catalog, segments[1]) : null;
    const surahNum = segments[2] !== undefined ? Number(segments[2]) : NaN;
    const surah = (Number.isInteger(surahNum) && surahNum >= 1 && surahNum <= 114) ? getSurahMeta(surahNum) : null;
    if (rec && surah) {
      const slug = rec.slug || rec.id;
      const nameEn = normalizeDisplayNameEn(rec.name_en);
      const url = `${SITE_ORIGIN}/compare/${encodeURIComponent(slug)}/${surah.number}`;
      return isAr
        ? {
            title: `قبل وبعد: ${rec.name_ar} — سورة ${surah.name_ar} (${surah.number}) · استمع للقرآن العظيم`,
            ogTitle: `قبل وبعد: ${rec.name_ar} — سورة ${surah.name_ar}`,
            description: `استمع للفرق بين التسجيل الأصلي والصوت المنقى بدقة 48 kHz بتقنية ${pipeline} لسورة ${surah.name_ar} بصوت ${rec.name_ar} في نفس الثانية.`,
            url,
            noindex: false,
            jsonLd: null,
          }
        : {
            title: `Before & After: ${nameEn} — Surah ${surah.name_en} (${surah.number}) · Listen2Quran`,
            ogTitle: `Before & After: ${nameEn} — Surah ${surah.name_en} (${surah.name_ar})`,
            description: `Compare the original recording vs. 48 kHz ${pipeline} denoised recitation of Surah ${surah.name_en} by ${nameEn} (${rec.name_ar}) at the exact same second.`,
            url,
            noindex: false,
            jsonLd: null,
          };
    }
    return isAr
      ? {
          title: "مقارنة الصوت قبل وبعد التنقية · استمع للقرآن العظيم",
          ogTitle: "قبل وبعد — اسمع فرق التنقية 48 kHz · استمع للقرآن العظيم",
          description: "بدّل بين التسجيل الأصلي والصوت المنقى بدقة 48 kHz بدون ضوضاء في نفس الثانية.",
          url: `${SITE_ORIGIN}/compare`,
          noindex: false,
          jsonLd: null,
        }
      : {
          title: "Before & After Audio Comparison · Listen2Quran",
          ogTitle: "Before & After — Hear the 48 kHz Restoration Difference · Listen2Quran",
          description: `Switch between original Quran recordings and 48 kHz ${pipeline} noise-free restored audio at the exact same second.`,
          url: `${SITE_ORIGIN}/compare`,
          noindex: false,
          jsonLd: null,
        };
  }

  if (first === "api") {
    const ep = segments[1] ? segments[1].toLowerCase() : "";
    const url = ep ? `${SITE_ORIGIN}/api/${encodeURIComponent(ep)}` : `${SITE_ORIGIN}/api`;
    return isAr
      ? {
          title: "واجهة المطورين API — صوت قرآن 48 kHz وتوقيت الحروف والكلمات مجاناً · استمع للقرآن العظيم",
          ogTitle: "واجهة المطورين Listen2Quran API — صوت 48 kHz ومزامنة التوقيت",
          description: "واجهة برمجية مجانية بدون مفتاح لتلاوات القرآن المنقاة 48 kHz ومزامنة توقيت الحروف والكلمات.",
          url,
          noindex: false,
          jsonLd: null,
        }
      : {
          title: "Developer API — Free Keyless Quran Audio & Timing Sync · Listen2Quran",
          ogTitle: "Listen2Quran Developer API — Free 48 kHz Audio & Timing Sync",
          description: "Free, keyless REST API for 48 kHz noise-free Quran recitations (FLAC/M4A with HTTP 206 seeking) and letter/word timing sync.",
          url,
          noindex: false,
          jsonLd: null,
        };
  }

  const rec = findReciter(catalog, segments[0]);
  if (rec) {
    const slug = rec.slug || rec.id;
    const nameEn = normalizeDisplayNameEn(rec.name_en);
    const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length
      ? rec.available_surahs
      : Array.from({ length: 114 }, (_, i) => i + 1);
    const surahNum = segments[1] !== undefined ? Number(segments[1]) : NaN;
    const validSurah = (Number.isInteger(surahNum) && avail.includes(surahNum)) ? getSurahMeta(surahNum) : null;

    if (validSurah) {
      const pad = String(validSurah.number).padStart(3, "0");
      const url = `${SITE_ORIGIN}/${encodeURIComponent(slug)}/${validSurah.number}`;
      const audioContentUrl = `${API_ORIGIN}/audio/${encodeURIComponent(slug)}/${pad}`;
      const bestTarget = resolveBestAudioTarget(rec, validSurah.number);
      const fmtMap = { m4a: "audio/mp4", flac: "audio/flac", mp3: "audio/mpeg", opus: "audio/ogg" };
      const encodingFormat = fmtMap[String(bestTarget?.format || "m4a").toLowerCase()] || "audio/mp4";
      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "AudioObject",
        name: `Surah ${validSurah.name_en} (${validSurah.number}) — ${nameEn}`,
        alternateName: `سورة ${validSurah.name_ar} — ${rec.name_ar}`,
        description: `Pure 48 kHz noise-free restored Quran recitation of Surah ${validSurah.name_en} (${validSurah.ayahs} ayahs) by ${nameEn}.`,
        url,
        contentUrl: audioContentUrl,
        encodingFormat,
        inLanguage: "ar",
        isAccessibleForFree: true,
        byArtist: {
          "@type": "Person",
          name: nameEn,
          alternateName: rec.name_ar,
        },
        publisher: {
          "@type": "Organization",
          name: "Listen2Quran",
          url: SITE_ORIGIN,
        },
      };
      return isAr
        ? {
            title: `سورة ${validSurah.name_ar} (${validSurah.number}) — ${rec.name_ar} · استمع للقرآن العظيم`,
            ogTitle: `سورة ${validSurah.name_ar} — ${rec.name_ar}`,
            description: `استمع لتلاوة سورة ${validSurah.name_ar} (${validSurah.ayahs} آية) بصوت ${rec.name_ar} بدقة 48 kHz نقية بدون ضوضاء أو مؤثرات.`,
            url,
            noindex: false,
            jsonLd,
          }
        : {
            title: `Surah ${validSurah.name_en} (${validSurah.number}) — ${nameEn} · Listen2Quran`,
            ogTitle: `Surah ${validSurah.name_en} (${validSurah.name_ar}) — ${nameEn}`,
            description: `Listen to pure 48 kHz noise-free recitation of Surah ${validSurah.name_en} (${validSurah.name_ar}) by ${nameEn} (${rec.name_ar}) — zero hiss, zero hum.`,
            url,
            noindex: false,
            jsonLd,
          };
    }

    const url = `${SITE_ORIGIN}/${encodeURIComponent(slug)}`;
    return isAr
      ? {
          title: `${rec.name_ar} — ${avail.length} سورة منقاة 48 kHz · استمع للقرآن العظيم`,
          ogTitle: `${rec.name_ar} · استمع للقرآن العظيم`,
          description: `استمع وحمّل ${avail.length} سورة من القرآن الكريم بصوت ${rec.name_ar} بدقة 48 kHz نقية بدون ضوضاء.`,
          url,
          noindex: false,
          jsonLd: null,
        }
      : {
          title: `${nameEn} (${rec.name_ar}) — ${avail.length} Restored Surahs · Listen2Quran`,
          ogTitle: `${nameEn} (${rec.name_ar}) · Listen2Quran`,
          description: `Listen to ${avail.length} pure 48 kHz noise-free Quran recitations by ${nameEn} (${rec.name_ar}) — instant streaming and download.`,
          url,
          noindex: false,
          jsonLd: null,
        };
  }

  return {
    title: null,
    ogTitle: null,
    description: null,
    url: `${SITE_ORIGIN}/`,
    noindex: true,
    jsonLd: null,
  };
}

export async function onRequest(context) {
  const { request } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return context.next();
  }

  const url = new URL(request.url);
  if (shouldSkipPath(url.pathname)) {
    return context.next();
  }

  const response = await context.next();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (!response.ok || !contentType.includes("text/html") || typeof HTMLRewriter === "undefined") {
    return response;
  }

  let catalog = null;
  try {
    const loaded = await loadLiveCatalog(context);
    catalog = loaded?.catalog || null;
  } catch (_) {}
  if (!catalog) return response;

  const isAr = prefersArabic(request);
  const meta = buildPageMeta(url.pathname, catalog, isAr);
  let rewriter = new HTMLRewriter();

  if (meta.title) {
    rewriter = rewriter.on("title", {
      element(el) { el.setInnerContent(meta.title); },
    });
  }
  if (meta.description) {
    rewriter = rewriter.on('meta[name="description"]', {
      element(el) { el.setAttribute("content", meta.description); },
    });
    rewriter = rewriter.on('meta[property="og:description"]', {
      element(el) { el.setAttribute("content", meta.description); },
    });
  }
  if (meta.ogTitle) {
    rewriter = rewriter.on('meta[property="og:title"]', {
      element(el) { el.setAttribute("content", meta.ogTitle); },
    });
  }
  if (meta.url) {
    rewriter = rewriter.on('meta[property="og:url"]', {
      element(el) { el.setAttribute("content", meta.url); },
    });
    rewriter = rewriter.on('link[rel="canonical"]', {
      element(el) { el.setAttribute("href", meta.url); },
    });
  }
  if (meta.noindex || meta.jsonLd) {
    rewriter = rewriter.on("head", {
      element(el) {
        if (meta.noindex) {
          el.append('<meta name="robots" content="noindex, follow" />', { html: true });
        }
        if (meta.jsonLd) {
          el.append(`<script type="application/ld+json">${escapeJsonLd(meta.jsonLd)}</script>`, { html: true });
        }
      },
    });
  }

  const transformed = rewriter.transform(response);
  const outHeaders = new Headers(transformed.headers);
  outHeaders.append("Vary", "Accept-Language");
  outHeaders.set("Cache-Control", "no-cache, must-revalidate");
  return new Response(transformed.body, {
    status: transformed.status,
    statusText: transformed.statusText,
    headers: outHeaders,
  });
}
