"""Build coarse site summaries from the scored hotspot audit for all year pairs.

The display value is the HIGHEST hotspot priority in a site for a selected pair.
It is not a regional risk probability or classifier accuracy. No hotspot IDs,
coordinates, individual records, or exact boundaries leave the local audit CSV.
"""

import csv
import json
from contextlib import ExitStack
from itertools import combinations
from pathlib import Path

import numpy as np
import rasterio
from rasterio.mask import mask
from rasterio.warp import transform_geom

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "pipeline" / "policy-bank" / "outputs"
TARGET = ROOT / "web" / "public" / "dev"
NAMES = {
    "cuc-phuong": "Cuc Phuong",
    "hoa-lu-trang-an": "Hoa Lu / Trang An",
    "huong-son-lac-thuy": "Huong Son - Lac Thuy",
    "kim-bang": "Kim Bang",
    "pu-luong-karst": "Pu Luong Karst",
    "tam-diep-forest-nb": "Tam Diep",
    "van-long-dong-tam": "Van Long NR - Dong Tam",
}
UI_IDS = {"pu-luong-karst": "pu-luong", "tam-diep-forest-nb": "tam-diep"}
DIMS = ("D_T", "D_V", "D_E", "D_G")


def classifier_confidence(geometry: dict, rasters) -> tuple[float | None, int]:
    """Mean assigned-class confidence for non-karst pixels in a study region.

    Conf is from the current year's source raster, separate from priority.
    Values just above 100 from raster interpolation are capped at 100.
    """
    total = 0.0
    count = 0
    for ds in rasters:
        projected = transform_geom("EPSG:4326", ds.crs.to_string(), geometry)
        try:
            pixels, _ = mask(ds, [projected], crop=True, indexes=[1, 2], filled=False)
        except ValueError:
            continue  # polygon does not meet this tile
        classes, scores = pixels[0], pixels[1]
        valid = (~np.ma.getmaskarray(classes) & ~np.ma.getmaskarray(scores)
                 & (classes.data != 2) & np.isfinite(scores.data)
                 & (scores.data >= 0) & (scores.data <= 105))
        values = scores.data[valid]
        if values.size:
            total += float(np.clip(values, 0, 100).sum())
            count += values.size
    return (round(total / count, 1), count) if count else (None, 0)


def main() -> int:
    target_count = 0
    missing = []
    study_areas = json.loads((TARGET / "study_areas.geojson").read_text(encoding="utf-8"))
    region_geometry = {
        feature["properties"]["name"].replace("–", "-").replace("—", "-"): feature["geometry"]
        for feature in study_areas["features"]
    }
    for site_name in NAMES.values():
        if site_name not in region_geometry:
            raise ValueError(f"Missing study-area boundary for {site_name}")
    confidence_by_year = {}
    TARGET.mkdir(parents=True, exist_ok=True)
    for early, late in combinations(range(2017, 2026), 2):
        path = SOURCE / f"{early}-{late}" / "hotspots-scored.csv"
        if not path.is_file():
            missing.append(f"{early}-{late}")
            continue
        with path.open(newline="", encoding="utf-8") as file:
            rows = list(csv.DictReader(file))
        if late not in confidence_by_year:
            raster_paths = [ROOT / "updated maps" / f"langur_v3_{late}_light.tif"]
            raster_paths = [path for path in raster_paths if path.is_file()]
            if not raster_paths:
                raise FileNotFoundError(f"No current-year confidence raster for {late}")
            with ExitStack() as stack:
                rasters = [stack.enter_context(rasterio.open(p)) for p in raster_paths]
                confidence_by_year[late] = {
                    site_id: classifier_confidence(region_geometry[name], rasters)
                    for site_id, name in NAMES.items()
                }
        sites = []
        for site_id in sorted(set(row["site_id"] for row in rows)):
            if site_id not in NAMES:
                raise ValueError(f"Unknown site identifier: {site_id}")
            site_rows = [row for row in rows if row["site_id"] == site_id]
            scored = [row for row in site_rows if row["priority"] and all(row[d] for d in DIMS)]
            if not scored:
                continue
            top = max(scored, key=lambda row: float(row["priority"]))
            score = float(top["priority"])
            if not 0 <= score <= 100 or any(not 0 <= float(top[d]) <= 1 for d in DIMS):
                raise ValueError(f"Out-of-range priority read for {early}-{late}, {site_id}")
            conf, conf_pixels = confidence_by_year[late][site_id]
            sites.append({
                "id": UI_IDS.get(site_id, site_id),
                "name": NAMES[site_id],
                "priority": score,
                "tier": top["tier"],
                "patch_count": len(site_rows),
                "scored_count": len(scored),
                "classifier_confidence": conf,
                "confidence_pixels": conf_pixels,
                "confidence_scope": "whole_region",
                "confidence_year": late,
                "confidence_excluded_class": 2,
                "dimensions": {"threat": float(top["D_T"]), "value": float(top["D_V"]),
                               "exposure": float(top["D_E"]), "governance": float(top["D_G"])},
            })
        if not sites:
            raise ValueError(f"No scored sites for {early}-{late}")
        result = {
            "baseline": early,
            "current": late,
            "metric": "highest_scored_hotspot_priority_by_site",
            "source_script": "build_hotspots.py -> score_priority.py -> build_site_summaries.py",
            "config_hash": rows[0]["scoring_config_hash"],
            "validation": "screening; independent field validation pending",
            "limitations": "Highest suspected-change patch score in each site, not overall site risk or probability. Weights are provisional. Sites without scored patches are omitted; absence does not mean low risk. Classifier transitions, private record context, and policy conditions require partner review.",
            "sites": sorted(sites, key=lambda site: -site["priority"]),
        }
        (TARGET / f"risk-summary-{early}-{late}.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        target_count += 1
    print(f"Risk proxy summaries: {target_count}/36; missing: {', '.join(missing) or 'none'}")
    return bool(missing)


if __name__ == "__main__":
    raise SystemExit(main())
