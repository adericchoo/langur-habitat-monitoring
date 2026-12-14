# Classifier to worker handoff

## Source and status

The current authorised classifier is a 699-line Earth Engine Code Editor script,
copied verbatim to `pipeline/gee/private/classifier_2017_2025_code_editor.js` on
this machine. That path is gitignored because the script contains private asset
references. SHA-256 of the copy:
`60209D3A61DAD3E521914409291E26795C5F7083D2EABA07F9FD1165C9A8DDB5`.
The user supplied the same 699-line script again; its SHA-256 matched this copy
exactly. It has not been run or independently verified in this checkout. Do not
commit it or its asset IDs to this public repository.

This is **not yet a callable backend module**. The Code Editor's `Export.*`
calls create tasks for a person to start. A worker must reproduce those calls
using the Earth Engine Python API or REST API, start tasks, poll completion, and
record failures. Do not execute JavaScript copied from the Code Editor in the
web browser or expose Earth Engine credentials there.

## Parameters and dependencies to preserve

| Item | Current script behaviour |
| --- | --- |
| Training year | 2025 labels, one model applied across requested years |
| Model | 200-tree random forest, seed 7; 64 annual embedding bands plus elevation and slope |
| Stage 1 labels | 1 Forest, 3 Quarry, 4 Agriculture, 5 Urban, 6 Other |
| Stage 2 | separates class 2 Karst forest from regular forest; karst training asset may be absent, in which case a suspected-range proxy is used |
| Decision thresholds | quarry, urban and agriculture currently all 0 |
| Cleaning | radius 2 majority filter; karst patches smaller than 50 pixels become forest |
| Export grid | 10 m, EPSG:32648, same study area each year |
| Inputs | authorised training assets, current-range/study-area assets, annual embeddings, DEM, optional Sentinel-2 indices and OSM roads |

The exact private asset paths and study geometry are in the ignored source copy.
The worker must load them from server-side configuration with authorised access.
Record asset versions, script hash, class legend, years, region, scale, CRS,
thresholds, smoothing settings, and validation results with every run.

## Output contract

For each requested year, the source script first exports a raw Earth Engine
image asset named `langur_v2_raw_<year>`, then exports a processed GeoTIFF named
`langur_v2_<year>_allbands`. Band order is `class`, `conf`, `NDVI`, `NDMI`,
`MSAVI`, `BSI`, `CarbonateIndex`, `SWIR_CarbVeg`, `PC4_Proxy`, `Elevation`,
`Slope`, `road`; missing values use -9999. A lightweight `class` + `conf`
GeoTIFF export mode also exists. `conf` is the assigned-class model probability
on a 0–100 scale, not validated accuracy.

The current script exports processed files to Google Drive. For unattended
execution, use an authorised batch export destination accessible to the worker,
then stage those files privately for the existing Python metrics. Publish only
reviewed aggregates and approved map layers. See `data-contract/gee-output-spec.md`.

## First worker milestone

1. Confirm the local copy matches the currently working GEE Code Editor version.
2. Extract the classifier into a server-side callable function taking a year and
   configured asset references; preserve the class legend and model behaviour.
3. Submit one raw asset task and one processed export task for 2025. Wait for each
   to complete before advancing the job state.
4. Check band names, CRS, pixel alignment, class codes, nodata and output size.
5. Repeat for 2017, then run `pipeline/metrics/habitat_loss.py` and
   `pipeline/metrics/fragmentation_metrics.py` against the aligned outputs.
6. Compare outputs with a known Code Editor run before enabling website jobs.

The client-facing website should submit a job and poll its status. It should
never need Earth Engine access or see private asset paths.
