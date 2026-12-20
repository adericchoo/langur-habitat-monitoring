"""Build Landsat XYZ basemap tiles.

Inputs: annual RGBA TIFFs and study-area GeoJSON. Outputs: local PNG tiles;
R2 key pattern basemap/<year-folder>/{z}/{x}/{y}.png. Defaults are repo-relative.
"""

from pathlib import Path
import argparse, json, math, os, sys, time, warnings
import numpy as np
import rasterio
from rasterio.enums import ColorInterp, Resampling
from rasterio.errors import NotGeoreferencedWarning
warnings.filterwarnings("ignore", category=NotGeoreferencedWarning)
from rasterio.io import MemoryFile
from rasterio.warp import reproject, transform_bounds, transform
from affine import Affine
from shapely.geometry import shape, box
from shapely.ops import transform as geom_transform

ROOT_DIR = Path(__file__).resolve().parents[1]
SRC_DIR = ROOT_DIR / "basemap_exports_landsat"
WEB_BASEMAP = ROOT_DIR / "web" / "public" / "basemap"
PREVIEW_DIR = SRC_DIR / "previews"
AREAS_PATH = ROOT_DIR / "data" / "study_areas" / "habitat_areas.geojson"
ORIGIN = 20037508.342789244
TILE_SIZE = 256
MIN_ZOOM = 8
MAX_ZOOM = 13

def xyz_range(bounds, z):
    left, bottom, right, top = bounds
    n = 2 ** z
    span = (2 * ORIGIN) / n
    x0 = max(0, math.floor((left + ORIGIN) / span))
    x1 = min(n - 1, math.ceil((right + ORIGIN) / span) - 1)
    y0 = max(0, math.floor((ORIGIN - top) / span))
    y1 = min(n - 1, math.ceil((ORIGIN - bottom) / span) - 1)
    return x0, x1, y0, y1

def tile_transform(z, x, y):
    span = (2 * ORIGIN) / (2 ** z)
    pixel = span / TILE_SIZE
    return Affine(pixel, 0, -ORIGIN + x * span, 0, -pixel, ORIGIN - y * span)

def write_rgba_png(rgba):
    with MemoryFile() as mem:
        with mem.open(driver="PNG", width=TILE_SIZE, height=TILE_SIZE,
                      count=4, dtype="uint8") as ds:
            ds.write(rgba)
            ds.colorinterp = (ColorInterp.red, ColorInterp.green,
                              ColorInterp.blue, ColorInterp.alpha)
        return mem.read()

def read_rgba_png(data):
    with MemoryFile(data) as mem:
        with mem.open() as ds:
            if (ds.driver != "PNG" or ds.width != TILE_SIZE or ds.height != TILE_SIZE
                    or ds.count != 4 or ds.dtypes != ("uint8",)*4
                    or ds.colorinterp[-1] != ColorInterp.alpha):
                raise RuntimeError("Tile failed 256x256 RGBA PNG validation.")
            return ds.read()

def project_aoi():
    with AREAS_PATH.open(encoding="utf-8") as f:
        fc = json.load(f)
    if not fc.get("features"):
        raise RuntimeError("Study-area GeoJSON has no features.")
    transformer = rasterio.warp.transform_geom
    projected = [shape(transformer("EPSG:4326", "EPSG:3857", ft["geometry"])) for ft in fc["features"]]
    union = projected[0]
    for g in projected[1:]:
        union = union.union(g)
    return union, len(projected)

def tile_year(year):
    src_path = SRC_DIR / f"delacour_langur_{year}_landsat_true_colour_basemap_RGBA.tif"
    folder_name = f"tiles-{year}-landsat-new" if year == 2000 else f"tiles-{year}"
    out_dir = WEB_BASEMAP / folder_name
    preview_dir = PREVIEW_DIR
    if out_dir.exists():
        raise RuntimeError(f"Output folder already exists: {out_dir}")
    if not preview_dir.exists():
        preview_dir.mkdir(parents=True)
    preview_path = preview_dir / f"landsat_basemap_{year}_z8.png"
    if preview_path.exists():
        raise RuntimeError(f"Preview already exists: {preview_path}")
    aoi_union, feature_count = project_aoi()
    out_dir.mkdir(parents=True)
    z8_tiles = {}
    tile_count = 0
    candidate_tiles = 0
    total_bytes = 0
    transparent_tiles = 0
    black_tiles = 0
    near_black_pixels = 0
    nontransparent_pixels = 0
    all_alpha_zero_pixels = 0
    total_pixels = 0
    with rasterio.open(src_path) as src:
        if src.count != 4 or src.colorinterp[-1] != ColorInterp.alpha:
            raise RuntimeError(f"{year}: expected RGBA source.")
        bounds3857 = transform_bounds(src.crs, "EPSG:3857", *src.bounds, densify_pts=41)
        source_rgba = src.read([1, 2, 3, 4])
        alpha_src = source_rgba[3].astype(np.float32)
        alpha_scale = alpha_src / 255.0
        rgb_sources = source_rgba[:3].astype(np.float32) * alpha_scale[None, :, :]
        del source_rgba
        tile_outer_bounds = []
        for z in range(MIN_ZOOM, MAX_ZOOM + 1):
            x0, x1, y0, y1 = xyz_range(bounds3857, z)
            span = (2 * ORIGIN) / (2 ** z)
            tile_outer_bounds = [-ORIGIN + x0 * span, ORIGIN - (y1 + 1) * span,
                                 -ORIGIN + (x1 + 1) * span, ORIGIN - y0 * span]
            if not box(*tile_outer_bounds).covers(aoi_union):
                raise RuntimeError(f"{year}: generated tile extent does not cover all study areas.")
            if z == MIN_ZOOM:
                prev_w = (x1 - x0 + 1) * TILE_SIZE
                prev_h = (y1 - y0 + 1) * TILE_SIZE
                preview_canvas = np.zeros((4, prev_h, prev_w), dtype=np.uint8)
                preview_x0, preview_y0 = x0, y0
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    candidate_tiles += 1
                    transform_dst = tile_transform(z, x, y)
                    alpha_avg = np.zeros((TILE_SIZE, TILE_SIZE), dtype=np.float32)
                    rgb_avg = np.zeros((3, TILE_SIZE, TILE_SIZE), dtype=np.float32)
                    for band in range(3):
                        reproject(
                            source=rgb_sources[band], destination=rgb_avg[band],
                            src_transform=src.transform, src_crs=src.crs,
                            dst_transform=transform_dst, dst_crs="EPSG:3857",
                            resampling=Resampling.average, init_dest_nodata=True,
                            num_threads=2,
                        )
                    reproject(
                        source=alpha_src, destination=alpha_avg,
                        src_transform=src.transform, src_crs=src.crs,
                        dst_transform=transform_dst, dst_crs="EPSG:3857",
                        resampling=Resampling.average, init_dest_nodata=True,
                        num_threads=2,
                    )
                    alpha_u8 = np.clip(np.rint(alpha_avg), 0, 255).astype(np.uint8)
                    denom = alpha_avg / 255.0
                    rgb_u8 = np.zeros_like(rgb_avg, dtype=np.uint8)
                    valid = denom > 1e-6
                    for band in range(3):
                        rgb_u8[band][valid] = np.clip(
                            np.rint(rgb_avg[band][valid] / denom[valid]), 0, 255
                        ).astype(np.uint8)
                    rgba = np.concatenate((rgb_u8, alpha_u8[None, :, :]), axis=0)
                    data = write_rgba_png(rgba)
                    checked = read_rgba_png(data)
                    alpha = checked[3]
                    if not np.any(alpha):
                        transparent_tiles += 1
                        all_alpha_zero_pixels += alpha.size
                        total_pixels += alpha.size
                        continue
                    visible = alpha > 0
                    if not np.any(np.any(checked[:3, visible] > 0, axis=0)):
                        black_tiles += 1
                    nontransparent_pixels += int(np.count_nonzero(visible))
                    near_black_pixels += int(np.count_nonzero(visible & np.all(checked[:3] <= 10, axis=0)))
                    all_alpha_zero_pixels += int(np.count_nonzero(alpha == 0))
                    total_pixels += alpha.size
                    path = out_dir / str(z) / str(x) / f"{y}.png"
                    path.parent.mkdir(parents=True, exist_ok=True)
                    if path.exists():
                        raise RuntimeError(f"Refusing to overwrite existing tile {path}")
                    path.write_bytes(data)
                    tile_count += 1
                    total_bytes += len(data)
                    if z == MIN_ZOOM:
                        px = (x - preview_x0) * TILE_SIZE
                        py = (y - preview_y0) * TILE_SIZE
                        preview_canvas[:, py:py+TILE_SIZE, px:px+TILE_SIZE] = checked
            print(f"{year}: finished zoom {z}", flush=True)
        preview_bytes = write_preview(preview_canvas)
        preview_path.write_bytes(preview_bytes)
    transparent_pct = 0.0 if tile_count else 100.0
    black_pct = 100 * black_tiles / tile_count if tile_count else 100
    summary = {
        "year": year, "folder": folder_name, "tile_count": tile_count,
        "candidate_tile_count": candidate_tiles, "transparent_tiles_skipped": transparent_tiles,
        "transparent_candidate_pct": (100 * transparent_tiles / candidate_tiles if candidate_tiles else 0),
        "total_bytes": total_bytes, "zooms": [MIN_ZOOM, MAX_ZOOM],
        "transparent_tiles": 0, "transparent_tile_pct": transparent_pct,
        "black_tiles": black_tiles, "black_tile_pct": black_pct,
        "near_black_pixel_threshold_rgb_le_10": (100 * near_black_pixels / nontransparent_pixels if nontransparent_pixels else 0),
        "nontransparent_pixels": nontransparent_pixels,
        "transparent_pixel_pct": 100 * all_alpha_zero_pixels / total_pixels if total_pixels else 100,
        "preview": str(preview_path), "study_area_features": feature_count,
        "tile_extent_covers_study_areas": True,
    }
    print(json.dumps(summary), flush=True)
    if transparent_pct != 0 or black_pct > 5:
        raise RuntimeError(f"{year}: emitted all-transparent tiles or all-black tiles exceed 5 percent.")
    return summary

def write_preview(canvas):
    h, w = canvas.shape[1:]
    with MemoryFile() as mem:
        with mem.open(driver="PNG", width=w, height=h, count=4, dtype="uint8") as ds:
            ds.write(canvas)
            ds.colorinterp = (ColorInterp.red, ColorInterp.green,
                              ColorInterp.blue, ColorInterp.alpha)
        return mem.read()

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--year", type=int, required=True)
    ap.add_argument("--input-dir", type=Path, default=SRC_DIR, help="Annual RGBA TIFF directory (repo-relative default).")
    ap.add_argument("--output-dir", type=Path, default=WEB_BASEMAP, help="Tile output directory (repo-relative default).")
    ap.add_argument("--areas", type=Path, default=AREAS_PATH, help="Study-area GeoJSON path (repo-relative default).")
    args = ap.parse_args()
    if args.year < 2000 or args.year > 2016:
        raise SystemExit("Year must be 2000-2016.")
    SRC_DIR = args.input_dir.resolve()
    WEB_BASEMAP = args.output_dir.resolve()
    PREVIEW_DIR = SRC_DIR / "previews"
    AREAS_PATH = args.areas.resolve()
    result = tile_year(args.year)
    sys.exit(0)
