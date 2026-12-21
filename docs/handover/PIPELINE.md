# Pipeline order and metric contracts

> **Start here:** Follow [CLIENT_HANDOVER.md](CLIENT_HANDOVER.md) first for the complete non-technical handover. This file is the detailed reference for pipeline details.

The owner must first transfer the required local inputs (class rasters, study
area boundaries, and any site/protected-area layers) from the separately held
data package. Outputs must go to a new local output folder during review; do not
write generated data into the source package or publish it before validation.

## Recommended order

1. Prepare and validate the annual class rasters and boundaries. The standard
   metric boundary inputs documented by the scripts are
   `data/study_areas/habitat_areas.geojson` and, for annual comparison,
   `web/public/dev/study_areas.geojson`.
2. Run `pipeline/metrics/habitat_loss.py` on the requested start/end class VRTs.
   It writes `forest_loss_*.csv` and `habitat_loss_*.csv` under `--outdir`.
   Forest is classes 1+2 (plain + karst forest); Habitat is class 2. Forest is
   a superset of Habitat and must not be summed with it. Internal class 1↔2
   changes are not Forest loss or gain.
3. Run `pipeline/metrics/annual_compare.py` on aligned annual rasters. Its
   configurable defaults cover 2017–2025; `--raster-dir`, `--year-start`,
   `--year-end`, and `--out` select input range and destination. It writes
   aggregate pair records, normally to `web/public/data/annual_compare.json`.
   It uses the same Forest/Habitat class definitions.
4. Run `pipeline/metrics/run_all_fragmentation.py` for the supported years,
   then `habitat_patches.py` and `habitat_corridors.py` for the map outlines.
   These are Habitat/class-2 products. Review each script's arguments before
   running; their raster, boundary, and output paths must point to the owner's
   local package and a new output directory.
5. Run `pipeline/metrics/habitat_drivers.py` for the required year pairs and
   boundaries. It produces quarry/agriculture driver GeoJSON. Use the original
   boundary for the usual driver result; buffered-boundary options change
   spatial scope and should be reviewed separately.
6. With the matching site and protected-area inputs available, run the
   priority-scoring scripts under `pipeline/priority-scoring/`, followed by
   the policy-bank pair script where required. Validate their schemas and
   aggregate outputs before packaging.

## Runtime key families

The frontend/Worker data contract includes `data/forest_loss.json`,
`data/habitat_loss.json`, `data/annual_compare.json`,
`data/fragmentation_YEAR.json`, `data/drivers/drivers_YEAR.geojson`, and
`dev/habitat_patches_YEAR.geojson` / `dev/habitat_corridors_YEAR.geojson`.
The exact package depends on enabled features and must be listed in the
client's data manifest. Do not include raw geometries or private source data in
Git.

> Data published to the live site before 2026-12-15 may use the older class-1 Forest definition until regenerated.

## Live Forest metric provenance

The live `forest_loss.json` and `annual_compare.json` use Forest as total tree cover (classes 1+2). The method text in the live `forest_loss.json` confirms this definition. The exact run that produced the current live `forest_loss.json` was not preserved; the client should regenerate it and compare the result before publishing.

`habitat_loss.py` (`run_track`) writes the Forest JSON beside its CSV as `forest_loss_2017_2025.json` in the configured output directory (normally `outputs/`). Copying or renaming that file to `data/forest_loss.json` is a manual step; no repository script performs that rename.

The boundary required by `habitat_loss.py` is private and is not in GitHub. The client must receive it by secure transfer and set `--areas` to `<PRIVATE_DATA_ROOT>/study_areas/habitat_areas.geojson`.
