# Local Development Status Handoff

**Project:** Langur Habitat Monitoring  
**Workspace:** `C:\studio`  
**Updated:** 2026-11-29  
**Sharing:** Local workspace note only. Do not upload, commit, or push this handoff or local geospatial data to GitHub.

## Project purpose

Build a local web interface for screening langur habitat and potential quarry/land-cover change across years, with eventual PDF report generation. The interface is currently a React/Vite/MapLibre prototype. Local TIFF-derived maps are wired for visualization; online automation and production hosting are future work.

## Work completed in this session

- Annual true-colour basemap tiles for 2017–2024 were generated locally from TIFFs; 2025 and 2000 basemap tiles are also present.
- Annual classified raster COGs `landcover_2017.tif` through `landcover_2025.tif` are available under `web/public/rasters` locally (ignored by Git).
- Map stage selects the appropriate year’s basemap and classifier layer. A map remount on year changes avoids stale tile/class layers while preserving camera state.
- Compare map renders separate baseline/current panes with imagery and the matching classifier COG for each year.
- Compare-year dropdown now includes every year 2017–2025. Baseline/current ordering remains constrained (baseline earlier than current).
- Compare sidebar explicitly says when metrics for the chosen year pair have not been calculated, rather than showing figures from another pair.
- Existing report-generation UI work includes local report preview, PDF export, and report snipping/screenshot controls (see workspace source for exact implementation).

## Changed source files

- `web/src/samples/compareYears.ts` — Compare options span 2017–2025, while only existing sample metric snapshots remain available.
- `web/src/compare/CompareContext.tsx` — shared year selection state and pair ordering.
- `web/src/compare/CompareDashboard.tsx` — pending metrics message for pairs without matching data.
- `web/src/components/CompareMap.tsx` — selected-year imagery and classifier per pane.
- `web/src/components/MapStage.tsx` — single-map selected-year classification layer and remount handling.
- `web/src/components/MapLegendCanvas.tsx` — class legend.
- `web/src/main.tsx` — COG protocol and class rendering support.
- `web/src/map/basemap.ts` — local annual tile URL mapping.

## Local data and generated assets

- True-colour tile directories: `web/public/basemap/tiles-2017` … `tiles-2024`, plus `tiles` (2025) and `tiles-2000`.
- Classifier rasters: `web/public/rasters/landcover_2017.tif` … `landcover_2025.tif`.
- TIFF source data and other locally present data are ignored/local artifacts. Do not add them to Git.
- Earlier 2025 conversion details and provenance are recorded in `docs/RASTER_2025_LOCAL_PREVIEW_HANDOFF.md`.

## Current limitation: comparison metrics

The year selectors/maps support 2017–2025, but the comparison dashboard’s synthetic sample metrics exist only for 2000, 2010, 2017, 2020, and 2025. For pairs involving years without a metrics snapshot, the dashboard now displays a pending message. Do not interpolate or present those figures as real. Real per-year validated metrics still need to be generated/loaded before all year pairs can show numeric change summaries.

## Verification

- Ran `npm.cmd run build` from `C:\studio\web` after the selector and pending-message changes.
- TypeScript and Vite production build completed successfully.
- Vite emitted its existing large-chunk warning (main JS bundle approximately 1.5 MB); build succeeded.
- No GitHub upload, commit, or push was performed.

## Run locally

```powershell
cd C:\studio\web
npm.cmd run dev
```

Then open `http://127.0.0.1:5173/`. On Habitat loss, enable Compare years and choose any baseline/current pair from 2017–2025. Locally ignored raster/tile assets must be present for the maps to render.

## Recommended next steps

### Update: annual comparison calculations

- `pipeline/metrics/annual_compare.py` now calculates gross hard-class loss, gain, start/end area, annual loss rate, quarry footprint, and destination shares for every 2017–2025 pair. It processes the aligned six-class local COGs in blocks using QGIS GDAL and NumPy, applies the local study-area polygons, excludes nodata in either year, and adjusts Web Mercator pixel area by latitude. It excludes plain-forest ↔ karst-forest switches from gross hard-class loss/gain.
- Output: `web/public/data/annual_compare.json` (576 aggregate records; gitignored). Both forest and karst-forest tracks are included for each area and year pair. No geometry is in the output.
- `web/src/compare/RasterCompareDashboard.tsx` is now used by the Habitat loss comparison view. It loads the calculated local JSON and follows the chosen area and years. It does not show synthetic sample figures or a fabricated confidence score.
- Rebuild the data from `C:\studio` with QGIS installed: `cmd /q /c "call ""C:\Program Files\QGIS 3.44.14\bin\o4w_env.bat"" >nul && ""C:\Program Files\QGIS 3.44.14\apps\Python312\python.exe"" pipeline\metrics\annual_compare.py"`.
- The older `web/src/compare/CompareDashboard.tsx` and `web/src/samples/compareYears.ts` still hold prototype sample snapshots; the new comparison page uses the raster summary loader instead. The year selector still reads the 2017–2025 option list from the sample module.
- These are screening estimates, pending independent validation. Karst forest is the classifier's class 2, not confirmed langur presence.
- Compare map outlines now load by selected year. Local patch and corridor files exist for every year 2017–2025. The 2018, 2019, 2021, 2022, 2023, and 2024 patch files were generated with `pipeline/metrics/habitat_patches_gdal.py` under QGIS Python because Windows Application Control blocks the installed `rasterio` DLL. The 2017 files were copied from the local `langur-data-light/pipeline/metrics/outputs` archive into gitignored `web/public/dev`. The 2020 and 2025 patch files were already local. The study-area boundaries and public protected-area lines remain static context in both panes.
- The existing least-cost routing script `pipeline/metrics/habitat_corridors.py` now falls back to `pipeline/metrics/gdal_raster_adapter.py` when `rasterio` is unavailable. Using QGIS Python, this generated corridors for 2018–2024 from the matching six-class COGs. Each output has intact/partial/lost statuses and geographic coordinates in the study region. Counts by year: 2017 867, 2018 967, 2019 930, 2020 962, 2021 1150, 2022 1154, 2023 1089, 2024 1064, 2025 849. These are local screening outputs, not independently validated routes. The GDAL patch generator uses the same class-2 mask, one-pixel open/close, 8-connectivity, and 100 m core criterion; its area calculation uses projected COG pixel size, so polygon area attributes require review before metric use. Patch IDs generated by the GDAL patch script are not guaranteed to match the corridor script's component IDs; use geometry for visual comparison, not ID-based joins. Do not substitute another year's lines.
- Re-run one corridor year from `C:\studio` with: `cmd /q /c "call ""C:\Program Files\QGIS 3.44.14\bin\o4w_env.bat"" >nul && ""C:\Program Files\QGIS 3.44.14\apps\Python312\python.exe"" pipeline\metrics\habitat_corridors.py --raster web\public\rasters\landcover_2022.tif --out web\public\dev\habitat_corridors_2022.geojson"`. Change both year values together.
- The compare view can pin calculated gross-loss figures for the report as screening results. The broader report still includes other sample data and needs source review before client use.
- Corridor validation audit: see `docs/CORRIDOR_VALIDATION_STATUS_2026-11-29.md`. All 2017–2025 route files passed structural checks. Independent route validation could not be done because no reference observations were found locally. Web Mercator metre distortion and differing source grids must be addressed before comparing corridor status counts across years.
- Policy screen now reads the committed `pipeline/policy-bank/results/policy-briefs-2025.json` snapshot instead of the illustrative `web/src/samples/policyBank.ts` driver matcher. The snapshot is a 2017–2025 screening run: 183 scored hotspots across seven sites, with detailed briefs for Tam Diep, Kim Bang, and Van Long - Dong Tam. The UI shows per-site counts and area, provisional top priority, protection-context groups, matched options, their grades, conditions to confirm, source citations, and SVW review status. Pinned options carry screening provenance into the report. It is a fixed 2025 snapshot, not recalculated when comparison years change; partner/legal review and refreshed priority inputs are needed before client use. `npm.cmd run build` passed after this change.
- Fetched latest `origin/main` locally (8989597, 2026-11-26) without merging or pushing. It contains the same saved policy snapshot, not per-pair policy results. The current `build_hotspots.py` expects four-class `classification_YYYY.tif` (1 quarry, 2 karst forest, 3 bare rock, 4 other) and a private DL records shapefile pack; local yearly `landcover_YYYY.tif` uses the newer six-class scheme. Do not run the old builder against these yearly rasters without adapting and validating class mapping. Policy UI now uses shared baseline/current year selectors; it displays the saved brief only for 2017→2025 and explicitly marks other pairs unavailable. `npm.cmd run build` passed. Existing pinned 2017→2025 items retain their period when years change.
- The hotspot builder now accepts `--class-schema six-class` and maps forest/karst-forest → quarry transitions to its existing `forest_to_quarry` driver; the six-class product has no separate bare-rock class. It preflights required partner site/protected-area/record shapefiles and requires aligned EPSG:32648 rasters. **Correction:** the full partner pack is locally present at `C:\studio\DL records\DL records` (nested folder): 17 point-record shapefiles, `Protected areas in historical range.shp`, and `Current DL areas.shp`. The earlier check inspected only the separate light archive and incorrectly reported these layers missing. These point records are sensitive; do not publish their locations. This run has **not** produced new policy results: the local annual web COGs are EPSG:3857 and must be reprojected to a common EPSG:32648 grid before each year pair's builder → scorer → policy bank run. Review the transition and habitat definitions with SVW before using new scores. The Policy UI continues to show unavailable for other pairs, rather than inventing a result.
- **Further correction:** `C:\studio\data\raster_trial\class_2017_mosaic.vrt` through `class_2025_mosaic.vrt` already reference the original annual class bands on an identical EPSG:32648, 10 m grid (11634×9162; same geotransform). Use these VRTs, not the EPSG:3857 web COGs, for hotspot scoring; reprojection is unnecessary. The local Windows environment still cannot import the required geospatial stack: system Python blocks `rasterio` DLLs and QGIS Python with its environment blocks `pandas_parser` under Application Control. No new year-pair hotspot or policy run has completed. Next: run the builder in a permitted isolated environment against two annual VRTs and `C:\studio\DL records\DL records`, inspect the generated hotspot counts, then run scorer and policy bank for that pair. Keep the raw observation pack and precise hotspot CSV local and access controlled. Review the six-class transition definition before claiming results.
- Added `pipeline/policy-bank/run_year_pair.py` to execute that three-stage pipeline for a selected pair in a permitted Python environment, writing intermediate sensitive tables under ignored `pipeline/policy-bank/outputs/<baseline>-<current>/` and a UI-readable result under ignored `web/public/dev/policy-briefs-<baseline>-<current>.json`. The Policy screen fetches this pair-specific JSON and pins with that pair's period; 2017→2025 still uses the existing saved snapshot. If the file does not exist, it shows an unavailable message. The front-end production build passed. This runner has not completed on the current machine because Windows Application Control blocks required DLLs; no new year-pair result has been generated.
- Smart App Control was turned off by the user. In `.venv-policy`, `rasterio`, `geopandas`, and `pandas` imports then succeeded. The 2018→2025 pipeline completed: 293 source records from 18 layers; 170 scoped suspected hotspots (seven sites), with 30 Tam Diep, 28 Kim Bang, and 41 Huong Son - Lac Thuy in the three detailed briefs. Hotspot IDs now include both endpoints (`HS-2018-2025-*`) to avoid collisions. Result at ignored `web/public/dev/policy-briefs-2018-2025.json`; intermediates are in ignored `pipeline/policy-bank/outputs/2018-2025/`. This is the first pair-specific recalculation; policy result remains screening and needs review. Runtime environment/security state is controlled by the user; restore their preferred protection setting after this run.
- **Updated annual driver layers:** Generated separate 2017–2025 GeoJSON files from the matching local 10 m six-class EPSG:32648 VRTs using `pipeline/metrics/habitat_drivers.py`, staged under ignored `web/public/data/drivers/drivers_YYYY.geojson`. Each file has Quarry and Agriculture blobs, footprint, interval growth, and auto-confidence. Counts: 2017 572 features (227 quarry, 345 agriculture; baseline); 2018 654; 2019 665; 2020 543; 2021 561; 2022 572; 2023 621; 2024 582; 2025 560. Important method detail: the script's `--r-start` is the preceding year for 2018–2025; the 2017 file is a same-year extent, not annual growth. The 2019…2025 `window` properties reflect consecutive intervals. These are screening outputs, not validated site records; only Quarry and Agriculture classes are included.
- Frontend `useDrivers(year)` now fetches the corresponding annual file, clears old blobs while a new year loads, reports missing/failed files as unavailable (never substitutes sample years), and namespaces feature IDs by year. Layer names and the Habitat-loss year selector show the selected year’s baseline/previous-year interval. One representative map label per driver and region remains to prevent label pileup; all polygons still render and are individually available through their geometry/callout.
- Driver overlays are filtered to the Step 00 active region; the `Overall · landscape` choice shows all regions. Each visible feature has its own original-style dark text-tag pin, and clicking a tag opens that feature’s selected-year callout. The callout names its attributed region and reports the footprint within that region, alongside the full footprint, annual change window, and screening confidence. Tags follow the 10 ha default display filter and selected Quarry/Agriculture toggles. Driver fill opacity was raised modestly without changing the colors.
- **Correction to earlier status:** the annual driver layers now exist locally, so the note that future annual files are still needed is superseded. They are ignored local data and have not been committed or uploaded. `npm.cmd run build` passed after the loader integration; Vite reports its existing large JS chunk warning. No deployment performed.

The local data-generation run completed and `npm.cmd run build` succeeded after connecting the loader. Do not commit or upload the local output without review.

1. Visually confirm each year changes both panes and the selected-year classifier, and confirm unavailable metric pairs show the pending message.
2. Generate or provide authoritative annual metrics for every year/pair; record the source, method, nodata handling, and validation status.
3. Replace synthetic comparison snapshots with a typed loader for actual metrics, retaining explicit unavailable/error states.
4. Verify annual rasters and basemaps against source metadata and class legends; document any year-specific schema differences.
5. Continue report integration using only sourced metrics; keep screening caveats and validation disclosures.
6. Later, deploy the worker and storage/auth stack only after access controls and sensitive-data handling are reviewed.

## Safety and data handling

- Do not upload the local TIFFs, tiles, protected-area/sensitive species data, credentials, or this status handoff to a public GitHub repository.
- Current map outputs are screening visualizations. They do not independently prove quarry activity, habitat status, or langur presence.
- No production deployment has been completed.

## Backend API starter (2026-11-30)

- Added `backend/api/`, a small FastAPI service with `GET /api/healthz`,
  `GET /api/session`, and `GET /api/login`.
- `/api/session` verifies the Cloudflare Access JWT signature, issuer, audience,
  and time claims, then assigns `user` or `admin` using server-side email
  allowlists. No password database or client-supplied role is used.
- Vite development now proxies `/api/*` to `127.0.0.1:8080`.
- Added a Python 3.12 Dockerfile, requirements, `.env.example`, and local setup
  guide at `backend/api/README.md`.
- This is a local starter only. It has not been installed, run, or deployed;
  Cloudflare Access has not been configured. The existing Vite username/password
  demo remains development-only and does not authenticate API calls.
- No job submission/status, R2 integration, persistence, or PDF service is
  implemented yet. Do not deploy until the Access hostname, audience, account
  allowlists, and Cloud Run service exposure have been reviewed.

