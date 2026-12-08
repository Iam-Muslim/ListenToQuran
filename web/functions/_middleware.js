import { findReciter, getSurahMeta, loadLiveCatalog } from "./api/v1/_catalog.js";

const SITE_ORIGIN = "https://listen2quran.app";
const SKIP_PREFIXES = ["/api/v1/", "/audio/", "/css/", "/js/", "/assets/"];

function shouldSkipPath(pathname) {
  if (!pathname || pathname === "/") return true;
  const lower = pathname.toLowerCase();
  if (SKIP_PREFIXES.some((p) => lower.startsWith(p))) return true;
  // Skip any static file with an extension (e.g. .js, .css, .png, .xml, .txt, .html, .webmanifest)
  const lastSeg = lower.slice(lower.lastIndexOf("/") + 1);
  if (lastSeg.includes(".")) return true;
  return false;
}

function buildPageMeta(pathname, catalog) {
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
      const url = `${SITE_ORIGIN}/compare/${encodeURIComponent(slug)}/${surah.number}`;
      return {
        title: `Before & After: ${rec.name_en} — Surah ${surah.name_en} (${surah.number}) · Listen2Quran`,
        ogTitle: `Before & After: ${rec.name_en} — Surah ${surah.name_en} (${surah.name_ar})`,
        description: `Compare the original recording vs. 48 kHz SAWT V6.2 Pro denoised recitation of Surah ${surah.name_en} by ${rec.name_en} (${rec.name_ar}) at the exact same second.`,
        url,
        noindex: false,
      };
    }
    return {
      title: "Before & After Audio Comparison · Listen2Quran",
      ogTitle: "Before & After — Hear the 48 kHz Restoration Difference · Listen2Quran",
      description: "Switch between original Quran recordings and 48 kHz SAWT V6.2 Pro noise-free restored audio at the exact same second.",
      url: `${SITE_ORIGIN}/compare`,
      noindex: false,
    };
  }

  if (first === "api") {
    const ep = segments[1] ? segments[1].toLowerCase() : "";
    const url = ep ? `${SITE_ORIGIN}/api/${encodeURIComponent(ep)}` : `${SITE_ORIGIN}/api`;
    return {
      title: "Developer API — Free Keyless Quran Audio & Timing Sync · Listen2Quran",
      ogTitle: "Listen2Quran Developer API — Free 48 kHz Audio & Timing Sync",
      description: "Free, keyless REST API for 48 kHz noise-free Quran recitations (FLAC/M4A with HTTP 206 seeking) and letter/word timing sync.",
      url,
      noindex: false,
    };
  }

  const rec = findReciter(catalog, segments[0]);
  if (rec) {
    const slug = rec.slug || rec.id;
    const avail = Array.isArray(rec.available_surahs) && rec.available_surahs.length
      ? rec.available_surahs
      : Array.from({ length: 114 }, (_, i) => i + 1);
    const surahNum = segments[1] !== undefined ? Number(segments[1]) : NaN;
    const validSurah = (Number.isInteger(surahNum) && avail.includes(surahNum)) ? getSurahMeta(surahNum) : null;

    if (validSurah) {
      const url = `${SITE_ORIGIN}/${encodeURIComponent(slug)}/${validSurah.number}`;
      return {
        title: `Surah ${validSurah.name_en} (${validSurah.number}) — ${rec.name_en} · Listen2Quran`,
        ogTitle: `Surah ${validSurah.name_en} (${validSurah.name_ar}) — ${rec.name_en}`,
        description: `Listen to pure 48 kHz noise-free recitation of Surah ${validSurah.name_en} (${validSurah.name_ar}) by ${rec.name_en} (${rec.name_ar}) — zero hiss, zero hum.`,
        url,
        noindex: false,
      };
    }

    const url = `${SITE_ORIGIN}/${encodeURIComponent(slug)}`;
    return {
      title: `${rec.name_en} (${rec.name_ar}) — ${avail.length} Restored Surahs · Listen2Quran`,
      ogTitle: `${rec.name_en} (${rec.name_ar}) · Listen2Quran`,
      description: `Listen to ${avail.length} pure 48 kHz noise-free Quran recitations by ${rec.name_en} (${rec.name_ar}) — instant streaming and download.`,
      url,
      noindex: false,
    };
  }

  return {
    title: null,
    ogTitle: null,
    description: null,
    url: `${SITE_ORIGIN}/`,
    noindex: true,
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

  const meta = buildPageMeta(url.pathname, catalog);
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
  if (meta.noindex) {
    rewriter = rewriter.on("head", {
      element(el) { el.append('<meta name="robots" content="noindex, follow" />', { html: true }); },
    });
  }

  return rewriter.transform(response);
}
