#!/usr/bin/env python3
"""
Listen2Quran — Dynamic Timing Normalizer & Hugging Face Syncer.
Works on Windows, macOS, Linux, AND inside a Kaggle notebook cell.

What it does automatically:
1. Reads live `catalog.json` from `web/api/v1/catalog.json` (or `https://listen2quraan.pages.dev/api/v1/catalog.json` when run standalone).
2. Resolves each reciter's upstream timing endpoint from `timing_base_url`, or dynamically from
   `original_source_page` (Quran.com v4) / `original_base_url` (MP3Quran v4).
3. Scans existing `Restored-Audios/<slug>/timing/<001>.json` files on Hugging Face and skips already-synced surahs.
4. Fetches timing from MP3Quran v4 (word + letter) or Quran.com v4 (word segments) and normalizes BOTH
   into ONE unified, compact JSON schema:
     {
       "surah": 1,
       "provider": "mp3quran_v4" | "quran_com_v4",
       "words": [[ayah, word_idx, start_ms, end_ms, occurrence], ...],
       "letters": [[ayah, word_idx, letter_idx, start_ms, end_ms, occurrence], ...]  // when available
     }
5. Uploads 1 atomic commit per reciter to `Restored-Audios/<slug>/timing/<001>.json` on Hugging Face.

Attribution: Timing data originates from MP3Quran (api.mp3quran.net) and Quran.com (api.quran.com).

Usage:
  python scripts/sync_timings_to_hf.py --dry-run
  HF_TOKEN=hf_xxx python scripts/sync_timings_to_hf.py
  HF_TOKEN=hf_xxx python scripts/sync_timings_to_hf.py --reciter yasser-al-dosari
"""
import argparse
import concurrent.futures
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

DATASET_REPO = "TheGreatQuran/Listen2Quran"
HF_ROOT_FOLDER = "Restored-Audios"
TIMING_SUBFOLDER = "timing"
CANONICAL_CATALOG_URL = "https://listen2quraan.pages.dev/api/v1/catalog.json"
MP3QURAN_API_BASE = "https://api.mp3quran.net"
UA = "Mozilla/5.0 (compatible; Listen2Quran-TimingSync/1.1)"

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


def http_get_json(url: str, timeout: int = 25, retries: int = 5):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status != 200:
                    return None
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                ra = e.headers.get("Retry-After") if e.headers else None
                wait_s = float(ra) if (ra and ra.isdigit()) else min(20.0, 2.0 * (attempt + 1))
                time.sleep(wait_s)
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
    return None


def load_mp3quran_recitations() -> list:
    global _MP3QURAN_RECITATIONS_CACHE
    if _MP3QURAN_RECITATIONS_CACHE is not None:
        return _MP3QURAN_RECITATIONS_CACHE
    data = http_get_json(f"{MP3QURAN_API_BASE}/v4/recitations?all=true", timeout=25, retries=3)
    _MP3QURAN_RECITATIONS_CACHE = (data or {}).get("data", []) or []
    return _MP3QURAN_RECITATIONS_CACHE


def resolve_timing_base_url(rec: dict) -> str | None:
    """Returns upstream timing_base_url from catalog or resolves it dynamically via Quran.com / MP3Quran v4."""
    explicit = (rec.get("timing_base_url") or "").strip()
    if explicit:
        return re.sub(r"^https?://api-staging\.mp3quran\.net\b", MP3QURAN_API_BASE, explicit, flags=re.IGNORECASE).rstrip("/")

    orig_page = (rec.get("original_source_page") or "").strip()
    m_qc = re.search(r"quran\.com/reciters/(\d+)", orig_page, flags=re.IGNORECASE)
    if m_qc:
        return f"https://api.quran.com/api/v4/chapter_recitations/{m_qc.group(1)}"

    orig_base = (rec.get("original_base_url") or "").strip().rstrip("/").lower()
    if orig_base:
        m_code = re.search(r"/audio/([^/]+/[^/?#]+)", orig_base)
        target_code = m_code.group(1).lower().rstrip("/") if m_code else None
        for item in load_mp3quran_recitations():
            item_code = str(item.get("code", "")).lower().rstrip("/")
            audio_base = str((item.get("audio") or {}).get("base", "")).strip().rstrip("/").lower()
            if (target_code and item_code == target_code) or (orig_base and audio_base == orig_base):
                if item.get("has_ayah_timings"):
                    rec_ref = item.get("code") or item.get("id")
                    return f"{MP3QURAN_API_BASE}/v4/recitations/{rec_ref}"
                return None
    return None


def normalize_mp3quran_timing(surah_num: int, word_json: dict, letter_json: dict | None) -> dict | None:
    raw_words = (word_json or {}).get("data", {}).get("words")
    if not isinstance(raw_words, list) or not raw_words:
        return None
    words = []
    for row in raw_words:
        if isinstance(row, list) and len(row) >= 4:
            occ = int(row[4]) if len(row) >= 5 and isinstance(row[4], (int, float)) else 1
            words.append([int(row[0]), int(row[1]), int(round(row[2])), int(round(row[3])), occ])
    if not words:
        return None

    out = {"surah": surah_num, "provider": "mp3quran_v4", "words": words}
    raw_letters = (letter_json or {}).get("data", {}).get("letters")
    if isinstance(raw_letters, list) and raw_letters:
        letters = []
        for row in raw_letters:
            if isinstance(row, list) and len(row) >= 5:
                occ = int(row[5]) if len(row) >= 6 and isinstance(row[5], (int, float)) else 1
                letters.append([int(row[0]), int(row[1]), int(row[2]), int(round(row[3])), int(round(row[4])), occ])
        if letters:
            out["letters"] = letters
    return out


def normalize_quran_com_timing(surah_num: int, qcom_json: dict) -> dict | None:
    root = (qcom_json or {}).get("audio_file") or (qcom_json or {}).get("data") or qcom_json or {}
    timestamps = root.get("timestamps") or root.get("verse_timings")
    if not isinstance(timestamps, list) or not timestamps:
        return None
    words = []
    for ts in timestamps:
        if not isinstance(ts, dict):
            continue
        vk = str(ts.get("verse_key") or "")
        parts = vk.split(":")
        ayah_num = int(parts[1]) if len(parts) == 2 and parts[1].isdigit() else 0
        if ayah_num <= 0:
            continue
        for seg in ts.get("segments") or []:
            if isinstance(seg, list) and len(seg) >= 3:
                words.append([ayah_num, int(seg[0]), int(round(seg[1])), int(round(seg[2])), 1])
    if not words:
        return None
    return {"surah": surah_num, "provider": "quran_com_v4", "words": words}


def fetch_unified_surah_timing(timing_base: str, surah_num: int) -> dict | None:
    base = re.sub(r"^https?://api-staging\.mp3quran\.net\b", MP3QURAN_API_BASE, timing_base.strip().rstrip("/"), flags=re.IGNORECASE)
    if "quran.com" in base.lower():
        raw = http_get_json(f"{base}/{surah_num}?segments=true")
        return normalize_quran_com_timing(surah_num, raw)
    if "mp3quran.net" in base.lower():
        word_json = http_get_json(f"{base}/surahs/{surah_num}/word-timings")
        if not word_json:
            return None
        letter_json = http_get_json(f"{base}/surahs/{surah_num}/letter-timings")
        return normalize_mp3quran_timing(surah_num, word_json, letter_json)
    return None


def load_catalog() -> dict:
    candidates = []
    if "__file__" in globals():
        candidates.append(Path(__file__).resolve().parent.parent / "web" / "api" / "v1" / "catalog.json")
    candidates.append(Path.cwd() / "web" / "api" / "v1" / "catalog.json")

    for path in candidates:
        if path.is_file():
            print(f"[1/3] Loading catalog.json from {path}...", flush=True)
            return json.loads(path.read_text(encoding="utf-8"))

    print(f"[1/3] Loading catalog.json from {CANONICAL_CATALOG_URL}...", flush=True)
    cat = http_get_json(CANONICAL_CATALOG_URL)
    if not cat or not isinstance(cat.get("reciters"), list):
        raise RuntimeError("Could not load canonical catalog.json.")
    return cat


def main():
    parser = argparse.ArgumentParser(description="Fetch & normalize reciter timings into unified HF JSON files")
    parser.add_argument("--dry-run", action="store_true", help="Preview what would be synced without uploading")
    parser.add_argument("--reciter", type=str, default="", help="Only sync a single reciter slug")
    parser.add_argument("--force", action="store_true", help="Overwrite existing timing files on HF")
    parser.add_argument("--workers", type=int, default=4, help="Concurrent upstream fetches per reciter (default: 4)")
    args, _ = parser.parse_known_args()

    token = load_hf_token()
    if not args.dry_run and not token:
        print("ERROR: Set HF_TOKEN environment variable (or attach HF_TOKEN secret in Kaggle).", file=sys.stderr)
        sys.exit(1)

    cat = load_catalog()
    published = [r for r in cat["reciters"] if r.get("published") is not False]
    if args.reciter:
        published = [r for r in published if (r.get("slug") or r.get("id")) == args.reciter]

    reciters = []
    for r in published:
        t_url = resolve_timing_base_url(r)
        if t_url:
            reciters.append((r, t_url))

    existing_by_folder = {}
    if not args.force:
        try:
            from huggingface_hub import HfApi
            print("[2/3] Scanning existing timing/ files on Hugging Face (may take 15-30s)...", flush=True)
            api = HfApi(token=token or None)
            prefix = HF_ROOT_FOLDER.strip("/") + "/"
            for e in api.list_repo_tree(repo_id=DATASET_REPO, path_in_repo=HF_ROOT_FOLDER, repo_type="dataset", recursive=True):
                p = getattr(e, "path", "")
                if not p.startswith(prefix):
                    continue
                parts = p[len(prefix):].split("/")
                if len(parts) == 3 and parts[1] == TIMING_SUBFOLDER and parts[2].endswith(".json"):
                    stem = Path(parts[2]).stem
                    if stem.isdigit():
                        existing_by_folder.setdefault(parts[0], set()).add(int(stem))
        except ImportError:
            if not args.dry_run:
                raise

    if args.dry_run:
        total_missing = 0
        for r, t_url in reciters:
            slug = r.get("slug") or r["id"]
            folder = (r.get("hf_folder") or f"{HF_ROOT_FOLDER}/{slug}").split("/")[-1]
            avail = r.get("available_surahs") or list(range(1, 115))
            done = existing_by_folder.get(folder, set())
            missing = [n for n in avail if n not in done]
            total_missing += len(missing)
            print(f"  {slug:28s} (folder={folder}) -> {len(missing)}/{len(avail)} surah timing file(s) to sync")
        print(f"[DRY RUN] Total timing JSON files to sync across {len(reciters)} reciters: {total_missing}")
        return

    from huggingface_hub import CommitOperationAdd, HfApi
    api = HfApi(token=token)

    for r, t_url in reciters:
        slug = r.get("slug") or r["id"]
        folder = (r.get("hf_folder") or f"{HF_ROOT_FOLDER}/{slug}").split("/")[-1]
        avail = r.get("available_surahs") or list(range(1, 115))
        done = set() if args.force else existing_by_folder.get(folder, set())
        missing = [n for n in avail if n not in done]
        if not missing:
            print(f"[SKIP] {slug}: all {len(avail)} timing files already synced")
            continue

        print(f"[SYNC] {slug}: fetching {len(missing)} surah timing(s)...", flush=True)
        ops = []
        done_cnt = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futs = {pool.submit(fetch_unified_surah_timing, t_url, n): n for n in missing}
            for fut in concurrent.futures.as_completed(futs):
                n = futs[fut]
                done_cnt += 1
                unified = fut.result()
                if unified:
                    payload = json.dumps(unified, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
                    ops.append(
                        CommitOperationAdd(
                            path_in_repo=f"{HF_ROOT_FOLDER}/{folder}/{TIMING_SUBFOLDER}/{n:03d}.json",
                            path_or_fileobj=io.BytesIO(payload),
                        )
                    )
                if done_cnt % 20 == 0 or done_cnt == len(missing):
                    print(f"  -> {slug}: fetched {done_cnt}/{len(missing)} ({len(ops)} valid)", flush=True)

        if ops:
            print(f"  -> {slug}: uploading {len(ops)} file(s) to Hugging Face...", flush=True)
            api.create_commit(
                repo_id=DATASET_REPO,
                repo_type="dataset",
                operations=ops,
                commit_message=f"Sync {len(ops)} unified timing JSON(s) for {slug}",
            )
            print(f"[DONE] {slug}: uploaded {len(ops)} timing file(s)", flush=True)
        else:
            print(f"[WARN] {slug}: upstream returned 0 timing files", flush=True)

    print("All timing syncs complete! Next: run `python scripts/build_and_sync.py sync` so catalog.json records timing_available_surahs.")


if __name__ == "__main__":
    main()
