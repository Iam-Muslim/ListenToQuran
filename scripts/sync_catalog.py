#!/usr/bin/env python3
"""
Listen2Quran — Automatic Static API & Catalog Sync Script.
Single source of truth: `web/api/v1/catalog.json` (served at https://listen2quraan.pages.dev/api/v1/catalog.json).

What it does automatically:
1. Loads the master `web/api/v1/catalog.json` from this GitHub repo, preserving reciter order, names, and `recommended` flags.
2. Runs a public read-only scan of `Restored-Audios/` on Hugging Face (zero HF_TOKEN required) to sync live
   `available_surahs`, `stream_available_surahs` (`.m4a`), `refined_available_surahs`, `timing_available_surahs`, and ZIP archives.
3. Auto-discovers brand-new reciter folders (ignoring EXCLUDED_FOLDERS), reads ATTRIBUTION.txt for MP3Quran & Quran.com
   sources, and auto-prunes stale reciter JSONs if a reciter is removed.
4. Auto-bumps `version` (e.g. 1.22 -> 1.23) & `updated` date, and regenerates `web/api/v1/*`, `web/_redirects`,
   `web/openapi.json`, `web/sitemap.xml`, and static SEO pages ONLY when something changed.

Usage:
  python scripts/sync_catalog.py --dry-run   # preview changes without writing files
  python scripts/sync_catalog.py             # sync web/api/v1/catalog.json & static API
"""
import argparse
import datetime
import io
import json
import os
import re
import sys
import time
import urllib.request
from urllib.parse import quote
from pathlib import Path

# ============================= CONFIG =============================
DATASET_REPO = "TheGreatQuran/Listen2Quran"
HF_ROOT_FOLDER = "Restored-Audios"
M4A_SUBFOLDER = "m4a"
REFINED_SUBFOLDER = "flac_refined"
OPUS_SUBFOLDER = "opus"
TIMING_SUBFOLDER = "timing"
MP3QURAN_API_BASE = "https://api.mp3quran.net"
EXCLUDED_FOLDERS = {
    "AbdulBaset_AbdulSamad_Murattal",
}
# ==================================================================

UA = "Mozilla/5.0 (compatible; Listen2Quran-CatalogSync/2.2)"
_MP3QURAN_RECITATIONS_CACHE = None


def load_hf_token() -> str:
    try:
        from kaggle_secrets import UserSecretsClient
        tok = UserSecretsClient().get_secret("HF_TOKEN")
        if tok:
            return tok
    except Exception:
        pass
    return os.environ.get("HF_TOKEN", "").strip()


def http_get_text(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json, text/plain, */*"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8")


def normalize_mp3quran_url(url: str | None) -> str | None:
    if not url:
        return url
    return re.sub(r"^https?://api-staging\.mp3quran\.net\b", MP3QURAN_API_BASE, str(url).strip(), flags=re.IGNORECASE)


def bump_minor_version(ver: str) -> str:
    m = re.match(r"^(\d+)\.(\d+)$", str(ver or "").strip())
    if not m:
        return "1.1"
    return f"{m.group(1)}.{int(m.group(2)) + 1}"


def slugify_folder(folder_name: str) -> str:
    cleaned = re.sub(r"_Rewayat_.*$", "", folder_name, flags=re.IGNORECASE)
    cleaned = re.sub(r"_Murattal$", "", cleaned, flags=re.IGNORECASE)
    return re.sub(r"[^a-z0-9]+", "-", cleaned.lower()).strip("-")


def human_name_from_folder(folder_name: str) -> str:
    cleaned = re.sub(r"_Rewayat_.*$", "", folder_name, flags=re.IGNORECASE)
    cleaned = re.sub(r"_Murattal$", "", cleaned, flags=re.IGNORECASE)
    words = re.sub(r"[_-]+", " ", cleaned).strip().split()
    return " ".join(w.capitalize() for w in words)


def load_mp3quran_recitations() -> list:
    """Fetches all MP3Quran v4 recitations once via ?all=true and caches them in memory."""
    global _MP3QURAN_RECITATIONS_CACHE
    if _MP3QURAN_RECITATIONS_CACHE is not None:
        return _MP3QURAN_RECITATIONS_CACHE
    try:
        data = json.loads(http_get_text(f"{MP3QURAN_API_BASE}/v4/recitations?all=true", timeout=20))
        _MP3QURAN_RECITATIONS_CACHE = data.get("data", []) or []
    except Exception:
        _MP3QURAN_RECITATIONS_CACHE = []
    return _MP3QURAN_RECITATIONS_CACHE


def lookup_mp3quran_v4_by_server(server_url: str):
    """Finds matching MP3Quran v4 timing URL + Arabic name from a server URL like .../audio/maher-muaiqly/r1."""
    norm_server = (server_url or "").strip().rstrip("/").lower()
    m = re.search(r"/audio/([^/]+/[^/?#]+)", norm_server)
    target_code = m.group(1).lower().rstrip("/") if m else None
    for item in load_mp3quran_recitations():
        item_code = str(item.get("code", "")).lower().rstrip("/")
        audio_base = str((item.get("audio") or {}).get("base", "")).strip().rstrip("/").lower()
        if (target_code and item_code == target_code) or (norm_server and audio_base == norm_server):
            rec_ref = item.get("code") or item.get("id")
            timing_url = f"{MP3QURAN_API_BASE}/v4/recitations/{rec_ref}" if item.get("has_ayah_timings") else None
            name_ar = (item.get("reciter") or {}).get("name")
            return timing_url, name_ar
    return None, None


def lookup_quran_com_metadata(reciter_id: str):
    """Finds original_base_url, original_pad, and timing_base_url for a Quran.com reciter ID."""
    timing_url = f"https://api.quran.com/api/v4/chapter_recitations/{reciter_id}"
    orig_base, orig_pad = None, 0
    try:
        afs = json.loads(
            http_get_text(f"https://api.qurancdn.com/api/qdc/audio/reciters/{reciter_id}/audio_files", timeout=15)
        ).get("audio_files", [])
        if afs:
            sample = str(afs[0].get("audio_url", ""))
            if "/" in sample:
                orig_base, fname = sample.rsplit("/", 1)
                stem = Path(fname).stem
                orig_pad = 3 if len(stem) == 3 and stem.startswith("0") else 0
    except Exception:
        pass
    return orig_base, orig_pad, timing_url


def scan_hf_tree(api, retries: int = 3):
    for attempt in range(1, retries + 1):
        try:
            return list(
                api.list_repo_tree(
                    repo_id=DATASET_REPO,
                    path_in_repo=HF_ROOT_FOLDER,
                    repo_type="dataset",
                    recursive=True,
                )
            )
        except Exception as e:
            if attempt == retries:
                raise RuntimeError(f"Failed scanning HF tree after {retries} attempts: {e}")
            time.sleep(5 * attempt)
    return []


def build_zip_url(master_base: str, zip_name: str | None) -> str | None:
    if not zip_name:
        return None
    return f"{master_base}/{M4A_SUBFOLDER}/{quote(zip_name)}?download=true"



def _render_seo_html(template: str, *, title: str, og_title: str, description: str, canonical: str) -> str:
    import html as _html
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


def write_static_seo_pages(summaries: list, web_root: Path, pipeline: str = "48 kHz"):
    """Pre-generates static HTML entry pages for every reciter, /compare, and /api (0 Workers usage)."""
    index_path = web_root / "index.html"
    if not index_path.is_file():
        return
    template = index_path.read_text(encoding="utf-8")
    site = "https://listen2quran.app"
    written = 0

    for r in summaries:
        slug = str(r.get("slug") or r.get("id") or "").strip()
        if not slug or "/" in slug or slug in ("api", "audio", "timing", "css", "js", "assets", "compare"):
            continue
        name_en = r.get("name_en") or slug
        name_ar = r.get("name_ar") or ""
        total = int(r.get("surah_total") or 0)
        title = f"{name_en} ({name_ar}) — {total} Restored Surahs · Listen2Quran" if name_ar else f"{name_en} — {total} Restored Surahs · Listen2Quran"
        og_title = f"{name_en} ({name_ar}) · Listen2Quran" if name_ar else f"{name_en} · Listen2Quran"
        desc = f"Listen to {total} pure 48 kHz noise-free Quran recitations by {name_en} ({name_ar}) — instant streaming and download." if name_ar else f"Listen to {total} pure 48 kHz noise-free Quran recitations by {name_en} — instant streaming and download."
        page_dir = web_root / slug
        page_dir.mkdir(parents=True, exist_ok=True)
        (page_dir / "index.html").write_text(
            _render_seo_html(template, title=title, og_title=og_title, description=desc, canonical=f"{site}/{slug}"),
            encoding="utf-8",
        )
        written += 1

    # Static /compare/index.html & /api/index.html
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
            _render_seo_html(template, title=title, og_title=og_title, description=desc, canonical=f"{site}/{sub}"),
            encoding="utf-8",
        )
        written += 1
    print(f"Generated {written} static SEO HTML pages (0% Workers quota).")


def write_static_api_files(cat: dict, static_dir: Path, origin: str = "https://listen2quraan.pages.dev"):
    """Regenerates all pre-static JSON files in web/api/v1/ so catalog, health, and reciters stay 100% in sync."""
    suwar_path = static_dir / "suwar.json"
    suwar = json.loads(suwar_path.read_text(encoding="utf-8")).get("suwar", []) if suwar_path.is_file() else []
    reciters_dir = static_dir / "reciters"
    reciters_dir.mkdir(parents=True, exist_ok=True)


    published = [r for r in (cat.get("reciters") or []) if r and r.get("published") is not False]
    active_slugs = {(r.get("slug") or r["id"]) for r in published}
    for stale_json in reciters_dir.glob("*.json"):
        if stale_json.stem not in active_slugs:
            try:
                stale_json.unlink()
                print(f"Pruned stale reciter JSON: {stale_json.name}")
            except OSError:
                pass
    summaries = []
    for r in published:
        avail = r.get("available_surahs") or list(range(1, 115))
        slug = r.get("slug") or r["id"]
        stream_base = (r.get("stream_base_url") or "").rstrip("/")
        refined_base = (r.get("refined_base_url") or "").rstrip("/")
        master_base = (r.get("master_base_url") or r.get("base_url") or "").rstrip("/")
        stream_fmt = (r.get("stream_format") or "m4a").lstrip(".").lower()
        master_fmt = (r.get("master_format") or "flac").lstrip(".").lower()
        hf_tree = (r.get("hf_tree_url") or "").rstrip("/")
        timing_base = normalize_mp3quran_url(r.get("timing_base_url")) or None
        timing_avail = r.get("timing_available_surahs") if isinstance(r.get("timing_available_surahs"), list) else []
        has_timing = bool(timing_avail or timing_base)
        timing_provider = (
            None if not has_timing else (
                "mp3quran_v4" if (timing_base and "mp3quran.net" in timing_base) else (
                    "quran_com_v4" if (timing_base and "quran.com" in timing_base) else "custom"
                )
            )
        )
        summary = {
            "id": r["id"],
            "slug": slug,
            "name": r.get("name_en", ""),
            "name_en": r.get("name_en", ""),
            "name_ar": r.get("name_ar", ""),
            "country": r.get("country_en") or r.get("country_ar") or "",
            "country_en": r.get("country_en") or "",
            "country_ar": r.get("country_ar") or "",
            "rewayah": r.get("rewayah") or r.get("rewaya_en") or "",
            "rewayah_ar": r.get("rewayah_ar") or r.get("rewaya_ar") or "",
            "style": r.get("style") or r.get("style_en") or "",
            "theme": r.get("theme") or r.get("tone") or "emerald",
            "recommended": bool(r.get("recommended")),
            "is_default": bool(r.get("is_default")),
            "server": f"{origin}/audio/{slug}/",
            "stream_base_url": stream_base,
            "refined_base_url": refined_base or None,
            "refined_available_surahs": r.get("refined_available_surahs") or [],
            "master_base_url": master_base,
            "master_format": master_fmt,
            "hf_tree_url": (hf_tree if hf_tree.endswith(f"/{stream_fmt}") else f"{hf_tree}/{stream_fmt}") if (stream_base and hf_tree) else hf_tree,
            "download_all_zip_url": r.get("download_all_zip_url"),
            "has_timing": has_timing,
            "timing_provider": timing_provider,
            "timing_available_surahs": timing_avail,
            "surah_total": len(avail),
            "surah_list": ",".join(str(x) for x in avail),
            "available_surahs": avail,
            "stream_available_surahs": r.get("stream_available_surahs") if isinstance(r.get("stream_available_surahs"), list) else (avail if stream_base else []),
            "stream_format": stream_fmt,
            "sample_rate_hz": r.get("sample_rate_hz") or 48000,
            "channels": r.get("channels") or 1,
            "original_source_name": r.get("original_source_name"),
            "original_source_page": r.get("original_source_page"),
            "original_base_url": r.get("original_base_url"),
            "original_format": r.get("original_format") or "mp3",
            "original_pad": r.get("original_pad", 3),
        }
        summaries.append(summary)
        audio_files = [
            {
                "surah": n,
                "url": f"{origin}/audio/{slug}/{n:03d}",
                "stream_url": f"{stream_base}/{n:03d}.{stream_fmt}" if (stream_base and n in summary["stream_available_surahs"]) else f"{origin}/audio/{slug}/{n:03d}",
                "master_url": f"{origin}/audio/flac/{slug}/{n:03d}",
                "download_url": f"{origin}/audio/download/{slug}/{n:03d}",
                "timing_url": f"{origin}/timing/{slug}/{n:03d}" if (has_timing and (not timing_avail or n in timing_avail)) else None,
            }
            for n in avail
        ]
        profile = {**summary, "audio_files": audio_files}
        (reciters_dir / f"{slug}.json").write_bytes(json.dumps(profile, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))

    version = str(cat.get("version") or cat.get("api_version") or "")
    updated = str(cat.get("updated") or cat.get("updated_at") or "")
    pipeline = str(cat.get("pipeline") or next((r.get("restoration_engine") for r in published if r.get("restoration_engine")), ""))
    total_surahs = sum(s["surah_total"] for s in summaries)

    catalog_obj = {
        "version": version,
        "updated": updated,
        "pipeline": pipeline,
        "base_url": origin,
        "source_dataset": f"https://huggingface.co/datasets/{DATASET_REPO}",
        "catalog_source": "static-edge",
        "total_reciters": len(summaries),
        "total_surahs": total_surahs,
        "url_templates": {
            "stream": "{stream_base_url}/{surah_padded}.{stream_format}",
            "audio": f"{origin}/audio/{{slug}}/{{surah_padded}}",
            "master_audio": f"{origin}/audio/flac/{{slug}}/{{surah_padded}}",
            "download": f"{origin}/audio/download/{{slug}}/{{surah_padded}}",
            "timing": f"{origin}/timing/{{slug}}/{{surah_padded}}",
            "text": f"{origin}/api/v1/text/{{surah}}.json",
        },
        "reciters": summaries,
        "suwar": suwar,
    }
    health_obj = {
        "status": "ok",
        "base_url": origin,
        "version": version,
        "updated": updated,
        "catalog_source": "static-edge",
        "total_reciters": len(summaries),
        "total_surahs": total_surahs,
        "source_dataset": f"https://huggingface.co/datasets/{DATASET_REPO}",
    }
    (static_dir / "catalog.json").write_bytes(json.dumps(catalog_obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    (static_dir / "health.json").write_bytes(json.dumps(health_obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))

    # Generate static web/openapi.json and web/sitemap.xml (0 Function quota)
    web_root = static_dir.parent.parent
    sample_rec = summaries[0] if summaries else {"slug": "yasser-al-dosari", "name_en": "Yasser Al-Dosari", "name_ar": "ياسر الدوسري", "surah_total": 114, "stream_format": "m4a", "has_timing": True, "timing_provider": "mp3quran_v4"}
    openapi_spec = {
        "openapi": "3.1.0",
        "info": {
            "title": "Listen2Quran Clean 48 kHz Quran Audio API",
            "version": version or "1.0",
            "description": (
                f"Free, keyless, CORS-enabled, 100% static CDN API serving denoised 48 kHz Quran audio "
                f"({len(summaries)} reciters, {total_surahs} surahs, {pipeline}), Uthmani text, and unified word/letter timing. "
                f"Quickstart: (1) Fetch GET /api/v1/catalog.json once (~5 KB Brotli) and filter locally (no query params). "
                f"(2) Stream audio via /audio/{{slug}}/{{001}} (always 3-digit padded 001-114). "
                f"(3) Optional sync: fetch /api/v1/text/{{1}}.json (unpadded 1-114) + /timing/{{slug}}/{{001}} (padded 001-114). "
                f"Best Practices: Always use permanent {origin} endpoints (never hardcode redirect targets), stream audio directly from client devices (no backend proxy), "
                f"cache catalog/text/timing locally, default to .m4a (keep .flac opt-in), use download_all_zip_url for bulk archives, and respect Retry-After on HTTP 429. "
                f"Updated: {updated}."
            ),
        },
        "servers": [{"url": origin, "description": "Production Global CDN"}],
        "tags": [
            {"name": "Catalog", "description": "Static JSON bootstrap & metadata (0 ms client-side filtering)"},
            {"name": "Audio", "description": "Direct HTTP 302 CDN redirects with HTTP 206 byte-range seeking"},
            {"name": "Text & Timing", "description": "Optional Uthmani text and unified word/letter timing sync"},
        ],
        "paths": {
            "/api/v1/catalog.json": {
                "get": {
                    "tags": ["Catalog"],
                    "summary": "Bootstrap catalog (all reciters, url_templates, and 114 suwar)",
                    "description": "Download once on app startup (~5 KB Brotli), cache locally, and filter/search in memory. Poll /api/v1/health.json and re-fetch only when `version` changes.",
                    "responses": {
                        "200": {
                            "description": "Complete catalog JSON",
                            "content": {"application/json": {"example": {
                                "version": version,
                                "updated": updated,
                                "base_url": origin,
                                "total_reciters": len(summaries),
                                "total_surahs": total_surahs,
                                "url_templates": catalog_obj["url_templates"],
                                "reciters": [{
                                    "slug": sample_rec["slug"],
                                    "name_en": sample_rec["name_en"],
                                    "name_ar": sample_rec["name_ar"],
                                    "rewayah": sample_rec.get("rewayah", ""),
                                    "surah_total": sample_rec["surah_total"],
                                    "stream_format": "m4a",
                                    "available_surahs": [1, 2, 3],
                                    "stream_available_surahs": [1, 2, 3],
                                    "has_timing": sample_rec["has_timing"],
                                    "timing_provider": sample_rec["timing_provider"],
                                    "timing_available_surahs": [1, 2, 3],
                                }],
                                "suwar": suwar[:2],
                            }}},
                        }
                    },
                }
            },
            "/api/v1/reciters/{slug}.json": {
                "get": {
                    "tags": ["Catalog"],
                    "summary": "Single reciter profile and per-surah audio_files manifest",
                    "parameters": [{"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}}],
                    "responses": {
                        "200": {
                            "description": "Reciter profile JSON with audio_files[]",
                            "content": {"application/json": {"example": {
                                "slug": "yasser-al-dosari",
                                "name_en": "Yasser Al-Dosari",
                                "name_ar": "ياسر الدوسري",
                                "surah_total": 114,
                                "has_timing": True,
                                "audio_files": [{
                                    "surah": 1,
                                    "url": f"{origin}/audio/yasser-al-dosari/001",
                                    "master_url": f"{origin}/audio/flac/yasser-al-dosari/001",
                                    "download_url": f"{origin}/audio/download/yasser-al-dosari/001",
                                    "timing_url": f"{origin}/timing/yasser-al-dosari/001",
                                }],
                            }}},
                        },
                        "404": {"description": "Reciter slug not found"},
                    },
                }
            },
            "/api/v1/suwar.json": {
                "get": {
                    "tags": ["Catalog"],
                    "summary": "All 114 surahs with Arabic/English names and ayah counts",
                    "responses": {
                        "200": {
                            "description": "Suwar list JSON",
                            "content": {"application/json": {"example": {"suwar": suwar[:2]}}},
                        }
                    },
                }
            },
            "/api/v1/health.json": {
                "get": {
                    "tags": ["Catalog"],
                    "summary": "Lightweight version check for local cache invalidation",
                    "description": "Poll on app startup; re-fetch /api/v1/catalog.json only when `version` changes.",
                    "responses": {
                        "200": {
                            "description": "Health & version JSON",
                            "content": {"application/json": {"example": health_obj}},
                        }
                    },
                }
            },
            "/audio/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Audio"],
                    "summary": "Stream fast-start .m4a audio (HTTP 302 -> HTTP 206 seeking)",
                    "description": "Pass directly to client players (HTML5 <audio>, Flutter just_audio, ExoPlayer, AVPlayer) rather than proxying through a backend server. Always zero-pad surah to 3 digits (001-114), verify `reciter.stream_available_surahs`, and commit seek() on slider release.",
                    "parameters": [
                        {"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}},
                        {"name": "surah_padded", "in": "path", "required": True, "schema": {"type": "string", "pattern": "^[0-9]{3}$", "example": "001"}},
                    ],
                    "responses": {"302": {"description": "Redirect to CDN .m4a audio file"}, "404": {"description": "Surah not available for reciter"}},
                }
            },
            "/audio/flac/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Audio"],
                    "summary": "Stream or download lossless 48 kHz .flac master",
                    "parameters": [
                        {"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}},
                        {"name": "surah_padded", "in": "path", "required": True, "schema": {"type": "string", "pattern": "^[0-9]{3}$", "example": "001"}},
                    ],
                    "responses": {"302": {"description": "Redirect to CDN .flac master"}, "404": {"description": "Surah not available"}},
                }
            },
            "/audio/download/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Audio"],
                    "summary": "Download .m4a with Content-Disposition: attachment",
                    "parameters": [
                        {"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}},
                        {"name": "surah_padded", "in": "path", "required": True, "schema": {"type": "string", "pattern": "^[0-9]{3}$", "example": "001"}},
                    ],
                    "responses": {"302": {"description": "Redirect to attachment .m4a"}, "404": {"description": "Surah not available"}},
                }
            },
            "/api/v1/text/{surah}.json": {
                "get": {
                    "tags": ["Text & Timing"],
                    "summary": "Optional Uthmani surah text (unpadded 1-114) aligned 1-to-1 with timing indices",
                    "parameters": [{"name": "surah", "in": "path", "required": True, "schema": {"type": "integer", "minimum": 1, "maximum": 114, "example": 1}}],
                    "responses": {
                        "200": {
                            "description": "Uthmani surah text JSON",
                            "content": {"application/json": {"example": {
                                "data": {
                                    "surah": 1,
                                    "edition": "hafs",
                                    "ayahs": [[1, [[1, "بِسْمِ", "بسم", 1], [2, "ٱللَّهِ", "الله", 2], [3, "ٱلرَّحْمَٰنِ", "الرحمن", 3], [4, "ٱلرَّحِيمِ", "الرحيم", 4]]]],
                                }
                            }}},
                        }
                    },
                }
            },
            "/timing/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Text & Timing"],
                    "summary": "Optional unified word & letter timing JSON (padded 001-114)",
                    "description": "HTTP 302 redirect to normalized timing JSON (follows automatically in fetch/Dio/requests; use `curl -L`). Cache permanently on disk/Cache API after first load; same schema for every timed reciter (`letters` included when available).",
                    "parameters": [
                        {"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}},
                        {"name": "surah_padded", "in": "path", "required": True, "schema": {"type": "string", "pattern": "^[0-9]{3}$", "example": "001"}},
                    ],
                    "responses": {
                        "200": {
                            "description": "Unified timing JSON (after following 302 redirect)",
                            "content": {"application/json": {"example": {
                                "surah": 1,
                                "provider": "mp3quran_v4",
                                "words": [[1, 1, 120, 940, 1], [1, 2, 940, 2110, 1]],
                                "letters": [[1, 1, 1, 120, 380, 1], [1, 1, 2, 380, 660, 1]],
                            }}},
                        },
                        "404": {"description": "Timing not available for this reciter/surah"},
                    },
                }
            },
        },
    }
    (web_root / "openapi.json").write_bytes(json.dumps(openapi_spec, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))

    site_origin = "https://listen2quran.app"
    urls = [
        f"{site_origin}/",
        f"{site_origin}/compare",
        f"{site_origin}/api",
        f"{site_origin}/docs.html",
    ] + [f"{site_origin}/{s['slug']}" for s in summaries]
    xml_lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        xml_lines.append(f"  <url><loc>{u}</loc><lastmod>{updated}</lastmod></url>")
    xml_lines.append("</urlset>")
    (web_root / "sitemap.xml").write_text("\n".join(xml_lines) + "\n", encoding="utf-8")

    # Generate static per-reciter & section HTML pages (0% Workers quota, full WhatsApp/SEO previews)
    write_static_seo_pages(summaries, web_root, pipeline or "48 kHz")

    print(f"Synced static API: catalog.json, health.json, {len(summaries)} reciters/*.json, openapi.json, sitemap.xml")


CANONICAL_CATALOG_URL = "https://listen2quraan.pages.dev/api/v1/catalog.json"


def main():
    parser = argparse.ArgumentParser(description="Auto-sync Listen2Quran web/api/v1/catalog.json directly from Hugging Face Restored-Audios/")
    parser.add_argument("--dry-run", action="store_true", help="Scan and preview changes without writing files")
    args, _ = parser.parse_known_args()

    static_dir = Path(__file__).resolve().parent.parent / "web" / "api" / "v1"
    local_catalog_path = static_dir / "catalog.json"
    if not local_catalog_path.is_file():
        print(f"ERROR: Master catalog not found at {local_catalog_path}", file=sys.stderr)
        sys.exit(1)

    # 1. Load master catalog.json directly from GitHub repo (served at listen2quraan.pages.dev/api/v1/catalog.json)
    print(f"[1/4] Loading master catalog from {local_catalog_path}...")
    cat = json.loads(local_catalog_path.read_text(encoding="utf-8"))
    old_reciters_snapshot = json.dumps(cat.get("reciters", []), sort_keys=True, ensure_ascii=False)

    # Public read-only Hugging Face tree scan (optional HF_TOKEN only raises read rate limits)
    from huggingface_hub import HfApi
    token = load_hf_token()
    api = HfApi(token=token or None)
    cat["catalog_source"] = CANONICAL_CATALOG_URL

    # 2. Scan Restored-Audios/ tree live (with retries)
    print(f"[2/4] Scanning {HF_ROOT_FOLDER}/ on Hugging Face...")
    entries = scan_hf_tree(api, retries=3)
    flacs, refined_flacs, m4as, opuses, m4a_zips, timings = {}, {}, {}, {}, {}, {}
    prefix = HF_ROOT_FOLDER.strip("/") + "/"
    for e in entries:
        p = getattr(e, "path", "")
        sz = getattr(e, "size", 0) or 0
        if not p.startswith(prefix):
            continue
        parts = p[len(prefix):].split("/")
        folder_name = parts[0]
        if folder_name in EXCLUDED_FOLDERS:
            continue
        if len(parts) == 2 and parts[1].lower().endswith(".flac") and sz >= 10_000:
            stem = Path(parts[1]).stem
            if stem.isdigit() and 1 <= int(stem) <= 114:
                flacs.setdefault(folder_name, set()).add(int(stem))
        elif len(parts) == 3 and parts[1] == REFINED_SUBFOLDER and parts[2].lower().endswith(".flac") and sz >= 10_000:
            stem = Path(parts[2]).stem
            if stem.isdigit() and 1 <= int(stem) <= 114:
                refined_flacs.setdefault(folder_name, set()).add(int(stem))
        elif len(parts) == 3 and parts[1] == M4A_SUBFOLDER and parts[2].lower().endswith(".m4a") and sz >= 5_000:
            stem = Path(parts[2]).stem
            if stem.isdigit() and 1 <= int(stem) <= 114:
                m4as.setdefault(folder_name, set()).add(int(stem))
        elif len(parts) == 3 and parts[1] == OPUS_SUBFOLDER and parts[2].lower().endswith(".opus") and sz >= 5_000:
            stem = Path(parts[2]).stem
            if stem.isdigit() and 1 <= int(stem) <= 114:
                opuses.setdefault(folder_name, set()).add(int(stem))
        elif len(parts) == 3 and parts[1] == M4A_SUBFOLDER and parts[2].lower().endswith(".zip") and sz >= 100_000:
            if folder_name not in m4a_zips or parts[2] == f"{folder_name}.zip":
                m4a_zips[folder_name] = parts[2]
        elif len(parts) == 3 and parts[1] == TIMING_SUBFOLDER and parts[2].lower().endswith(".json") and sz >= 50:
            stem = Path(parts[2]).stem
            if stem.isdigit() and 1 <= int(stem) <= 114:
                timings.setdefault(folder_name, set()).add(int(stem))

    all_folders = set(flacs.keys()) | set(refined_flacs.keys()) | set(m4as.keys()) | set(opuses.keys())
    if not all_folders:
        raise RuntimeError("Safety abort: HF scan returned 0 reciter folders — refusing to wipe catalog.json!")

    # 3. Sync existing reciters (preserving exact order & metadata)
    print(f"[3/4] Syncing {len(all_folders)} active reciter folder(s)...")
    seen_folders = set()
    used_slugs = set()
    updated_reciters = []
    changes = []

    for rec in cat.get("reciters", []):
        raw_hf = rec.get("hf_folder") or ""
        if not raw_hf:
            mb = (rec.get("master_base_url") or rec.get("base_url") or "").rstrip("/")
            if f"/{HF_ROOT_FOLDER}/" in mb:
                raw_hf = mb.split(f"/{HF_ROOT_FOLDER}/", 1)[1].split("/")[0]
            else:
                raw_hf = rec.get("slug") or ""
        folder_name = raw_hf.split("/")[-1]
        if folder_name in EXCLUDED_FOLDERS:
            changes.append(f"Removed excluded reciter: {rec['slug']}")
            continue
        if folder_name not in all_folders:
            changes.append(f"Removed empty/deleted reciter: {rec['slug']}")
            continue

        seen_folders.add(folder_name)
        used_slugs.add(rec["slug"])
        f_set = flacs.get(folder_name, set())
        r_set = refined_flacs.get(folder_name, set())
        m_set = m4as.get(folder_name, set())
        o_set = opuses.get(folder_name, set())
        avail_set = f_set | r_set | m_set | o_set
        avail = sorted(avail_set)
        m4a_avail = sorted(avail_set & m_set)
        opus_avail = sorted(avail_set & o_set)
        refined_avail = sorted(avail_set & r_set)
        hf_folder = f"{HF_ROOT_FOLDER}/{folder_name}"
        master_base = f"https://huggingface.co/datasets/{DATASET_REPO}/resolve/main/{hf_folder}"
        hf_tree_url = f"https://huggingface.co/datasets/{DATASET_REPO}/tree/main/{hf_folder}"
        if (
            rec.get("master_base_url") != master_base
            or re.sub(r"/(m4a|opus)$", "", (rec.get("hf_tree_url") or "").rstrip("/")) != hf_tree_url
        ):
            changes.append(f"{rec['slug']}: dataset URLs updated to {DATASET_REPO}")
        rec["hf_folder"] = hf_folder
        rec["master_base_url"] = master_base
        rec["base_url"] = master_base
        rec["hf_tree_url"] = hf_tree_url

        # Migrate any legacy api-staging.mp3quran.net URLs to production api.mp3quran.net
        old_timing = rec.get("timing_base_url")
        new_timing = normalize_mp3quran_url(old_timing)
        if old_timing != new_timing:
            changes.append(f"{rec['slug']}: timing_base_url migrated to production api.mp3quran.net")
            rec["timing_base_url"] = new_timing

        if rec.get("available_surahs") != avail:
            changes.append(f"{rec['slug']}: surahs {len(rec.get('available_surahs', []))} -> {len(avail)}")
        rec["available_surahs"] = avail
        if isinstance(rec.get("name_en"), str) and rec["name_en"] and rec["name_en"] == rec["name_en"].lower():
            fixed_name = " ".join(w.capitalize() for w in rec["name_en"].split())
            if fixed_name != rec["name_en"]:
                rec["name_en"] = fixed_name
                changes.append(f"{rec.get('slug') or rec.get('id')}: capitalized name_en -> {fixed_name}")
        rec["surah_count"] = len(avail)
        rec["master_format"] = "flac"

        if m4a_avail:
            new_stream_base = f"{master_base}/{M4A_SUBFOLDER}"
            new_stream_fmt = "m4a"
            new_stream_avail = m4a_avail
        elif opus_avail:
            new_stream_base = f"{master_base}/{OPUS_SUBFOLDER}"
            new_stream_fmt = "opus"
            new_stream_avail = opus_avail
        else:
            new_stream_base = None
            new_stream_fmt = "flac"
            new_stream_avail = []

        new_refined_base = f"{master_base}/{REFINED_SUBFOLDER}" if refined_avail else None

        if (
            (rec.get("stream_base_url") or None) != new_stream_base
            or rec.get("stream_format") != new_stream_fmt
            or rec.get("stream_available_surahs") != new_stream_avail
        ):
            changes.append(
                f"{rec['slug']}: stream {rec.get('stream_format')}({len(rec.get('stream_available_surahs') or [])}) -> {new_stream_fmt}({len(new_stream_avail)}/{len(avail)})"
            )
        if (
            rec.get("refined_base_url") != new_refined_base
            or rec.get("refined_available_surahs") != refined_avail
        ):
            changes.append(
                f"{rec['slug']}: refined_flac {len(rec.get('refined_available_surahs') or [])} -> {len(refined_avail)}/{len(avail)}"
            )

        rec["stream_base_url"] = new_stream_base
        rec["stream_format"] = new_stream_fmt
        rec["stream_available_surahs"] = new_stream_avail
        rec["refined_base_url"] = new_refined_base
        rec["refined_available_surahs"] = refined_avail
        zip_name = m4a_zips.get(folder_name)
        new_zip_url = build_zip_url(master_base, zip_name)
        if rec.get("download_all_zip_url") != new_zip_url:
            changes.append(f"{rec['slug']}: zip {'SET' if new_zip_url else 'NONE'}")
        rec["download_all_zip_url"] = new_zip_url
        timing_avail = sorted(avail_set & timings.get(folder_name, set()))
        if rec.get("timing_available_surahs") != timing_avail:
            changes.append(f"{rec['slug']}: timing_files {len(rec.get('timing_available_surahs') or [])} -> {len(timing_avail)}/{len(avail)}")
        rec["timing_available_surahs"] = timing_avail
        updated_reciters.append(rec)

    # 4. Auto-add any brand-new reciter folders discovered on HF
    for folder_name in sorted(all_folders):
        if folder_name in seen_folders:
            continue
        f_set = flacs.get(folder_name, set())
        r_set = refined_flacs.get(folder_name, set())
        m_set = m4as.get(folder_name, set())
        o_set = opuses.get(folder_name, set())
        avail_set = f_set | r_set | m_set | o_set
        avail = sorted(avail_set)
        m4a_avail = sorted(avail_set & m_set)
        opus_avail = sorted(avail_set & o_set)
        refined_avail = sorted(avail_set & r_set)
        hf_folder = f"{HF_ROOT_FOLDER}/{folder_name}"
        master_base = f"https://huggingface.co/datasets/{DATASET_REPO}/resolve/main/{hf_folder}"

        orig_base = None
        orig_source = None
        orig_page = None
        orig_pad = 3
        timing_url = None
        name_ar = None
        try:
            attr_txt = http_get_text(f"{master_base}/ATTRIBUTION.txt", timeout=15)
            m_mp3 = re.search(r"server=(https?://[^\s\)]+)", attr_txt)
            m_qc = re.search(r"https?://quran\.com/reciters/(\d+)", attr_txt)
            if m_mp3:
                orig_base = m_mp3.group(1).rstrip("/")
                orig_source = "MP3Quran"
                timing_url, name_ar = lookup_mp3quran_v4_by_server(orig_base)
            elif m_qc:
                rec_id = m_qc.group(1)
                orig_source = "Quran.com"
                orig_page = f"https://quran.com/reciters/{rec_id}"
                orig_base, orig_pad, timing_url = lookup_quran_com_metadata(rec_id)
        except Exception:
            pass

        base_slug = slugify_folder(folder_name) or "reciter"
        slug = base_slug
        n = 2
        while slug in used_slugs:
            slug = f"{base_slug}-{n}"
            n += 1
        used_slugs.add(slug)

        name_en = human_name_from_folder(folder_name)
        new_rec = {
            "id": slug,
            "published": True,
            "recommended": False,
            "version": cat.get("version", "1.7"),
            "name_en": name_en,
            "name_ar": name_ar or name_en,
            "country_en": "",
            "country_ar": "",
            "rewaya_en": "Hafs 'an 'Asim",
            "rewaya_ar": "حفص عن عاصم",
            "style_en": "Murattal",
            "style_ar": "مرتل",
            "tone": "emerald",
            "surah_count": len(avail),
            "available_surahs": avail,
            "restoration_engine": "SAWT V6.2 Pro (48 kHz)",
            "sample_rate_hz": 48000,
            "master_format": "flac",
            "stream_format": "m4a" if m4a_avail else ("opus" if opus_avail else "flac"),
            "stream_available_surahs": m4a_avail if m4a_avail else (opus_avail if opus_avail else []),
            "refined_base_url": f"{master_base}/{REFINED_SUBFOLDER}" if refined_avail else None,
            "refined_available_surahs": refined_avail,
            "hf_folder": hf_folder,
            "master_base_url": master_base,
            "stream_base_url": (
                f"{master_base}/{M4A_SUBFOLDER}"
                if m4a_avail
                else (f"{master_base}/{OPUS_SUBFOLDER}" if opus_avail else None)
            ),
            "hf_tree_url": f"https://huggingface.co/datasets/{DATASET_REPO}/tree/main/{hf_folder}",
            "download_all_zip_url": build_zip_url(master_base, m4a_zips.get(folder_name)),
            "original_source_name": orig_source,
            "original_source_page": orig_page,
            "original_base_url": orig_base,
            "original_format": "mp3",
            "original_pad": orig_pad,
            "timing_base_url": timing_url,
            "timing_available_surahs": sorted(avail_set & timings.get(folder_name, set())),
            "slug": slug,
            "rewayah": "Hafs 'an 'Asim",
            "rewayah_ar": "حفص عن عاصم",
            "style": "Murattal",
            "theme": "emerald",
            "base_url": master_base,
            "is_default": False,
            "channels": 1,
        }
        updated_reciters.append(new_rec)
        changes.append(
            f"ADDED new reciter: {slug} ({len(avail)} surahs, stream={new_rec['stream_format']}, refined={len(refined_avail)}, timing={'YES' if timing_url else 'NO'})"
        )

    cat["reciters"] = updated_reciters

    if not changes:
        print("[4/4] Catalog is already 100% up to date — zero changes needed!")
        return

    today = datetime.date.today().isoformat()
    next_ver = bump_minor_version(cat.get("version", "1.22"))
    cat["version"] = next_ver
    cat["updated"] = today
    cat["updated_at"] = today
    for r in cat["reciters"]:
        r["version"] = next_ver

    print(f"\nDetected {len(changes)} change(s) -> bumping version to {next_ver}:")
    for c in changes:
        print("  -", c)

    if args.dry_run:
        print("\n[DRY RUN] No files written.")
        return

    write_static_api_files(cat, static_dir)
    print(f"\n[4/4] Updated web/api/v1/catalog.json and static API to v{next_ver}.")


if __name__ == "__main__":
    main()