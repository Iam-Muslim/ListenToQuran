#!/usr/bin/env python3
"""
Cloudflare Pages build-time generator for Listen2Quran (0 repo bloat, 0 Workers quota).
Reads web/api/v1/catalog.json + web/index.html and generates:
  1. web/<slug>/index.html            (per-reciter SEO + WhatsApp/OG cards)
  2. web/compare/index.html           (Before & After SEO/OG card)
  3. web/api/index.html               (Developer API SEO/OG card)
  4. web/api/v1/reciters/<slug>.json  (per-reciter profile + audio_files[])
  5. web/timing/<slug>/<001..114>     (direct static timing JSONs extracted from HF _timings_bundle.zip)
  6. web/timing/404.html              (strict JSON 404 so Cloudflare Pages never serves SPA index.html on missing timings)

Cloudflare Pages settings:
  Build command:          python3 scripts/build_pages.py
  Build output directory: web
"""
import html as _html
import io
import json
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

SITE_ORIGIN = "https://listen2quran.app"
API_ORIGIN = "https://listen2quraan.pages.dev"
TIMINGS_BUNDLE_URL = os.environ.get(
    "L2Q_TIMINGS_BUNDLE_URL",
    "https://huggingface.co/datasets/TheGreatQuran/Listen2Quran/resolve/main/Restored-Audios/_timings_bundle.zip",
)
RESERVED_SLUGS = {"api", "audio", "timing", "css", "js", "assets", "compare"}
TIMING_404_BODY = '{"error":"not_found","status":404}\n'


def render_seo_html(template: str, *, title: str, og_title: str, description: str, canonical: str) -> str:
    t_esc = _html.escape(title, quote=False)
    og_t_esc = _html.escape(og_title, quote=True)
    d_esc = _html.escape(description, quote=True)
    u_esc = _html.escape(canonical, quote=True)
    out = re.sub(r"<title>[^<]*</title>", f"<title>{t_esc}</title>", template, count=1)
    out = re.sub(r'<meta name="description" content="[^"]*"\s*/?>', f'<meta name="description" content="{d_esc}" />', out, count=1)
    out = re.sub(r'<meta property="og:title" content="[^"]*"\s*/?>', f'<meta property="og:title" content="{og_t_esc}" />', out, count=1)
    out = re.sub(r'<meta property="og:description" content="[^"]*"\s*/?>', f'<meta property="og:description" content="{d_esc}" />', out, count=1)
    out = re.sub(r'<meta property="og:url" content="[^"]*"\s*/?>', f'<meta property="og:url" content="{u_esc}" />', out, count=1)
    out = re.sub(r'<link rel="canonical" href="[^"]*"\s*/?>', f'<link rel="canonical" href="{u_esc}" />', out, count=1)
    return out


def _download_bundle_with_retries(url: str, attempts: int = 3) -> bytes:
    last_err: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "Listen2Quran-Pages-Build/1.0"},
            )
            with urllib.request.urlopen(req, timeout=90) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            last_err = e
            if e.code == 404:
                break
        except Exception as e:
            last_err = e
        if attempt < attempts:
            delay = 2 ** attempt
            print(f"build_pages: retry {attempt}/{attempts} fetching timing bundle in {delay}s ({last_err})...", file=sys.stderr)
            time.sleep(delay)
    print(
        f"ERROR: Could not fetch required timing bundle from {url} ({last_err}). "
        "Run the 'Sync Catalog & Static API' workflow once with HF_TOKEN set so Restored-Audios/_timings_bundle.zip exists on Hugging Face.",
        file=sys.stderr,
    )
    sys.exit(1)


def extract_static_timings(web_root: Path, bundle_source: str | Path | None = None) -> int:
    """Downloads Restored-Audios/_timings_bundle.zip (1 HF request) and writes web/timing/<slug>/<001..114> + 404.html."""
    timing_root = web_root / "timing"
    if timing_root.exists():
        shutil.rmtree(timing_root)
    timing_root.mkdir(parents=True, exist_ok=True)
    (timing_root / "404.html").write_text(TIMING_404_BODY, encoding="utf-8")

    if os.environ.get("L2Q_SKIP_TIMINGS") == "1":
        print("build_pages: L2Q_SKIP_TIMINGS=1 -> skipping static timing extraction (404.html written).")
        return 0

    src = bundle_source if bundle_source is not None else TIMINGS_BUNDLE_URL
    if isinstance(src, Path) or (isinstance(src, str) and not src.startswith(("http://", "https://"))):
        p = Path(src)
        if not p.is_file():
            print(f"ERROR: Required timing bundle not found at {p}.", file=sys.stderr)
            sys.exit(1)
        raw_bytes = p.read_bytes()
    else:
        raw_bytes = _download_bundle_with_retries(src)

    extracted = 0
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            # Accept "<slug>/<001>.json" or "<slug>/timing/<001>.json" or "<slug>/<001>"
            parts = [p for p in info.filename.replace("\\", "/").split("/") if p and p != ".."]
            if len(parts) < 2:
                continue
            slug = parts[0]
            stem = Path(parts[-1]).stem
            if not stem.isdigit() or not (1 <= int(stem) <= 114):
                continue
            surah_pad = f"{int(stem):03d}"
            dest = timing_root / slug / surah_pad
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(zf.read(info))
            extracted += 1

    if extracted == 0:
        print("ERROR: Timing bundle contained 0 valid timing files; refusing to deploy broken /timing/* endpoints.", file=sys.stderr)
        sys.exit(1)

    print(f"build_pages: extracted {extracted} static timing files + 404.html into {timing_root}")
    return extracted


def build(web_root: Path, bundle_source: str | Path | None = None) -> None:
    catalog_path = web_root / "api" / "v1" / "catalog.json"
    index_path = web_root / "index.html"
    if not catalog_path.is_file() or not index_path.is_file():
        print(f"ERROR: Missing {catalog_path} or {index_path}", file=sys.stderr)
        sys.exit(1)

    cat = json.loads(catalog_path.read_text(encoding="utf-8"))
    template = index_path.read_text(encoding="utf-8")
    origin = (cat.get("base_url") or API_ORIGIN).rstrip("/")
    pipeline = str(cat.get("pipeline") or "48 kHz")
    reciters = cat.get("reciters") or []

    reciters_dir = web_root / "api" / "v1" / "reciters"
    if reciters_dir.exists():
        shutil.rmtree(reciters_dir)
    reciters_dir.mkdir(parents=True, exist_ok=True)

    html_count = 0
    json_count = 0

    for summary in reciters:
        slug = str(summary.get("slug") or summary.get("id") or "").strip()
        if not slug or "/" in slug or slug in RESERVED_SLUGS:
            continue

        name_en = summary.get("name_en") or slug
        name_ar = summary.get("name_ar") or ""
        total = int(summary.get("surah_total") or 0)
        title = f"{name_en} ({name_ar}) — {total} Restored Surahs · Listen2Quran" if name_ar else f"{name_en} — {total} Restored Surahs · Listen2Quran"
        og_title = f"{name_en} ({name_ar}) · Listen2Quran" if name_ar else f"{name_en} · Listen2Quran"
        desc = f"Listen to {total} pure 48 kHz noise-free Quran recitations by {name_en} ({name_ar}) — instant streaming and download." if name_ar else f"Listen to {total} pure 48 kHz noise-free Quran recitations by {name_en} — instant streaming and download."

        page_dir = web_root / slug
        page_dir.mkdir(parents=True, exist_ok=True)
        (page_dir / "index.html").write_text(
            render_seo_html(template, title=title, og_title=og_title, description=desc, canonical=f"{SITE_ORIGIN}/{slug}"),
            encoding="utf-8",
        )
        html_count += 1

        avail = summary.get("available_surahs") or list(range(1, 115))
        stream_base = (summary.get("stream_base_url") or "").rstrip("/")
        stream_fmt = (summary.get("stream_format") or "m4a").lstrip(".").lower()
        stream_avail = set(summary.get("stream_available_surahs") or [])
        timing_avail = set(summary.get("timing_available_surahs") or [])

        audio_files = [
            {
                "surah": n,
                "url": f"{origin}/audio/{slug}/{n:03d}",
                "stream_url": f"{stream_base}/{n:03d}.{stream_fmt}" if (stream_base and n in stream_avail) else f"{origin}/audio/{slug}/{n:03d}",
                "master_url": f"{origin}/audio/flac/{slug}/{n:03d}",
                "download_url": f"{origin}/audio/download/{slug}/{n:03d}",
                "timing_url": f"{origin}/timing/{slug}/{n:03d}" if n in timing_avail else None,
            }
            for n in avail
        ]
        profile = {**summary, "audio_files": audio_files}
        (reciters_dir / f"{slug}.json").write_bytes(
            json.dumps(profile, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        )
        json_count += 1

    for sub, title, og_title, desc in [
        (
            "compare",
            "Before & After Audio Comparison · Listen2Quran",
            "Before & After — Hear the 48 kHz Restoration Difference · Listen2Quran",
            f"Switch between original Quran recordings and 48 kHz {pipeline} noise-free restored audio at the exact same second.",
        ),
        (
            "api",
            "Developer API — Free 48 kHz Clean Quran Audio · Listen2Quran",
            "Listen2Quran Open API — Free 48 kHz Clean Quran Audio",
            "Free, keyless, zero-quota CDN API for 48 kHz denoised Quran audio and reciter catalog.",
        ),
    ]:
        sub_dir = web_root / sub
        sub_dir.mkdir(parents=True, exist_ok=True)
        (sub_dir / "index.html").write_text(
            render_seo_html(template, title=title, og_title=og_title, description=desc, canonical=f"{SITE_ORIGIN}/{sub}"),
            encoding="utf-8",
        )
        html_count += 1

    print(f"build_pages: generated {html_count} SEO HTML pages + {json_count} reciter JSONs in {web_root}")
    extract_static_timings(web_root, bundle_source=bundle_source)


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent / "web"
    build(root)
