# Corridor validation status — 2026-11-29

## Scope

Local least-cost corridor GeoJSONs for 2017–2025 under `web/public/dev/`. These are screening outputs, not observed langur routes. This note records an internal output audit; independent ecological validation is still pending.

## Internal audit completed

Each annual file was parsed and all features were checked for LineString geometry with at least two points, finite coordinates within a broad northern Vietnam bounding box, unique patch-pair IDs, fractions between 0 and 1, and consistent barrier-run, total-barrier, and route-length relationships. No structural failures were found.

| Year | Routes | Intact | Partial | Lost |
| --- | ---: | ---: | ---: | ---: |
| 2017 | 867 | 606 | 192 | 69 |
| 2018 | 967 | 699 | 195 | 73 |
| 2019 | 930 | 692 | 161 | 77 |
| 2020 | 962 | 707 | 188 | 67 |
| 2021 | 1,150 | 824 | 226 | 100 |
| 2022 | 1,154 | 757 | 258 | 139 |
| 2023 | 1,089 | 784 | 184 | 121 |
| 2024 | 1,064 | 768 | 183 | 113 |
| 2025 | 849 | 556 | 212 | 81 |

Reapplying the published threshold rules to rounded GeoJSON properties agrees with every route except one in 2020 and one in 2025. Those two are close to decision boundaries and need inspection using unrounded in-memory values; the rounded output is insufficient to reproduce the exact decision. This is a reproducibility limitation, not evidence of incorrect routing.

## Important method limitations

- The 2018–2024 routes were generated from aligned Web Mercator COGs; 2017 and 2025 were existing local outputs. The script treats projected pixel size as ground metres. Web Mercator scale distortion means distance thresholds and recorded lengths may be biased; annual files should be regenerated on a common local metric grid before comparing route counts or statuses across years.
- Resistance values, the 5 km candidate cap, neighbour count, and intact/partial/lost thresholds are provisional domain choices in `pipeline/metrics/habitat_corridors.py`.
- A structurally valid least-cost line does not establish animal movement, connectivity, or a field-verified crossing.
- Generated patch IDs may differ from corridor component IDs. Do not join patch and corridor GeoJSONs by ID until alignment is demonstrated.
- Local project search found no independent corridor field reference. This audit therefore cannot calculate route precision, recall, crossing accuracy, or ecological validity.

## Independent validation needed

1. Obtain partner-approved, access-controlled reference observations: independently mapped usable habitat connections, known barriers/crossings, and surveyed non-connections, with observation dates and location uncertainty. Do not publish raw sensitive locations.
2. Agree with SVW on whether a route is considered usable and on acceptable location tolerance. Sample across intact, partial, and lost predictions, regions, years, and barrier types. Keep reference labels separate from model development.
3. Have reviewers judge candidate routes without seeing predicted status where practical. Record agreement and disagreements, then calculate status confusion matrix and route-level precision/recall with uncertainty. Evaluate near roads and quarries separately.
4. Reproject annual rasters to a common suitable local metric grid, regenerate routes, and repeat the audit before using year-to-year changes in a report.
5. Until those steps are complete, label website and PDF routes as **screening / plausible connections, not independently validated**. Do not present route counts as confirmed corridor gains or losses.

This file is a local handoff only. Do not upload or commit precise geometry or this note without review.
