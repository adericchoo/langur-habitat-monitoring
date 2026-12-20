"""Convert and validate annual land-cover TIFFs.

Inputs: source TIFFs and a reference raster. Outputs: local converted TIFFs plus
CSV/JSON validation summaries; R2 key pattern rasters/landcover_YYYY.tif.
Defaults are relative to the repository root.
"""

from pathlib import Path
import argparse, csv, json, math, sys
import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.warp import reproject
from rasterio.shutil import copy as rio_copy
from pyproj import Geod, Transformer

ROOT_DIR = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT_DIR / "updated maps"
OUT_DIR = ROOT_DIR / "updated_maps_converted"
REF_PATH = ROOT_DIR / "web" / "public" / "rasters" / "landcover_2017.tif"
WORK_DIR = OUT_DIR / "_work"
AREA_CSV = OUT_DIR / "class_area_validation.csv"
CHECK_JSON = OUT_DIR / "conversion_checks.json"
YEARS = list(range(2000, 2017))
OVERVIEWS = [2, 4, 8, 16, 32]
NODATA = -9999.0
ALLOWED = set(range(1, 7))
GEOD = Geod(ellps="WGS84")

def area_by_class_source(ds):
    counts = {k: 0 for k in ALLOWED}
    unknown = set()
    for _, win in ds.block_windows(1):
        a = ds.read(1, window=win)
        vals, n = np.unique(a, return_counts=True)
        for v, c in zip(vals.tolist(), n.tolist()):
            iv = int(v)
            if iv == 0:
                continue
            if iv not in ALLOWED:
                unknown.add(iv)
            elif c:
                counts[iv] += int(c)
    return {k: counts[k] * 0.09 for k in ALLOWED}, unknown

def output_row_pixel_areas(transform, width, height):
    # Geodesic ground area per output pixel, sampled at the western edge of
    # each row; the grid is north-up in EPSG:3857.
    to_ll = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True)
    x_left = transform.c
    dx = transform.a
    dy = transform.e
    areas = np.empty(height, dtype=np.float64)
    for row in range(height):
        y_top = transform.f + row * dy
        y_bottom = y_top + dy
        xs = [x_left, x_left + dx, x_left + dx, x_left]
        ys = [y_top, y_top, y_bottom, y_bottom]
        lon, lat = to_ll.transform(xs, ys)
        areas[row] = abs(GEOD.polygon_area_perimeter(lon, lat)[0]) / 10000.0
    return areas

def area_by_class_output(ds, row_areas):
    totals = {k: 0.0 for k in ALLOWED}
    unknown = set()
    for row0 in range(0, ds.height, 256):
        h = min(256, ds.height - row0)
        arr = ds.read(1, window=((row0, row0+h), (0, ds.width)))
        for k in ALLOWED:
            row_counts = np.count_nonzero(arr == k, axis=1)
            totals[k] += float(np.dot(row_counts, row_areas[row0:row0+h]))
        vals = np.unique(arr)
        for v in vals.tolist():
            if v != NODATA and int(v) not in ALLOWED:
                unknown.add(int(v))
    return totals, unknown

def check_profile(ds, ref):
    issues = []
    if ds.crs != ref.crs: issues.append("CRS")
    if (ds.width, ds.height) != (ref.width, ref.height): issues.append("dimensions")
    if ds.transform != ref.transform: issues.append("grid/bounds/pixel size")
    if ds.count != 1: issues.append("band count")
    if ds.dtypes != ref.dtypes: issues.append("dtype")
    if ds.nodata != ref.nodata: issues.append("NoData")
    if ds.profile.get("compress", "").lower() != ref.profile.get("compress", "").lower(): issues.append("compression")
    if ds.profile.get("tiled") != ref.profile.get("tiled"): issues.append("tiling")
    if ds.block_shapes != ref.block_shapes: issues.append("block size")
    if ds.overviews(1) != ref.overviews(1): issues.append("overviews")
    tags = ds.tags(ns="IMAGE_STRUCTURE")
    if tags.get("LAYOUT") != "COG": issues.append("COG layout")
    if tags.get("OVERVIEW_RESAMPLING", "").upper() != "NEAREST": issues.append("overview resampling")
    return issues

def main():
    global SRC_DIR, OUT_DIR, REF_PATH, WORK_DIR, AREA_CSV, CHECK_JSON
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", type=Path, default=SRC_DIR, help="Source TIFF directory (repo-relative default).")
    parser.add_argument("--output-dir", type=Path, default=OUT_DIR, help="Converted TIFF and validation output directory (repo-relative default).")
    parser.add_argument("--reference", type=Path, default=REF_PATH, help="Reference land-cover raster (repo-relative default).")
    args = parser.parse_args()
    SRC_DIR = args.source_dir.resolve()
    OUT_DIR = args.output_dir.resolve()
    REF_PATH = args.reference.resolve()
    WORK_DIR = OUT_DIR / "_work"
    AREA_CSV = OUT_DIR / "class_area_validation.csv"
    CHECK_JSON = OUT_DIR / "conversion_checks.json"
    if not OUT_DIR.is_dir(): raise RuntimeError("Approved output folder is missing.")
    WORK_DIR.mkdir()
    rows = []
    outcomes = []
    with rasterio.open(REF_PATH) as ref:
        if ref.count != 1 or ref.dtypes != ("float32",) or ref.nodata != NODATA:
            raise RuntimeError("Reference profile did not match the approved description.")
        row_areas = output_row_pixel_areas(ref.transform, ref.width, ref.height)
        ref_profile = ref.profile.copy()
        ref_transform = ref.transform
        ref_crs = ref.crs
        ref_width, ref_height = ref.width, ref.height
        ref_overviews = ref.overviews(1)
        ref_image_tags = ref.tags(ns="IMAGE_STRUCTURE")
        ref_compress = ref.profile.get("compress")
        ref_blocks = ref.block_shapes

    for year in YEARS:
        src_path = SRC_DIR / f"langur_ls_{year}_light.tif"
        out_path = OUT_DIR / f"landcover_{year}.tif"
        temp_path = WORK_DIR / f"landcover_{year}_working.tif"
        if not src_path.is_file():
            raise RuntimeError(f"Missing source for year {year}.")
        if out_path.exists() or temp_path.exists():
            raise RuntimeError(f"Output collision for year {year}; refusing overwrite.")
        with rasterio.open(src_path) as src:
            if src.count < 1 or src.dtypes[0] != "int16" or src.crs is None:
                raise RuntimeError(f"Unexpected source profile for year {year}.")
            before_ha, source_unknown = area_by_class_source(src)
            src_profile = {
                "driver": "GTiff", "width": ref_width, "height": ref_height,
                "count": 1, "dtype": "float32", "crs": ref_crs,
                "transform": ref_transform, "nodata": NODATA,
                "tiled": True, "blockxsize": 512, "blockysize": 512,
                "compress": "deflate", "predictor": 3, "interleave": "band",
                "BIGTIFF": "IF_SAFER",
            }
            with rasterio.open(temp_path, "w", **src_profile) as dst:
                reproject(
                    source=rasterio.band(src, 1),
                    destination=rasterio.band(dst, 1),
                    src_transform=src.transform,
                    src_crs=src.crs,
                    src_nodata=0,
                    dst_transform=ref_transform,
                    dst_crs=ref_crs,
                    dst_nodata=NODATA,
                    resampling=Resampling.nearest,
                    init_dest_nodata=True,
                    num_threads=4,
                )
                dst.build_overviews(OVERVIEWS, Resampling.nearest)
                dst.update_tags(ns="rio_overview", resampling="nearest")
        rio_copy(
            temp_path, out_path, driver="COG", compress="DEFLATE",
            blocksize=512, overview_resampling="NEAREST",
            overview_levels="2,4,8,16,32", predictor="FLOATING_POINT",
            num_threads="ALL_CPUS", BIGTIFF="IF_SAFER",
        )
        temp_path.unlink()
        with rasterio.open(out_path) as out:
            issues = check_profile(out, type("Ref", (), {
                "crs": ref_crs, "width": ref_width, "height": ref_height,
                "transform": ref_transform, "count": 1, "dtypes": ("float32",),
                "nodata": NODATA, "profile": {"compress": ref_compress, "tiled": True},
                "block_shapes": ref_blocks, "overviews": lambda self, b: ref_overviews,
            })())
            after_ha, output_unknown = area_by_class_output(out, row_areas)
            if out.width <= 0 or out.height <= 0 or out_path.stat().st_size == 0:
                issues.append("empty output")
            if source_unknown:
                issues.append("source has class outside 0-6")
            if output_unknown:
                issues.append("output has class outside 1-6")
            diffs = {}
            for k in sorted(ALLOWED):
                before = before_ha[k]
                after = after_ha[k]
                pct = (100.0 * (after - before) / before) if before else (0.0 if after == 0 else float("inf"))
                diffs[k] = pct
                rows.append({
                    "year": year, "class": k,
                    "source_area_ha": f"{before:.6f}",
                    "converted_area_ha": f"{after:.6f}",
                    "difference_pct": f"{pct:.6f}" if math.isfinite(pct) else "inf",
                    "source_pixels": "",
                    "converted_pixels": "",
                })
                if before > 100 and abs(pct) >= 2.0:
                    issues.append(f"class {k} area change >=2 percent")
            outcomes.append({
                "year": year, "file": out_path.name, "bytes": out_path.stat().st_size,
                "passed": not issues, "issues": issues,
                "classes": sorted(ALLOWED - output_unknown),
                "class_area_difference_pct": {str(k): diffs[k] for k in sorted(diffs)},
                "profile": {
                    "crs_match": True, "dimensions_match": [out_width := ref_width, ref_height],
                    "nodata": NODATA, "compression": ref_compress,
                    "block_shape": list(ref_blocks[0]), "overviews": ref_overviews,
                    "cog_layout": out.tags(ns="IMAGE_STRUCTURE").get("LAYOUT"),
                },
            })
            if issues:
                break
    with AREA_CSV.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["year","class","source_area_ha","converted_area_ha","difference_pct","source_pixels","converted_pixels"])
        writer.writeheader()
        writer.writerows(rows)
    with CHECK_JSON.open("w", encoding="utf-8") as f:
        json.dump({"results": outcomes}, f, indent=2)
    print(json.dumps({"results": outcomes, "area_csv": str(AREA_CSV), "checks_json": str(CHECK_JSON)}, indent=2))
    if len(outcomes) != len(YEARS) or not all(r["passed"] for r in outcomes):
        return 2
    return 0

if __name__ == "__main__":
    sys.exit(main())
