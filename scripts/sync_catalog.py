#!/usr/bin/env python3
"""
Listen2Quran — Automatic Hugging Face catalog.json Sync Script.
Works on Windows, macOS, Linux, AND inside a Kaggle notebook cell.

What it does automatically:
1. Preserves your existing reciter order, names, and `recommended` flags in catalog.json.
2. Syncs live `available_surahs` (1..114) and `surah_count` from Restored-Audios/.
3. Scans all 3 audio tiers per reciter:
   - Tier 1 (Default stream & download): `<Reciter>/m4a/<001>.m4a` -> `stream_base_url`, `stream_available_surahs`
   - Tier 2 (Fallback 1): `<Reciter>/flac_refined/<001>.flac` -> `refined_base_url`, `refined_available_surahs`
   - Tier 3 (Fallback 2): `<Reciter>/<001>.flac` -> `master_base_url`
4. Migrates any legacy `api-staging.mp3quran.net` timing URLs to production `api.mp3quran.net`.
5. Auto-discovers brand-new reciter folders (ignoring EXCLUDED_FOLDERS), reads ATTRIBUTION.txt for
   BOTH MP3Quran and Quran.com sources, and resolves `original_base_url`, `timing_base_url`, and Arabic name.
6. Auto-bumps `version` (e.g. 1.13 -> 1.14) & `updated` date, and uploads in-memory ONLY if something changed.

Usage:
  python sync_catalog.py --dry-run          # preview changes without uploading
  HF_TOKEN=hf_xxx python sync_catalog.py    # sync & upload (or attach HF_TOKEN secret in Kaggle)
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
from huggingface_hub import HfApi

# ============================= CONFIG =============================
DATASET_REPO = "TheGreatQuran/Quran-recite2text"
HF_ROOT_FOLDER = "Restored-Audios"
M4A_SUBFOLDER = "m4a"
REFINED_SUBFOLDER = "flac_refined"
OPUS_SUBFOLDER = "opus"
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
    return re.sub(r"[_-]+", " ", cleaned).strip()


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


def scan_hf_tree(api: HfApi, retries: int = 3):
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


def main():
    parser = argparse.ArgumentParser(description="Auto-sync Listen2Quran catalog.json on Hugging Face")
    parser.add_argument("--dry-run", action="store_true", help="Scan and preview changes without uploading")
    # parse_known_args() prevents crashes when run inside Kaggle / Jupyter notebooks
    args, _ = parser.parse_known_args()

    token = load_hf_token()
    if not args.dry_run and not token:
        print("ERROR: Set HF_TOKEN environment variable (or attach HF_TOKEN secret in Kaggle).", file=sys.stderr)
        return

    api = HfApi(token=token or None)

    # 1. Load live catalog.json
    print(f"[1/4] Fetching current catalog.json from {DATASET_REPO}...")
    cat_url = f"https://huggingface.co/datasets/{DATASET_REPO}/resolve/main/catalog.json"
    cat = json.loads(http_get_text(cat_url))
    old_snapshot = json.dumps(cat, sort_keys=True, ensure_ascii=False)

    # 2. Scan Restored-Audios/ tree live (with retries)
    print(f"[2/4] Scanning {HF_ROOT_FOLDER}/ on Hugging Face...")
    entries = scan_hf_tree(api, retries=3)
    flacs, refined_flacs, m4as, opuses, m4a_zips = {}, {}, {}, {}, {}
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
        folder_name = rec.get("hf_folder", "").split("/")[-1]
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
        master_base = rec["master_base_url"].rstrip("/")

        # Migrate any legacy api-staging.mp3quran.net URLs to production api.mp3quran.net
        old_timing = rec.get("timing_base_url")
        new_timing = normalize_mp3quran_url(old_timing)
        if old_timing != new_timing:
            changes.append(f"{rec['slug']}: timing_base_url migrated to production api.mp3quran.net")
            rec["timing_base_url"] = new_timing

        if rec.get("available_surahs") != avail:
            changes.append(f"{rec['slug']}: surahs {len(rec.get('available_surahs', []))} -> {len(avail)}")
        rec["available_surahs"] = avail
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
            rec.get("stream_base_url") != new_stream_base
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
    new_snapshot = json.dumps(cat, sort_keys=True, ensure_ascii=False)

    if old_snapshot == new_snapshot:
        print("[4/4] Catalog is already 100% up to date — zero changes needed!")
        return

    today = datetime.date.today().isoformat()
    next_ver = bump_minor_version(cat.get("version", "1.7"))
    cat["version"] = next_ver
    cat["updated"] = today
    cat["updated_at"] = today
    for r in cat["reciters"]:
        r["version"] = next_ver

    print(f"\nDetected {len(changes)} change(s) -> bumping version to {next_ver}:")
    for c in changes:
        print("  -", c)

    if args.dry_run:
        print("\n[DRY RUN] No upload performed.")
        return

    payload = (json.dumps(cat, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
    info = api.upload_file(
        path_or_fileobj=io.BytesIO(payload),
        path_in_repo="catalog.json",
        repo_id=DATASET_REPO,
        repo_type="dataset",
        commit_message=f"Auto-sync catalog.json to v{next_ver}: " + "; ".join(changes[:5]),
    )
    print(f"\n[4/4] UPLOADED v{next_ver} -> {info.commit_url}")


if __name__ == "__main__":
    main()