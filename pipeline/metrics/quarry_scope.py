"""Precompute quarry scope by year and nearest study region.

Inputs: annual class rasters and study-area GeoJSON. Outputs: local scope rasters and JSON; R2 keys rasters/quarry_scope_YYYY.tif and data/quarry_scope.json.
"""

from __future__ import annotations

import argparse
import json
import re
import tempfile
import unicodedata
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import Affine
from rasterio.windows import Window, transform as window_transform
from shapely import distance, points
from shapely.geometry import shape
from shapely.ops import transform as transform_geometry
from pyproj import Transformer


ROOT = Path(__file__).resolve().parents[2]
YEARS = tuple(range(2017, 2026))
HA_PER_PIXEL = 0.01
PIXEL_M = 10
NEARBY_M = 3000
KNOWN_TOTAL_HA = {2017: 3875.88, 2021: 4645.92, 2025: 4303.57}
REGION_IDS = (
    "pu-luong", "cuc-phuong", "hoa-lu-trang-an", "tam-diep",
    "huong-son-lac-thuy", "kim-bang", "van-long-dong-tam",
)
REGION_NAME_TO_ID = {
    "Pu Luong Karst": "pu-luong",
    "Cuc Phuong": "cuc-phuong",
    "Hoa Lu / Trang An": "hoa-lu-trang-an",
    "Tam Diep": "tam-diep",
    "Huong Son – Lac Thuy": "huong-son-lac-thuy",
    "Kim Bang": "kim-bang",
    "Van Long NR – Dong Tam": "van-long-dong-tam",
}


def slug(value: str) -> str:
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", ascii_value.lower()))


def _window_mask(geometries, out_shape, transform):
    """Burn one independent center-based mask per geometry."""
    return [
        rasterize([(geom, 1)], out_shape=out_shape, transform=transform,
                  fill=0, dtype="uint8", all_touched=False).astype(bool)
        for geom in geometries
    ]


def classify_quarry_block(classes, transform, polygons, buffers, ordered_ids):
    """Assign each class-3 center once; ties resolve by ascending region ID."""
    height, width = classes.shape
    shape_hw = (height, width)
    inside_masks = _window_mask(polygons, shape_hw, transform)
    inside_any = np.logical_or.reduce(inside_masks)
    assignment = np.zeros(shape_hw, dtype=np.uint8)
    quarry = classes == 3

    # Assign overlaps deterministically to the lower region ID.
    index_by_id = {region_id: i for i, region_id in enumerate(ordered_ids)}
    for region_id in ordered_ids:
        i = index_by_id[region_id]
        target = quarry & inside_masks[i] & (assignment == 0)
        assignment[target] = i + 1

    buffer_masks = _window_mask(buffers, shape_hw, transform)
    nearby_any = np.logical_or.reduce(buffer_masks) & ~inside_any
    rr, cc = np.nonzero(quarry & nearby_any)
    if rr.size:
        xs = transform.c + (cc + 0.5) * transform.a + (rr + 0.5) * transform.b
        ys = transform.f + (cc + 0.5) * transform.d + (rr + 0.5) * transform.e
        pixel_centers = points(xs, ys)
        candidate_regions = np.stack([mask[rr, cc] for mask in buffer_masks], axis=1)
        distances = np.full((rr.size, len(ordered_ids)), np.inf, dtype=np.float64)
        for i, region_id in enumerate(ordered_ids):
            eligible = candidate_regions[:, i]
            if eligible.any():
                distances[eligible, i] = distance(pixel_centers[eligible], polygons[i])
        # np.argmin picks the first minimum; ordered_ids is ascending.
        nearest = np.argmin(distances, axis=1)
        minimum = distances[np.arange(rr.size), nearest]
        if np.any(minimum > NEARBY_M + 1e-7):
            raise RuntimeError("A nearby candidate is more than 3 km from every region")
        assignment[rr, cc] = nearest.astype(np.uint8) + 11

    # Any remaining class-3 pixel belongs to Elsewhere.
    elsewhere = quarry & ~inside_any & ~nearby_any
    assignment[elsewhere] = 21
    if np.any(quarry & (assignment == 0)) or np.any((~quarry) & (assignment != 0)):
        raise RuntimeError("Quarry pixel classification did not form an exact partition")
    return assignment


def read_areas(path: Path):
    document = json.loads(path.read_text(encoding="utf-8"))
    features = document.get("features", [])
    by_id = {}
    to_metric = Transformer.from_crs("EPSG:4326", "EPSG:32648", always_xy=True).transform
    for feature in features:
        name = feature["properties"]["name"]
        region_id = REGION_NAME_TO_ID.get(name)
        if region_id not in REGION_IDS:
            raise ValueError(f"Study area name does not map to a known region ID: {name}")
        by_id[region_id] = transform_geometry(to_metric, shape(feature["geometry"]))
    if set(by_id) != set(REGION_IDS):
        raise ValueError("Study-area features do not match all seven region IDs")
    # Tie order is explicitly the lexically lower stable region ID.
    return [(region_id, by_id[region_id]) for region_id in sorted(REGION_IDS)]


def write_cog(path: Path, values, profile):
    cog_profile = {
        "driver": "COG", "height": profile["height"], "width": profile["width"],
        "count": 1, "dtype": "uint8", "crs": profile["crs"],
        "transform": profile["transform"], "nodata": 0,
        "compress": "DEFLATE", "blocksize": 512,
        "overview_resampling": "NEAREST", "NUM_THREADS": "ALL_CPUS",
    }
    with rasterio.open(path, "w", **cog_profile) as dst:
        dst.write(values, 1)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--rasters", type=Path, default=ROOT / "data/raster_trial_v3")
    parser.add_argument("--areas", type=Path, default=ROOT / "web/public/dev/study_areas.geojson")
    parser.add_argument("--public", type=Path, default=ROOT / "web/public")
    args = parser.parse_args()

    area_rows = read_areas(args.areas)
    ordered_ids = [row[0] for row in area_rows]
    polygons = [row[1] for row in area_rows]
    buffers = [polygon.buffer(NEARBY_M) for polygon in polygons]
    region_names = {REGION_NAME_TO_ID[feature["properties"]["name"]]: feature["properties"]["name"]
                    for feature in json.loads(args.areas.read_text(encoding="utf-8"))["features"]}
    if len(REGION_IDS) != len(set(REGION_IDS)):
        raise ValueError("Duplicate region IDs")

    out_data = args.public / "data" / "quarry_scope.json"
    out_rasters = args.public / "rasters"
    destinations = [out_data] + [out_rasters / f"quarry_scope_{year}.tif" for year in YEARS]
    collisions = [str(path) for path in destinations if path.exists()]
    if collisions:
        raise FileExistsError("Refusing to overwrite existing output(s): " + ", ".join(collisions))

    region_counts = {year: {region_id: {"inside": 0, "nearby": 0} for region_id in ordered_ids}
                     for year in YEARS}
    totals = {year: {"wholeMap": 0, "elsewhere": 0} for year in YEARS}

    with tempfile.TemporaryDirectory(prefix="quarry_scope_") as temp_name:
        temp_dir = Path(temp_name)
        temp_rasters = {}
        raster_profiles = {}
        sources = {}
        try:
            for year in YEARS:
                source_path = args.rasters / f"class_{year}_mosaic.vrt"
                source = rasterio.open(source_path)
                if source.crs.to_string() != "EPSG:32648" or source.transform.a != PIXEL_M or source.transform.e != -PIXEL_M:
                    raise ValueError(f"Unexpected grid or CRS in {source_path}")
                if source.count != 1:
                    raise ValueError(f"Expected one class band in {source_path}")
                if sources:
                    first = next(iter(sources.values()))
                    if (source.width, source.height, source.transform, source.crs) != (first.width, first.height, first.transform, first.crs):
                        raise ValueError(f"Raster grid differs in year {year}")
                sources[year] = source
                profile = source.profile.copy()
                raster_profiles[year] = profile
                temp_rasters[year] = temp_dir / f"quarry_scope_{year}.tif"
                # Create a tiled temporary GTiff, then convert to a COG after processing.
                with rasterio.open(temp_rasters[year], "w", driver="GTiff", height=source.height,
                                   width=source.width, count=1, dtype="uint8", crs=source.crs,
                                   transform=source.transform, nodata=0,
                                   tiled=True, blockxsize=512, blockysize=512,
                                   compress="DEFLATE", predictor=2) as _dst:
                    pass

            for year, source in sources.items():
                print(f"Processing {year}", flush=True)
                with rasterio.open(temp_rasters[year], "r+") as dst:
                    for row_off in range(0, source.height, 256):
                        height = min(256, source.height - row_off)
                        window = Window(0, row_off, source.width, height)
                        transform = window_transform(window, source.transform)
                        classes = source.read(1, window=window)
                        assignment = classify_quarry_block(classes, transform, polygons, buffers, ordered_ids)
                        dst.write(assignment, 1, window=window)
                        totals[year]["wholeMap"] += int(np.count_nonzero(classes == 3))
                        totals[year]["elsewhere"] += int(np.count_nonzero(assignment == 21))
                        for i, region_id in enumerate(ordered_ids):
                            region_counts[year][region_id]["inside"] += int(np.count_nonzero(assignment == i + 1))
                            region_counts[year][region_id]["nearby"] += int(np.count_nonzero(assignment == i + 11))
                part_sum = totals[year]["elsewhere"] + sum(
                    v["inside"] + v["nearby"] for v in region_counts[year].values()
                )
                if part_sum != totals[year]["wholeMap"]:
                    raise RuntimeError(f"Pixel partition failed in {year}: {part_sum} != {totals[year]['wholeMap']}")
                actual_ha = totals[year]["wholeMap"] * HA_PER_PIXEL
                if year in KNOWN_TOTAL_HA and round(actual_ha, 2) != KNOWN_TOTAL_HA[year]:
                    raise RuntimeError(f"Known v3 total mismatch in {year}: {actual_ha:.2f} ha")
                print(f"  total={actual_ha:.2f} ha; partition exact", flush=True)

            # Preserve the current published inside-only numbers exactly at the
            # 2025 endpoint (the existing single-year metric is a 2017-2025 row).
            existing_metric_paths = [args.public / "data" / name for name in ("forest_loss.json", "habitat_loss.json")]
            inside_2025 = region_counts[2025]
            union_inside_2025 = sum(row["inside"] for row in inside_2025.values())
            for metric_path in existing_metric_paths:
                if not metric_path.exists():
                    raise FileNotFoundError(f"Existing inside-only metric data is missing: {metric_path}")
                old_rows = json.loads(metric_path.read_text(encoding="utf-8"))
                old_quarry = {row["study_area"]: float(row["value"]) for row in old_rows
                              if row.get("metric") == "quarry_footprint" and row.get("year_end") == 2025}
                for region_id in ordered_ids:
                    area_name = region_names[region_id]
                    actual = round(inside_2025[region_id]["inside"] * HA_PER_PIXEL, 1)
                    if old_quarry.get(area_name) != actual:
                        raise RuntimeError(f"Inside-only figure mismatch in {metric_path.name} for {area_name}: {actual} != {old_quarry.get(area_name)}")
                overall_actual = round(union_inside_2025 * HA_PER_PIXEL, 1)
                if old_quarry.get("All regions (overall)") != overall_actual:
                    raise RuntimeError(f"Inside-only overall mismatch in {metric_path.name}: {overall_actual} != {old_quarry.get('All regions (overall)')}")
            print("  2025 inside-only values match existing forest/habitat metrics", flush=True)

            records = []
            for year in YEARS:
                for region_id in ordered_ids:
                    item = region_counts[year][region_id]
                    records.append({
                        "year": year, "regionId": region_id, "area": region_names[region_id],
                        "insideHa": round(item["inside"] * HA_PER_PIXEL, 2),
                        "nearbyHa": round(item["nearby"] * HA_PER_PIXEL, 2),
                        "insidePlusNearbyHa": round((item["inside"] + item["nearby"]) * HA_PER_PIXEL, 2),
                    })
            summary = {
                "method": "Class 3 pixel centers; inside region or outside every region within 3 km assigned by minimum distance to polygon edge; equal distances assigned to lexically lower region ID; beyond 3 km is Elsewhere.",
                "crs": "EPSG:32648", "pixelSizeM": PIXEL_M, "pixelAreaHa": HA_PER_PIXEL,
                "regionIds": ordered_ids, "records": records,
                "totals": [{
                    "year": year,
                    "wholeMapHa": round(totals[year]["wholeMap"] * HA_PER_PIXEL, 2),
                    "insideAllRegionsHa": round(sum(v["inside"] for v in region_counts[year].values()) * HA_PER_PIXEL, 2),
                    "nearbyAllRegionsHa": round(sum(v["nearby"] for v in region_counts[year].values()) * HA_PER_PIXEL, 2),
                    "elsewhereHa": round(totals[year]["elsewhere"] * HA_PER_PIXEL, 2),
                    "partitionDifferencePixels": 0,
                } for year in YEARS],
                "rasterCodes": {"0": "not class 3", "1-7": "inside regions by regionIds order", "11-17": "nearby assigned regions by regionIds order", "21": "Elsewhere beyond 3 km"},
            }
            temp_json = temp_dir / "quarry_scope.json"
            temp_json.write_text(json.dumps(summary, separators=(",", ":")), encoding="utf-8")
            # Convert all completed temporary rasters into COGs before publishing any.
            for year in YEARS:
                temp_cog = temp_dir / f"quarry_scope_{year}_cog.tif"
                with rasterio.open(temp_rasters[year]) as source:
                    values = source.read(1)
                    write_cog(temp_cog, values, raster_profiles[year])
                with rasterio.open(temp_cog) as check:
                    layout = check.tags(ns="IMAGE_STRUCTURE").get("LAYOUT")
                    if layout != "COG" or check.crs.to_string() != "EPSG:32648":
                        raise RuntimeError(f"COG validation failed for {year}")
            args.public.joinpath("data").mkdir(parents=True, exist_ok=True)
            out_rasters.mkdir(parents=True, exist_ok=True)
            import shutil
            shutil.copy2(temp_json, out_data)
            for year in YEARS:
                shutil.copy2(temp_dir / f"quarry_scope_{year}_cog.tif", out_rasters / f"quarry_scope_{year}.tif")
            print(f"Wrote {len(records)} regional records and {len(YEARS)} assignment COGs")
        finally:
            for source in sources.values():
                source.close()


if __name__ == "__main__":
    main()
