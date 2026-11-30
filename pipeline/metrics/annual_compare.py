"""Build local screening summaries for every 2017–2025 raster pair.

Run from repo root: python pipeline/metrics/annual_compare.py
Reads gitignored COGs and study areas; writes gitignored web/public/data/annual_compare.json.
No precise geometry is written to the output.
"""
import json
from itertools import combinations
from math import atan, exp, sin, pi
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from osgeo import gdal, ogr, osr

ROOT = Path(__file__).resolve().parents[2]
YEARS = tuple(range(2017, 2026))
PAIRS = tuple(combinations(YEARS, 2))
RASTERS = ROOT / "web/public/rasters"
AREAS = ROOT / "web/public/dev/study_areas.geojson"
OUTPUT = ROOT / "web/public/data/annual_compare.json"
HARD = (3, 4, 5, 6)
TRACKS = {"forest": 1, "habitat": 2}


def main():
    features = json.loads(AREAS.read_text(encoding="utf-8"))["features"]
    names = ["All regions (overall)"] + [f["properties"]["name"] for f in features]
    sources = {y: gdal.Open(str(RASTERS / f"landcover_{y}.tif")) for y in YEARS}
    reference = sources[YEARS[0]]
    for y, ds in sources.items():
        if ds.GetProjection() != reference.GetProjection() or ds.GetGeoTransform() != reference.GetGeoTransform() or (ds.RasterXSize, ds.RasterYSize) != (reference.RasterXSize, reference.RasterYSize):
            raise ValueError(f"Raster {y} is not aligned with {YEARS[0]}")
    ref_srs = osr.SpatialReference(wkt=reference.GetProjection())
    if int(ref_srs.GetAuthorityCode(None)) != 3857:
        raise ValueError("Expected EPSG:3857; update the geodesic area calculation")

    # Pixel area on the sphere varies by latitude in Web Mercator. Integrate
    # each pixel row between its north/south edges instead of treating map metres
    # as ground metres. Result is a screening area estimate, in hectares.
    radius = 6378137.0
    gt = reference.GetGeoTransform()
    dx = abs(gt[1])
    d_lambda = dx / radius
    row_area = np.empty(reference.RasterYSize, dtype=np.float64)
    for row in range(reference.RasterYSize):
        north = gt[3] + row * gt[5]
        south = north + gt[5]
        lat_n = 2 * atan(exp(north / radius)) - pi / 2
        lat_s = 2 * atan(exp(south / radius)) - pi / 2
        row_area[row] = radius * radius * d_lambda * abs(sin(lat_n) - sin(lat_s)) / 10000

    counts = {(a, b, name, track): np.zeros(8, dtype=np.float64)
              for a, b in PAIRS for name in names for track in TRACKS}
    with TemporaryDirectory() as temp_dir:
        source_srs = osr.SpatialReference()
        source_srs.ImportFromEPSG(4326)
        source_srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
        ref_srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
        transform = osr.CoordinateTransformation(source_srs, ref_srs)
        masks = []
        for index, feature in enumerate(features):
            geom = ogr.CreateGeometryFromJson(json.dumps(feature["geometry"]))
            geom.Transform(transform)
            vector = ogr.GetDriverByName("Memory").CreateDataSource("")
            layer = vector.CreateLayer("area", srs=ref_srs, geom_type=ogr.wkbUnknown)
            row = ogr.Feature(layer.GetLayerDefn())
            row.SetGeometry(geom)
            layer.CreateFeature(row)
            path = str(Path(temp_dir) / f"mask_{index}.tif")
            mask_ds = gdal.GetDriverByName("GTiff").Create(path, reference.RasterXSize, reference.RasterYSize, 1, gdal.GDT_Byte, options=["TILED=YES", "COMPRESS=DEFLATE"])
            mask_ds.SetGeoTransform(gt)
            mask_ds.SetProjection(reference.GetProjection())
            gdal.RasterizeLayer(mask_ds, [1], layer, burn_values=[1])
            mask_ds.FlushCache()
            masks.append(mask_ds)
        block = 512
        for row_off in range(0, reference.RasterYSize, block):
          for col_off in range(0, reference.RasterXSize, block):
            height = min(block, reference.RasterYSize - row_off)
            width = min(block, reference.RasterXSize - col_off)
            arrays = {y: ds.GetRasterBand(1).ReadAsArray(col_off, row_off, width, height) for y, ds in sources.items()}
            region_masks = [ds.GetRasterBand(1).ReadAsArray(col_off, row_off, width, height).astype(bool) for ds in masks]
            union = np.logical_or.reduce(region_masks)
            weights = row_area[row_off:row_off + height, None]
            for a, b in PAIRS:
                av, bv = arrays[a], arrays[b]
                valid = (av >= 1) & (av <= 6) & (bv >= 1) & (bv <= 6)
                for name, mask in zip(names, [union] + region_masks):
                    inside = valid & mask
                    if not inside.any():
                        continue
                    joint = np.bincount(
                        (av[inside].astype(np.int64) * 7 + bv[inside].astype(np.int64)).ravel(),
                        weights=np.broadcast_to(weights, av.shape)[inside],
                        minlength=49,
                    ).reshape(7, 7)
                    for track, target in TRACKS.items():
                        out = counts[a, b, name, track]
                        out[0] += joint[target, 1:7].sum()
                        out[1] += joint[1:7, target].sum()
                        out[2] += joint[1:7, 3].sum()
                        for i, klass in enumerate(HARD):
                            out[3 + i] += joint[target, klass]
                        out[7] += joint[list(HARD), target].sum()
        records = []
        for (a, b, name, track), c in counts.items():
            loss = float(sum(c[3:7]))
            gain = float(c[7])
            records.append({
                "baseline": a, "current": b, "area": name, "track": track,
                "startHa": round(float(c[0]), 1), "endHa": round(float(c[1]), 1),
                "grossLossHa": round(loss, 1), "grossGainHa": round(gain, 1),
                "lossRatePctPerYr": round(100 * loss / c[0] / (b - a), 2) if c[0] else None,
                "quarryHa": round(float(c[2]), 1),
                "drivers": {"mining": round(100 * c[3] / loss, 1) if loss else 0,
                            "farming": round(100 * c[4] / loss, 1) if loss else 0,
                            "other": round(100 * (c[5] + c[6]) / loss, 1) if loss else 0},
            })
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_text(json.dumps({"method": "aligned six-class COG pixel transitions; valid pixels in both years; spherical Web Mercator pixel area; sibling forest-class transitions excluded from hard loss/gain", "records": records}), encoding="utf-8")
        print(f"Wrote {len(records)} aggregate records to {OUTPUT}")
        masks.clear()
        mask_ds = None


if __name__ == "__main__":
    main()
