"""Check the Cloud Run service identity can initialise EE and read one asset.

Uses Application Default Credentials from the attached runtime service account.
No service-account key file is needed. Never print credentials or asset contents.
"""
from __future__ import annotations

import os
import sys

import ee
import google.auth


def main() -> int:
    project = os.environ.get("GEE_PROJECT_ID")
    asset_id = os.environ.get("GEE_ACCESS_CHECK_ASSET")
    if not project or not asset_id:
        print("Set GEE_PROJECT_ID and GEE_ACCESS_CHECK_ASSET in the job environment.")
        return 2

    try:
        credentials, _ = google.auth.default()
        ee.Initialize(credentials, project=project)
        asset = ee.data.getAsset(asset_id)
        print("Earth Engine initialised successfully.")
        print(f"Project: {project}")
        print(f"Readable asset: {asset.get('name', asset_id)}")
        return 0
    except Exception as exc:  # Report the API error, never auth material.
        print(f"Earth Engine access check failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
