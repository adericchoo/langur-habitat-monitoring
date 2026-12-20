# Appendix: Full model test results tables

Dec 17, 2026 · @Capstone S29

## How to read this appendix

Each test has its own numbered table, so the report can cite one table per metric (for example, “Table A6” for the 2018 held-out Stage 1 accuracy). Part A covers the Landsat 2000–2016 pipeline, Part B the multi-year Landsat training (2018–2020), Part C the 10 m Sentinel-2 and satellite-embedding pipeline (2025 model, applied 2017–2025), Part D the design and diagnostic tests that produced no numbers, and Part E the final v3 multi-year teacher model, including its training and test samples (Table E5).

**Confusion matrices.** Rows are the reference (true) class and columns the predicted class. Recall is correct ÷ row total (producer’s accuracy). Precision is correct ÷ column total (user’s accuracy). Where the console printed only the matrix, recall, precision, overall accuracy (OA) and Cohen’s kappa were calculated from it.

**Class codes by pipeline**

| Code | Parts A and B (Landsat) | Part C, 7-class run | Part C, 6-class and final model |
| --- | --- | --- | --- |
| 1 | Forest | Forest | Forest |
| 2 | Karst forest (Stage 2) | Karst forest (Stage 2) | Karst forest (Stage 2) |
| 3 | Quarry | Quarry | Quarry |
| 4 | Agriculture | Agriculture | Agriculture |
| 5 | Urban | Urban | Urban |
| 6 | Other (water) | Roads | Other (water etc.) |
| 7 | – | Other | – |

**Corrections to the source log.** Recomputing from the printed matrices changed three figures. Karst precision in Table A5 is 84.8% (335/395), not 84.3%. Quarry precision in Table B2 is 83.7% (499/596), not 83.6%. Projected quota use in Table A9 is 74.8% used and 25.2% remaining, not 74.7% and 25.3% (rounding).

## Part A: Landsat 2000–2016 pipeline (AlphaEarth proxy labels)

Stage 1 reached 97.9% OA on held-out 2018 blocks and 94.6% on independent 2025 polygons; Stage 2 (karst) reached 81.3% after adding 3-year temporal stability.

### Table A1. “Other” class spectral sampling

The “Other” mask was changed from bare soil (NDVI < 0.40 and NDWI < 0.15) to water (NDWI > 0.2 and NDVI < 0.1), and MIN\_CONF.other was lowered from 70 to 50. Sample counts after the fix:

| Class | Points sampled | Target |
| --- | --- | --- |
| Forest | 6,000 | 6,000 |
| Quarry | 3,000 | 3,000 |
| Agriculture | 3,000 | 3,000 |
| Urban | 3,000 | 3,000 |
| Other (water) | 3,000 | 3,000 |

### Table A2. Stage 2 karst spectral validation, attempt 1

Mask: NDVI > 0.15, NDVI < 0.55, BSI > −0.05, applied with updateMask to all Stage 2 pixels.

| Measure | Result |
| --- | --- |
| Stage 2 accuracy | 0 |
| Stage 2 confusion matrix | \[\[0\]\] (empty) |
| Cause | Mask removed regular forest (class 0) as well as bad karst, so stratifiedSample found no valid pixels |
| Stage 1 OA (unaffected) | 97.9% (same as Table A6) |

### Table A3. Stage 2 karst spectral validation, attempt 2 (fixed logic)

| Stage 2 proxy class | Samples |
| --- | --- |
| 0 Regular forest | 1,900 |
| 1 Karst forest | 1 |

Only 1 karst pixel passed the spectral filter: karst forest (NDVI 0.6–0.8) is spectrally indistinguishable from lowland forest at 30 m.

### Table A4. Stage 2 karst, revert to AE proxy labels

| Change | Result | Decision |
| --- | --- | --- |
| Spectral filter removed; karst = AE class 2 inside the forest mask | Both classes sampled again; intermediate step, results in Table A5 | Trust AE proxy labels |

### Table A5. Stage 2 karst with temporal stability (2017–2019 agreement)

Stable karst pixels (AE karst in all 3 years): 1,254,876. Balanced proxy samples: 1,900 regular, 1,900 karst. OA 81.3%, kappa 0.62.

| True \\ Predicted | Regular (0) | Karst (1) | Total | Recall |
| --- | --- | --- | --- | --- |
| Regular (0) | 259 | 60 | 319 | 81.2% |
| Karst (1) | 77 | 335 | 412 | 81.3% |
| Total | 336 | 395 | 731 |  |
| Precision | 77.1% | 84.8% |  | OA 81.3% |

### Table A6. Stage 1 evaluation, held-out 2018 spatial blocks

Spatial block split 80/20 (BLOCK\_DEG 0.05), model rfTrain. OA 97.9% (1,828 / 1,867), kappa 0.974. Quarry and Other test sets held fewer than the planned 400 pixels.

| True \\ Predicted | Forest (1) | Quarry (3) | Agriculture (4) | Urban (5) | Other (6) | Total | Recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Forest (1) | 400 | 0 | 0 | 0 | 0 | 400 | 100.0% |
| Quarry (3) | 0 | 279 | 0 | 1 | 0 | 280 | 99.6% |
| Agriculture (4) | 4 | 0 | 379 | 15 | 2 | 400 | 94.8% |
| Urban (5) | 0 | 1 | 11 | 388 | 0 | 400 | 97.0% |
| Other (6) | 0 | 2 | 3 | 0 | 382 | 387 | 98.7% |
| Total | 404 | 282 | 393 | 404 | 384 | 1,867 |  |
| Precision | 99.0% | 98.9% | 96.4% | 96.0% | 99.5% |  | OA 97.9% |

### Table A7. Independent validation, 2025 hand-drawn polygons

Model trained on 2018 (rfFinal), scored on the 2025 Landsat composite; 500 pixels per class. OA 94.6% (2,364 / 2,500), kappa 0.932.

| True \\ Predicted | Forest (1) | Quarry (3) | Agriculture (4) | Urban (5) | Other (6) | Total | Recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Forest (1) | 499 | 0 | 1 | 0 | 0 | 500 | 99.8% |
| Quarry (3) | 0 | 500 | 0 | 0 | 0 | 500 | 100.0% |
| Agriculture (4) | 6 | 1 | 481 | 9 | 3 | 500 | 96.2% |
| Urban (5) | 2 | 107 | 3 | 388 | 0 | 500 | 77.6% |
| Other (6) | 0 | 0 | 4 | 0 | 496 | 500 | 99.2% |
| Total | 507 | 608 | 489 | 397 | 499 | 2,500 |  |
| Precision | 98.4% | 82.2% | 98.4% | 97.7% | 99.4% |  | OA 94.6% |

### Table A8. Historical OSM road segments by year (ohsome API)

Snapshot 31 December each year; bounding box 104.96, 19.97, 106.08, 20.79; highway types motorway to residential. Counts reflect mapping activity, so a single 2025 snapshot was used for all years.

| Year | Road segments |
| --- | --- |
| 2000 | 0 |
| 2001 | 0 |
| 2002 | 0 |
| 2003 | 0 |
| 2004 | 0 |
| 2005 | Not finished |
| 2006 | Not finished |
| 2007 | 0 |
| 2008 | Not finished |
| 2009 | 7 |
| 2010 | 64 |
| 2011 | 92 |
| 2012 | 490 |
| 2013 | 1,351 |
| 2014 | 1,393 |
| 2015 | 1,899 |
| 2016 | 2,324 |

### Table A9. Compute quota (EECU) for 17 yearly exports

Sample task langur\_ls\_2000\_light: 60,671.66 EECU-seconds (16.85 EECU-hours), 17 min runtime.

| Item | EECU-seconds | Share of monthly limit |
| --- | --- | --- |
| Monthly limit (noncommercial) | 3,600,000 | 100% |
| Used before exports | 1,660,124 | 46.1% |
| Remaining before exports | 1,939,876 | 53.9% |
| One year’s export | 60,671 | 1.7% |
| 17 years of exports | 1,031,407 | 28.7% |
| Projected total used | 2,691,531 | 74.8% |
| Projected remaining | 908,469 | 25.2% |

### Table A10. Landsat sensor harmonisation

Table A10a. Sensors by period

| Period | Sensors contributing | Note |
| --- | --- | --- |
| 2000–2003 | Landsat 5, Landsat 7 | Both operational |
| 2003–2012 | Landsat 5, Landsat 7 | L7 SLC-off gaps, filled by L5 and median compositing |
| 2012–2013 | Landsat 7, Landsat 8 | L5 ended 2012; L8 launched Feb 2013 |
| 2013–2016 | Landsat 7, Landsat 8 | Both operational; L9 (Sept 2021) contributes nothing |

Table A10b. Band mapping

| Standard band | TM/ETM+ (L5, L7) | OLI (L8, L9) |
| --- | --- | --- |
| blue | SR\_B1 | SR\_B2 |
| green | SR\_B2 | SR\_B3 |
| red | SR\_B3 | SR\_B4 |
| nir | SR\_B4 | SR\_B5 |
| swir1 | SR\_B5 | SR\_B6 |
| swir2 | SR\_B7 | SR\_B7 |

## Part B: Multi-year Landsat training (2018–2020)

The AE-only multi-year model scored 98.0% OA on held-out blocks but 94.6% on 2025 polygons, with 97 urban pixels called quarry; the hybrid dataset raised held-out OA to 98.2%, but its independent validation failed to compute. Both used 15 model features.

### Table B1. Multi-year AE baseline, EVALUATE (held-out spatial blocks)

Table B1a. Pixels per class and year (train / test)

| Class | 2018 | 2019 | 2020 | Total train | Total test |
| --- | --- | --- | --- | --- | --- |
| Forest | 1,618 / 382 | 1,581 / 400 | 1,624 / 376 | 4,823 | 1,158 |
| Quarry | 909 / 91 | 920 / 80 | 914 / 86 | 2,743 | 257 |
| Agriculture | 805 / 194 | 815 / 185 | 800 / 200 | 2,420 | 579 |
| Urban | 791 / 209 | 816 / 184 | 824 / 176 | 2,431 | 569 |
| Other | 858 / 141 | 891 / 106 | 864 / 133 | 2,613 | 380 |
| All classes |  |  |  | 15,030 | 2,943 |

Table B1b. Stage 1 accuracy (OA 98.0%)

| Class | Recall | Precision |
| --- | --- | --- |
| Forest | 99.6% | 99.3% |
| Quarry | 100.0% | 98.8% |
| Agriculture | 95.9% | 94.5% |
| Urban | 95.6% | 97.1% |
| Other | 98.4% | 99.7% |

Table B1c. Stage 2 karst vs regular forest (proxy labels with yr−1, yr, yr+1 stability). OA 80.6%, kappa 0.61.

| True \\ Predicted | Regular (0) | Karst (1) | Total | Recall |
| --- | --- | --- | --- | --- |
| Regular (0) | 457 | 99 | 556 | 82.2% |
| Karst (1) | 134 | 510 | 644 | 79.2% |
| Total | 591 | 609 | 1,200 |  |
| Precision | 77.3% | 83.7% |  | OA 80.6% |

### Table B2. Multi-year AE baseline, independent validation (2025 polygons)

500 validation pixels per class; Stage 2 proxy samples across all years: 3,456 regular, 3,444 karst. OA 94.6% (2,365 / 2,500), kappa 0.932.

| True \\ Predicted | Forest (1) | Quarry (3) | Agriculture (4) | Urban (5) | Other (6) | Total | Recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Forest (1) | 498 | 0 | 2 | 0 | 0 | 500 | 99.6% |
| Quarry (3) | 0 | 499 | 0 | 1 | 0 | 500 | 99.8% |
| Agriculture (4) | 10 | 0 | 479 | 11 | 0 | 500 | 95.8% |
| Urban (5) | 2 | 97 | 4 | 397 | 0 | 500 | 79.4% |
| Other (6) | 1 | 0 | 7 | 0 | 492 | 500 | 98.4% |
| Total | 511 | 596 | 492 | 409 | 492 | 2,500 |  |
| Precision | 97.5% | 83.7% | 97.4% | 97.1% | 100.0% |  | OA 94.6% |

### Table B3. Hybrid label generator (manual labels for 2019)

Table B3a. Points per year

| Year | Label source | Points |
| --- | --- | --- |
| 2018 | AE labels with spectral validation | 6,000 |
| 2019 | Manual ground-truth polygons | 5,135 |
| 2020 | AE labels with spectral validation | 6,000 |
| Total |  | 17,135 |

Table B3b. Points per class, all years

| Class | Points |
| --- | --- |
| 1 Forest | 6,000 |
| 3 Quarry | 2,663 |
| 4 Agriculture | 3,000 |
| 5 Urban | 2,472 |
| 6 Other | 3,000 |

Table B3c. Errors fixed during generation

| Error | Fix |
| --- | --- |
| fc.sample is not a function | Used ee.Image(1).sampleRegions() inside polygons |
| Unrecognized arguments (seed) | Removed seed, which sampleRegions does not accept |
| Conflicting or duplicate keys in histogram: 6 | Cast class and year to ee.Number().toInt() in a final .map() |

### Table B4. Multi-year hybrid dataset, EVALUATE (held-out spatial blocks)

Table B4a. Pixels per class and year (train / test)

| Class | 2018 | 2019 | 2020 | Total train | Total test |
| --- | --- | --- | --- | --- | --- |
| Forest | 1,618 / 382 | 1,186 / 400 | 1,624 / 376 | 4,428 | 1,158 |
| Quarry | 909 / 91 | 516 / 147 | 914 / 86 | 2,339 | 324 |
| Agriculture | 805 / 194 | 1,000 / 0 | 800 / 200 | 2,605 | 394 |
| Urban | 791 / 209 | 464 / 8 | 824 / 176 | 2,079 | 393 |
| Other | 858 / 141 | 941 / 59 | 864 / 133 | 2,663 | 333 |
| All classes |  |  |  | 14,114 | 2,602 |

Table B4b. Stage 1 accuracy, hybrid vs AE baseline (Table B1b)

| Class | Recall, hybrid | Recall, baseline | Precision, hybrid | Precision, baseline |
| --- | --- | --- | --- | --- |
| Overall accuracy | 98.2% | 98.0% |  |  |
| Forest | 99.7% | 99.6% | 99.3% | 99.3% |
| Quarry | 100.0% | 100.0% | 98.8% | 98.8% |
| Agriculture | 95.4% | 95.9% | 94.2% | 94.5% |
| Urban | 95.4% | 95.6% | 97.7% | 97.1% |
| Other | 98.2% | 98.4% | 99.4% | 99.7% |

Table B4c. Stage 2 karst vs regular forest. OA 79.8%, kappa 0.59.

| True \\ Predicted | Regular (0) | Karst (1) | Total | Recall |
| --- | --- | --- | --- | --- |
| Regular (0) | 436 | 109 | 545 | 80.0% |
| Karst (1) | 134 | 521 | 655 | 79.5% |
| Total | 570 | 630 | 1,200 |  |
| Precision | 76.5% | 82.7% |  | OA 79.8% |

### Table B5. Multi-year hybrid dataset, independent validation (2025 polygons)

| Measure | Result |
| --- | --- |
| Validation pixels | 500 per class (Forest, Quarry, Agriculture, Urban, Other) |
| Confusion matrix | Not produced: “Too many concurrent aggregations” |
| Fix attempted | tileScale raised to 16; Stage 2 histogram limited to EVALUATE mode |
| Decision | Validation skipped; proceeded to historical classification on the strength of Tables B2 and B4 |

### Table B6–B8. Historical inspection and feature engineering (no numerical output)

| Test | Change | Outcome |
| --- | --- | --- |
| B6 Historical visual inspection, 2000–2016 | Ran CLASSIFY and POSTPROCESS for all historical years | Agriculture often shown as water (Other); some quarries shown as forest or karst forest. Attributed to sensor and temporal drift (L5/L7 vs L8/L9) |
| B7 Feature iteration 1 | Added MNDWI (green/SWIR1) and NBR (NIR/SWIR2) | Confusion persisted |
| B8 Feature iteration 2 | Added 3-year standard deviation of NIR, SWIR1 and SWIR2 | Feature stack grew from 15 to 21 bands; tested, then dropped from the final Student model (marginal improvement) |

## Part C: 10 m Sentinel-2 and satellite-embedding pipeline (2025 model)

Dropping the road class raised Stage 1 OA from 87.9% to 99.0%. In the final model, gating quarry at 0.8 raised quarry landscape precision from 60.6% to 100% while cutting quarry recall from 99.8% to 79.0%. Stage 2 (karst) held at 82.6–85.7%, on location-proxy labels. All Stage 1 tests use held-out polygons from 2025.

### Table C1. Stage 1, 7-class model with roads

Rows and columns for class 0 and karst (2) were empty and are omitted. OA 87.9% (2,054 / 2,336), kappa 0.855.

| True \\ Predicted | Forest (1) | Quarry (3) | Agriculture (4) | Urban (5) | Roads (6) | Other (7) | Total | Recall |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Forest (1) | 399 | 0 | 1 | 0 | 0 | 0 | 400 | 99.8% |
| Quarry (3) | 0 | 405 | 0 | 3 | 1 | 0 | 409 | 99.0% |
| Agriculture (4) | 0 | 0 | 398 | 0 | 2 | 0 | 400 | 99.5% |
| Urban (5) | 4 | 5 | 0 | 308 | 5 | 0 | 322 | 95.7% |
| Roads (6) | 0 | 2 | 90 | 168 | 145 | 0 | 405 | 35.8% |
| Other (7) | 0 | 0 | 1 | 0 | 0 | 399 | 400 | 99.8% |
| Total | 403 | 412 | 490 | 479 | 153 | 399 | 2,336 |  |
| Precision | 99.0% | 98.3% | 81.2% | 64.3% | 94.8% | 100.0% |  | OA 87.9% |

### Table C2. Stage 1, 6-class model without roads

OA 99.0% (1,912 / 1,931), kappa 0.988.

| True \\ Predicted | Forest (1) | Quarry (3) | Agriculture (4) | Urban (5) | Other (6) | Total | Recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Forest (1) | 399 | 0 | 1 | 0 | 0 | 400 | 99.8% |
| Quarry (3) | 0 | 404 | 0 | 5 | 0 | 409 | 98.8% |
| Agriculture (4) | 0 | 0 | 400 | 0 | 0 | 400 | 100.0% |
| Urban (5) | 6 | 7 | 0 | 309 | 0 | 322 | 96.0% |
| Other (6) | 0 | 0 | 0 | 0 | 400 | 400 | 100.0% |
| Total | 405 | 411 | 401 | 314 | 400 | 1,931 |  |
| Precision | 98.5% | 98.3% | 99.8% | 98.4% | 100.0% |  | OA 99.0% |

### Table C3. Stage 2 karst vs regular forest, 6-class model

Proxy labels (forest inside vs outside the suspected range), random pixel split. OA 85.7% (382 / 446), kappa 0.65; always guessing karst would score 68.4%.

| True \\ Predicted | Regular (0) | Karst (1) | Total | Recall |
| --- | --- | --- | --- | --- |
| Regular (0) | 98 | 43 | 141 | 69.5% |
| Karst (1) | 21 | 284 | 305 | 93.1% |
| Total | 119 | 327 | 446 |  |
| Precision | 82.4% | 86.9% |  | OA 85.7% |

### Table C4. Final model training and test samples

66 model features (64 embedding bands, elevation, slope); train/test split by polygon.

| Class | Polygons (train / test) | Pixels (train / test) |
| --- | --- | --- |
| Forest | 9 / 1 | 3,000 / 400 |
| Quarry | 25 / 5 | 1,455 / 428 |
| Agriculture | 57 / 16 | 1,500 / 400 |
| Urban | 136 / 52 | 1,336 / 322 |
| Other | 85 / 9 | 1,500 / 400 |
| Total | 312 / 83 | 8,791 / 1,950 |

### Table C5. Stage 1 threshold table, run 1

Model-estimated area shares: Forest 51.0%, Quarry 0.8%, Agriculture 35.6%, Urban 9.7%, Other 2.9%. Each “≥” row gates quarry, agriculture and urban at that probability; pixels that fail fall back to forest or other.

Table C5a. Overall accuracy and recall (%)

| Setting | OA | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- | --- |
| No threshold | 98.7 | 99.8 | 99.8 | 100.0 | 92.9 | 99.8 |
| ≥ 0.4 | 98.5 | 100.0 | 99.5 | 99.8 | 91.9 | 100.0 |
| ≥ 0.5 | 97.3 | 100.0 | 97.7 | 99.8 | 87.3 | 100.0 |
| ≥ 0.6 | 94.7 | 100.0 | 92.3 | 99.8 | 78.6 | 100.0 |
| ≥ 0.7 | 90.9 | 100.0 | 86.9 | 99.0 | 63.4 | 100.0 |
| ≥ 0.8 | 85.2 | 100.0 | 78.3 | 97.0 | 43.2 | 100.0 |
| ≥ 0.9 | 76.6 | 100.0 | 57.9 | 91.0 | 25.5 | 100.0 |
| Quarry 0.8, urban 0.7, agriculture 0.4 | 89.1 | 100.0 | 78.3 | 99.8 | 63.4 | 100.0 |

Table C5b. Precision on the balanced test set (%)

| Setting | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| No threshold | 98.3 | 96.4 | 99.8 | 99.3 | 100.0 |
| ≥ 0.4 | 96.4 | 97.0 | 100.0 | 100.0 | 99.8 |
| ≥ 0.5 | 92.6 | 98.4 | 100.0 | 100.0 | 96.9 |
| ≥ 0.6 | 85.3 | 99.7 | 100.0 | 100.0 | 92.4 |
| ≥ 0.7 | 78.3 | 100.0 | 100.0 | 100.0 | 85.7 |
| ≥ 0.8 | 70.3 | 100.0 | 100.0 | 100.0 | 77.1 |
| ≥ 0.9 | 57.2 | 100.0 | 100.0 | 100.0 | 71.8 |
| Quarry 0.8, urban 0.7, agriculture 0.4 | 74.6 | 100.0 | 100.0 | 100.0 | 84.0 |

Table C5c. Precision re-weighted to landscape shares (%)

| Setting | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| No threshold | 99.6 | 61.1 | 99.6 | 99.9 | 100.0 |
| ≥ 0.4 | 99.1 | 65.9 | 100.0 | 100.0 | 99.0 |
| ≥ 0.5 | 98.6 | 77.9 | 100.0 | 100.0 | 88.2 |
| ≥ 0.6 | 97.5 | 95.9 | 100.0 | 100.0 | 76.8 |
| ≥ 0.7 | 96.1 | 100.0 | 100.0 | 100.0 | 59.8 |
| ≥ 0.8 | 93.5 | 100.0 | 100.0 | 100.0 | 47.6 |
| ≥ 0.9 | 88.9 | 100.0 | 100.0 | 100.0 | 40.0 |
| Quarry 0.8, urban 0.7, agriculture 0.4 | 96.2 | 100.0 | 100.0 | 100.0 | 61.8 |

### Table C6. Stage 1 threshold table, run 2 (samples in Table C4)

Model-estimated area shares: Forest 51.3%, Quarry 0.7%, Agriculture 35.4%, Urban 9.7%, Other 3.0%. 200 trees, seed 7. The “quarry entered as 40” row is a units error (should have been 0.40) and is kept only for completeness. The “quarry 0.8 only” row comes from the later run summarised in the run-statistics doc.

Table C6a. Overall accuracy and recall (%)

| Setting | OA | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- | --- |
| No threshold (also “quarry 0, urban 0, agriculture 0”) | 98.7 | 99.8 | 99.8 | 100.0 | 93.2 | 99.8 |
| ≥ 0.4 | 98.4 | 100.0 | 99.8 | 99.8 | 91.0 | 100.0 |
| ≥ 0.5 | 97.2 | 100.0 | 97.2 | 99.8 | 87.3 | 100.0 |
| ≥ 0.6 | 94.9 | 100.0 | 91.4 | 99.5 | 81.4 | 100.0 |
| ≥ 0.7 | 90.9 | 100.0 | 86.2 | 99.3 | 64.0 | 100.0 |
| ≥ 0.8 | 85.7 | 100.0 | 79.0 | 97.3 | 45.0 | 100.0 |
| ≥ 0.9 | 77.2 | 100.0 | 60.0 | 91.5 | 25.5 | 100.0 |
| Quarry 0.8 only | 94.2 | 99.8 | 79.0 | 100.0 | 93.2 | 99.8 |
| Quarry entered as 40 (units error) | 76.8 | 99.8 | 0.0 | 100.0 | 93.2 | 99.8 |

Table C6b. Precision on the balanced test set (%)

| Setting | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| No threshold | 98.5 | 96.4 | 99.8 | 99.3 | 100.0 |
| ≥ 0.4 | 96.6 | 96.6 | 100.0 | 100.0 | 99.5 |
| ≥ 0.5 | 91.5 | 97.7 | 100.0 | 100.0 | 98.3 |
| ≥ 0.6 | 84.2 | 99.7 | 100.0 | 100.0 | 94.6 |
| ≥ 0.7 | 77.4 | 100.0 | 100.0 | 100.0 | 86.8 |
| ≥ 0.8 | 69.1 | 100.0 | 100.0 | 100.0 | 80.2 |
| ≥ 0.9 | 57.2 | 100.0 | 100.0 | 100.0 | 73.3 |
| Quarry 0.8 only | 81.6 | 100.0 | 99.8 | 99.3 | 95.0 |
| Quarry entered as 40 (units error) | 50.1 | 0.0 | 99.8 | 99.3 | 88.7 |

Table C6c. Precision re-weighted to landscape shares (%)

| Setting | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| No threshold | 99.6 | 60.6 | 99.6 | 99.9 | 100.0 |
| ≥ 0.4 | 99.1 | 62.2 | 100.0 | 100.0 | 98.0 |
| ≥ 0.5 | 98.4 | 70.6 | 100.0 | 100.0 | 93.4 |
| ≥ 0.6 | 97.4 | 95.8 | 100.0 | 100.0 | 82.4 |
| ≥ 0.7 | 96.1 | 100.0 | 100.0 | 100.0 | 62.9 |
| ≥ 0.8 | 93.6 | 100.0 | 100.0 | 100.0 | 50.1 |
| ≥ 0.9 | 89.5 | 100.0 | 100.0 | 100.0 | 39.9 |
| Quarry 0.8 only | 99.1 | 100.0 | 99.6 | 99.9 | 88.7 |
| Quarry entered as 40 (units error) | 98.1 | 0.0 | 99.6 | 99.9 | 87.4 |

### Table C7. Stage 2 karst vs regular forest, all runs

Matrices are \[\[regular→regular, regular→karst\], \[karst→regular, karst→karst\]\]. The baseline is the accuracy of always predicting karst.

| Run | Matrix | N | OA | Kappa | Regular recall | Regular precision | Karst recall | Karst precision | Baseline |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 6-class model (Table C3) | \[\[98, 43\], \[21, 284\]\] | 446 | 85.7% | 0.65 | 69.5% | 82.4% | 93.1% | 86.9% | 68.4% |
| Final model, quarry entered as 40 | \[\[92, 63\], \[17, 353\]\] | 525 | 84.8% | 0.60 | 59.4% | 84.4% | 95.4% | 84.9% | 70.5% |
| Final model, quarry gate 0.8 | \[\[93, 74\], \[14, 326\]\] | 507 | 82.6% | 0.57 | 55.7% | 86.9% | 95.9% | 81.5% | 67.1% |
| Final model, no gate | \[\[91, 63\], \[14, 333\]\] | 501 | 84.6% | 0.60 | 59.1% | 86.7% | 96.0% | 84.1% | 69.3% |

### Table C8. Pixel confidence summary, 2025 map

Confidence is the model’s probability for the final class (0–100); about 100 m sampling.

| Measure | No gate | Quarry gate 0.8 |
| --- | --- | --- |
| Mean | 80.0% | 79.8% |
| 10th percentile | 44.0% | 44.0% |
| Median | 90.1% | 90.1% |
| 90th percentile | 99.1% | 99.1% |
| Share of pixels below 60% | 22.2% | 22.3% |

### Table C9. Mean confidence by class, 2025 map

A karst pixel carries its Stage 1 forest probability.

| Class | No gate | Quarry gate 0.8 |
| --- | --- | --- |
| 1 Forest | 77.8% | 77.2% |
| 2 Karst forest | 94.1% | 93.7% |
| 3 Quarry | 56.5% | 91.0% |
| 4 Agriculture | 76.1% | 76.1% |
| 5 Urban | 66.0% | 66.0% |
| 6 Other | 70.8% | 68.0% |

### Table C10. Weak-quarry test pixels: true class by second-choice class

Weak quarry = top class quarry with probability below 0.8. Of 428 quarry test pixels, 338 (79.0%) stay quarry at the gate, 89 are weak and 1 is not top-class quarry; 16 weak pixels come from the urban test set.

| True class | Second choice: Urban | Second choice: Forest | Total |
| --- | --- | --- | --- |
| Quarry | 78 | 11 | 89 |
| Urban | 16 | 0 | 16 |
| Total | 94 (89.5%) | 11 (10.5%) | 105 |

### Table C11. Weak quarry across the whole study area: second-choice class, 2025

Weak quarry covers 3,248 ha (0.54% of the study area); about 100 m sampling.

| Quarry confidence | Area | Forest | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| All weak quarry | 3,248 ha | 645 ha (19.9%) | 226 ha (7.0%) | 2,190 ha (67.4%) | 186 ha (5.7%) |
| Under 50% | 2,059 ha (63.4%) | 545 ha (26.5%) | 198 ha (9.6%) | 1,158 ha (56.3%) | 158 ha (7.7%) |
| 50% to 79% | 1,189 ha (36.6%) | 101 ha (8.5%) | 28 ha (2.4%) | 1,031 ha (86.7%) | 29 ha (2.4%) |

### Table C12. Estimated mapped quarry area relative to true area

Derived from Table C6: mapped ÷ true ≈ recall ÷ landscape precision. Values above 1 overstate quarry; below 1 understate it.

| Quarry threshold | Recall | Landscape precision | Mapped ÷ true |
| --- | --- | --- | --- |
| None | 99.8% | 60.6% | 1.65 |
| 0.4 | 99.8% | 62.2% | 1.60 |
| 0.5 | 97.2% | 70.6% | 1.38 |
| 0.6 | 91.4% | 95.8% | 0.95 |
| 0.7 | 86.2% | 100.0% | 0.86 |
| 0.8 | 79.0% | 100.0% | 0.79 |
| 0.9 | 60.0% | 100.0% | 0.60 |

## Part D: Design and diagnostic tests (no numerical output)

These tests were code reviews, feasibility checks or download diagnostics. Each row has its own ID for citation.

### Table D1. Design and diagnostic tests

| ID | Test | What was examined | Finding | Decision |
| --- | --- | --- | --- | --- |
| D1 | Quarry fallback A: hardcoded | Existing applyRule(): failing quarry pixel becomes Forest, or Other if Other is likelier | Protects forest recall but mislabels quarry edges next to urban or farmland | Rejected |
| D2 | Quarry fallback B: second-best class | Quarry–urban signature overlap; whether exported GeoTIFFs hold losing-class probabilities | GeoTIFFs store only the winning class’s confidence, so a rerun is needed. Overlap later measured in Tables C10 and C11: Urban is the second choice for 89.5% of weak test pixels and 67.4% of weak area | Rejected in the local-pipeline plan; later recommended with a reassigned flag band |
| D3 | Quarry fallback C: spatial neighbours | 5x5 majority of neighbours for pixels with class 3 and confidence < 80 | Context-aware and computable on existing files; quarry pixels must be excluded from the vote | Selected in the local-pipeline plan |
| D4 | Local vs cloud processing | Data needed for the 0.8 gate and spatial fallback on downloaded GeoTIFFs | A quarry pixel’s confidence is its quarry probability; fallback needs only the class band | Feasible locally |
| D5 | Smoothing mismatch | GEE cleanClass() smooths class before export but not confidence | Smoothed pixels keep their original confidence, so class == 3 and conf < 80 misses or misfires at patch edges | Gate before smoothing where possible |
| D6 | Local Python pipeline | 4 steps: isolate weak quarry, 5x5 fallback, 5x5 majority filter, remove karst patches < 50 px | Designed, not executed | Not run |
| D7 | Grey vertical strip in 2025 map | Straight-edged “Other” strip in the east | Attributed to Sentinel-2 swath artefact (scene-level cloud filter only) and unscaled reflectance | Cloud Score+ masking and /10000 scaling added |
| D8 | Road class (7-class model) | Roads as a classified class (Table C1) | Roads 35.8% recall; road pixels absorbed by Urban and Agriculture | Road class dropped; OSM vectors used as a separate road mask |
| D9 | OSM history download, 2017–2025 | ohsome and Overpass APIs | ohsome geometry endpoint returned HTTP 403 (metadata 200); Overpass returned 502 “at capacity” errors | Switched to Overpass with tile cache and retries; all years downloaded |

## Part E: Final v3 multi-year teacher model

Stage 1 scored 99.3% OA on held-out polygons across all training years, with quarry at 100% recall and 100% landscape precision without any threshold. Stage 2 (karst, trained on 2025 data) scored 80.6% OA, but regular forest recall was only 52% (kappa 0.50) on 165 test pixels.

### Table E1. Stage 1 threshold table, v3 model

Model-estimated area shares: Forest 54.6%, Quarry 1.0%, Agriculture 34.2%, Urban 8.3%, Other 1.9%. Each “≥” row gates quarry, agriculture and urban at that probability. The run used no thresholds (quarry 0, urban 0, agriculture 0), identical to the “No threshold” row.

Table E1a. Overall accuracy and recall (%)

| Setting | OA | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- | --- |
| No threshold (run setting) | 99.3 | 100.0 | 100.0 | 99.5 | 99.0 | 98.0 |
| ≥ 0.4 | 99.2 | 100.0 | 100.0 | 99.3 | 98.5 | 98.0 |
| ≥ 0.5 | 98.5 | 100.0 | 99.5 | 97.8 | 95.3 | 100.0 |
| ≥ 0.6 | 96.5 | 100.0 | 98.5 | 97.0 | 87.1 | 100.0 |
| ≥ 0.7 | 93.6 | 100.0 | 95.8 | 95.8 | 76.4 | 100.0 |
| ≥ 0.8 | 87.7 | 100.0 | 82.1 | 92.5 | 63.8 | 100.0 |
| ≥ 0.9 | 77.6 | 100.0 | 57.8 | 83.1 | 47.4 | 100.0 |

Table E1b. Precision on the balanced test set (%)

| Setting | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| No threshold (run setting) | 99.3 | 100.0 | 97.3 | 100.0 | 100.0 |
| ≥ 0.4 | 98.5 | 100.0 | 97.6 | 100.0 | 99.7 |
| ≥ 0.5 | 97.1 | 100.0 | 99.5 | 100.0 | 96.2 |
| ≥ 0.6 | 95.7 | 100.0 | 100.0 | 100.0 | 88.5 |
| ≥ 0.7 | 90.7 | 100.0 | 100.0 | 100.0 | 82.0 |
| ≥ 0.8 | 79.0 | 100.0 | 100.0 | 100.0 | 73.9 |
| ≥ 0.9 | 62.7 | 100.0 | 100.0 | 100.0 | 65.4 |

Table E1c. Precision re-weighted to landscape shares (%)

| Setting | Forest | Quarry | Agriculture | Urban | Other |
| --- | --- | --- | --- | --- | --- |
| No threshold (run setting) | 99.7 | 100.0 | 99.7 | 100.0 | 100.0 |
| ≥ 0.4 | 99.4 | 100.0 | 99.8 | 100.0 | 98.9 |
| ≥ 0.5 | 98.5 | 100.0 | 99.9 | 100.0 | 86.7 |
| ≥ 0.6 | 98.2 | 100.0 | 100.0 | 100.0 | 63.0 |
| ≥ 0.7 | 97.2 | 100.0 | 100.0 | 100.0 | 50.7 |
| ≥ 0.8 | 95.5 | 100.0 | 100.0 | 100.0 | 37.6 |
| ≥ 0.9 | 90.9 | 100.0 | 100.0 | 100.0 | 27.4 |

### Table E2. Stage 2 karst vs regular forest, v3 model (trained on 2025 data)

OA 80.6% (133 / 165), kappa 0.50; always guessing karst would score 69.7%.

| True \\ Predicted | Regular (0) | Karst (1) | Total | Recall |
| --- | --- | --- | --- | --- |
| Regular (0) | 26 | 24 | 50 | 52.0% |
| Karst (1) | 8 | 107 | 115 | 93.0% |
| Total | 34 | 131 | 165 |  |
| Precision | 76.5% | 81.7% |  | OA 80.6% |

### Table E3. Estimated mapped quarry area relative to true area, v3 model

Derived from Table E1: mapped ÷ true ≈ recall ÷ landscape precision. Quarry landscape precision is 100% at every setting, so the ratio equals quarry recall.

| Quarry threshold | Recall | Landscape precision | Mapped ÷ true |
| --- | --- | --- | --- |
| None | 100.0% | 100.0% | 1.00 |
| 0.4 | 100.0% | 100.0% | 1.00 |
| 0.5 | 99.5% | 100.0% | 1.00 |
| 0.6 | 98.5% | 100.0% | 0.99 |
| 0.7 | 95.8% | 100.0% | 0.96 |
| 0.8 | 82.1% | 100.0% | 0.82 |
| 0.9 | 57.8% | 100.0% | 0.58 |

### Table E4. Per-class pixel confidence by year, 2000–2025 (student and teacher models)

Forest stays confident (mean 76–94%), but mapped quarry does not: its mean confidence is 38–49% in every year, and only 1.4–10.9% of quarry pixels reach 80%. Confidence is the model’s probability for the mapped class (0–100), counted inside the seven fragmentation study areas (combined, pixel-centre mask, no resampling). 2000–2016 come from the student model (langur\_ls\_YYYY\_light, 30 m, 0.09 ha per pixel); 2017–2025 from the v3 teacher model (langur\_v3\_YYYY\_light, 10 m, 0.01 ha per pixel). Areas are not comparable across the 2016–2017 change of model and resolution. Agriculture (4) and Urban (5) were not summarised. These are model-confidence summaries, not validated accuracy.

Table E4a. Forest (codes 1 and 2 combined)

| Year | Model | Mean | Median | Share ≥ 80 | Pixels | Area (ha) |
| --- | --- | --- | --- | --- | --- | --- |
| 2000 | Student (Landsat, 30 m) | 88.70 | 96 | 80.0% | 558,874 | 50,298.7 |
| 2001 | Student (Landsat, 30 m) | 90.92 | 99 | 84.0% | 563,446 | 50,710.1 |
| 2002 | Student (Landsat, 30 m) | 88.06 | 96 | 78.1% | 557,443 | 50,169.9 |
| 2003 | Student (Landsat, 30 m) | 81.64 | 90 | 64.2% | 533,979 | 48,058.1 |
| 2004 | Student (Landsat, 30 m) | 79.56 | 87 | 60.1% | 525,487 | 47,293.8 |
| 2005 | Student (Landsat, 30 m) | 76.32 | 81 | 52.8% | 502,683 | 45,241.5 |
| 2006 | Student (Landsat, 30 m) | 79.57 | 87 | 60.7% | 515,018 | 46,351.6 |
| 2007 | Student (Landsat, 30 m) | 82.08 | 91 | 65.8% | 521,804 | 46,962.4 |
| 2008 | Student (Landsat, 30 m) | 82.05 | 91 | 65.5% | 522,339 | 47,010.5 |
| 2009 | Student (Landsat, 30 m) | 78.09 | 85 | 56.8% | 525,502 | 47,295.2 |
| 2010 | Student (Landsat, 30 m) | 81.80 | 91 | 64.6% | 535,091 | 48,158.2 |
| 2011 | Student (Landsat, 30 m) | 85.08 | 95 | 71.3% | 549,591 | 49,463.2 |
| 2012 | Student (Landsat, 30 m) | 93.94 | 99 | 89.6% | 579,398 | 52,145.8 |
| 2013 | Student (Landsat, 30 m) | 93.02 | 99 | 88.0% | 576,992 | 51,929.3 |
| 2014 | Student (Landsat, 30 m) | 93.19 | 99 | 88.0% | 575,729 | 51,815.6 |
| 2015 | Student (Landsat, 30 m) | 92.80 | 99 | 87.0% | 574,252 | 51,682.7 |
| 2016 | Student (Landsat, 30 m) | 93.95 | 99 | 89.4% | 578,424 | 52,058.2 |
| 2017 | Teacher (v3, 10 m) | 91.68 | 97 | 89.3% | 5,281,065 | 52,810.7 |
| 2018 | Teacher (v3, 10 m) | 90.74 | 96 | 87.8% | 5,241,005 | 52,410.1 |
| 2019 | Teacher (v3, 10 m) | 91.48 | 97 | 87.5% | 5,250,933 | 52,509.3 |
| 2020 | Teacher (v3, 10 m) | 91.83 | 97 | 89.1% | 5,274,265 | 52,742.7 |
| 2021 | Teacher (v3, 10 m) | 92.69 | 97 | 90.5% | 5,293,011 | 52,930.1 |
| 2022 | Teacher (v3, 10 m) | 91.71 | 96 | 90.2% | 5,351,844 | 53,518.4 |
| 2023 | Teacher (v3, 10 m) | 92.51 | 98 | 89.7% | 5,307,968 | 53,079.7 |
| 2024 | Teacher (v3, 10 m) | 92.85 | 98 | 90.6% | 5,344,811 | 53,448.1 |
| 2025 | Teacher (v3, 10 m) | 91.97 | 97 | 88.8% | 5,280,439 | 52,804.4 |

Table E4b. Quarry (code 3)

| Year | Model | Mean | Median | Share ≥ 80 | Pixels | Area (ha) |
| --- | --- | --- | --- | --- | --- | --- |
| 2000 | Student (Landsat, 30 m) | 43.70 | 41 | 3.2% | 10,731 | 965.8 |
| 2001 | Student (Landsat, 30 m) | 43.26 | 40 | 3.2% | 8,967 | 807.0 |
| 2002 | Student (Landsat, 30 m) | 43.91 | 41 | 3.0% | 10,907 | 981.6 |
| 2003 | Student (Landsat, 30 m) | 47.18 | 44 | 3.5% | 12,654 | 1,138.9 |
| 2004 | Student (Landsat, 30 m) | 48.21 | 45 | 3.9% | 14,567 | 1,311.0 |
| 2005 | Student (Landsat, 30 m) | 49.33 | 47 | 4.4% | 12,748 | 1,147.3 |
| 2006 | Student (Landsat, 30 m) | 48.85 | 46 | 4.6% | 13,828 | 1,244.5 |
| 2007 | Student (Landsat, 30 m) | 48.00 | 45 | 4.1% | 12,550 | 1,129.5 |
| 2008 | Student (Landsat, 30 m) | 48.74 | 46 | 4.3% | 11,439 | 1,029.5 |
| 2009 | Student (Landsat, 30 m) | 48.77 | 46 | 4.4% | 12,007 | 1,080.6 |
| 2010 | Student (Landsat, 30 m) | 48.62 | 45 | 5.0% | 9,819 | 883.7 |
| 2011 | Student (Landsat, 30 m) | 47.35 | 44 | 4.8% | 8,707 | 783.6 |
| 2012 | Student (Landsat, 30 m) | 47.25 | 43 | 7.4% | 4,391 | 395.2 |
| 2013 | Student (Landsat, 30 m) | 46.80 | 42 | 6.8% | 4,847 | 436.2 |
| 2014 | Student (Landsat, 30 m) | 48.01 | 43 | 8.8% | 4,879 | 439.1 |
| 2015 | Student (Landsat, 30 m) | 48.53 | 43 | 10.2% | 4,420 | 397.8 |
| 2016 | Student (Landsat, 30 m) | 49.47 | 44 | 10.9% | 3,599 | 323.9 |
| 2017 | Teacher (v3, 10 m) | 40.73 | 36 | 4.0% | 17,503 | 175.0 |
| 2018 | Teacher (v3, 10 m) | 38.75 | 35 | 2.4% | 33,040 | 330.4 |
| 2019 | Teacher (v3, 10 m) | 37.55 | 35 | 1.4% | 45,312 | 453.1 |
| 2020 | Teacher (v3, 10 m) | 40.42 | 36 | 3.7% | 19,397 | 194.0 |
| 2021 | Teacher (v3, 10 m) | 40.48 | 36 | 4.0% | 14,822 | 148.2 |
| 2022 | Teacher (v3, 10 m) | 41.34 | 36 | 4.0% | 12,032 | 120.3 |
| 2023 | Teacher (v3, 10 m) | 41.78 | 37 | 4.9% | 15,973 | 159.7 |
| 2024 | Teacher (v3, 10 m) | 43.02 | 37 | 6.1% | 13,569 | 135.7 |
| 2025 | Teacher (v3, 10 m) | 43.45 | 37 | 6.7% | 12,913 | 129.1 |

Table E4c. Other land (code 6)

| Year | Model | Mean | Median | Share ≥ 80 | Pixels | Area (ha) |
| --- | --- | --- | --- | --- | --- | --- |
| 2000 | Student (Landsat, 30 m) | 71.12 | 75 | 46.2% | 11,486 | 1,033.7 |
| 2001 | Student (Landsat, 30 m) | 71.85 | 77 | 47.4% | 11,932 | 1,073.9 |
| 2002 | Student (Landsat, 30 m) | 69.82 | 72 | 43.5% | 11,833 | 1,065.0 |
| 2003 | Student (Landsat, 30 m) | 69.10 | 70 | 41.6% | 10,450 | 940.5 |
| 2004 | Student (Landsat, 30 m) | 68.08 | 68 | 39.5% | 9,275 | 834.8 |
| 2005 | Student (Landsat, 30 m) | 68.27 | 67 | 40.0% | 9,427 | 848.4 |
| 2006 | Student (Landsat, 30 m) | 69.54 | 71 | 42.0% | 10,184 | 916.6 |
| 2007 | Student (Landsat, 30 m) | 71.29 | 76 | 46.9% | 11,285 | 1,015.7 |
| 2008 | Student (Landsat, 30 m) | 72.58 | 78 | 48.6% | 12,407 | 1,116.6 |
| 2009 | Student (Landsat, 30 m) | 70.18 | 73 | 43.6% | 17,390 | 1,565.1 |
| 2010 | Student (Landsat, 30 m) | 70.27 | 74 | 44.1% | 14,700 | 1,323.0 |
| 2011 | Student (Landsat, 30 m) | 67.95 | 68 | 39.1% | 14,125 | 1,271.3 |
| 2012 | Student (Landsat, 30 m) | 72.69 | 79 | 49.3% | 12,608 | 1,134.7 |
| 2013 | Student (Landsat, 30 m) | 72.80 | 79 | 49.2% | 13,022 | 1,172.0 |
| 2014 | Student (Landsat, 30 m) | 72.12 | 77 | 48.1% | 10,624 | 956.2 |
| 2015 | Student (Landsat, 30 m) | 72.28 | 77 | 47.9% | 7,549 | 679.4 |
| 2016 | Student (Landsat, 30 m) | 74.62 | 83 | 52.8% | 6,244 | 562.0 |
| 2017 | Teacher (v3, 10 m) | 68.27 | 70 | 42.6% | 42,715 | 427.2 |
| 2018 | Teacher (v3, 10 m) | 65.54 | 63 | 36.1% | 58,935 | 589.4 |
| 2019 | Teacher (v3, 10 m) | 67.37 | 69 | 42.1% | 42,130 | 421.3 |
| 2020 | Teacher (v3, 10 m) | 68.83 | 70 | 42.5% | 42,712 | 427.1 |
| 2021 | Teacher (v3, 10 m) | 68.71 | 69 | 42.2% | 52,380 | 523.8 |
| 2022 | Teacher (v3, 10 m) | 66.13 | 65 | 38.9% | 53,283 | 532.8 |
| 2023 | Teacher (v3, 10 m) | 71.19 | 77 | 48.1% | 49,872 | 498.7 |
| 2024 | Teacher (v3, 10 m) | 70.71 | 76 | 47.4% | 52,762 | 527.6 |
| 2025 | Teacher (v3, 10 m) | 72.79 | 81 | 51.4% | 52,138 | 521.4 |

### Table E5. v3 teacher training and test samples

Pixels sampled from hand-drawn polygons, split by polygon so no polygon is used for both training and testing. Each cell shows training / test pixels, with training / test polygons in brackets. In total, 8,903 training pixels from 532 polygons and 2,017 test pixels from 121 polygons.

| Class | 2019 | 2023 | 2025 | All years |
| --- | --- | --- | --- | --- |
| 1 Forest | 1,000 / 134 (23 / 5) | 1,000 / 134 (8 / 4) | 1,000 / 134 (9 / 1) | 3,000 / 402 (40 / 10) |
| 3 Quarry | 495 / 145 (21 / 6) | 483 / 135 (10 / 1) | 500 / 128 (24 / 6) | 1,478 / 408 (55 / 13) |
| 4 Agriculture | 500 / 134 (30 / 16) | 516 / 134 (18 / 7) | 500 / 134 (63 / 10) | 1,516 / 402 (111 / 33) |
| 5 Urban | 483 / 139 (25 / 8) | 494 / 134 (20 / 6) | 432 / 130 (156 / 32) | 1,409 / 403 (201 / 46) |
| 6 Other | 500 / 134 (22 / 3) | 500 / 134 (18 / 7) | 500 / 134 (85 / 9) | 1,500 / 402 (125 / 19) |
| **All classes** | **2,978 / 686 (121 / 38)** | **2,993 / 671 (74 / 25)** | **2,932 / 660 (337 / 58)** | **8,903 / 2,017 (532 / 121)** |

Karst (class 2) is not a Stage 1 class; it is split from forest in Stage 2 (Table E2).
