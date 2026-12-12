#!/usr/bin/env python3
"""
Packs all Restored-Audios/<slug>/timing/<001..114>.json from Hugging Face
into 1 compressed archive (Restored-Audios/_timings_bundle.zip) on Hugging Face
so Cloudflare Pages can fetch all timings in 1 single request during deploy.

Smart change detection (--if-changed):
  - Computes a SHA-256 fingerprint of all timing (path, blob_id, size) entries on HF (~1s).
  - Compares against web/api/v1/health.json -> timings_bundle_hash (and verifies bundle exists on HF).
  - If unchanged, exits 0 immediately without downloading/uploading anything.
  - If changed, uploads _timings_bundle.zip AND writes timings_bundle_hash into health.json
    so GitHub Actions commits -> automatically triggering a fresh Cloudflare Pages deploy.

Usage:
  HF_TOKEN=hf_xxx python3 scripts/build_timings_bundle.py [--if-changed]
"""
import argparse
import hashlib
import json
import os
import sys
import tempfile
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from huggingface_hub import HfApi, hf_hub_download

DATASET_REPO = "TheGreatQuran/Listen2Quran"
HF_ROOT = "Restored-Audios"
BUNDLE_PATH_IN_REPO = f"{HF_ROOT}/_timings_bundle.zip"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--if-changed", action="store_true", help="Skip rebuild if HF timing blob fingerprint matches health.json")
    args = parser.parse_args()

    token = (os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_TOKEN") or "").strip()
    if not token:
        print("ERROR: HF_TOKEN secret is required to build/upload Restored-Audios/_timings_bundle.zip (no HF timing fallback).", file=sys.stderr)
        sys.exit(1)

    health_path = Path(__file__).resolve().parent.parent / "web" / "api" / "v1" / "health.json"
    api = HfApi(token=token)

    print(f"[1/3] Scanning {DATASET_REPO}/{HF_ROOT} for timing JSONs...")
    entries = list(api.list_repo_tree(DATASET_REPO, path_in_repo=HF_ROOT, repo_type="dataset", recursive=True))

    timing_entries = []
    bundle_exists = False
    for e in entries:
        p = getattr(e, "path", "")
        if p == BUNDLE_PATH_IN_REPO:
            bundle_exists = True
        elif "/timing/" in p and p.endswith(".json"):
            parts = p.split("/")
            if len(parts) == 4 and parts[0] == HF_ROOT and parts[2] == "timing":
                blob_id = getattr(e, "blob_id", "") or ""
                size = getattr(e, "size", 0) or 0
                if size >= 50:
                    timing_entries.append((p, blob_id, size))

    timing_entries.sort(key=lambda x: x[0])
    print(f"Found {len(timing_entries)} timing files (bundle exists on HF: {bundle_exists}).")
    if not timing_entries:
        sys.exit(0)

    h = hashlib.sha256()
    for p, blob_id, size in timing_entries:
        h.update(f"{p}|{blob_id}|{size}\n".encode("utf-8"))
    fingerprint = h.hexdigest()[:16]

    prev_hash = None
    health_data = None
    if health_path.is_file():
        health_data = json.loads(health_path.read_text(encoding="utf-8"))
        prev_hash = health_data.get("timings_bundle_hash")

    if args.if_changed and bundle_exists and prev_hash == fingerprint:
        print(f"Timings unchanged (hash={fingerprint}) -> skipping rebuild.")
        sys.exit(0)

    timing_paths = [p for p, _, _ in timing_entries]
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        def _dl(repo_path):
            local = hf_hub_download(
                repo_id=DATASET_REPO,
                repo_type="dataset",
                filename=repo_path,
                token=token,
                local_dir=str(tmp_dir / "dl"),
            )
            parts = repo_path.split("/")
            return local, f"{parts[1]}/{parts[3]}"

        print(f"[2/3] Downloading & zipping {len(timing_paths)} files (hash={fingerprint})...")
        with ThreadPoolExecutor(max_workers=12) as ex:
            items = list(ex.map(_dl, timing_paths))

        zip_out = tmp_dir / "_timings_bundle.zip"
        with zipfile.ZipFile(zip_out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for local, arcname in items:
                zf.write(local, arcname)

        mb = zip_out.stat().st_size / 1024 / 1024
        print(f"[3/3] Uploading {BUNDLE_PATH_IN_REPO} ({mb:.2f} MB) to Hugging Face...")
        api.upload_file(
            path_or_fileobj=str(zip_out),
            path_in_repo=BUNDLE_PATH_IN_REPO,
            repo_id=DATASET_REPO,
            repo_type="dataset",
            commit_message=f"chore(timing): update _timings_bundle.zip ({len(timing_paths)} files, {fingerprint})",
        )

    if health_data is not None:
        health_data["timings_bundle_hash"] = fingerprint
        health_path.write_bytes(json.dumps(health_data, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
        print(f"Stamped timings_bundle_hash={fingerprint} into web/api/v1/health.json (triggers Cloudflare Pages deploy).")

    print(f"Done! Uploaded {BUNDLE_PATH_IN_REPO} ({mb:.2f} MB, {len(timing_paths)} files).")


if __name__ == "__main__":
    main()
