# Forest metric definition

## Official classes

- **Forest** is total tree cover: plain forest (class 1) plus karst forest (class 2).
- **Habitat** is class 2 (karst forest), a subset of Forest.
- Forest and Habitat overlap. Do not add their areas or losses together.
- A class 1 ↔ class 2 transition is internal to Forest and is neither Forest loss nor gain.

## v3 inputs and options

The v3 class rasters are under `data/raster_trial_v3/` as
`class_YEAR_mosaic.vrt`. The standard study-area boundary is
`data/study_areas/habitat_areas.geojson`.

- `habitat_loss.py`: `--r2017`, `--r2025`, `--areas`, `--outdir`,
  `--year-start`, `--year-end`, and `--target habitat|forest|both`.
- `habitat_drivers.py`: `--r-start`, `--r-end`, `--areas`, `--year-start`,
  `--year-end`, and `--out`. Optional boundary/driver controls are documented
  in the script's `--help` output.
- `annual_compare.py`: `--raster-dir`, `--year-start`, `--year-end`, and
  `--out`. Its default raster directory is `web/public/rasters/`, and its
  default boundary is `web/public/dev/study_areas.geojson`.

These commands generate local outputs. This document does not assert that any
particular data file currently served by the live site was regenerated.

> Data published to the live site before 2026-12-15 may use the earlier class-1 Forest definition; regenerate and re-upload to align.
