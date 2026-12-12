"""Cloud Run worker for the 2025 RF + karst-proxy classification.

Server-side port of the CLASSIFY path in the private Code Editor script.
Exports the raw 2025 class/confidence image as an Earth Engine asset.
"""
from __future__ import annotations
import os, sys, time
import ee
import google.auth

PROJECT = os.environ.get("GEE_PROJECT_ID", "verdant-bus-455008-b6")
OUTPUT = os.environ.get("GEE_OUTPUT_ASSET", "projects/verdant-bus-455008-b6/assets/langur_v2_raw_2025")
BASE = "projects/double-backup-512408-a4/assets/"
RANGE_ASSET = "projects/data-segment-449901-s7/assets/svw_current_langur_range_2020"
PRIVATE_AREAS_ASSET = "projects/data-segment-449901-s7/assets/svw_current_langur_areas"
TRAIN_YEAR, NUM_TREES, SEED, SCALE = 2025, 200, 7, 10
CRS, MAX_PIXELS = "EPSG:32648", 1e13
SAMPLES = [
    ("Forest", BASE + "training_forests_v2", 1, 3000),
    ("Quarry", BASE + "training_quarries_v4", 3, 1500),
    ("Agriculture", BASE + "training_agriculture_v2", 4, 1500),
    ("Urban", BASE + "training_urban_v2", 5, 1500),
    ("Other", BASE + "training_other_v2", 6, 1500),
]
LABELS, PROB_BANDS = [1, 3, 4, 5, 6], ["pF", "pQ", "pA", "pU", "pO"]
THRESHOLDS = {"quarry": 0.0, "agriculture": 0.0, "urban": 0.0}


def model_stack(year, region):
    start = ee.Date.fromYMD(year, 1, 1)
    embeddings = (ee.ImageCollection("GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL")
        .filterDate(start, start.advance(1, "year")).filterBounds(region).mosaic())
    names = [f"A{i:02d}" for i in range(64)]
    dem = ee.Image("USGS/SRTMGL1_003").clip(region)
    stack = (embeddings.select(names).addBands(dem.rename("Elevation").toFloat())
        .addBands(ee.Terrain.slope(dem).rename("Slope").toFloat()))
    return stack, stack.bandNames()


def get_samples(stack, asset, class_id, train_count, seed):
    # Same polygon-level 80/20 split and sample sizes as the Code Editor script.
    polygons = ee.FeatureCollection(asset).randomColumn("_rand", seed)
    train_polys = polygons.filter(ee.Filter.lt("_rand", 0.8))
    test_polys = polygons.filter(ee.Filter.gte("_rand", 0.8))
    train = stack.sample(region=train_polys.geometry(), scale=SCALE,
        numPixels=train_count, seed=100 + seed - 10,
        geometries=False, tileScale=8, dropNulls=True)
    test = stack.sample(region=test_polys.geometry(), scale=SCALE,
        numPixels=400, seed=200 + seed - 10,
        geometries=False, tileScale=8, dropNulls=True)
    return train.merge(test).map(lambda feature: feature.set("class", class_id))


def export_and_wait(image, region):
    task = ee.batch.Export.image.toAsset(image=image,
        description="langur_v2_raw_2025_asset", assetId=OUTPUT, region=region,
        scale=SCALE, crs=CRS, maxPixels=MAX_PIXELS,
        pyramidingPolicy={".default": "mode"})
    task.start()
    print(f"Started EE export task: {task.id}", flush=True)
    while True:
        status = task.status()
        state = status.get("state", "UNKNOWN")
        print(f"EE export state: {state}", flush=True)
        if state == "COMPLETED":
            print(f"Output asset ready: {OUTPUT}", flush=True)
            return
        if state in {"FAILED", "CANCELLED"}:
            raise RuntimeError(f"EE export {state}: {status.get('error_message', status)}")
        time.sleep(30)


def main():
    try:
        credentials, _ = google.auth.default()
        ee.Initialize(credentials, project=PROJECT)
        official_range = ee.FeatureCollection(RANGE_ASSET)
        region = official_range.geometry()
        private_areas = ee.FeatureCollection(PRIVATE_AREAS_ASSET).filterBounds(region)
        stack, band_names = model_stack(TRAIN_YEAR, region)

        parts = []
        for index, (name, asset, class_id, count) in enumerate(SAMPLES):
            parts.append(get_samples(stack, asset, class_id, count, 10 + index))
            print(f"Sampling {name} (class {class_id})", flush=True)
        training = ee.FeatureCollection(parts[0])
        for part in parts[1:]:
            training = training.merge(part)
        histogram = training.aggregate_histogram("class").getInfo()
        print(f"Stage 1 sample counts by class: {histogram}", flush=True)
        missing = [str(code) for code in LABELS if not histogram or str(code) not in histogram]
        if missing:
            raise RuntimeError("Missing Stage 1 classes: " + ", ".join(missing))

        rf = (ee.Classifier.smileRandomForest(numberOfTrees=NUM_TREES, seed=SEED)
            .setOutputMode("MULTIPROBABILITY")
            .train(features=training, classProperty="class", inputProperties=band_names))
        probabilities = stack.classify(rf).arrayFlatten([PROB_BANDS])
        max_probability = probabilities.reduce(ee.Reducer.max())
        class_index = probabilities.toArray().arrayArgmax().arrayGet([0])
        top_class = class_index.remap([0, 1, 2, 3, 4], LABELS)
        demote = (class_index.eq(1).And(max_probability.lt(THRESHOLDS["quarry"]))
            .Or(class_index.eq(2).And(max_probability.lt(THRESHOLDS["agriculture"])))
            .Or(class_index.eq(3).And(max_probability.lt(THRESHOLDS["urban"]))))
        fallback = ee.Image.constant(1).where(
            probabilities.select("pO").gt(probabilities.select("pF")), 6)
        label = top_class.where(demote, fallback)
        confidence = (probabilities.select("pF")
            .where(label.eq(3), probabilities.select("pQ"))
            .where(label.eq(4), probabilities.select("pA"))
            .where(label.eq(5), probabilities.select("pU"))
            .where(label.eq(6), probabilities.select("pO"))
            .multiply(100).round())

        # Matches the Code Editor script's proxy: predicted forest within the
        # suspected langur areas is proxy karst; predicted forest outside is regular.
        forest_mask = label.eq(1)
        karst_mask = ee.Image.constant(0).byte().paint(private_areas, 1).eq(1)
        proxy_n = 1900
        karst_samples = (stack.updateMask(forest_mask).updateMask(karst_mask)
            .sample(region=private_areas.geometry(), scale=SCALE, numPixels=proxy_n,
                seed=100, geometries=False, tileScale=8, dropNulls=True)
            .map(lambda feature: feature.set("karst", 1)))
        regular_samples = (stack.updateMask(forest_mask).updateMask(karst_mask.Not())
            .sample(region=region, scale=SCALE, numPixels=proxy_n,
                seed=101, geometries=False, tileScale=8, dropNulls=True)
            .map(lambda feature: feature.set("karst", 0)))
        stage2_samples = karst_samples.merge(regular_samples)
        stage2_hist = stage2_samples.aggregate_histogram("karst").getInfo()
        print(f"Stage 2 proxy sample counts: {stage2_hist}", flush=True)
        if not stage2_hist or "0" not in stage2_hist or "1" not in stage2_hist:
            raise RuntimeError("Stage 2 proxy data lacks class 0 or 1; nothing exported.")
        stage2 = ee.Classifier.smileRandomForest(numberOfTrees=NUM_TREES, seed=SEED).train(
            features=stage2_samples, classProperty="karst", inputProperties=band_names)
        karst = stack.updateMask(label.eq(1)).classify(stage2).eq(1).unmask(0)
        final_class = label.where(karst, 2)
        result = ee.Image.cat([final_class.rename("class"), confidence.rename("conf")])\
            .toByte().clip(region)

        # Refuse to overwrite an existing asset: choose a fresh OUTPUT ID instead.
        try:
            ee.data.getAsset(OUTPUT)
            raise RuntimeError(f"Output asset already exists: {OUTPUT}")
        except ee.EEException as exc:
            message = str(exc).lower()
            if "does not exist" not in message and "not found" not in message:
                raise
        export_and_wait(result, region)
        return 0
    except Exception as exc:
        print(f"Classifier worker failed: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

