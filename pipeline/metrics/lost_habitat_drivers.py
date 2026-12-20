"""Polygonize former class-2 pixels now class 3 or 4.

Inputs: baseline/current class rasters and study-area GeoJSON. Outputs: local driver GeoJSON; R2 key pattern dev/lost_habitat_drivers_YYYY_YYYY.geojson.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import rasterize, shapes
from rasterio.warp import transform_geom


REGION_ID_BY_NAME = {
    "Pu Luong Karst": "pu-luong",
    "Cuc Phuong": "cuc-phuong",
    "Hoa Lu / Trang An": "hoa-lu-trang-an",
    "Tam Diep": "tam-diep",
    "Huong Son – Lac Thuy": "huong-son-lac-thuy",
    "Kim Bang": "kim-bang",
    "Van Long NR – Dong Tam": "van-long-dong-tam",
}
DRIVER_CLASSES = {3: "quarry", 4: "agriculture"}
CONNECTIVITY = 8


def component_geometries(mask: np.ndarray, affine):
    """Return one raster-aligned geometry per 8-connected true component."""
    source = mask.astype(np.uint8, copy=False)
    return [geometry for geometry, _value in shapes(
        source, mask=mask, connectivity=CONNECTIVITY, transform=affine
    )]


def component_labels(geometries, shape_hw, affine) -> np.ndarray:
    if not geometries:
        return np.zeros(shape_hw, dtype=np.int32)
    return rasterize(
        ((geometry, i) for i, geometry in enumerate(geometries, start=1)),
        out_shape=shape_hw,
        transform=affine,
        fill=0,
        dtype=np.int32,
    )


def majority_region_by_patch(patch_labels: np.ndarray, region_raster: np.ndarray,
                             patch_count: int, region_count: int) -> np.ndarray:
    """Assign each baseline habitat patch by its most common in-region pixel."""
    selected = (patch_labels > 0) & (region_raster > 0)
    out = np.zeros(patch_count + 1, dtype=np.uint8)
    if not selected.any():
        return out
    stride = region_count + 1
    keys = patch_labels[selected].astype(np.int64) * stride + region_raster[selected]
    counts = np.bincount(keys, minlength=(patch_count + 1) * stride).reshape(-1, stride)
    # argmax resolves ties to the lower region index (the feature order).
    out[1:] = counts[1:, 1:].argmax(axis=1) + 1
    out[1:][counts[1:, 1:].max(axis=1) == 0] = 0
    return out


def outside_blob_links(blob_labels: np.ndarray, patch_region_raster: np.ndarray,
                       blob_count: int) -> np.ndarray:
    """Link each outside blob to the baseline patch region at its first pixel."""
    first = np.full(blob_count + 1, blob_labels.size, dtype=np.int64)
    flat = blob_labels.ravel()
    indices = np.flatnonzero(flat)
    np.minimum.at(first, flat[indices], indices)
    if np.any(first[1:] == blob_labels.size):
        raise RuntimeError("An outside transition blob has no raster pixels")
    return np.concatenate((np.zeros(1, dtype=np.uint8),
                           patch_region_raster.ravel()[first[1:]]))


def add_components(features, mask, *, driver, scope, affine, crs, pixel_area_ha,
                   min_ha, region_id=None, linked_regions=None, region_rows=None):
    """Append filtered components and return count and retained pixel count."""
    geometries = component_geometries(mask, affine)
    if not geometries:
        return 0, 0
    labels = component_labels(geometries, mask.shape, affine)
    pixels = np.bincount(labels.ravel(), minlength=len(geometries) + 1)
    count = retained_pixels = 0
    for blob_id, geometry in enumerate(geometries, start=1):
        area_ha = float(pixels[blob_id]) * pixel_area_ha
        if area_ha < min_ha:
            continue
        props = {"driver": driver, "scope": scope,
                 "areaHa": round(area_ha, 2)}
        if scope == "inside-boundary":
            props["regionId"] = region_id
        else:
            linked_index = int(linked_regions[blob_id])
            props["linkedRegionId"] = (
                region_rows[linked_index - 1][1] if linked_index else None
            )
        features.append({
            "type": "Feature",
            "geometry": transform_geom(crs, "EPSG:4326", geometry),
            "properties": props,
        })
        count += 1
        retained_pixels += int(pixels[blob_id])
    return count, retained_pixels


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--r-baseline", type=Path, required=True)
    parser.add_argument("--r-current", type=Path, required=True)
    parser.add_argument("--areas", type=Path, required=True)
    parser.add_argument("--year-start", type=int, required=True)
    parser.add_argument("--year-end", type=int, required=True)
    parser.add_argument("--min-ha", type=float, default=0.1)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    if args.year_start >= args.year_end:
        parser.error("--year-start must be earlier than --year-end")
    if args.min_ha < 0:
        parser.error("--min-ha must be nonnegative")

    with rasterio.open(args.r_baseline) as baseline_ds, rasterio.open(args.r_current) as current_ds:
        if (baseline_ds.count < 1 or current_ds.count < 1 or
                baseline_ds.shape != current_ds.shape or
                baseline_ds.transform != current_ds.transform or
                baseline_ds.crs != current_ds.crs):
            raise ValueError("Baseline and current rasters must share a grid and CRS")
        if baseline_ds.crs is None:
            raise ValueError("Rasters must define a CRS")
        baseline = baseline_ds.read(1)
        current = current_ds.read(1)
        affine = baseline_ds.transform
        raster_crs = baseline_ds.crs.to_string()
        pixel_area_ha = abs(affine.a * affine.e - affine.b * affine.d) / 10_000.0
        shape_hw = baseline.shape

    areas_doc = json.loads(args.areas.read_text(encoding="utf-8"))
    region_rows = []
    region_shapes = []
    for feature in areas_doc.get("features", []):
        name = feature.get("properties", {}).get("name")
        region_id = REGION_ID_BY_NAME.get(name)
        if region_id is None:
            raise ValueError("Study-area feature has an unrecognized region name")
        if region_id in {row[1] for row in region_rows}:
            raise ValueError("Study-area file contains a duplicate mapped region")
        region_rows.append((len(region_rows) + 1, region_id, name))
        region_shapes.append((transform_geom("EPSG:4326", raster_crs,
                                             feature["geometry"]), len(region_rows)))
    if len(region_rows) != len(REGION_ID_BY_NAME):
        raise ValueError("Study-area file must contain exactly the seven mapped regions")

    region_raster = rasterize(region_shapes, out_shape=shape_hw, transform=affine,
                              fill=0, dtype=np.uint8)
    print("Labeling baseline class-2 patches for outside-blob links...", flush=True)
    habitat_mask = baseline == 2
    patch_geometries = component_geometries(habitat_mask, affine)
    patch_labels = component_labels(patch_geometries, shape_hw, affine)
    patch_regions = majority_region_by_patch(
        patch_labels, region_raster, len(patch_geometries), len(region_rows)
    )
    patch_region_raster = patch_regions[patch_labels].astype(np.uint8, copy=False)
    del habitat_mask, patch_geometries, patch_labels, patch_regions

    features = []
    prefilter = {driver: {} for driver in DRIVER_CLASSES.values()}
    retained_inside = {driver: {} for driver in DRIVER_CLASSES.values()}
    inside_counts = {driver: {} for driver in DRIVER_CLASSES.values()}
    outside_stats = {driver: {row[1]: [0, 0] for row in region_rows}
                     | {"unlinked": [0, 0]} for driver in DRIVER_CLASSES.values()}

    for driver_class, driver in DRIVER_CLASSES.items():
        transition = (baseline == 2) & (current == driver_class)
        print(f"Polygonizing {driver} inside each region...", flush=True)
        for region_index, region_id, _name in region_rows:
            in_region = transition & (region_raster == region_index)
            raw_pixels = int(in_region.sum())
            prefilter[driver][region_id] = raw_pixels
            count, kept = add_components(
                features, in_region, driver=driver, scope="inside-boundary",
                affine=affine, crs=raster_crs, pixel_area_ha=pixel_area_ha,
                min_ha=args.min_ha, region_id=region_id,
            )
            retained_inside[driver][region_id] = kept
            inside_counts[driver][region_id] = count

        print(f"Polygonizing {driver} outside all regions...", flush=True)
        outside = transition & (region_raster == 0)
        outside_geometries = component_geometries(outside, affine)
        outside_labels = component_labels(outside_geometries, shape_hw, affine)
        outside_count = len(outside_geometries)
        if outside_count:
            linked = outside_blob_links(outside_labels, patch_region_raster, outside_count)
            pixels = np.bincount(outside_labels.ravel(), minlength=outside_count + 1)
            for blob_id, geometry in enumerate(outside_geometries, start=1):
                area_ha = float(pixels[blob_id]) * pixel_area_ha
                if area_ha < args.min_ha:
                    continue
                linked_index = int(linked[blob_id])
                link_id = region_rows[linked_index - 1][1] if linked_index else None
                features.append({
                    "type": "Feature",
                    "geometry": transform_geom(raster_crs, "EPSG:4326", geometry),
                    "properties": {"driver": driver, "scope": "outside-boundary",
                                   "linkedRegionId": link_id,
                                   "areaHa": round(area_ha, 2)},
                })
                key = link_id if link_id is not None else "unlinked"
                outside_stats[driver][key][0] += 1
                outside_stats[driver][key][1] += int(pixels[blob_id])
        del transition, outside, outside_labels

    args.out.parent.mkdir(parents=True, exist_ok=True)
    collection = {"type": "FeatureCollection",
                  "name": f"lost_habitat_drivers_{args.year_start}_{args.year_end}",
                  "features": features}
    args.out.write_text(json.dumps(collection, ensure_ascii=False), encoding="utf-8")

    print(f"Wrote {len(features)} blobs to {args.out}")
    print(f"Pixel area: {pixel_area_ha:g} ha; minimum blob area: {args.min_ha:g} ha")
    print("Scope summary (blob count, hectares):")
    for driver in DRIVER_CLASSES.values():
        print(f"  {driver} inside-boundary:")
        for _index, region_id, name in region_rows:
            count = inside_counts[driver][region_id]
            ha = retained_inside[driver][region_id] * pixel_area_ha
            raw = prefilter[driver][region_id]
            kept = retained_inside[driver][region_id]
            share = 100.0 * kept / raw if raw else 0.0
            print(f"    {name} ({region_id}): {count}, {ha:.2f} ha; "
                  f"in-region prefilter retained {share:.2f}%")
        print(f"  {driver} outside-boundary by linkedRegionId:")
        for key, (count, pixels) in outside_stats[driver].items():
            print(f"    {key}: {count}, {pixels * pixel_area_ha:.2f} ha")


if __name__ == "__main__":
    main()
