#!/usr/bin/env python3
"""
Listen2Quran — site pipeline, used by both GitHub Actions and Cloudflare Pages.

  sync   (GitHub Actions)   Scan Restored-Audios/ on Hugging Face once and update catalog.json,
                            health.json, openapi.json and sitemap.xml, but only when the data really
                            changed. Rebuild _timings_bundle.zip when timing files changed.
  build  (Cloudflare Pages) Pure stdlib. Generate the per-reciter SEO pages, reciters/<slug>.json,
                            and the static /timing/<slug>/<001..114> files from the bundle.
"""
import argparse
import copy
import datetime
import hashlib
import html
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from urllib.parse import quote

# ============================= CONFIG =============================
SITE_ORIGIN = "https://listen2quran.app"
API_ORIGIN = "https://listen2quraan.pages.dev"
DATASET_REPO = "TheGreatQuran/Listen2Quran"
DATASET_URL = f"https://huggingface.co/datasets/{DATASET_REPO}"
HF_ROOT_FOLDER = "Restored-Audios"
BUNDLE_PATH = f"{HF_ROOT_FOLDER}/_timings_bundle.zip"
MP3QURAN_API_BASE = "https://api.mp3quran.net"
WEB_ROOT = Path(__file__).resolve().parent.parent / "web"
API_DIR = WEB_ROOT / "api" / "v1"

# (subfolder, extension) -> (kind, smallest size in bytes that counts as a real file)
FILE_KINDS = {
    ("", ".flac"): ("flac", 10_000),
    ("flac_refined", ".flac"): ("refined", 10_000),
    ("m4a", ".m4a"): ("m4a", 5_000),
    ("opus", ".opus"): ("opus", 5_000),
    ("timing", ".json"): ("timing", 50),
}
AUDIO_KINDS = ("flac", "refined", "m4a", "opus")
MIN_ZIP_BYTES = 100_000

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

EXCLUDED_FOLDERS = {"AbdulBaset_AbdulSamad_Murattal"}
# Page names the site itself uses, so a reciter can never overwrite them.
RESERVED_SLUGS = {"api", "audio", "timing", "css", "js", "assets", "compare", "docs", "index"}
# ==================================================================

UA = "Mozilla/5.0 (compatible; Listen2Quran-CatalogSync/2.2)"
_MP3QURAN_RECITATIONS_CACHE = None


def fail(message: str) -> None:
    print(f"ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def write_json(path: Path, data) -> None:
    path.write_bytes(json.dumps(data, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))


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


def clean_folder_name(folder_name: str) -> str:
    cleaned = re.sub(r"_Rewayat_.*$", "", folder_name, flags=re.IGNORECASE)
    return re.sub(r"_Murattal$", "", cleaned, flags=re.IGNORECASE)


def slugify_folder(folder_name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", clean_folder_name(folder_name).lower()).strip("-")


def human_name_from_folder(folder_name: str) -> str:
    return " ".join(w.capitalize() for w in re.sub(r"[_-]+", " ", clean_folder_name(folder_name)).split())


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


def index_tree(entries) -> tuple[dict, list, bool]:
    """Groups the Hugging Face tree into {folder: {kind: {surah numbers}, "zip": name}}."""
    folders, timing_entries, bundle_exists = {}, [], False
    for e in entries:
        path, size = getattr(e, "path", ""), getattr(e, "size", 0) or 0
        if path == BUNDLE_PATH:
            bundle_exists = True
            continue
        parts = path.split("/")
        if parts[0] != HF_ROOT_FOLDER or len(parts) not in (3, 4):
            continue
        folder, sub, name = parts[1], parts[2] if len(parts) == 4 else "", parts[-1]
        if folder in EXCLUDED_FOLDERS or folder.endswith("-mp3q"):
            continue
        stem, ext = Path(name).stem, Path(name).suffix.lower()
        files = folders.setdefault(folder, {k: set() for k, _ in FILE_KINDS.values()} | {"zip": None})
        if sub == "m4a" and ext == ".zip" and size >= MIN_ZIP_BYTES:
            if files["zip"] is None or name == f"{folder}.zip":
                files["zip"] = name
            continue
        kind, min_size = FILE_KINDS.get((sub, ext), (None, 0))
        if kind and size >= min_size and stem.isdigit() and 1 <= int(stem) <= 114:
            files[kind].add(int(stem))
            if kind == "timing":
                timing_entries.append((path, getattr(e, "blob_id", "") or "", size))
    return {k: v for k, v in folders.items() if any(v[a] for a in AUDIO_KINDS)}, timing_entries, bundle_exists


def media_fields(folder: str, files: dict) -> dict:
    """Every catalog field that is derived from the files present in one reciter folder."""
    base = f"{DATASET_URL}/resolve/main/{HF_ROOT_FOLDER}/{folder}"
    avail = set().union(*(files[k] for k in AUDIO_KINDS))
    stream = next((k for k in ("m4a", "opus") if files[k]), None)
    return {
        "master_base_url": base,
        "master_format": "flac",
        "hf_tree_url": f"{DATASET_URL}/tree/main/{HF_ROOT_FOLDER}/{folder}",
        "available_surahs": sorted(avail),
        "stream_base_url": f"{base}/{stream}" if stream else None,
        "stream_format": stream or "flac",
        "stream_available_surahs": sorted(files[stream]) if stream else [],
        "refined_base_url": f"{base}/flac_refined" if files["refined"] else None,
        "refined_available_surahs": sorted(files["refined"]),
        "download_all_zip_url": f"{base}/m4a/{quote(files['zip'])}?download=true" if files["zip"] else None,
        "timing_available_surahs": sorted(avail & files["timing"]),
    }


def new_reciter(folder: str, slug: str) -> dict:
    """Metadata for a folder that is not in the catalog yet, read from its ATTRIBUTION.txt when present."""
    orig_base = orig_source = orig_page = timing_url = name_ar = None
    orig_pad = 3
    try:
        text = http_get_text(f"{DATASET_URL}/resolve/main/{HF_ROOT_FOLDER}/{folder}/ATTRIBUTION.txt", timeout=15)
        server = re.search(r"server=(https?://[^\s\)]+)", text)
        quran_com = re.search(r"https?://quran\.com/reciters/(\d+)", text)
        if server:
            orig_base = server.group(1).rstrip("/")
            if "mp3quran.net" in orig_base.lower():
                orig_source = "MP3Quran"
                timing_url, name_ar = lookup_mp3quran_v4_by_server(orig_base)
            else:
                orig_source = "Way2Quran" if "way2quran.com" in orig_base.lower() else "Custom"
        elif quran_com:
            orig_source = "Quran.com"
            orig_page = quran_com.group(0).replace("http://", "https://")
            orig_base, orig_pad, timing_url = lookup_quran_com_metadata(quran_com.group(1))
    except Exception as e:
        print(f"  ! {folder}: no usable ATTRIBUTION.txt ({e})")
    name_en = human_name_from_folder(folder)
    return {
        "id": slug,
        "slug": slug,
        "name_en": name_en,
        "name_ar": name_ar or name_en,
        "rewayah": "Hafs 'an 'Asim",
        "rewayah_ar": "حفص عن عاصم",
        "style": "Murattal",
        "original_source_name": orig_source,
        "original_source_page": orig_page,
        "original_base_url": orig_base,
        "original_pad": orig_pad,
        "timing_base_url": timing_url,
    }


def timing_provider(r: dict, timing_base: str | None) -> str | None:
    if not r.get("timing_available_surahs"):
        return None
    if timing_base and "mp3quran.net" in timing_base:
        return "mp3quran_v4"
    if timing_base and "quran.com" in timing_base:
        return "quran_com_v4"
    if r.get("timing_provider") in ("mp3quran_v4", "quran_com_v4", "custom"):
        return r["timing_provider"]
    source = str(r.get("original_source_name") or "").strip().lower()
    return {"mp3quran": "mp3quran_v4", "quran.com": "quran_com_v4"}.get(source, "custom")


def summarize(r: dict) -> dict:
    """The public catalog entry of one reciter. Running it on its own output changes nothing."""
    slug = r.get("slug") or r["id"]
    avail = r.get("available_surahs") or list(range(1, 115))
    stream_base = (r.get("stream_base_url") or "").rstrip("/")
    stream_fmt = (r.get("stream_format") or "m4a").lstrip(".").lower()
    hf_tree = (r.get("hf_tree_url") or "").rstrip("/")
    timing_base = normalize_mp3quran_url(r.get("timing_base_url")) or None
    timing_avail = r.get("timing_available_surahs") or []
    stream_avail = r.get("stream_available_surahs")
    summary = {
        "id": r["id"],
        "slug": slug,
        "name": r.get("name_en", ""),
        "name_en": r.get("name_en", ""),
        "name_ar": r.get("name_ar", ""),
        "country": r.get("country_en") or r.get("country_ar") or "",
        "country_en": r.get("country_en") or "",
        "country_ar": r.get("country_ar") or "",
        "rewayah": r.get("rewayah") or "",
        "rewayah_ar": r.get("rewayah_ar") or "",
        "style": r.get("style") or "",
        "theme": r.get("theme") or "emerald",
        "recommended": bool(r.get("recommended")),
        "is_default": bool(r.get("is_default")),
        "server": f"{API_ORIGIN}/audio/{slug}/",
        "stream_base_url": stream_base,
        "refined_base_url": (r.get("refined_base_url") or "").rstrip("/") or None,
        "refined_available_surahs": r.get("refined_available_surahs") or [],
        "master_base_url": (r.get("master_base_url") or "").rstrip("/"),
        "master_format": (r.get("master_format") or "flac").lstrip(".").lower(),
        "hf_tree_url": f"{hf_tree.removesuffix(f'/{stream_fmt}')}/{stream_fmt}" if (stream_base and hf_tree) else hf_tree,
        "download_all_zip_url": r.get("download_all_zip_url"),
        "has_timing": bool(timing_avail),
        "timing_provider": timing_provider(r, timing_base),
        "timing_available_surahs": timing_avail,
        "surah_total": len(avail),
        "surah_list": ",".join(str(x) for x in avail),
        "available_surahs": avail,
        "stream_available_surahs": stream_avail if isinstance(stream_avail, list) else (avail if stream_base else []),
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
    return summary


def write_openapi(cat: dict, health: dict) -> None:
    """Writes openapi.json (shown on /docs) from the published catalog and health data."""
    origin, version, updated, pipeline = (cat[k] for k in ("base_url", "version", "updated", "pipeline"))
    summaries, suwar, total_surahs = cat["reciters"], cat["suwar"], cat["total_surahs"]
    sample_rec = summaries[0]
    slug_param = {"name": "slug", "in": "path", "required": True, "schema": {"type": "string", "example": "yasser-al-dosari"}}
    surah_param = {"name": "surah_padded", "in": "path", "required": True, "schema": {"type": "string", "pattern": "^[0-9]{3}$", "example": "001"}}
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
                f"Best Practices: Always use permanent {origin} endpoints (never hardcode redirect targets, which expire after 1 hour), stream audio directly from client devices (no backend proxy), "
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
                                "url_templates": cat["url_templates"],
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
                    "parameters": [slug_param],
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
                            "content": {"application/json": {"example": health}},
                        }
                    },
                }
            },
            "/audio/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Audio"],
                    "summary": "Stream fast-start .m4a audio (HTTP 302 -> HTTP 206 seeking)",
                    "description": "Pass directly to client players (HTML5 <audio>, Flutter just_audio, ExoPlayer, AVPlayer) rather than proxying through a backend server. Always zero-pad surah to 3 digits (001-114), verify `reciter.stream_available_surahs`, and commit seek() on slider release. "
                                   "This URL never expires, but the CDN link it redirects to stops working (HTTP 403) after 1 hour: if a long surah fails partway, load this URL again and continue from the same second.",
                    "parameters": [slug_param, surah_param],
                    "responses": {"302": {"description": "Redirect to CDN .m4a audio file"}, "404": {"description": "Surah not available for reciter"}},
                }
            },
            "/audio/flac/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Audio"],
                    "summary": "Stream or download lossless 48 kHz .flac master",
                    "parameters": [slug_param, surah_param],
                    "responses": {"302": {"description": "Redirect to CDN .flac master"}, "404": {"description": "Surah not available"}},
                }
            },
            "/audio/download/{slug}/{surah_padded}": {
                "get": {
                    "tags": ["Audio"],
                    "summary": "Download .m4a with Content-Disposition: attachment",
                    "parameters": [slug_param, surah_param],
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
                    "parameters": [slug_param, surah_param],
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
    write_json(WEB_ROOT / "openapi.json", openapi_spec)


def write_static_api_files(cat: dict, summaries: list) -> None:
    """Writes catalog.json, health.json, openapi.json and sitemap.xml from one source of truth."""
    origin = API_ORIGIN
    suwar = json.loads((API_DIR / "suwar.json").read_text(encoding="utf-8"))["suwar"]
    version, updated, pipeline = (str(cat.get(k) or "") for k in ("version", "updated", "pipeline"))
    total_surahs = sum(s["surah_total"] for s in summaries)

    catalog_obj = {
        "version": version,
        "updated": updated,
        "pipeline": pipeline,
        "base_url": origin,
        "source_dataset": DATASET_URL,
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
    health_file = API_DIR / "health.json"
    timings_hash = json.loads(health_file.read_text(encoding="utf-8")).get("timings_bundle_hash") if health_file.is_file() else None
    health_obj = {
        "status": "ok",
        "base_url": origin,
        "version": version,
        "updated": updated,
        "catalog_source": "static-edge",
        "total_reciters": len(summaries),
        "total_surahs": total_surahs,
        "source_dataset": DATASET_URL,
    }
    if timings_hash:
        health_obj["timings_bundle_hash"] = timings_hash
    write_json(API_DIR / "catalog.json", catalog_obj)
    write_json(health_file, health_obj)

    write_openapi(catalog_obj, health_obj)

    pages = ["", "compare", "api", "docs", *(s["slug"] for s in summaries)]
    (WEB_ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{SITE_ORIGIN}/{page}</loc><lastmod>{updated}</lastmod></url>\n" for page in pages)
        + "</urlset>\n",
        encoding="utf-8",
        newline="\n",
    )


def describe_changes(old: list, new: list) -> list[str]:
    """Human-readable differences between two published reciter lists (empty when nothing changed)."""
    before, after = {r["slug"]: r for r in old}, {r["slug"]: r for r in new}
    short = lambda v: f"{len(v)} surahs" if isinstance(v, list) else repr(v)
    changes = [f"REMOVED {slug}" for slug in before if slug not in after]
    for slug, rec in after.items():
        prev = before.get(slug)
        if prev is None:
            changes.append(f"ADDED {slug} ({rec['surah_total']} surahs, stream={rec['stream_format']})")
            continue
        changes += [
            f"{slug}: {key} {short(prev.get(key))} -> {short(rec.get(key))}"
            for key in dict.fromkeys([*rec, *prev])
            if prev.get(key) != rec.get(key) and key not in ("name", "country", "surah_list", "surah_total")
        ]
    if not changes and old != new:
        changes.append("derived fields or order changed")
    return changes


def cmd_sync(args) -> None:
    from huggingface_hub import HfApi

    print("[1/4] Loading web/api/v1/catalog.json...")
    cat = json.loads((API_DIR / "catalog.json").read_text(encoding="utf-8"))
    published = copy.deepcopy(cat["reciters"])

    print(f"[2/4] Scanning {HF_ROOT_FOLDER}/ on Hugging Face...")
    token = os.environ.get("HF_TOKEN", "").strip()
    api = HfApi(token=token or None)
    folders, timing_entries, bundle_exists = index_tree(scan_hf_tree(api))
    if not folders:
        raise RuntimeError("Safety abort: HF scan returned 0 reciter folders — refusing to wipe catalog.json!")

    print(f"[3/4] Syncing {len(folders)} active reciter folder(s)...")
    reciters, seen, used_slugs = [], set(), set()
    for rec in cat["reciters"]:  # existing reciters keep their order and curated metadata
        folder = rec["master_base_url"].rstrip("/").rsplit("/", 1)[-1]
        if folder in folders:
            seen.add(folder)
            used_slugs.add(rec["slug"])
            reciters.append((folder, rec))
    for folder in sorted(set(folders) - seen):
        base_slug = slug = slugify_folder(folder) or "reciter"
        n = 2
        while slug in used_slugs or slug in RESERVED_SLUGS:
            slug, n = f"{base_slug}-{n}", n + 1
        used_slugs.add(slug)
        if slug != folder:
            print(f"  ! Folder '{folder}' must be renamed to '{slug}' on Hugging Face, or /audio/{slug}/* will return 404")
        reciters.append((folder, new_reciter(folder, slug)))

    summaries = []
    for folder, rec in reciters:
        rec.update(media_fields(folder, folders[folder]))
        rec.update(CURATED_RECITER_OVERRIDES.get(rec["slug"], {}))
        if rec["name_en"] == rec["name_en"].lower():
            rec["name_en"] = " ".join(w.capitalize() for w in rec["name_en"].split())
        summaries.append(summarize(rec))

    # Compare what is published, not how it was computed: the version (which makes every client
    # re-download the catalog) only moves when the public data really changed.
    changes = describe_changes(published, summaries)
    if not changes:
        print("[4/4] Catalog is already up to date.")
    else:
        cat["version"] = bump_minor_version(cat.get("version"))
        cat["updated"] = datetime.date.today().isoformat()
        print(f"[4/4] {len(changes)} change(s) -> version {cat['version']}:")
        print("\n".join(f"  - {c}" for c in changes))
        if not args.dry_run:
            write_static_api_files(cat, summaries)
    if args.dry_run:
        print("[DRY RUN] No files written.")
    else:
        sync_timings_bundle(api, token, timing_entries, bundle_exists, force=args.force_timings)


# ---------------------------------------------------------------------------
# Timing Bundle Builder (GitHub Actions — 1-request shallow git clone, 0 429s)
# ---------------------------------------------------------------------------
LFS_POINTER_PREFIX = b"version https://git-lfs.github.com/spec/v1"


def clone_timings_shallow(dest_dir: Path, token: str) -> None:
    # The token travels in the environment, never on the command line where other processes can read it.
    env = os.environ | {
        "GIT_LFS_SKIP_SMUDGE": "1",
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_CONFIG_COUNT": "1",
        "GIT_CONFIG_KEY_0": "http.extraHeader",
        "GIT_CONFIG_VALUE_0": f"Authorization: Bearer {token}",
    }
    cmd = ["git", "clone", "--depth", "1", "--single-branch", DATASET_URL, str(dest_dir)]
    res = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"git clone failed (exit {res.returncode}): {res.stderr.strip()}")


def sync_timings_bundle(api, token: str, timing_entries: list, bundle_exists: bool, force: bool = False) -> None:
    if not token:
        fail(f"HF_TOKEN secret is required to build/upload {BUNDLE_PATH}.")
    if not timing_entries:
        fail("Found 0 timing files on Hugging Face; aborting.")
    timing_entries = sorted(timing_entries)
    fingerprint = hashlib.sha256(
        "".join(f"{path}|{blob_id}|{size}\n" for path, blob_id, size in timing_entries).encode("utf-8")
    ).hexdigest()[:16]
    health_path = API_DIR / "health.json"
    health = json.loads(health_path.read_text(encoding="utf-8"))
    if not force and bundle_exists and health.get("timings_bundle_hash") == fingerprint:
        print(f"[timing] {len(timing_entries)} files unchanged (hash={fingerprint}) -> bundle is up to date.")
        return

    from huggingface_hub import hf_hub_download
    with tempfile.TemporaryDirectory() as tmp:
        repo_dir, zip_out = Path(tmp) / "repo", Path(tmp) / "_timings_bundle.zip"
        print(f"[timing] Shallow-cloning {DATASET_REPO} for {len(timing_entries)} files (hash={fingerprint})...")
        clone_timings_shallow(repo_dir, token)
        with zipfile.ZipFile(zip_out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for repo_path, _, _ in timing_entries:
                local_file = repo_dir / repo_path
                raw = local_file.read_bytes() if local_file.is_file() else b""
                if not raw or raw.startswith(LFS_POINTER_PREFIX):
                    raw = Path(hf_hub_download(
                        repo_id=DATASET_REPO, repo_type="dataset", filename=repo_path, token=token, local_dir=f"{tmp}/lfs",
                    )).read_bytes()
                _, folder, _, name = repo_path.split("/")
                zf.writestr(f"{folder}/{name}", raw)
        print(f"[timing] Uploading {BUNDLE_PATH} ({zip_out.stat().st_size / 1048576:.2f} MB)...")
        api.upload_file(
            path_or_fileobj=str(zip_out),
            path_in_repo=BUNDLE_PATH,
            repo_id=DATASET_REPO,
            repo_type="dataset",
            commit_message=f"chore(timing): update _timings_bundle.zip ({len(timing_entries)} files, {fingerprint})",
        )
    health["timings_bundle_hash"] = fingerprint
    write_json(health_path, health)
    print(f"[timing] Stamped timings_bundle_hash={fingerprint} into health.json.")


# ---------------------------------------------------------------------------
# Cloudflare Pages Static Builder (pure Python stdlib — 0 pip installs)
# ---------------------------------------------------------------------------
TIMINGS_BUNDLE_URL = os.environ.get("L2Q_TIMINGS_BUNDLE_URL", f"{DATASET_URL}/resolve/main/{BUNDLE_PATH}")
NOT_FOUND_BODY = '{"error":"not_found","status":404}\n'


def stamp_asset_versions() -> None:
    """Sets every ?v= to a hash of its file, so browsers may keep files for a year yet always get changes."""
    def digest(data: bytes) -> bytes:
        return hashlib.sha256(data.replace(b"\r\n", b"\n")).hexdigest()[:8].encode()

    def stamp(m: re.Match) -> bytes:
        return m[1] + b"?v=" + digest((WEB_ROOT / m[1].decode()[1:]).read_bytes())

    # In dependency order: index.html and sw.js need the final app.js and style.css.
    for name in ("css/style.css", "js/app.js", "manifest.webmanifest", "docs.html", "index.html", "sw.js"):
        path = WEB_ROOT / name
        old = path.read_bytes()
        new = re.sub(rb"""(?<=["'(])(/(?:assets|css|js)/[\w./-]+)\?v=\w+""", stamp, old)
        cache_name = rb"(?<=listen2quran-shell-)\w+"
        new = re.sub(cache_name, digest(re.sub(cache_name, b"", new)), new)
        if new != old:
            path.write_bytes(new)


def write_page(template: str, page: str, title: str, og_title: str, description: str) -> None:
    """Writes web/<page>.html, which Cloudflare serves at /<page> with no redirect."""
    url = f"{SITE_ORIGIN}/{page}"
    for pattern, value in (
        (r"(<title>)[^<]*(</title>)", title),
        (r'(<meta name="description" content=")[^"]*(")', description),
        (r'(<meta property="og:title" content=")[^"]*(")', og_title),
        (r'(<meta property="og:description" content=")[^"]*(")', description),
        (r'(<meta property="og:url" content=")[^"]*(")', url),
        (r'(<link rel="canonical" href=")[^"]*(")', url),
    ):
        template, n = re.subn(pattern, lambda m: m.group(1) + html.escape(value) + m.group(2), template, count=1)
        if n != 1:
            fail(f"index.html no longer matches {pattern}")
    (WEB_ROOT / f"{page}.html").write_text(template, encoding="utf-8", newline="\n")


def load_timings_bundle(attempts: int = 3) -> bytes:
    if not TIMINGS_BUNDLE_URL.startswith("https://"):
        return Path(TIMINGS_BUNDLE_URL).read_bytes()
    for attempt in range(1, attempts + 1):
        try:
            req = urllib.request.Request(TIMINGS_BUNDLE_URL, headers={"User-Agent": "Listen2Quran-Pages-Build/1.0"})
            with urllib.request.urlopen(req, timeout=90) as resp:
                return resp.read()
        except Exception as e:
            error = e
            if isinstance(e, urllib.error.HTTPError) and e.code == 404:
                break
            print(f"[build] Attempt {attempt}/{attempts} to fetch the timing bundle failed: {e}", file=sys.stderr)
            time.sleep(2 ** attempt)
    fail(
        f"Could not fetch the timing bundle from {TIMINGS_BUNDLE_URL} ({error}). "
        "Run the 'Sync Catalog & Static API' workflow once with HF_TOKEN set."
    )


def extract_static_timings() -> None:
    timing_root = WEB_ROOT / "timing"
    shutil.rmtree(timing_root, ignore_errors=True)
    timing_root.mkdir(parents=True)
    (timing_root / "404.html").write_text(NOT_FOUND_BODY, encoding="utf-8", newline="\n")
    if os.environ.get("L2Q_SKIP_TIMINGS") == "1":
        print("[build] L2Q_SKIP_TIMINGS=1 -> timing files skipped.")
        return
    extracted = 0
    with zipfile.ZipFile(io.BytesIO(load_timings_bundle())) as zf:
        for info in zf.infolist():
            # Strict names only, so no archive entry can ever be written outside web/timing/.
            m = re.fullmatch(r"([A-Za-z0-9_-]+)/(\d{3})\.json", info.filename)
            if m and 1 <= int(m.group(2)) <= 114:
                dest = timing_root / m.group(1) / m.group(2)
                dest.parent.mkdir(exist_ok=True)
                dest.write_bytes(zf.read(info))
                extracted += 1
    if not extracted:
        fail("Timing bundle contained 0 valid timing files; refusing to deploy broken /timing/* endpoints.")
    print(f"[build] Extracted {extracted} static timing files.")


def cmd_build(_args) -> None:
    stamp_asset_versions()
    cat = json.loads((API_DIR / "catalog.json").read_text(encoding="utf-8"))
    write_openapi(cat, json.loads((API_DIR / "health.json").read_text(encoding="utf-8")))
    template = (WEB_ROOT / "index.html").read_text(encoding="utf-8")
    origin = cat["base_url"].rstrip("/")
    reciters_dir = API_DIR / "reciters"
    shutil.rmtree(reciters_dir, ignore_errors=True)
    reciters_dir.mkdir(parents=True)

    for rec in cat["reciters"]:
        slug = rec["slug"]
        if not re.fullmatch(r"[a-z0-9-]+", slug) or slug in RESERVED_SLUGS:
            fail(f"Unsafe reciter slug in catalog.json: {slug!r}")
        name = f"{rec['name_en']} ({rec['name_ar']})" if rec.get("name_ar") else rec["name_en"]
        total = rec["surah_total"]
        write_page(
            template,
            slug,
            f"{name} — {total} Restored Surahs · Listen2Quran",
            f"{name} · Listen2Quran",
            f"Listen to {total} pure 48 kHz noise-free Quran recitations by {name} — instant streaming and download.",
        )
        audio_files = []
        for n in rec["available_surahs"]:
            pad = f"{n:03d}"
            url = f"{origin}/audio/{slug}/{pad}"
            audio_files.append({
                "surah": n,
                "url": url,
                "stream_url": f"{rec['stream_base_url']}/{pad}.{rec['stream_format']}" if n in rec["stream_available_surahs"] else url,
                "master_url": f"{origin}/audio/flac/{slug}/{pad}",
                "download_url": f"{origin}/audio/download/{slug}/{pad}",
                "timing_url": f"{origin}/timing/{slug}/{pad}" if n in rec["timing_available_surahs"] else None,
            })
        write_json(reciters_dir / f"{slug}.json", {**rec, "audio_files": audio_files})

    write_page(
        template,
        "compare",
        "Before & After Audio Comparison · Listen2Quran",
        "Before & After — Hear the 48 kHz Restoration Difference · Listen2Quran",
        f"Switch between original Quran recordings and 48 kHz {cat.get('pipeline') or '48 kHz'} noise-free restored audio at the exact same second.",
    )
    write_page(
        template,
        "api",
        "Developer API — Free 48 kHz Clean Quran Audio · Listen2Quran",
        "Listen2Quran Open API — Free 48 kHz Clean Quran Audio",
        "Free, keyless, zero-quota CDN API for 48 kHz denoised Quran audio and reciter catalog.",
    )
    print(f"[build] Generated {len(cat['reciters']) + 2} SEO pages and {len(cat['reciters'])} reciter JSONs.")
    extract_static_timings()


def main() -> None:
    parser = argparse.ArgumentParser(description="Listen2Quran CI sync & Cloudflare Pages static builder")
    sub = parser.add_subparsers(required=True)
    p_sync = sub.add_parser("sync", help="Scan Hugging Face, update the static API, and rebuild the timing bundle if it changed")
    p_sync.add_argument("--dry-run", action="store_true", help="Preview catalog changes without writing files")
    p_sync.add_argument("--force-timings", action="store_true", help="Rebuild the timing bundle even if nothing changed")
    p_sync.set_defaults(run=cmd_sync)
    sub.add_parser("build", help="Generate SEO pages, reciter JSONs and static /timing/* files").set_defaults(run=cmd_build)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
