"""Generate early-year fragmentation summaries using a warped raster grid.

Inputs: annual class rasters, reference raster grid, and study-area GeoJSON. Outputs: local JSON/CSV and intermediates; R2 key pattern data/fragmentation_YYYY.json.
"""

from __future__ import annotations

import argparse
import csv
import os
import subprocess
import sys
import time
from pathlib import Path

import rasterio
from rasterio.warp import reproject, Resampling

ROOT = Path(__file__).resolve().parents[2]
SOURCE_DIR = ROOT / "updated_maps_converted"
GRID = ROOT / "data" / "raster_trial_v3" / "class_2017_mosaic.vrt"
AREAS = ROOT / "langur-data-light" / "data" / "study_areas" / "habitat_areas.geojson"
METRICS_SCRIPT = Path(__file__).with_name("fragmentation_metrics.py")


def warp_to_2017_grid(source: Path, destination: Path) -> None:
    """Warp every band to the 2017 grid, keeping source dtype and NoData."""
    with rasterio.open(source) as src, rasterio.open(GRID) as grid:
        profile = src.profile.copy()
        profile.update(
            driver="GTiff",
            crs=grid.crs,
            transform=grid.transform,
            width=grid.width,
            height=grid.height,
            compress="DEFLATE",
            tiled=True,
            blockxsize=512,
            blockysize=512,
            nodata=src.nodata,
        )
        with rasterio.open(destination, "w", **profile) as dst:
            for band in range(1, src.count + 1):
                reproject(
                    source=rasterio.band(src, band),
                    destination=rasterio.band(dst, band),
                    src_transform=src.transform,
                    src_crs=src.crs,
                    src_nodata=src.nodata,
                    dst_transform=grid.transform,
                    dst_crs=grid.crs,
                    dst_nodata=src.nodata,
                    resampling=Resampling.nearest,
                    init_dest_nodata=True,
                )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out-dir", type=Path, required=True,
                        help="New output folder for warped rasters, summaries, and logs")
    parser.add_argument("--start-year", type=int, default=2000)
    parser.add_argument("--end-year", type=int, default=2016)
    args = parser.parse_args()

    if args.start_year < 2000 or args.end_year > 2016 or args.start_year > args.end_year:
        parser.error("year range must be inside 2000-2016")
    if not GRID.is_file() or not AREAS.is_file() or not METRICS_SCRIPT.is_file():
        print("Required 2017 grid, standard areas file, or metrics script is missing.", file=sys.stderr)
        return 2
    out_dir = args.out_dir.resolve()
    if out_dir.exists() and any(out_dir.iterdir()):
        print(f"Refusing to overwrite non-empty output folder: {out_dir}", file=sys.stderr)
        return 2
    warped_dir = out_dir / "warped"
    metrics_dir = out_dir / "metrics"
    logs_dir = out_dir / "logs"
    for folder in (warped_dir, metrics_dir, logs_dir):
        folder.mkdir(parents=True, exist_ok=True)

    summary_path = out_dir / "run_summary.csv"
    fields = ["year", "status", "runtime_seconds", "warped_bytes", "json_bytes", "csv_bytes"]
    with summary_path.open("w", newline="", encoding="utf-8") as summary_file:
        writer = csv.DictWriter(summary_file, fieldnames=fields)
        writer.writeheader()
        summary_file.flush()
        for year in range(args.start_year, args.end_year + 1):
            source = SOURCE_DIR / f"landcover_{year}.tif"
            if not source.is_file():
                writer.writerow({"year": year, "status": "missing input"})
                summary_file.flush()
                print(f"{year}: skipped; input raster missing", flush=True)
                continue

            warped = warped_dir / f"landcover_{year}_utm.tif"
            csv_path = metrics_dir / f"fragmentation_{year}.csv"
            json_path = metrics_dir / f"fragmentation_{year}.json"
            if any(path.exists() for path in (warped, csv_path, json_path)):
                print(f"Refusing to overwrite existing output for {year}.", file=sys.stderr)
                return 2

            started = time.perf_counter()
            warp_to_2017_grid(source, warped)
            log_path = logs_dir / f"fragmentation_{year}.log"
            with log_path.open("w", encoding="utf-8") as log:
                result = subprocess.run(
                    [sys.executable, "-I", str(METRICS_SCRIPT),
                     "--raster", str(warped), "--year", str(year),
                     "--areas", str(AREAS), "--out", str(csv_path)],
                    cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=False,
                )
            elapsed = round(time.perf_counter() - started, 2)
            if result.returncode != 0 or not json_path.is_file() or not csv_path.is_file():
                writer.writerow({"year": year, "status": f"failed ({result.returncode})",
                                 "runtime_seconds": elapsed})
                summary_file.flush()
                print(f"{year}: failed; see {log_path}", flush=True)
                return result.returncode or 1

            record = {
                "year": year,
                "status": "complete",
                "runtime_seconds": elapsed,
                "warped_bytes": warped.stat().st_size,
                "json_bytes": json_path.stat().st_size,
                "csv_bytes": csv_path.stat().st_size,
            }
            writer.writerow(record)
            summary_file.flush()
            print(f"{year}: complete; {elapsed:.2f}s; JSON {record['json_bytes']} bytes",
                  flush=True)

    print(f"Output folder: {out_dir}")
    print(f"Run summary: {summary_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
