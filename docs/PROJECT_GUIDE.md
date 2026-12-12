# Langur Habitat Monitor — project guide

This guide is written for someone joining the project with no previous
context. The project monitors habitat conditions for Delacour's langur in
northern Vietnam and turns satellite observations into maps, metrics and
eventually decision-support reports.

## What the project does

The intended user journey is:

**Explore the map → inspect habitat loss → inspect fragmentation → review risk →
match policy evidence → generate a report.**

The project has two connected parts:

1. **Pipeline** — Google Earth Engine (GEE) prepares satellite composites,
   indices, historical-change screening and validation summaries.
2. **Web application** — the React/Vite/MapLibre frontend will display approved
   pipeline outputs and provide the map, metric and report workflow.

The frontend must consume documented, non-sensitive outputs. It must not access
raw sightings or private Earth Engine assets.

## Repository map

| Path | Purpose |
| --- | --- |
| `pipeline/gee/` | GEE processing notes, script boundary and handoff |
| `pipeline/gee/scripts/public/` | Public-safe examples using public data only |
| `pipeline/gee/scripts/asset_config.example.js` | Placeholder configuration for authorised local work |
| `pipeline/metrics/` | Habitat-loss summary metrics from the classified rasters |
| `pipeline/priority-scoring/` | Step 4: ranks change hotspots on threat, value, exposure and governance. Three docs: [README](../pipeline/priority-scoring/README.md) (run it), [READING_THE_OUTPUTS](../pipeline/priority-scoring/READING_THE_OUTPUTS.md) (interpret it), [CALCULATIONS](../pipeline/priority-scoring/CALCULATIONS.md) (every formula, and how to change weights, anchors or indicators) |
| `pipeline/policy-bank/` | Step 5: sourced policy options for the briefed sites, from a curated case bank. The [README](../pipeline/policy-bank/README.md) holds the method, the curation rules and the maintainer table |
| `pipeline/policy-bank/results/` | Committed snapshots of real runs, with the code and config versions that made them |
| `data-contract/` | Field names and output conventions shared with the frontend |
| `web/` | React/Vite/MapLibre application |
| `web/src/results/` | Committed pipeline results the dashboard reads (no coordinates) |
| `docs/` | Project explanations and contributor handoffs |
| `SECURITY.md` | Mandatory sensitive-data rules |

## Branches

- `main` is the stable public-safe branch. It should contain reviewed
  documentation, templates and sanitised outputs only.
- `gee/private-historical-timeseries` is the active branch for preparing the
  next GEE workflow. The repository is currently public, so this branch is
  **not confidential**. Do not place private scripts, asset IDs, sightings or
  precise locations there.

For full production scripts, use an access-controlled private repository or
the authorised GEE project. A Git branch does not provide privacy inside a
public repository.

## Current verified progress

- Sentinel-2 baseline and index layers have been inspected.
- 2000–2025 Landsat full-year and season-matched loss screening is working.
- An official SVW range version of the 09C consensus screening is working.
- GLiM/WOKAM karst-evidence and terrain screening are working.
- AlphaEarth similarity and aggregate private validation have been run
  internally.
- The public historical template runs for 1985–2025 with a coarse placeholder
  area and no-scene fallback.
- Land-cover classifications exist for 2017 and 2025 (quarry / karst forest /
  bare rock / other); yearly classifications are the next step.
- Habitat-loss metrics (`pipeline/metrics/`) run on the classified rasters.
- Priority scoring (step 4) is implemented and has run on real data: the
  2017→2025 run scored 183 hotspots across the 7 langur areas under scoring
  config v0.6. The method and its exact formulas are documented in
  [`pipeline/priority-scoring/CALCULATIONS.md`](../pipeline/priority-scoring/CALCULATIONS.md);
  the current run's known limits (two-date recency, placeholder weights) are
  stated in that folder's README and in the outputs themselves.
- The policy bank (step 5) briefs every site with scored patches from a
  curated case bank (14 cases and growing toward the 30–50 target; the
  current count and version live in `policy_cases.yaml`). Source links open
  web pages at the quoted passage, highlighted, and PDFs at a verified page;
  each card prints where to read (article, page, passage).
- The dashboard (`web/`) is live against committed results: habitat loss,
  fragmentation, priority areas, policy and report steps read the files in
  `web/src/results/`.
- Still open: yearly classifications 2018–2024, canopy clustering,
  connectivity analysis, licence and ranger-station layers, elicitation of
  the dimension weights with the project partners, and validation of the
  priority scores against expert tiering.

See [`pipeline/gee/HANDOFF.md`](../pipeline/gee/HANDOFF.md) for the verified
GEE numbers and the next GEE-specific tasks.

## Reproducing the decision-support outputs

The inputs (classified rasters, the `DL records` shapefile pack) stay outside
the repository per `SECURITY.md`; with them in hand, three commands reproduce
the committed results end to end:

```bash
# 4a: collate hotspots from the classified rasters (raw units, no scoring)
python pipeline/priority-scoring/build_hotspots.py \
  --class-early ".../classification_2017.tif" --year-early 2017 \
  --class-late  ".../classification_2025.tif" --year-late  2025 \
  --pack ".../DL records" --out outputs/hotspots-scoring-input.csv

# 4b: score and rank (all tunables live in priority_config.yaml)
python pipeline/priority-scoring/score_priority.py \
  outputs/hotspots-scoring-input.csv outputs/priority-areas.csv

# 5: policy briefs for the briefed sites
python pipeline/policy-bank/policy_bank.py \
  --scored outputs/hotspots-scored.csv --inputs outputs/hotspots-scoring-input.csv
```

Steps 4b and 5 are deterministic: the same inputs and configs give
byte-identical outputs, and every output carries the config hashes and build
run id that made it, so a result can always be traced to its code and
settings. The committed snapshots in `pipeline/policy-bank/results/` and
`web/src/results/` record which versions produced them.

## How to continue safely

1. Read `SECURITY.md`, this guide and `pipeline/gee/HANDOFF.md`.
2. Confirm which branch you are using with `git status --short --branch`.
3. Keep public work on `main` or a short-lived public-safe feature branch.
4. Keep private GEE work in authorised storage/private infrastructure.
5. Record the script name, date, collections, date windows, scale, projection,
   thresholds and limitations for every output.
6. Ask for review before merging.

## Interpretation rules

All current maps are screening products. A colour class or similarity score is
not proof of habitat, karst, quarry activity or forest loss. Validation with
SVW and independent reference data is required before high-confidence claims.
Historical values are comparable summaries only when the collection, masking,
season and method are documented consistently.

## Local commands

```bash
git switch main
git pull --ff-only origin main

# Frontend (when dependencies are available)
cd web
npm install
npm run dev
```

GEE scripts are run in the Google Earth Engine Code Editor, not with the local
Node commands. Exports should use the Google Drive folder `Earth Engine
Exports` and should be checked for sensitive content before sharing.
