import {
  SOURCE_DATASET,
  corsPreflight,
  getCatalogPipeline,
  getCatalogUpdated,
  getCatalogVersion,
  getPublishedReciters,
  jsonResponse,
  loadLiveCatalog,
  makeWeakEtag,
  resolveApiOrigin,
  withEdgeCache,
} from "./api/v1/_catalog.js";

export function onRequestOptions() {
  return corsPreflight();
}

export async function onRequestHead(context) {
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  return withEdgeCache(context, 3600, async () => {
    const origin = resolveApiOrigin(context);
    const { catalog, source } = await loadLiveCatalog(context);
    const reciters = getPublishedReciters(catalog);
    const version = getCatalogVersion(catalog) || "1.0";
    const updated = getCatalogUpdated(catalog);
    const pipeline = getCatalogPipeline(catalog);
    const totalSurahs = reciters.reduce(
      (sum, r) => sum + (Array.isArray(r.available_surahs) && r.available_surahs.length ? r.available_surahs.length : 114),
      0
    );
    const defaultRec = reciters.find((r) => r.is_default) || reciters[0] || null;
    const exampleSlug = defaultRec?.slug || defaultRec?.id || "yasser-al-dosari";
    const exampleSurah = Number.isInteger(catalog?.default_surah) ? catalog.default_surah : 1;

    const spec = {
      openapi: "3.1.0",
      info: {
        title: "Listen2Quran Audio & Timing API",
        version,
        description: [
          `Free, keyless, CORS-enabled REST API serving ${reciters.length} reciters and ${totalSurahs} surahs`,
          pipeline ? `restored with ${pipeline}.` : ".",
          updated ? `Catalog updated: ${updated}.` : "",
          `Source dataset: ${SOURCE_DATASET}`,
        ]
          .filter(Boolean)
          .join(" "),
      },
      servers: [{ url: origin, description: "Production Edge API" }],
      paths: {
        "/api/v1": {
          get: {
            summary: "Self-describing API index and endpoint directory",
            responses: {
              "200": { description: "API index payload" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/catalog": {
          get: {
            summary: "Bootstrap catalog (reciters, url_templates, and all 114 suwar)",
            parameters: [
              {
                name: "lang",
                in: "query",
                schema: { type: "string", enum: ["en", "ar"] },
                description: "Falls back to Accept-Language header, then en",
              },
            ],
            responses: {
              "200": { description: "Full catalog payload with ETag support" },
              "304": { description: "Not Modified (If-None-Match matched)" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/reciters": {
          get: {
            summary: "List and filter published reciters",
            parameters: [
              { name: "lang", in: "query", schema: { type: "string", enum: ["en", "ar"] } },
              { name: "recommended", in: "query", schema: { type: "boolean" } },
              { name: "rewayah", in: "query", schema: { type: "string" } },
              { name: "has", in: "query", schema: { type: "string", enum: ["timing", "original"] } },
              { name: "country", in: "query", schema: { type: "string" } },
              { name: "surah", in: "query", schema: { type: "integer", minimum: 1, maximum: 114 } },
              { name: "q", in: "query", schema: { type: "string" }, description: "Diacritic-tolerant Arabic/English search" },
            ],
            responses: {
              "200": { description: "Reciter list" },
              "304": { description: "Not Modified" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/reciters/{id}": {
          get: {
            summary: "Single reciter profile and audio_files manifest",
            parameters: [
              { name: "id", in: "path", required: true, schema: { type: "string", example: exampleSlug } },
              { name: "lang", in: "query", schema: { type: "string", enum: ["en", "ar"] } },
            ],
            responses: {
              "200": { description: "Reciter details and audio manifest" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
              "404": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/suwar": {
          get: {
            summary: "All 114 surahs with Arabic/English names and ayah counts",
            responses: {
              "200": { description: "List of 114 suwar" },
              "304": { description: "Not Modified" },
            },
          },
        },
        "/api/v1/surah/{reciter}/{number}": {
          get: {
            summary: "Metadata and audio/timing URLs for one reciter and surah",
            parameters: [
              { name: "reciter", in: "path", required: true, schema: { type: "string", example: exampleSlug } },
              { name: "number", in: "path", required: true, schema: { type: "integer", minimum: 1, maximum: 114, example: exampleSurah } },
            ],
            responses: {
              "200": { description: "Surah audio metadata" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
              "404": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/timing/{reciter}/{surah}": {
          get: {
            summary: "Letter, word, ayah, or phoneme millisecond timestamps with optional slicing",
            parameters: [
              { name: "reciter", in: "path", required: true, schema: { type: "string", example: exampleSlug } },
              { name: "surah", in: "path", required: true, schema: { type: "integer", minimum: 1, maximum: 114, example: exampleSurah } },
              { name: "level", in: "query", schema: { type: "string", enum: ["letter", "word", "ayah", "phoneme"], default: "letter" } },
              { name: "format", in: "query", schema: { type: "string", enum: ["raw", "canonical"], default: "raw" }, description: "Use canonical for a single unified schema across mp3quran_v4 and quran_com_v4" },
              { name: "ayah", in: "query", schema: { type: "string", example: "1-3" }, description: "Single ayah or range (e.g. 1 or 1-3)" },
              { name: "from_ms", in: "query", schema: { type: "integer", minimum: 0 } },
              { name: "to_ms", in: "query", schema: { type: "integer", minimum: 0 } },
              { name: "at_ms", in: "query", schema: { type: "integer", minimum: 0 } },
              { name: "include", in: "query", schema: { type: "string", enum: ["text"] }, description: "Embed aligned Uthmani Quran text in the same response" },
            ],
            responses: {
              "200": { description: "Timing payload" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
              "404": { $ref: "#/components/responses/ErrorResponse" },
              "502": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/text/{surah}": {
          get: {
            summary: "Uthmani Quran text aligned with timing indices",
            parameters: [
              { name: "surah", in: "path", required: true, schema: { type: "integer", minimum: 1, maximum: 114, example: exampleSurah } },
              { name: "riwayah", in: "query", schema: { type: "string", default: "hafs" } },
              { name: "ayah", in: "query", schema: { type: "string", example: "1-3" } },
              { name: "coordinates", in: "query", schema: { type: "string", enum: ["own", "hafs"] } },
            ],
            responses: {
              "200": { description: "Surah text payload" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
              "502": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
        "/api/v1/health": {
          get: {
            summary: "Catalog version, freshness, and upstream health status",
            parameters: [
              { name: "live", in: "query", schema: { type: "integer", enum: [1] }, description: "Pass live=1 to bypass edge cache" },
            ],
            responses: {
              "200": { description: "Healthy or degraded status" },
              "503": { description: "Catalog unavailable" },
            },
          },
        },
        "/audio/{reciter}/{surah}": {
          get: {
            summary: "Edge-cached HTTP 302 redirect to CDN audio stream or download",
            parameters: [
              { name: "reciter", in: "path", required: true, schema: { type: "string", example: exampleSlug } },
              {
                name: "surah",
                in: "path",
                required: true,
                schema: { type: "string", example: String(exampleSurah).padStart(3, "0") },
                description: "Surah number (1-114, optionally zero-padded) with optional format extension (e.g. 001.flac, 001.m4a)",
              },
              { name: "download", in: "query", schema: { type: "integer", enum: [1] } },
              { name: "source", in: "query", schema: { type: "string", enum: ["restored", "original"], default: "restored" } },
            ],
            responses: {
              "302": { description: "Redirect to signed CDN URL (supports HTTP 206 byte-range seeking)" },
              "400": { $ref: "#/components/responses/ErrorResponse" },
              "404": { $ref: "#/components/responses/ErrorResponse" },
            },
          },
        },
      },
      components: {
        schemas: {
          Error: {
            type: "object",
            required: ["error", "message", "status"],
            properties: {
              error: { type: "string" },
              message: { type: "string" },
              status: { type: "integer" },
              field: { type: "string" },
              request_id: { type: "string" },
            },
          },
        },
        responses: {
          ErrorResponse: {
            description: "Error response (always Cache-Control: no-store)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    };

    return jsonResponse(spec, {
      cacheControl: "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400",
      etag: makeWeakEtag("openapi", version, updated, origin, reciters.length, totalSurahs),
      headers: { "X-Catalog-Source": source },
      request: context.request,
    });
  });
}
