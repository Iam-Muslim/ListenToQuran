# Listen2Quran

Free, keyless, 100% static CDN platform serving SAWT V6.2 Pro 48 kHz restored Quranic recitations (fast-start M4A & lossless FLAC), Uthmani Quran text, and word/letter timing sync.

- **Web App:** [https://listen2quran.app](https://listen2quran.app)
- **Canonical Static API:** [https://listen2quraan.pages.dev/api/v1/catalog.json](https://listen2quraan.pages.dev/api/v1/catalog.json)
- **Interactive API Docs:** [https://listen2quraan.pages.dev/docs.html](https://listen2quraan.pages.dev/docs.html)
- **OpenAPI 3.1 Spec:** [https://listen2quraan.pages.dev/openapi.json](https://listen2quraan.pages.dev/openapi.json)
- **LLM Integration Guides:** [`/llms.txt`](https://listen2quraan.pages.dev/llms.txt) · [`/llms-full.txt`](https://listen2quraan.pages.dev/llms-full.txt)
- **Raw Audio & Timing Storage:** [Hugging Face — `TheGreatQuran/Listen2Quran`](https://huggingface.co/datasets/TheGreatQuran/Listen2Quran)

## Architecture

- **Single Source of Truth (`web/api/v1/catalog.json`):** Versioned directly in this GitHub repository and deployed to Cloudflare Pages with zero Cloudflare Workers quota usage (`0 / 100,000` daily requests — pure static assets + `_redirects` + `_headers`).
- **Media Storage (`Restored-Audios/` on Hugging Face):** Stores the 48 kHz lossless `.flac` masters, fast-start `.m4a` streams, full-reciter `.zip` archives, and raw timing JSONs.
- **Automated Sync (`.github/workflows/`):**
  - `sync-static-api.yml` runs every 5 hours (`17 */5 * * *`), on manual dispatch, or via `repository_dispatch` (`hf-dataset-updated`) — scanning `Restored-Audios/` read-only (no `HF_TOKEN` needed) and committing updated `web/api/v1/*`, `web/_redirects`, `web/openapi.json`, `web/sitemap.xml`, and static SEO pages only when changes exist.
  - `sync-timing-pages.yml` mirrors compact timing JSONs to `listen2quran-timing.pages.dev` every 5 hours (`25 */5 * * *`).

## Local Sync Commands

```bash
# Preview changes without modifying files
python scripts/sync_catalog.py --dry-run

# Sync web/api/v1/catalog.json and regenerate all static API files & redirects
python scripts/sync_catalog.py
```

## Repository Layout

- `web/` — Zero-build Cloudflare Pages web app, static API (`web/api/v1/`), `_redirects`, `_headers`, `llms.txt`, `llms-full.txt`, `docs.html`, and `openapi.json`.
- `app/` — Cross-platform Flutter app (Android, iOS, Windows, Web). See [`app/README.md`](app/README.md).
- `scripts/` — Catalog sync (`sync_catalog.py`), timing sync (`sync_timings_to_hf.py`, `sync_timing_pages.py`), folder slug renamer (`rename_hf_to_slugs.py`), and Kaggle restoration notebooks.
- `.github/workflows/` — Automated 5-hour catalog & timing sync workflows.
