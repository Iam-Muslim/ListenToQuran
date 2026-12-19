#!/usr/bin/env python3
"""
Listen2Quran — Unified Site Pipeline (1 file for both GitHub Actions & Cloudflare Pages).

You never need to run this on your PC:
  - GitHub Actions runs:   python3 scripts/build_and_sync.py sync [--force-timings]
      Scans Hugging Face Restored-Audios/ ONCE, updates web/api/v1/catalog.json,
      health.json, openapi.json, sitemap.xml, and (if timing files changed)
      shallow-clones & uploads Restored-Audios/_timings_bundle.zip (0 HF 429s).

  - Cloudflare Pages runs: python3 scripts/build_and_sync.py build
      Pure Python stdlib (no pip install). Generates per-reciter SEO HTMLs,
      web/api/v1/reciters/<slug>.json, web/timing/404.html, and extracts
      web/timing/<slug>/<001..114> from _timings_bundle.zip (1 HF request).
"""
import hashlib
import html as _html
import shutil
import subprocess
import tempfile
import urllib.error
import zipfile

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

CURATED_RECITER_OVERRIDES = {
    "abdulrahman-al-zawawi": {
        "name_en": "Abdulrahman Al-Zawawi",
        "name_ar": "عبدالرحمن الزواوي",
        "original_source_name": "Way2Quran",
        "timing_provider": "custom",
    },
    "ahmed-mandour": {
        "name_en": "Ahmed Mandour",
        "name_ar": "أحمد مندور",
        "original_source_name": "Listen2Quran Archive",
        "original_base_url": "https://huggingface.co/datasets/TheGreatQuran/Listen2Quran/resolve/main/Restored-Audios/ahmed-mandour/original",
        "original_pad": 3,
        "timing_provider": "custom",
    },
    "muhammad-abadh": {
        "name_en": "Mohammed Obadah",
        "name_ar": "محمد عبادة",
        "original_source_name": "Way2Quran",
        "timing_provider": "custom",
    },
    "amer-al-kazemi": {
        "name_en": "Amer Al-Kazemi",
        "name_ar": "عامر الكاظمي",
        "original_source_name": "Way2Quran",
        "timing_provider": "custom",
    },
    "fatih-sefercik": {
        "name_en": "Fatih Sefercik",
        "name_ar": "فاتح سفرجيك",
        "original_source_name": "Way2Quran",
        "timing_provider": "custom",
    },
    "muhammad-ahmed-badr": {
        "name_en": "Muhammad Ahmed Badr",
        "name_ar": "محمد أحمد بدر",
        "original_source_name": "Archive.org",
        "original_source_page": "https://archive.org/details/aaa002_20200aaa331_a202003a",
        "original_base_url": "https://archive.org/download/aaa002_20200aaa331_a202003a",
        "original_pad": 3,
        "timing_provider": "custom",
    },
    "abdulbaset-abdulsamad": {
        "name_en": "AbdulBaset AbdulSamad",
        "name_ar": "عبدالباسط عبدالصمد",
    },
    "abdulbaset-mujawwad": {
        "name_en": "AbdulBaset AbdulSamad (Mujawwad)",
        "name_ar": "عبدالباسط عبدالصمد (مجود)",
        "style": "Mujawwad",
        "style_en": "Mujawwad",
        "style_ar": "مجود",
        "timing_base_url": "https://api.mp3quran.net/v4/recitations/abdulbasit-abdulsamad/r1",
        "timing_provider": "mp3quran_v4",
    },
    "slaah-bukhatir": {
        "name_en": "Salah Bukhatir",
        "name_ar": "صلاح بو خاطر",
    },
    "salah-al-budair": {
        "name_en": "Salah Al Budair",
        "name_ar": "صلاح البدير",
    },
    "husary": {
        "original_source_name": "MP3Quran",
        "original_source_page": "https://mp3quran.net",
        "original_base_url": "https://cdn.mp3quran.net/audio/mahmoud-husary/r1",
        "original_pad": 3,
        "timing_base_url": "https://api.mp3quran.net/v4/recitations/mahmoud-husary/r1",
        "timing_provider": "mp3quran_v4",
    },
    "minshawi": {
        "original_source_name": "MP3Quran",
        "original_source_page": "https://mp3quran.net",
        "original_base_url": "https://cdn.mp3quran.net/audio/muhammad-minshawi/r1",
        "original_pad": 3,
        "timing_base_url": "https://api.mp3quran.net/v4/recitations/muhammad-minshawi/r1",
        "timing_provider": "mp3quran_v4",
    },
    "yasser-al-dosari": {
        "timing_base_url": "https://api.mp3quran.net/v4/recitations/yasser-dosari/r1",
        "timing_provider": "mp3quran_v4",
    },
}

EXCLUDED_FOLDERS = {
    "_timings_bundle.zip",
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



def write_static_api_files(cat: dict, static_dir: Path, origin: str = "https://listen2quraan.pages.dev"):
    """Regenerates all pre-static JSON files in web/api/v1/ so catalog, health, and reciters stay 100% in sync."""
    suwar_path = static_dir / "suwar.json"
    suwar = json.loads(suwar_path.read_text(encoding="utf-8")).get("suwar", []) if suwar_path.is_file() else []
    published = [r for r in (cat.get("reciters") or []) if r and r.get("published") is not False]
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
        has_timing = bool(timing_avail)
        orig_src_lower = str(r.get("original_source_name") or "").strip().lower()
        existing_tp = r.get("timing_provider")
        timing_provider = (
            None if not has_timing else (
                "mp3quran_v4" if (timing_base and "mp3quran.net" in timing_base) else (
                    "quran_com_v4" if (timing_base and "quran.com" in timing_base) else (
                        existing_tp if existing_tp in ("mp3quran_v4", "quran_com_v4", "custom") else (
                            "mp3quran_v4" if orig_src_lower == "mp3quran" else (
                                "quran_com_v4" if orig_src_lower == "quran.com" else "custom"
                            )
                        )
                    )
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
        if timing_base:
            summary["timing_base_url"] = timing_base
        summaries.append(summary)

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
    prev_timings_hash = None
    health_file = static_dir / "health.json"
    if health_file.is_file():
        try:
            prev_timings_hash = json.loads(health_file.read_text(encoding="utf-8")).get("timings_bundle_hash")
        except Exception:
            prev_timings_hash = None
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
    if prev_timings_hash:
        health_obj["timings_bundle_hash"] = prev_timings_hash
    (static_dir / "catalog.json").write_bytes(json.dumps(catalog_obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    health_file.write_bytes(json.dumps(health_obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))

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
                    "description": "Poll on app startup; re-fetch /api/v1/catalog.json when `version` changes and invalidate cached /timing/* files when `timings_bundle_hash` changes.",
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
                    "description": "Direct static CDN JSON (HTTP 200, Brotli-compressed, CORS *, zero redirects). Cache locally on disk/Cache API and invalidate when /api/v1/health.json `timings_bundle_hash` changes; same schema for every timed reciter (`letters` included when available).",
                    "parameters": [
                        {"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}},
                        {"name": "surah_padded", "in": "path", "required": True, "schema": {"type": "string", "pattern": "^[0-9]{3}$", "example": "001"}},
                    ],
                    "responses": {
                        "200": {
                            "description": "Unified timing JSON (direct static CDN response)",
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
    # Per-reciter SEO HTML, reciters/*.json, and static /timing/* are generated at Cloudflare Pages build time via scripts/build_pages.py

    print(f"Synced static API: catalog.json, health.json, openapi.json, sitemap.xml ({len(summaries)} reciters; HTML, reciters/*.json & timing built at deploy time)")


CANONICAL_CATALOG_URL = "https://listen2quraan.pages.dev/api/v1/catalog.json"



def cmd_sync(args):

    static_dir = Path(__file__).resolve().parent.parent / "web" / "api" / "v1"
    local_catalog_path = static_dir / "catalog.json"
    if not local_catalog_path.is_file():
        cwd_catalog_path = Path.cwd() / "web" / "api" / "v1" / "catalog.json"
        if cwd_catalog_path.is_file():
            static_dir = cwd_catalog_path.parent
            local_catalog_path = cwd_catalog_path

    # 1. Load master catalog.json from local repo (or fall back to live canonical API when run standalone)
    if local_catalog_path.is_file():
        print(f"[1/4] Loading master catalog from {local_catalog_path}...")
        cat = json.loads(local_catalog_path.read_text(encoding="utf-8"))
    else:
        print(f"[1/4] Local catalog not found at {local_catalog_path}; fetching {CANONICAL_CATALOG_URL}...")
        cat = json.loads(http_get_text(CANONICAL_CATALOG_URL, timeout=25))
        static_dir.mkdir(parents=True, exist_ok=True)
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
    timing_entries = []
    bundle_exists = False
    bundle_repo_path = f"{HF_ROOT_FOLDER}/_timings_bundle.zip"
    prefix = HF_ROOT_FOLDER.strip("/") + "/"
    for e in entries:
        p = getattr(e, "path", "")
        sz = getattr(e, "size", 0) or 0
        if not p.startswith(prefix):
            continue
        parts = p[len(prefix):].split("/")
        folder_name = parts[0]
        if p == bundle_repo_path:
            bundle_exists = True
            continue
        if folder_name in EXCLUDED_FOLDERS or folder_name.endswith("-mp3q"):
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
                timing_entries.append((p, getattr(e, "blob_id", "") or "", sz))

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
        if folder_name in EXCLUDED_FOLDERS or folder_name.endswith("-mp3q"):
            changes.append(f"Removed excluded/staging reciter: {rec['slug']}")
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
        ovr = CURATED_RECITER_OVERRIDES.get(rec.get("slug") or rec.get("id") or folder_name)
        if ovr:
            for k, v in ovr.items():
                if rec.get(k) != v:
                    changes.append(f"{rec.get('slug') or rec.get('id')}: {k} -> {v}")
                    rec[k] = v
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
                if "mp3quran.net" in orig_base.lower():
                    orig_source = "MP3Quran"
                    timing_url, name_ar = lookup_mp3quran_v4_by_server(orig_base)
                elif "way2quran.com" in orig_base.lower():
                    orig_source = "Way2Quran"
                else:
                    orig_source = "Custom"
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
        ovr = CURATED_RECITER_OVERRIDES.get(slug)
        if ovr:
            new_rec.update(ovr)
        updated_reciters.append(new_rec)
        changes.append(
            f"ADDED new reciter: {slug} ({len(avail)} surahs, stream={new_rec['stream_format']}, refined={len(refined_avail)}, timing={len(new_rec['timing_available_surahs'])})"
        )

    cat["reciters"] = updated_reciters

    if not changes:
        print("[4/4] Catalog is already 100% up to date — zero catalog changes.")
    else:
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
            print("\n[DRY RUN] No catalog files written.")
        else:
            write_static_api_files(cat, static_dir)
            print(f"\n[4/4] Updated web/api/v1/catalog.json and static API to v{next_ver}.")

    if not args.dry_run:
        _sync_timings_bundle(
            api=api,
            token=token,
            health_path=static_dir / "health.json",
            timing_entries=timing_entries,
            bundle_exists=bundle_exists,
            force=bool(getattr(args, "force_timings", False)),
        )
    return


# ---------------------------------------------------------------------------
# Timing Bundle Builder (GitHub Actions — 1-request shallow git clone, 0 429s)
# ---------------------------------------------------------------------------
LFS_POINTER_PREFIX = b"version https://git-lfs.github.com/spec/v1"


def _clone_timings_shallow(dest_dir: Path, token: str) -> None:
    env = os.environ.copy()
    env["GIT_LFS_SKIP_SMUDGE"] = "1"
    env["GIT_TERMINAL_PROMPT"] = "0"
    clone_url = f"https://huggingface.co/datasets/{DATASET_REPO}"
    cmd = ["git"]
    if token:
        cmd += ["-c", f"http.extraHeader=Authorization: Bearer {token}"]
    cmd += ["clone", "--depth", "1", "--single-branch", clone_url, str(dest_dir)]
    res = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"git clone failed (exit {res.returncode}): {res.stderr.strip()}")


def _sync_timings_bundle(*, api, token: str, health_path: Path, timing_entries: list, bundle_exists: bool, force: bool = False) -> None:
    if not token:
        print("ERROR: HF_TOKEN secret is required to build/upload Restored-Audios/_timings_bundle.zip.", file=sys.stderr)
        sys.exit(1)

    timing_entries = sorted(timing_entries, key=lambda x: x[0])
    print(f"[timing] Found {len(timing_entries)} timing files (bundle on HF: {bundle_exists}).")
    if not timing_entries:
        print("ERROR: Found 0 timing files on Hugging Face; aborting.", file=sys.stderr)
        sys.exit(1)

    h = hashlib.sha256()
    for p, blob_id, size in timing_entries:
        h.update(f"{p}|{blob_id}|{size}\n".encode("utf-8"))
    fingerprint = h.hexdigest()[:16]

    health_data = json.loads(health_path.read_text(encoding="utf-8")) if health_path.is_file() else None
    prev_hash = health_data.get("timings_bundle_hash") if health_data else None

    if not force and bundle_exists and prev_hash == fingerprint:
        print(f"[timing] Unchanged (hash={fingerprint}) -> skipping _timings_bundle.zip rebuild.")
        return

    from huggingface_hub import hf_hub_download
    bundle_repo_path = f"{HF_ROOT_FOLDER}/_timings_bundle.zip"
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        repo_dir = tmp_dir / "repo"
        print(f"[timing] Shallow-cloning {DATASET_REPO} (GIT_LFS_SKIP_SMUDGE=1, 1 request) for {len(timing_entries)} files (hash={fingerprint})...")
        _clone_timings_shallow(repo_dir, token)

        zip_out = tmp_dir / "_timings_bundle.zip"
        lfs_fallbacks = 0
        packed = 0
        with zipfile.ZipFile(zip_out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for repo_path, _, _ in timing_entries:
                parts = repo_path.split("/")
                arcname = f"{parts[1]}/{parts[3]}"
                local_file = repo_dir / repo_path
                raw = local_file.read_bytes() if local_file.is_file() else b""
                if not raw or raw.startswith(LFS_POINTER_PREFIX):
                    dl_path = hf_hub_download(
                        repo_id=DATASET_REPO,
                        repo_type="dataset",
                        filename=repo_path,
                        token=token,
                        local_dir=str(tmp_dir / "lfs_dl"),
                    )
                    raw = Path(dl_path).read_bytes()
                    lfs_fallbacks += 1
                zf.writestr(arcname, raw)
                packed += 1

        mb = zip_out.stat().st_size / 1024 / 1024
        print(f"[timing] Uploading {bundle_repo_path} ({mb:.2f} MB, {packed} files, {lfs_fallbacks} LFS fallbacks)...")
        api.upload_file(
            path_or_fileobj=str(zip_out),
            path_in_repo=bundle_repo_path,
            repo_id=DATASET_REPO,
            repo_type="dataset",
            commit_message=f"chore(timing): update _timings_bundle.zip ({packed} files, {fingerprint})",
        )

    if health_data is not None:
        health_data["timings_bundle_hash"] = fingerprint
        health_path.write_bytes(json.dumps(health_data, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
        print(f"[timing] Stamped timings_bundle_hash={fingerprint} into web/api/v1/health.json.")


# ---------------------------------------------------------------------------
# Cloudflare Pages Static Builder (pure Python stdlib — 0 pip installs)
# ---------------------------------------------------------------------------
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
            req = urllib.request.Request(url, headers={"User-Agent": "Listen2Quran-Pages-Build/1.0"})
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
            print(f"[build] Retry {attempt}/{attempts} fetching timing bundle in {delay}s ({last_err})...", file=sys.stderr)
            time.sleep(delay)
    print(
        f"ERROR: Could not fetch required timing bundle from {url} ({last_err}). "
        "Run the 'Sync Catalog & Static API' workflow once with HF_TOKEN set so Restored-Audios/_timings_bundle.zip exists on Hugging Face.",
        file=sys.stderr,
    )
    sys.exit(1)


def extract_static_timings(web_root: Path, bundle_source: str | Path | None = None) -> int:
    timing_root = web_root / "timing"
    if timing_root.exists():
        shutil.rmtree(timing_root)
    timing_root.mkdir(parents=True, exist_ok=True)
    (timing_root / "404.html").write_text(TIMING_404_BODY, encoding="utf-8")

    if os.environ.get("L2Q_SKIP_TIMINGS") == "1":
        print("[build] L2Q_SKIP_TIMINGS=1 -> skipping static timing extraction (404.html written).")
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

    print(f"[build] Extracted {extracted} static timing files + 404.html into {timing_root}")
    return extracted


def build_site(web_root: Path, bundle_source: str | Path | None = None) -> None:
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

    print(f"[build] Generated {html_count} SEO HTML pages + {json_count} reciter JSONs in {web_root}")
    extract_static_timings(web_root, bundle_source=bundle_source)


def main():
    parser = argparse.ArgumentParser(description="Listen2Quran unified CI sync & Cloudflare Pages static builder")
    sub = parser.add_subparsers(dest="command", required=True)

    p_sync = sub.add_parser("sync", help="Scan Hugging Face once, update catalog/API metadata, and rebuild _timings_bundle.zip if changed")
    p_sync.add_argument("--dry-run", action="store_true", help="Preview catalog changes without writing files")
    p_sync.add_argument("--force-timings", action="store_true", help="Force rebuild of _timings_bundle.zip even if hash matches")

    sub.add_parser("build", help="Generate SEO HTMLs, reciter JSONs, and extract static /timing/* for Cloudflare Pages")

    args = parser.parse_args()
    if args.command == "sync":
        cmd_sync(args)
    elif args.command == "build":
        web_root = Path(__file__).resolve().parent.parent / "web"
        build_site(web_root)


if __name__ == "__main__":
    main()
