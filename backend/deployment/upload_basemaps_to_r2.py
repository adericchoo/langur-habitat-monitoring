"""Upload only web/public/basemap tiles to a private Cloudflare R2 bucket.

Credentials are prompted interactively and are never written to disk.
Uploads preserve the URL-relative key layout, e.g. basemap/tiles/8/..png.
"""
from __future__ import annotations

import hashlib
import getpass
import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import boto3
from botocore.config import Config


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "web" / "public" / "basemap"
BUCKET = "langur-private-data"
WORKERS = int(os.environ.get("R2_UPLOAD_WORKERS", "8"))


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> None:
    account = input("Cloudflare account ID (shown on R2 Overview): ").strip()
    access_key = getpass.getpass("R2 access key ID (input hidden): ").strip()
    secret_key = getpass.getpass("R2 secret access key (input hidden): ").strip()
    if not all((account, access_key, secret_key)):
        raise SystemExit("Account ID and both R2 credentials are required.")
    if not SOURCE.is_dir():
        raise SystemExit(f"Basemap source directory not found: {SOURCE}")

    files = sorted(path for path in SOURCE.rglob("*.png") if path.is_file())
    if not files:
        raise SystemExit("No PNG tiles found; nothing uploaded.")
    total = sum(path.stat().st_size for path in files)
    print(f"Source: {SOURCE}")
    print(f"Destination: private bucket {BUCKET}")
    print(f"Tiles: {len(files):,}; bytes: {total:,}; workers: {WORKERS}")

    client = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="auto",
        config=Config(
            signature_version="s3v4",
            retries={"max_attempts": 8, "mode": "standard"},
            max_pool_connections=max(WORKERS, 8),
        ),
    )

    def upload(path: Path) -> tuple[str, int]:
        key = f"basemap/{path.relative_to(SOURCE).as_posix()}"
        digest = sha256(path)
        client.upload_file(
            str(path), BUCKET, key,
            ExtraArgs={
                "ContentType": "image/png",
                "CacheControl": "private, no-store",
                "Metadata": {"sha256": digest},
            },
        )
        return key, path.stat().st_size

    completed = 0
    failures: list[tuple[str, str]] = []
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = {pool.submit(upload, path): path for path in files}
        for future in as_completed(futures):
            path = futures[future]
            try:
                future.result()
                completed += 1
                if completed % 100 == 0 or completed == len(files):
                    print(f"Uploaded {completed:,}/{len(files):,}")
            except Exception as error:  # report every failed key for safe resume
                failures.append((str(path.relative_to(SOURCE)), str(error)))

    if failures:
        print(f"FAILED: {len(failures)} tile(s); successful uploads remain in place and can be rerun.")
        for name, error in failures:
            print(f"{name}: {error}")
        raise SystemExit(1)

    # Verify the uploaded object count and total byte size under the basemap prefix.
    paginator = client.get_paginator("list_objects_v2")
    found = 0
    found_bytes = 0
    for page in paginator.paginate(Bucket=BUCKET, Prefix="basemap/"):
        for item in page.get("Contents", []):
            found += 1
            found_bytes += item["Size"]
    if found != len(files) or found_bytes != total:
        raise SystemExit(
            f"Verification mismatch: local {len(files)} files/{total} bytes; "
            f"R2 {found} objects/{found_bytes} bytes."
        )
    print(f"Verified: {found:,} R2 objects; {found_bytes:,} bytes.")
    print("No rasters, driver data, GeoJSON, or policy outputs were uploaded.")


if __name__ == "__main__":
    main()
