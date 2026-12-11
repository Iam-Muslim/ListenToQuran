#!/usr/bin/env python3
"""
Listen2Quran — Dynamic Hugging Face Folder-to-Slug Renamer.
Works on Windows, macOS, Linux, AND inside a Kaggle notebook cell.

What it does:
1. Reads the canonical catalog (`web/api/v1/catalog.json` locally, or `https://listen2quraan.pages.dev/api/v1/catalog.json`
   when run standalone) to preserve exact slugs for existing reciters.
2. For any brand-new folder under `Restored-Audios/` not yet in the catalog, computes its
   canonical slug using the exact same `slugify_folder()` rule as `sync_catalog.py`:
     - Strips `_Rewayat_...` and `_Murattal` suffixes
     - Lowercases and replaces any non-alphanumeric run with `-`
3. Renames each non-matching folder server-side on Hugging Face in 1 atomic commit per reciter:
   - LFS files (`.flac`, `.m4a`, `.opus`, `.zip`): instant server-side `CommitOperationCopy` (0 bytes transferred)
   - Regular text files (`ATTRIBUTION.txt`, etc.): fetched in memory & added via `CommitOperationAdd`
   - Removes old folder in the same commit via `CommitOperationDelete(..., is_folder=True)`
4. After renaming on Hugging Face, run `python scripts/sync_catalog.py` (or trigger the GitHub Action)
   to update `web/api/v1/catalog.json` and static API redirects.

Usage:
  python scripts/rename_hf_to_slugs.py --dry-run      # preview renames without touching HF
  HF_TOKEN=hf_xxx python scripts/rename_hf_to_slugs.py # execute renames on HF
"""
import argparse
import io
import json
import os
import re
import sys
import urllib.request
from urllib.parse import quote

DATASET_REPO = "TheGreatQuran/Listen2Quran"
HF_ROOT_FOLDER = "Restored-Audios"
EXCLUDED_FOLDERS = {
    "AbdulBaset_AbdulSamad_Murattal",
}
UA = "Mozilla/5.0 (compatible; Listen2Quran-SlugRenamer/1.0)"


def load_hf_token() -> str:
    try:
        from kaggle_secrets import UserSecretsClient
        tok = UserSecretsClient().get_secret("HF_TOKEN")
        if tok:
            return tok
    except Exception:
        pass
    return os.environ.get("HF_TOKEN", "").strip()


def http_get_bytes(url: str, token: str = "", timeout: int = 30) -> bytes:
    headers = {"User-Agent": UA}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def slugify_folder(folder_name: str) -> str:
    """Exact same slug rule used by sync_catalog.py for new reciters."""
    cleaned = re.sub(r"_Rewayat_.*$", "", folder_name, flags=re.IGNORECASE)
    cleaned = re.sub(r"_Murattal$", "", cleaned, flags=re.IGNORECASE)
    return re.sub(r"[^a-z0-9]+", "-", cleaned.lower()).strip("-")


def rewrite_reciter_urls(rec: dict, old_folder: str, new_slug: str) -> dict:
    old_hf = f"{HF_ROOT_FOLDER}/{old_folder}"
    new_hf = f"{HF_ROOT_FOLDER}/{new_slug}"
    rec["hf_folder"] = new_hf
    for key in (
        "master_base_url",
        "stream_base_url",
        "refined_base_url",
        "hf_tree_url",
        "download_all_zip_url",
        "base_url",
    ):
        val = rec.get(key)
        if isinstance(val, str) and old_hf in val:
            rec[key] = val.replace(old_hf, new_hf)
    return rec


def main():
    parser = argparse.ArgumentParser(description="Rename HF Restored-Audios/ folders to exact reciter slugs")
    parser.add_argument("--dry-run", action="store_true", help="Preview folder renames without modifying HF")
    args, _ = parser.parse_known_args()

    token = load_hf_token()
    if not args.dry_run and not token:
        print("ERROR: Set HF_TOKEN environment variable (or attach HF_TOKEN secret in Kaggle).", file=sys.stderr)
        sys.exit(1)

    from pathlib import Path
    local_cat = Path(__file__).resolve().parent.parent / "web" / "api" / "v1" / "catalog.json"
    if local_cat.is_file():
        cat = json.loads(local_cat.read_text(encoding="utf-8"))
    else:
        cat_url = "https://listen2quraan.pages.dev/api/v1/catalog.json"
        cat = json.loads(http_get_bytes(cat_url).decode("utf-8"))

    # Map existing catalog folders -> their exact preserved slug
    folder_to_slug = {}
    used_slugs = set()
    for r in cat.get("reciters", []):
        slug = str(r.get("slug") or r.get("id") or "").strip()
        folder = str(r.get("hf_folder") or "").split("/")[-1].strip()
        if slug:
            used_slugs.add(slug)
        if folder and slug:
            folder_to_slug[folder] = slug

    # In --dry-run without huggingface_hub installed, preview directly from catalog.json
    if args.dry_run:
        try:
            from huggingface_hub import HfApi
            api = HfApi(token=token or None)
            top_entries = list(api.list_repo_tree(repo_id=DATASET_REPO, path_in_repo=HF_ROOT_FOLDER, repo_type="dataset", recursive=False))
            all_folders = sorted({e.path.split("/", 1)[1] for e in top_entries if "/" in getattr(e, "path", "") and e.path.split("/", 1)[1] not in EXCLUDED_FOLDERS})
        except ImportError:
            all_folders = sorted(folder_to_slug.keys())

        plan = []
        for folder in all_folders:
            if folder in folder_to_slug:
                target = folder_to_slug[folder]
            else:
                base = slugify_folder(folder) or "reciter"
                target = base
                n = 2
                while target in used_slugs:
                    target = f"{base}-{n}"
                    n += 1
                used_slugs.add(target)
            if folder != target:
                plan.append((folder, target))

        print(f"[DRY RUN] {len(plan)} folder(s) to rename (out of {len(all_folders)} total):")
        for old_f, new_s in plan:
            print(f"  {old_f}  ->  {new_s}")
        return

    from huggingface_hub import CommitOperationAdd, CommitOperationCopy, CommitOperationDelete, HfApi

    api = HfApi(token=token)
    print(f"Scanning {HF_ROOT_FOLDER}/ on {DATASET_REPO}...")
    entries = list(
        api.list_repo_tree(
            repo_id=DATASET_REPO,
            path_in_repo=HF_ROOT_FOLDER,
            repo_type="dataset",
            recursive=True,
        )
    )

    # Group files by top-level reciter folder
    prefix = HF_ROOT_FOLDER.strip("/") + "/"
    files_by_folder = {}
    for e in entries:
        # Only process RepoFile objects (skip RepoFolder objects)
        if not hasattr(e, "size") or e.size is None:
            continue
        p = getattr(e, "path", "")
        if not p.startswith(prefix):
            continue
        rel = p[len(prefix):]
        if "/" not in rel:
            continue
        folder, subpath = rel.split("/", 1)
        if folder in EXCLUDED_FOLDERS:
            continue
        files_by_folder.setdefault(folder, []).append((p, subpath, getattr(e, "lfs", None)))

    renamed = {}
    for folder in sorted(files_by_folder.keys()):
        if folder in folder_to_slug:
            target = folder_to_slug[folder]
        else:
            base = slugify_folder(folder) or "reciter"
            target = base
            n = 2
            while target in used_slugs:
                target = f"{base}-{n}"
                n += 1
            used_slugs.add(target)

        if folder == target:
            print(f"[SKIP] {folder} (already matches slug)")
            continue

        file_list = files_by_folder[folder]
        print(f"[MOVE] {folder} -> {target} ({len(file_list)} files)...")
        ops = []
        for old_path, subpath, lfs_info in file_list:
            new_path = f"{HF_ROOT_FOLDER}/{target}/{subpath}"
            if lfs_info is not None:
                # Instant server-side copy for LFS audio/zip files (0 bytes downloaded)
                ops.append(CommitOperationCopy(src_path_in_repo=old_path, path_in_repo=new_path))
            else:
                # Regular git file (e.g., ATTRIBUTION.txt) must be re-added
                raw_url = f"https://huggingface.co/datasets/{DATASET_REPO}/resolve/main/{quote(old_path, safe='/')}"
                content = http_get_bytes(raw_url, token=token)
                ops.append(CommitOperationAdd(path_in_repo=new_path, path_or_fileobj=io.BytesIO(content)))

        ops.append(CommitOperationDelete(path_in_repo=f"{HF_ROOT_FOLDER}/{folder}/", is_folder=True))
        api.create_commit(
            repo_id=DATASET_REPO,
            repo_type="dataset",
            operations=ops,
            commit_message=f"Rename reciter folder {folder} -> {target}",
        )
        renamed[folder] = target

    if not renamed:
        print("All reciter folders already match their exact slugs!")
        return

    print(f"Done! Renamed {len(renamed)} folder(s) on Hugging Face.")
    print("Next: run `python scripts/sync_catalog.py` (or trigger the GitHub Action) to update web/api/v1/catalog.json.")


if __name__ == "__main__":
    main()
