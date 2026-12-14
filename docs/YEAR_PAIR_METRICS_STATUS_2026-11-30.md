# Local year-specific calculations and report methods

Updated 2026-11-30. Local workspace handoff only. Do not commit, upload, or publish the private inputs or generated `web/public/dev/` outputs without partner review.

The local `npm run build` copies `web/public/` into `web/dist/`, including private development overlays and locally generated policy outputs. **Do not deploy or share this local `web/dist/` folder.** Prepare a reviewed public-data bundle and access controls before migration.

## Coverage and inputs

- Years: 2017–2025. All nine annual fragmentation snapshots and all 36 ordered baseline/current policy pairs were generated locally. The risk-proxy summaries also cover all 36 pairs.
- Fragmentation inputs: `data/raster_trial/class_YYYY_mosaic.vrt`, a common 10 m EPSG:32648 six-class grid, and the local study-area geometry under `langur-data-light/data/study_areas/`. Class 2 is modelled karst forest. Outputs: `web/public/data/fragmentation_YYYY.json` and sibling CSVs, aggregated to seven named areas plus an overall rollup. There is no precise geometry in these summaries.
- Policy inputs: two annual class VRTs plus the access-controlled partner pack under `DL records/DL records/`. Intermediate hotspot and scored tables are in ignored `pipeline/policy-bank/outputs/`; they must stay local. The UI reads `web/public/dev/policy-briefs-YYYY-YYYY.json` and `risk-summary-YYYY-YYYY.json`.

## Calculations displayed

- Fragmentation is a single-year snapshot. After a one-pixel morphological open/close, the script labels 8-connected class-2 fragments and retains those with a core pixel after 100 m erosion. Patch count is the retained fragment count. Effective mesh size is the sum of squared patch areas divided by the valid landscape area. Largest patch index is 100 times the largest patch area divided by valid landscape area. Edge density is internal habitat/non-habitat boundary metres per hectare. Core area is raw class-2 habitat eroded inward 100 m. The study-area edge and nodata are excluded from the edge count. See `pipeline/metrics/fragmentation_metrics.py`.
- In Compare years mode, the Fragmentation sidebar loads the selected baseline and current snapshots and shows the later value alongside the arithmetic difference (current minus baseline). Percentage differences use percentage points. All 36 pairs can be displayed from the nine annual files. This arithmetic difference is **not** a validated ecological trend.
- The Habitat risk panel now displays a **hotspot priority proxy**: the highest scored suspected-change patch in each site for the selected pair. It is not a regional risk probability. The scorer transforms raw indicators to 0–1 using `priority_config.yaml`, averages available indicators within threat, habitat value, adjacent exposure, and governance, then uses a weighted geometric mean (30%, 30%, 25%, 15%). It requires at least half the indicators in each dimension; otherwise the patch is unscored. Score bands are P1 at 60+, P2 at 40–59.9, and P3 below 40. Sites without scored patches are omitted, not classified low risk. See `pipeline/priority-scoring/score_priority.py` and `build_site_summaries.py`.
- The expanded Habitat risk card shows the mean assigned-class `conf` band across valid non-karst pixels in the selected site's whole study-area polygon, sampled from the displayed/current year's local `allbands` GeoTIFF. Class 2 (karst forest) pixels are excluded due to lack of accurate ground truth. The same region-year value is used for every baseline paired with that current year. This is classifier confidence on a 0–100 scale, separate from priority and not independently validated accuracy. The builder's `c_*` confidence fields remain empty; the core hotspot and priority formulas were not changed. The local site summary contains only an aggregate confidence value and pixel count, never the region geometry.
- Policy matching takes the scored change patches, groups them by site and conditions, and matches curated cases using `policy_cases.yaml`. The three sites with the highest-ranked patches receive detailed briefs. Option grades depend on precondition status, and a missing matching attribute is disclosed as an assumption. See `pipeline/policy-bank/policy_bank.py` and `policy_config.yaml`.
- The report PDF appendix now explains the calculations and the limitations of whichever of these findings are pinned.

## Validation and review status

- Calculations are **screening outputs**. No independent field validation of the annual class rasters, fragmentation metrics, hotspot ranking, or routes has been completed in this work. The priority score is not a calibrated probability or classifier confidence. Policy matches are not legal conclusions.
- The 2025 fragmentation output generated from the VRT matches the earlier staged 2025 file exactly. Other years use the same script and grid. Their year-to-year variation still needs classification and ecological review before a change trend is reported.
- The new six-class 2017–2025 hotspot run yields 242 scored rows; the earlier saved policy snapshot recorded 183. The reason has not been reconciled. Check input versions, class schemas and hotspot rules with the project team before comparing or replacing published figures. The UI now loads the locally recalculated pair-specific output for 2017–2025.
- Save Vietnam's Wildlife and a legal reviewer must check policy case applicability and citations. Restricted sightings and exact hotspot locations remain out of the public report.

## Checks completed

- Fragmentation: nine files, 40 contract rows and eight area groups per year, all finite; the 2025 file matches the earlier staged 2025 output exactly.
- Pair audit: 36/36 pairs passed checks of scored-row year IDs, priority range, configuration hashes, brief patch counts and top scores, and risk-summary counts and top scores. This is structural and arithmetic checking, **not** independent ecological or legal validation.
- The local Vite server returned valid JSON for all 81 new annual/pair files (9 fragmentation, 36 policy, 36 risk summaries). The React/TypeScript production build completed. The existing Vite large-bundle warning remains.

## Local reruns and checks

From `C:\studio` with the permitted `.venv-policy` environment:

```powershell
.\.venv-policy\Scripts\python.exe pipeline\metrics\run_all_fragmentation.py
.\.venv-policy\Scripts\python.exe pipeline\policy-bank\run_all_year_pairs.py
.\.venv-policy\Scripts\python.exe pipeline\priority-scoring\build_site_summaries.py
.\.venv-policy\Scripts\python.exe pipeline\policy-bank\audit_year_pairs.py
cd web
npm.cmd run build
npm.cmd run dev
```

`run_all_year_pairs.py` resumes and skips existing valid outputs. `--force` recalculates them. Review the private batch logs in `pipeline/policy-bank/outputs/batch-logs/` if a pair fails. Recheck every local output after any raster, study area, partner pack, policy bank, or scoring config update.
