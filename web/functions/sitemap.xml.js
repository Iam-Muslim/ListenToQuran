import { getCatalogUpdated, getPublishedReciters, loadLiveCatalog, withEdgeCache } from "./api/v1/_catalog.js";

const SITE_ORIGIN = "https://listen2quran.app";

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function urlEntry(loc, lastmod, priority) {
  return `  <url><loc>${escapeXml(loc)}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ""}<priority>${priority}</priority></url>`;
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 3600, async () => {
    const { catalog } = await loadLiveCatalog(context);
    const updatedRaw = getCatalogUpdated(catalog);
    const lastmod = /^\d{4}-\d{2}-\d{2}/.test(updatedRaw) ? updatedRaw.slice(0, 10) : "";

    const entries = [
      urlEntry(`${SITE_ORIGIN}/`, lastmod, "1.0"),
      urlEntry(`${SITE_ORIGIN}/compare`, lastmod, "0.9"),
      urlEntry(`${SITE_ORIGIN}/api`, lastmod, "0.9"),
    ];

    for (const rec of getPublishedReciters(catalog)) {
      const slug = rec.slug || rec.id;
      if (!slug) continue;
      entries.push(urlEntry(`${SITE_ORIGIN}/${encodeURIComponent(slug)}`, lastmod, "0.8"));
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
