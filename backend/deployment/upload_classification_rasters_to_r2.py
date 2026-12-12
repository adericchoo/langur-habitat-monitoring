"""Upload only the reviewed annual land-cover GeoTIFFs to private Cloudflare R2.

The uploader accepts exactly landcover_2017.tif through landcover_2025.tif,
stores them under rasters/ to match the map's authenticated Worker URLs, and
prompts for S3 credentials without writing them to disk.
"""
from __future__ import annotations

import getpass
import hashlib
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import boto3
from botocore.config import Config


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "web" / "public" / "rasters"
BUCKET = "langur-private-data"
YEARS = tuple(range(2017, 2026))
WORKERS = 4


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

    files = [SOURCE / f"landcover_{year}.tif" for year in YEARS]
    missing = [path.name for path in files if not path.is_file()]
    if missing:
        raise SystemExit(f"Required annual classifier raster(s) missing: {', '.join(missing)}")
    total = sum(path.stat().st_size for path in files)
    print(f"Source: {SOURCE}")
    print(f"Destination: private bucket {BUCKET}")
    print(f"Rasters: {len(files)} ({YEARS[0]}–{YEARS[-1]}); bytes: {total:,}")

    client = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="auto",
        config=Config(
            signature_version="s3v4",
            retries={"max_attempts": 8, "mode": "standard"},
            max_pool_connections=WORKERS,
        ),
    )

    def upload(path: Path) -> tuple[str, int]:
        key = f"rasters/{path.name}"
        client.upload_file(
            str(path), BUCKET, key,
            ExtraArgs={
                "ContentType": "image/tiff",
                "CacheControl": "private, no-store",
                "Metadata": {"sha256": sha256(path)},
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
                print(f"Uploaded {completed}/{len(files)}: {path.name}")
            except Exception as error:
                failures.append((path.name, str(error)))

    if failures:
        print(f"FAILED: {len(failures)} raster(s); successful uploads can be safely overwritten on rerun.")
        for name, error in failures:
            print(f"{name}: {error}")
        raise SystemExit(1)

    paginator = client.get_paginator("list_objects_v2")
    objects = {}
    for page in paginator.paginate(Bucket=BUCKET, Prefix="rasters/landcover_"):
        for item in page.get("Contents", []):
            objects[item["Key"]] = item["Size"]
    expected = {f"rasters/{path.name}": path.stat().st_size for path in files}
    actual = {key: objects.get(key) for key in expected}
    if actual != expected:
        raise SystemExit(f"R2 verification mismatch. Expected {expected}; found {actual}.")

    print(f"Verified: {len(expected)} annual rasters; {sum(expected.values()):,} bytes.")
    print("Only landcover_2017.tif through landcover_2025.tif were uploaded.")
    print("All-bands/source TIFFs, GeoJSON, sightings, and policy outputs were excluded.")


if __name__ == "__main__":
    main()
