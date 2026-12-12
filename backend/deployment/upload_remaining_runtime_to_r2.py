"""Upload the remaining approved runtime outputs to private Cloudflare R2.

Uses S3 multipart uploads for large GeoJSON, skips files whose R2 size already
matches, and verifies every allowlisted object after upload. Credentials are
prompted without echo and are never saved to disk.
"""
from __future__ import annotations

import getpass
import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import boto3
from boto3.s3.transfer import TransferConfig
from botocore.config import Config

ROOT = Path(__file__).resolve().parents[2]
BUCKET = "langur-private-data"
WORKERS = 3


def build_manifest() -> dict[str, tuple[Path, str]]:
    files: dict[str, tuple[Path, str]] = {}

    def add(key: str, relative: str, content_type: str) -> None:
        files[key] = (ROOT / "web" / "public" / relative, content_type)

    add("data/annual_compare.json", "data/annual_compare.json", "application/json")
    for year in range(2017, 2026):
        add(f"data/drivers/drivers_{year}.geojson", f"data/drivers/drivers_{year}.geojson", "application/geo+json")
        add(f"dev/habitat_patches_{year}.geojson", f"dev/habitat_patches_{year}.geojson", "application/geo+json")
        add(f"dev/habitat_corridors_{year}.geojson", f"dev/habitat_corridors_{year}.geojson", "application/geo+json")
    add("dev/study_areas.geojson", "dev/study_areas.geojson", "application/geo+json")
    for baseline in range(2017, 2025):
        for current in range(baseline + 1, 2026):
            for prefix in ("policy-briefs", "risk-summary"):
                name = f"{prefix}-{baseline}-{current}.json"
                add(f"dev/{name}", f"dev/{name}", "application/json")
    return files


def main() -> None:
    account = os.environ.get("R2_ACCOUNT_ID", "").strip() or input("Cloudflare account ID: ").strip()
    access_key = os.environ.get("R2_ACCESS_KEY_ID", "").strip() or getpass.getpass("R2 access key ID (hidden): ").strip()
    secret_key = os.environ.get("R2_SECRET_ACCESS_KEY", "").strip() or getpass.getpass("R2 secret access key (hidden): ").strip()
    if not all((account, access_key, secret_key)):
        raise SystemExit("Cloudflare account ID and both S3 API credentials are required.")

    manifest = build_manifest()
    missing = [str(path.relative_to(ROOT)) for path, _ in manifest.values() if not path.is_file()]
    if missing:
        raise SystemExit("Required runtime files missing:\n" + "\n".join(missing))
    total_bytes = sum(path.stat().st_size for path, _ in manifest.values())
    print(f"Allowlisted objects: {len(manifest)}; local bytes: {total_bytes:,}; bucket: private {BUCKET}")
    print("Driver polygons and exact analysis geometry are role-restricted by the Worker to admins.")

    client = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="auto",
        config=Config(signature_version="s3v4", retries={"max_attempts": 8, "mode": "standard"}, max_pool_connections=WORKERS * 4),
    )
    transfer = TransferConfig(multipart_threshold=8 * 1024 * 1024, multipart_chunksize=8 * 1024 * 1024, max_concurrency=4, use_threads=True)

    paginator = client.get_paginator("list_objects_v2")
    existing: dict[str, int] = {}
    for page in paginator.paginate(Bucket=BUCKET):
        existing.update({obj["Key"]: obj["Size"] for obj in page.get("Contents", [])})
    pending = [(key, path, content_type) for key, (path, content_type) in manifest.items()
               if existing.get(key) != path.stat().st_size]
    print(f"Already matching in R2: {len(manifest) - len(pending)}; to upload: {len(pending)}")

    def upload(item: tuple[str, Path, str]) -> tuple[str, int]:
        key, path, content_type = item
        client.upload_file(
            str(path), BUCKET, key,
            ExtraArgs={"ContentType": content_type, "CacheControl": "private, no-store"},
            Config=transfer,
        )
        return key, path.stat().st_size

    failures: list[tuple[str, str]] = []
    completed = 0
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = {pool.submit(upload, item): item for item in pending}
        for future in as_completed(futures):
            key = futures[future][0]
            try:
                future.result()
                completed += 1
                print(f"Uploaded {completed}/{len(pending)}: {key}")
            except Exception as error:
                failures.append((key, str(error)))
                print(f"FAILED: {key}: {error}")
    if failures:
        raise SystemExit(f"{len(failures)} upload(s) failed; rerun safely to resume.")

    actual: dict[str, int] = {}
    for page in paginator.paginate(Bucket=BUCKET):
        actual.update({obj["Key"]: obj["Size"] for obj in page.get("Contents", []) if obj["Key"] in manifest})
    mismatches = [(key, path.stat().st_size, actual.get(key)) for key, (path, _) in manifest.items()
                  if actual.get(key) != path.stat().st_size]
    if mismatches:
        raise SystemExit(f"R2 verification mismatch: {mismatches[:10]}")
    print(f"Verified all {len(manifest)} runtime objects ({total_bytes:,} bytes).")


if __name__ == "__main__":
    main()
