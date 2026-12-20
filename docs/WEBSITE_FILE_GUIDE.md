# Langur Habitat Monitor — website and file guide

**Audience:** teammates preparing, reviewing, or explaining the website and its report.  
**Scope:** the React website, private-data gateway, and local pipeline that creates website inputs.  
**Version note:** this describes the source on branch **local/pr34-integration-stage1-4**, reviewed 14 December 2026. It is a source-tree guide, not proof that every file or data object is present in a particular live deployment. Check the deployed Worker version and approved runtime-data inventory before describing the live system to a client.

## 1. What the product does

The website is a step-by-step screening and report interface for habitat monitoring. A user selects a study region, views habitat-loss and fragmentation summaries, reviews suspected-change priorities and matched policy options, pins findings, and assembles a report preview that can be printed or saved as PDF from the browser.

The main route flow is:

1. **Set region (Step 00)** — chooses the active region used by the analysis steps.
2. **Habitat loss** — shows single-year screening metrics and driver overlays; comparison mode displays saved period comparisons.
3. **Fragmentation** — shows landscape-pattern metrics for a map year, or compares two saved annual snapshots.
4. **Habitat risk** — displays saved hotspot-priority summaries for a year pair.
5. **Policy** — loads the saved policy brief for the selected region and year pair.
6. **Report** — gathers pinned findings, adds approved images, snapshots the selected region and generation time, and renders a print-friendly preview.

The map and metric/report panels are separate pieces of the experience. Changing the map's display year does not mean every metric on the page was calculated for that year; each card's data period and source determine what the figure represents.

## 2. Source code versus runtime data

The source files define the interface, browser-side calculations, expected URLs, and validation rules. The monitoring figures and map layers are supplied separately at runtime.

The repository intentionally excludes or ignores sensitive or generated inputs such as raster files, partner records, exact study-area geometry, detailed hotspot outputs, local Worker configuration, and generated development JSON. A clean clone therefore has the code but may not have the same maps, data-backed figures, policy briefs, or private overlays as the deployed website. Missing metric files can leave the UI on sample fallback values; missing private assets can leave layers unavailable.

Do not treat a successful frontend build as proof that all runtime data are present. For a client-facing description, verify the data release and its provenance separately.

### Local public-directory layout

The local project may contain the following under web/public. These directories are excluded from Git or contain ignored runtime files; their presence on one developer's computer does not mean they are in the GitHub branch.

| Directory | What belongs there | Sharing note |
| --- | --- | --- |
| web/public/basemap/ | XYZ PNG satellite tiles | Not included in the branch. Share only via the separately approved data channel. |
| web/public/rasters/ | Annual classified raster/COG overlays | TIFFs are ignored by Git. Treat them as controlled analysis data. |
| web/public/data/ | Aggregated metric JSON and driver GeoJSON | Generated/runtime data, ignored until reviewed and staged. |
| web/public/dev/ | Pair-specific policy/risk JSON and geometry overlays | Protected runtime paths; can contain sensitive or not-yet-reviewed material. Do not copy into a public bundle by default. |

The uploaded/deployed version may read these objects from private R2 through the Worker instead of serving local copies from web/public. Confirm the source of each object in the matching release manifest.

### Runtime URL families used by the frontend

The browser requests same-origin paths. In the deployed configuration the Worker authorizes protected paths and reads their objects from private storage. The paths below are object/API contracts; actual files are provisioned separately.

| URL path | Purpose | Typical consumer |
| --- | --- | --- |
| /basemap/tiles/... | Tiled satellite basemap imagery | map/basemap.ts, MapStage.tsx, CompareMap.tsx |
| /rasters/landcover_YEAR.tif | Annual classified raster used as a selectable map overlay | main.tsx, MapStage.tsx |
| /data/forest_loss.json | Forest-track summary rows | HabitatLossStep.tsx |
| /data/habitat_loss.json | Habitat-track summary rows | HabitatLossStep.tsx |
| /data/fragmentation_YEAR.json | Annual fragmentation summary rows | FragmentationStep.tsx |
| /data/annual_compare.json | Saved comparison records for the comparison dashboard | RasterCompareDashboard.tsx |
| /data/drivers/drivers_YEAR.geojson | Coarsened quarry/agriculture driver blobs and display properties | map/useDrivers.ts, MapStage.tsx |
| /dev/study_areas.geojson | Study-area map overlay for authorized development/admin use | map/useDevStudyAreas.ts, map components |
| /dev/habitat_patches_YEAR.geojson | Habitat-patch overlay | map/useDevPatches.ts, MapStage.tsx, CompareMap.tsx |
| /dev/habitat_corridors_YEAR.geojson | Corridor overlay and status attributes | map/useDevCorridors.ts, MapStage.tsx, CompareMap.tsx |
| /dev/risk-summary-FROM-TO.json | Saved pair-specific risk/hotspot summary | RiskPanel.tsx |
| /dev/policy-briefs-FROM-TO.json | Saved pair-specific policy briefs and source records | PolicyStep.tsx |

The /dev/ prefix is a historical path convention; it does not mean the deployed route is publicly accessible. The Worker applies authorization to protected file prefixes.

### Main data formats

- Metric summaries use rows described by web/src/types/contract.ts and data-contract/gee-output-spec.md. Important fields include metric, value, unit, year_start, year_end, study_area, source_script, and limitations.
- Driver, study-area, patch, corridor, and protected-area layers use GeoJSON FeatureCollections.
- Annual class overlays use GeoTIFF/COG raster assets.
- Risk and policy pair outputs use JSON objects with pair metadata and region/site records.
- Pinned items are browser state objects, not a server-side database record.

## 3. Frontend runtime and navigation

### Entry, shell, routes, and shared state

| File | Responsibility |
| --- | --- |
| web/src/main.tsx | Starts React, registers MapLibre's COG protocol, loads Montserrat and global styles, and installs the six-class raster color function. |
| web/src/App.tsx | Shared shell: map, right-side step panel, region header, and stepper. Owns map-year wiring and switches to the split comparison map on supported steps. |
| web/src/routes.tsx | Declares routes, wraps the app in AuthGate and RegionProvider, and maps each step URL to its page. /gallery is a component gallery, not part of the guided report flow. |
| web/src/steps.ts | Step order and route labels. |
| web/src/regions/RegionContext.tsx | Shared Step 00 selected-region state; persists the selection in the current browser tab's session storage. |
| web/src/regions/registry.ts | Stable region IDs/names and the Overall option. It stores labels and aggregated area metadata, not detailed region geometries. |
| web/src/compare/CompareContext.tsx | Pair/map-year state, per-tab year selections, cross-tab sharing prompt, and focus/keyboard handling for that prompt. |
| web/src/report/pins.tsx | In-memory pin store and pin/image types. Pins and attached image data are not persisted across a page reload. |

App.tsx mounts the map and step content inside shared providers. The side panel changes with navigation; pin and compare state remain available while navigating in the running app.

### Step pages

| File | What it renders or controls |
| --- | --- |
| web/src/pages/SetRegionStep.tsx | Step 00 selection screen; updates the shared region context. |
| web/src/pages/HabitatLossStep.tsx | Habitat-loss metrics, selected map year, compare-mode panel, regional site mapping, metric pins, and driver summary. |
| web/src/pages/FragmentationStep.tsx | Annual fragmentation cards; compare mode loads two annual snapshots and displays their comparison. |
| web/src/pages/HabitatRiskStep.tsx | Page wrapper for the Habitat risk panel. |
| web/src/components/RiskPanel.tsx | Loads a saved year-pair risk summary, displays region/site cards, sorting, selected-region highlight, and pin controls. |
| web/src/pages/PolicyStep.tsx | Loads the saved policy brief for the selected pair and Step 00 region; renders missing/unavailable states and pins options. |
| web/src/pages/ReportStep.tsx | Groups pins for review, controls report map year and images, and creates the report document snapshot. |
| web/src/pages/StepPlaceholder.tsx | Temporary page for journey steps without a full implemented analysis view. |
| web/src/pages/Gallery.tsx | Isolated component/style gallery for interface review. |

#### What the year and region controls mean

- Step 00 chooses one region for the analysis views. “Overall · landscape” selects the aggregate rollup.
- Habitat loss and Fragmentation single-year values use saved metric files; the map layer can display a selected year independently.
- Compare controls choose an earlier and later year. Pair-specific risk and policy JSON must exist for the chosen pair.
- The Report map display year is a separate display choice for the map. The report itself is a snapshot created when Generate report is clicked.
- The browser prompts before applying a manually selected year change to other tabs. App-driven synchronization, such as pinning a period, is handled separately by CompareContext.tsx and App.tsx.

### Shared interface components

| File | Responsibility |
| --- | --- |
| components/Sidebar.tsx | Reusable narrow analysis-panel frame and heading. |
| components/Stepper.tsx | Bottom step navigation and branded footer. |
| components/RegionTopBar.tsx | Persistent active-region display/control in the shell. |
| components/RegionPanel.tsx | Region-selection list and option rows. |
| components/StepZeroMap.tsx | Map view used during region selection. |
| components/MetricCard.tsx | Reusable metric value card. |
| components/RiskSiteCard.tsx | One saved risk-summary site card, including score, tier, dimensions, and pin action. |
| components/RiskBadge.tsx | Priority/risk tier display. |
| components/PolicyBox.tsx | One policy option card, grade/conditions display, source links, and pin action. |
| components/ReportGroup.tsx | Report-panel pinned rows grouped by step and shared context. |
| components/LayerControl.tsx | Map layer menu shell and toggles. |
| components/LayerSection.tsx | Grouped items within the layer menu. |
| components/MapLegend.tsx | General legend UI. |
| components/MapLegendCanvas.tsx | Canvas map legend, including corridor labels. |
| components/DriverControls.tsx | Driver-type and minimum-area display controls. |
| components/DriverLayers.tsx | Renders driver blobs and map labels/callouts. |
| components/DriverCallout.tsx | Details for a selected driver blob and its pin action. |
| components/BasemapOpacityControl.tsx | Basemap opacity UI. |
| components/BasemapTimelapse.tsx | Basemap/year animation control. |
| components/CompareMap.tsx | Split-map view for baseline/current years and year-specific overlays. |

### Map and comparison modules

| File | Responsibility |
| --- | --- |
| map/basemap.ts | Basemap tile templates, available basemap years, bounds, camera defaults, and year snapping rules. |
| map/layers.ts | MapLibre paint/layout builders for satellite scrim, study areas, habitat, corridors, drivers, and labels. |
| map/mapTokens.ts | Shared driver/corridor display labels, colors, patterns, and keys. |
| map/mapColors.ts | Reads design-token colors for map styling. |
| map/hatch.ts | Creates hatch pattern images for map layers. |
| map/spotlight.ts | Builds region focus/spotlight geometries from supplied map geometry. |
| map/protectedAreas.json | Bundled, coarsened public protected-area reference layer; it is not the private langur habitat boundary dataset. |
| map/sampleLayers.ts | Synthetic/sample map features for development or gallery states. |
| map/useDrivers.ts | Loads and scopes /data/drivers/drivers_YEAR.geojson and validates its properties. |
| map/useDevStudyAreas.ts | Loads the study-area overlay from the protected /dev/ path. |
| map/useDevPatches.ts | Loads a year-specific habitat-patch overlay. |
| map/useDevCorridors.ts | Loads a year-specific corridor overlay. |
| map/mapTokens.test.ts | Tests map display-token labels. |
| map/useDrivers.test.ts | Tests driver GeoJSON normalization and behavior. |
| compare/CompareContext.tsx | Shared pair/map year state and year-sharing prompt. |
| compare/CompareControls.tsx | Pair-year selection controls. |
| compare/CompareDashboard.tsx | Comparison metrics and difference presentation. |
| compare/RasterCompareDashboard.tsx | Saved annual-comparison record cards and pins, loaded from /data/annual_compare.json. |
| compare/ChangeMatrix.tsx | Visual class-transition matrix component. |
| compare/DirectionChip.tsx | Small directional change indicator. |
| compare/computeInterval.ts | Browser-side comparison arithmetic and normalization; it does not replace the upstream classification pipeline. |
| compare/types.ts | Comparison input/output TypeScript types. |
| compare/CompareContext.test.ts | Tests pair synchronization and sharing choices. |
| compare/computeInterval.test.ts | Tests comparison arithmetic. |
| compare/RasterCompareDashboard.test.ts | Tests raster-comparison dashboard labels/data mapping. |

## 4. Report and pin flow inside the browser

1. A user pins a metric, risk card, driver feature, or policy option.
2. The source step builds a PinnedItem containing display label, value/unit, source, area, period, validation tag, and limitations. Policy pins may also carry saved text and source links.
3. report/pins.tsx stores pins and image attachments in React memory. Pin IDs are used for pin/unpin identity. This store is cleared by a full browser reload.
4. ReportStep.tsx turns the pins into step groups and presents the shared image form and image list.
5. Generate report calls buildReportDocument() in report/document.ts. This snapshots the pin list, approved images, selected region label, periods, sources, limitations, sample-data flag, and generation time.
6. ReportPreview.tsx renders the snapshot. It does not recalculate habitat metrics or rerun the policy pipeline.
7. Browser print styles in report/report-preview.css format the same preview for print/PDF. The app does not generate a PDF on a server.

| File | Responsibility |
| --- | --- |
| report/pins.tsx | Pin schema, in-memory provider, map-year-on-new-pin helper, image setters. |
| report/document.ts | Builds the report snapshot, deduplicates sources, groups findings by journey step, captures selected region and generated time. |
| report/ReportPreview.tsx | Report cover, at-a-glance section, finding groups, methods/sources, limitations, appendix and print entry point. |
| report/report-preview.css | Preview layout, responsive treatment, and print/PDF page-break and margin rules. |
| report/ReportImagePicker.tsx | Shared image form/list, per-finding or map-overview destination, captions and image-level approval controls. |
| report/reportDisplay.ts | Display-only formatting and source-name/caveat helpers; does not change stored metric values. |
| report/policyDisplay.ts | Policy condition/source display safety and limitation parsing helpers. |
| report/metrics.ts | Fetches metric JSON and groups flat contract rows into sites; keeps sample data when a file is absent or invalid. |
| report/pins.test.ts | Pin behavior/schema tests. |
| report/document.test.ts | Report snapshot/source/scope tests. |
| report/ReportPreview.test.ts | Report text and display tests. |
| report/ReportImagePicker.test.ts | Image form, destination, list and approval tests. |
| report/reportDisplay.test.ts | Report display helper tests. |
| report/policyDisplay.test.ts | Policy display helper tests. |

Images are attached to the selected pin, except the separate overview image. An image is eligible for report output only if its own approvedForReport flag is true. Captions remain editable in the app; the report preview/PDF currently omits the small caption line beneath an image. Images are browser-session state and are not uploaded by this UI.

## 5. Authentication, APIs, and private asset delivery

### Browser-facing authentication

| File | Responsibility |
| --- | --- |
| web/src/auth/AuthGate.tsx | Checks /api/session, displays sign-in/out states, and posts login/logout requests. |
| web/src/auth/PrivateDataAccess.tsx | UI feature gate for protected map overlays; the Worker remains the actual authorization boundary. |
| web/src/auth/AdminUsers.tsx | Admin user-management page using /api/admin/users. |
| backend/edge/src/worker.mjs | Worker gateway: serves compiled assets, handles login/session/admin endpoints, and checks authorization before reading protected R2-backed paths. |
| backend/edge/migrations/0001_auth.sql | D1 schema for account, session, and login-throttling state. It contains schema only, no account rows. |
| backend/edge/make_account_sql.py | Local helper for creating account SQL securely; it is not a frontend dependency. |
| backend/edge/src/worker.test.mjs | Worker endpoint/access tests. |
| backend/edge/wrangler.example.jsonc | Placeholder template for Worker static assets, D1 and private R2 bindings. The real deployment config is intentionally excluded from Git. |

The Worker protects /basemap/, /rasters/, /data/, and /dev/ object paths. In the staged Worker code, authenticated admin access is required for those files. The Worker source and example config do not contain the real account database, bucket contents, Access policy, or deployment secrets.

backend/api/main.py is a separate FastAPI/Cloudflare Access JWT example/API slice documented in backend/api/README.md. The active Vite config proxies browser requests to the local Worker on port 8787, so do not assume this FastAPI service is the current website's data gateway. backend/api/.env.example contains placeholders; the real .env is ignored.

### Deployment preparation and upload scripts

These scripts are operator tooling, not files the browser imports:

- backend/deployment/prepare_staging_site.py creates the allowlisted compiled site shell used for Worker static assets.
- backend/deployment/upload_basemaps_to_r2.py uploads approved basemap tiles.
- backend/deployment/upload_classification_rasters_to_r2.py uploads annual raster objects.
- backend/deployment/upload_remaining_runtime_to_r2.py uploads remaining allowlisted runtime objects.
- backend/deployment/README.md, STEP_BY_STEP_MIGRATION.md, R2_BASEMAP_UPLOAD.md, and R2_CLASSIFICATION_UPLOAD.md describe the operator workflow and guardrails.
- backend/deployment/r2_upload_requirements.txt lists Python dependencies for upload helpers.

Do not run upload scripts to reproduce the website without separate data-owner authorization and a reviewed object manifest.

## 6. Pipeline and data-contract files

The pipeline is not run by the browser. It creates files the browser later consumes.

### Google Earth Engine / classifier

| File | Role |
| --- | --- |
| pipeline/gee/README.md | Entry-point documentation for the GEE workflow. |
| pipeline/gee/HANDOFF.md | GEE process handoff and conventions. |
| pipeline/gee/CLASSIFIER_WORKER_HANDOFF.md | Classifier output contract and processing notes. |
| pipeline/gee/classifier_worker/classifier_2025.py | Annual classification export implementation. |
| pipeline/gee/classifier_worker/Dockerfile and requirements.txt | Container/runtime setup for the classifier worker. |
| pipeline/gee/worker/check_access.py | Checks configured access to the Earth Engine environment. |
| pipeline/gee/worker/Dockerfile and requirements.txt | Worker container/runtime dependencies. |
| pipeline/gee/scripts/public/historical_timeseries_public_template.js | Public template for historical time-series work; not runtime frontend code. |
| pipeline/gee/scripts/asset_config.example.js | Example configuration only. Local asset configuration is excluded from Git. |

### Metrics and map overlays

| File | Role |
| --- | --- |
| pipeline/metrics/habitat_loss.py | Generates forest/habitat loss, remaining area, gain, rate, quarry-footprint and driver-share summaries from annual class maps. |
| pipeline/metrics/fragmentation_metrics.py | Calculates single-year habitat-pattern metrics such as patch count, effective mesh size, largest-patch index, edge density and core area. |
| pipeline/metrics/annual_compare.py | Produces saved year-pair comparison records consumed by the comparison dashboard. |
| pipeline/metrics/habitat_drivers.py | Creates coarsened quarry/agriculture driver features for the map. |
| pipeline/metrics/habitat_patches.py and habitat_patches_gdal.py | Produce habitat-patch overlays through alternative raster-processing implementations. |

For the metric class definitions, v3 input paths, and command options, see
`pipeline/metrics/FOREST_DEFINITION.md`. Forest is total tree cover (classes
1+2); Habitat is class 2, a subset of Forest. Do not sum the two tracks.
| pipeline/metrics/habitat_corridors.py | Generates corridor network features and their internal statuses. |
| pipeline/metrics/gdal_raster_adapter.py | Raster/GDAL compatibility helper. |
| pipeline/metrics/run_all_fragmentation.py | Batch runner for yearly fragmentation outputs. |
| pipeline/metrics/README.md | Metric input, method, and output documentation. |
| pipeline/metrics/requirements.txt | Python dependencies. |
| pipeline/metrics/test_habitat_loss.py | Offline tests for habitat-loss calculations; full data-backed cases may need local rasters. |

### Hotspot scoring and policy matching

| File | Role |
| --- | --- |
| pipeline/priority-scoring/build_hotspots.py | Detects candidate change patches from two class maps, filters by minimum area and site scope, and creates scoring-input records. |
| pipeline/priority-scoring/score_priority.py | Scores supplied hotspot records using the scoring configuration. |
| pipeline/priority-scoring/build_site_summaries.py | Creates site-level summaries, including the displayed classifier-confidence aggregate. |
| pipeline/priority-scoring/priority_config.yaml | Scoring thresholds/weights configuration. Treat exact contents as controlled methodology; do not paste them into a client report without review. |
| pipeline/priority-scoring/READING_THE_OUTPUTS.md | Explains how to interpret scored outputs and their limits. |
| pipeline/priority-scoring/README.md and requirements.txt | Scoring documentation and Python dependencies. |
| pipeline/policy-bank/run_year_pair.py | Orchestrates hotspot building, scoring and policy matching for one year pair. |
| pipeline/policy-bank/run_all_year_pairs.py | Batch runner over available year pairs. |
| pipeline/policy-bank/policy_bank.py | Matches scored changes to curated policy cases and builds brief output. |
| pipeline/policy-bank/policy_cases.yaml | Curated policy case content and source records. |
| pipeline/policy-bank/policy_config.yaml | Policy matching rules/configuration. |
| pipeline/policy-bank/audit_year_pairs.py | Checks saved pair outputs. |
| pipeline/policy-bank/overview.py, narrate.py, and dashboard.py | Local review/summary tooling; not used by the browser bundle. |
| pipeline/policy-bank/README.md and requirements.txt | Policy-bank method, workflow and Python dependencies. |
| pipeline/policy-bank/test_policy_bank.py | Policy matching tests. |
| data-contract/gee-output-spec.md | Shared naming and shape conventions between pipeline outputs and frontend loaders. |

The exact raster inputs, shapefiles, derived hotspot tables, and generated pair JSONs are separate from these scripts. Some are deliberately excluded because they can carry precise or otherwise restricted information.

The repository also contains pipeline/policy-bank/results/policy-briefs-2025.json, a committed historical snapshot. Its adjacent README describes it as unreviewed by Save Vietnam's Wildlife. Treat it as a historical screening artifact, not automatically as the current live pair output or as a client-approved recommendation.

## 7. Complete web/src file map

This section lists the source/test files that make up the frontend tree in this branch. The groups above explain the main flows; this is the compact lookup.

### Root and styles

- web/src/main.tsx — application bootstrap and global imports.
- web/src/App.tsx — map/side-panel shell.
- web/src/routes.tsx — URL routes and providers.
- web/src/steps.ts — journey order and labels.
- web/src/index.css — global Tailwind layers and base styles.
- web/src/styles/design-tokens.css — CSS custom properties for color, type, spacing and borders.
- web/src/vite-env.d.ts — Vite environment TypeScript declarations.
- web/src/Assets/Logo Suite_Ai for Good_edited.png — bundled brand image.

### Auth

- web/src/auth/AuthGate.tsx, PrivateDataAccess.tsx, AdminUsers.tsx — sign-in gate, protected-overlay feature gate, and admin UI.

### Components

- BasemapOpacityControl.tsx, BasemapTimelapse.tsx — basemap controls.
- CompareMap.tsx — split year map.
- DriverCallout.tsx, DriverControls.tsx, DriverLayers.tsx — driver overlay UI.
- LayerControl.tsx, LayerSection.tsx — layer menu.
- MapLegend.tsx, MapLegendCanvas.tsx — legend UI.
- MapStage.tsx — single-year map and overlay composition.
- MetricCard.tsx — metric value card.
- PolicyBox.tsx — policy option card.
- RegionPanel.tsx, RegionTopBar.tsx, StepZeroMap.tsx — Step 00 and active-region UI.
- ReportGroup.tsx — pinned report-panel rows.
- RiskBadge.tsx, RiskSiteCard.tsx, RiskPanel.tsx — risk priority display.
- Sidebar.tsx, Stepper.tsx — shared page shell and navigation.
- Tests: PolicyBox.test.ts, ReportGroup.test.ts, RiskPanel.test.ts.

### Compare

- CompareContext.tsx, CompareControls.tsx — year state, prompt, and pair controls.
- CompareDashboard.tsx, RasterCompareDashboard.tsx — comparison panels.
- ChangeMatrix.tsx, DirectionChip.tsx — comparison visuals.
- computeInterval.ts, types.ts — comparison arithmetic and types.
- Tests: CompareContext.test.ts, computeInterval.test.ts, RasterCompareDashboard.test.ts.

### Pages and regions

- Pages: SetRegionStep.tsx, HabitatLossStep.tsx, FragmentationStep.tsx, HabitatRiskStep.tsx, PolicyStep.tsx, ReportStep.tsx, StepPlaceholder.tsx, Gallery.tsx.
- Page tests in this branch: HabitatLossStep.test.ts, FragmentationStep.test.ts, PolicyStep.test.ts.
- Region state/model: regions/RegionContext.tsx, regions/registry.ts; test: regions/registry.test.ts.

### Map helpers

- basemap.ts, layers.ts, mapColors.ts, mapTokens.ts, hatch.ts, spotlight.ts — styles, basemap resolution, palette and map helpers.
- useDrivers.ts, useDevStudyAreas.ts, useDevPatches.ts, useDevCorridors.ts — runtime feature loaders.
- protectedAreas.json — bundled coarsened reference layer.
- sampleLayers.ts — synthetic examples.
- Tests: mapTokens.test.ts, useDrivers.test.ts.

### Report helpers

- pins.tsx, document.ts, metrics.ts — state, report snapshot and metric loader.
- ReportImagePicker.tsx, ReportPreview.tsx — report image UI and rendering.
- reportDisplay.ts, policyDisplay.ts — display-only formatters/sanitizers.
- report-preview.css — responsive and print styling.
- Tests: pins.test.ts, document.test.ts, ReportImagePicker.test.ts, ReportPreview.test.ts, reportDisplay.test.ts, policyDisplay.test.ts.

### Samples and type contracts

- Samples: habitatLoss.ts, fragmentation.ts, habitatRisk.ts, policyBank.ts, drivers.ts, compareYears.ts. These are UI fallback/demo values, not proof that production data are loaded.
- Types: contract.ts, drivers.ts, policy.ts, risk.ts.
- lib/deepLink.ts builds safe source deep links; lib/deepLink.test.ts tests them.

## 8. Build, test, and packaging files

| File | Purpose |
| --- | --- |
| web/package.json and web/package-lock.json | Frontend scripts and pinned dependency graph. |
| web/vite.config.ts | React/Vite setup; disables Vite's public directory and proxies data/API paths to the local Worker. |
| web/vitest.config.ts | UI unit-test configuration. |
| web/tsconfig.json, tsconfig.app.json, tsconfig.node.json | TypeScript project settings. |
| web/tailwind.config.js, postcss.config.js | CSS build setup. |
| web/index.html | SPA host document. |
| .github/workflows/web-ci.yml | Runs web typecheck and production build on matching pushes and pull requests; it is CI, not a deploy workflow. |
| backend/deployment/prepare_staging_site.py | Copies an allowlisted compiled shell from web/dist to the Worker static-assets folder. |
| web/.env.example | Frontend-only Vite example; currently documents the basemap URL override, not credentials. |
| web/AUTH_HANDOFF.md | Authentication handoff notes. Some content describes earlier local/demo arrangements; verify against the current Worker code and deployment configuration before using it as operational instructions. |
| README.md | Repository entry point and top-level security notes. |
| SECURITY.md | Rules for handling sensitive locations and derived data. |
| docs/PROJECT_GUIDE.md | Contributor/project orientation. |
| docs/YEAR_PAIR_METRICS_STATUS_2026-11-30.md | Dated local status/method summary; compare it with the current data release before citing it. |

Common local web checks from the web/ folder:

    npm ci
    npm test
    npm run typecheck
    npm run build

The compiled Vite output is web/dist. The Worker staging script produces backend/deployment/staging-site. The deployment config file and Cloudflare account resources are supplied separately; wrangler.example.jsonc contains placeholders only. A push to the current branch triggers the web CI workflow (typecheck/build); that workflow does not deploy the site.

## 9. Standalone sanitized preview

sanatized/ is a separate, generic UI mock-up package. Its README states that its values and abstract map are placeholders and it has no project datasets or live service connection. It is useful for sharing layout concepts, but it is not the production monitoring website and cannot reproduce live maps or figures.

## 10. Files and materials supplied separately

To make a local environment behave like a data-backed deployment, an authorized operator must provide the matching, reviewed runtime release and infrastructure setup. Depending on the pages being replicated, that includes:

- approved basemap tiles and annual classifier rasters;
- aggregated Habitat loss, Fragmentation and annual-comparison JSON;
- driver GeoJSON and any approved patch/corridor/study-area overlays;
- matching year-pair risk summaries and policy briefs;
- the correct private Worker configuration and R2/D1 bindings;
- an authorized account/session and any separately managed Cloudflare access policy.

These materials are not interchangeable across versions. Use one reviewed data release with one source revision and record both in the client's report. Do not add credentials or precise sensitive geometry to GitHub. Do not infer missing metrics from sample fallback values.

## 11. Client-reporting notes

- Describe outputs as **screening** unless the specific output has independent validation documented.
- A hotspot priority score is a prioritization aid, not a probability of site-wide risk.
- Absence of a saved brief or scored patch is not evidence of no risk.
- Keep classifier confidence distinct from validation accuracy and from priority scores.
- Give each reported figure its region, period, unit and source. The app may display different periods on one page.
- Policy briefs are rule-based matches to a curated case bank; they are not legal conclusions or approvals.
- Distinguish “map image year” from the period of the metric card.
- Report which runtime data bundle and site version were used. A code checkout alone does not identify those.

## 12. Suggested reading order for a teammate

1. README.md — project overview and security boundary.
2. SECURITY.md — location/data handling rules.
3. web/README.md and web/src/routes.tsx — frontend routes and entry points.
4. web/src/App.tsx, web/src/regions/RegionContext.tsx, and web/src/compare/CompareContext.tsx — shared state.
5. The relevant page component and its data loader/type contract.
6. web/src/report/ReportStep.tsx, web/src/report/document.ts, and web/src/report/ReportPreview.tsx — pin-to-report path.
7. backend/edge/README.md — private-file gateway setup.
8. data-contract/gee-output-spec.md and the relevant pipeline README — output contract and method.
9. docs/YEAR_PAIR_METRICS_STATUS_2026-11-30.md — local generation/status notes; check its date and compare against the actual data release before citing it.
