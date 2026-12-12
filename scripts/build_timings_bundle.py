#!/usr/bin/env python3
"""
Packs all Restored-Audios/<slug>/timing/<001..114>.json from Hugging Face
into 1 compressed archive (Restored-Audios/_timings_bundle.zip) on Hugging Face
so Cloudflare Pages can fetch all timings in 1 single request during deploy.

Zero-Rate-Limit Fetch Strategy:
  - Uses `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --single-branch` to fetch all
    timing JSONs in 1 single Git packfile (~7s, 1 HTTP request instead of ~7,000
    HF resolver requests that trigger HTTP 429).
  - If any individual timing file happens to be a Git LFS pointer, falls back to
    `hf_hub_download` for that file only.

Smart change detection (--if-changed):
  - Computes a SHA-256 fingerprint of all timing (path, blob_id, size) entries on HF (~1s).
  - Compares against web/api/v1/health.json -> timings_bundle_hash (and verifies bundle exists on HF).
  - If unchanged, exits 0 immediately without cloning/uploading anything.
  - If changed, uploads _timings_bundle.zip AND writes timings_bundle_hash into health.json
    so GitHub Actions commits -> automatically triggering a fresh Cloudflare Pages deploy.

Usage:
  HF_TOKEN=hf_xxx python3 scripts/build_timings_bundle.py [--if-changed]
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from huggingface_hub import HfApi, hf_hub_download

DATASET_REPO = "TheGreatQuran/Listen2Quran"
HF_ROOT = "Restored-Audios"
BUNDLE_PATH_IN_REPO = f"{HF_ROOT}/_timings_bundle.zip"
LFS_POINTER_PREFIX = b"version https://git-lfs.github.com/spec/v1"


def clone_timings_shallow(dest_dir: Path, token: str) -> None:
    """Clones the HF dataset repo shallowly with LFS smudge disabled (1 packfile, 0 resolver 429s)."""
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
        print("ERROR: Found 0 timing files on Hugging Face; aborting.", file=sys.stderr)
        sys.exit(1)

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
        repo_dir = tmp_dir / "repo"
        print(f"[2/3] Shallow-cloning {DATASET_REPO} (GIT_LFS_SKIP_SMUDGE=1, 1 request) and zipping {len(timing_paths)} files (hash={fingerprint})...")
        clone_timings_shallow(repo_dir, token)

        zip_out = tmp_dir / "_timings_bundle.zip"
        lfs_fallbacks = 0
        packed = 0
        with zipfile.ZipFile(zip_out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for repo_path in timing_paths:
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
        print(f"[3/3] Uploading {BUNDLE_PATH_IN_REPO} ({mb:.2f} MB, {packed} files, {lfs_fallbacks} LFS fallbacks) to Hugging Face...")
        api.upload_file(
            path_or_fileobj=str(zip_out),
            path_in_repo=BUNDLE_PATH_IN_REPO,
            repo_id=DATASET_REPO,
            repo_type="dataset",
            commit_message=f"chore(timing): update _timings_bundle.zip ({packed} files, {fingerprint})",
        )

    if health_data is not None:
        health_data["timings_bundle_hash"] = fingerprint
        health_path.write_bytes(json.dumps(health_data, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
        print(f"Stamped timings_bundle_hash={fingerprint} into web/api/v1/health.json (triggers Cloudflare Pages deploy).")

    print(f"Done! Uploaded {BUNDLE_PATH_IN_REPO} ({mb:.2f} MB, {packed} files).")


if __name__ == "__main__":
    main()
