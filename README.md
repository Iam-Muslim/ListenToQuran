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
- **Media Storage (`Restored-Audios/` on Hugging Face):** Stores the 48 kHz lossless `.flac` masters, fast-start `.m4a` streams, full-reciter `.zip` archives, raw timing JSONs, and `_timings_bundle.zip`.
- **Automated Sync (`.github/workflows/sync-static-api.yml`):**
  - Runs daily at `03:17 UTC` (`17 3 * * *`), on manual `workflow_dispatch`, or via `repository_dispatch` (`hf-dataset-updated`).
  - Runs `python3 scripts/build_and_sync.py sync` to scan `Restored-Audios/` on Hugging Face, rebuild `_timings_bundle.zip` if timing files changed, and commit updated `web/api/v1/catalog.json`, `web/api/v1/health.json`, `web/openapi.json`, and `web/sitemap.xml` only when changes exist.
- **Cloudflare Pages Build (`python3 scripts/build_and_sync.py build`):**
  - Pure Python stdlib (zero `pip install`). Generates per-reciter SEO HTML pages, `web/api/v1/reciters/<slug>.json`, and extracts static `/timing/<slug>/<001..114>` files from `_timings_bundle.zip`.

## Local Commands

```bash
# Preview catalog changes without modifying files
python3 scripts/build_and_sync.py sync --dry-run

# Sync web/api/v1/catalog.json, static API metadata, and _timings_bundle.zip
HF_TOKEN=hf_xxx python3 scripts/build_and_sync.py sync

# Build static SEO pages, reciter JSONs, and /timing/* files locally
python3 scripts/build_and_sync.py build

# Preview or sync missing word/letter timing JSONs from MP3Quran & Quran.com to HF
python3 scripts/sync_timings_to_hf.py --dry-run
HF_TOKEN=hf_xxx python3 scripts/sync_timings_to_hf.py
```

## Repository Layout

- `web/` — Zero-build Cloudflare Pages web app, static API (`web/api/v1/`), `_redirects`, `_headers`, `llms.txt`, `llms-full.txt`, `docs.html`, and `openapi.json`.
- `app/` — Cross-platform Flutter app (Android, iOS, Windows, Web). See [`app/README.md`](app/README.md).
- `scripts/` — Unified CI sync & Pages builder (`build_and_sync.py`), upstream timing syncer (`sync_timings_to_hf.py`), and Kaggle restoration/packaging notebooks (`sawt_v6_kaggle.ipynb`, `flac_refine_and_m4a_kaggle.ipynb`, `quran_timing_kaggle.ipynb`).
- `.github/workflows/` — Automated daily & dispatch catalog/timing sync workflow (`sync-static-api.yml`).
