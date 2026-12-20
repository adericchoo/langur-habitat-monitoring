// ============================================================
// LANGUR HABITAT CLASSIFICATION, 2017-2025 (FINAL VERSION)
//
// Classes: 1 Forest, 2 Karst forest, 3 Quarry, 4 Agriculture,
//          5 Urban (buildings), 6 Other (water etc.)
// Roads are NOT classified. They come from OpenStreetMap snapshots and are
// added to each year's GeoTIFF as a separate band.
//
// DESIGN
//  - One model is trained on TRAIN_YEAR (2025) labels, then applied to every year.
//  - The model uses only the 64 satellite embedding bands + elevation + slope,
//    so every year has identical, complete inputs. Sentinel-2 indices are NOT used
//    for classification; they are computed per year and exported as extra bands.
//  - Conservative decision rule: Quarry, Urban and Agriculture are only assigned
//    when the model's probability for that class reaches a threshold. Otherwise the
//    pixel becomes Forest (or Other if that is more likely). This protects forest
//    recall and the precision of the three deforestation-driver classes.
//
// WORKFLOW (set MODE at the top, run, then switch)
//  1. MODE = 'EVALUATE'    -> prints accuracy and a threshold table. Choose THRESHOLDS.
//  2. MODE = 'CLASSIFY'    -> creates one asset-export task per year. Run them all.
//  3. MODE = 'POSTPROCESS' -> creates one GeoTIFF-export task per year. Run them all.
//
// EACH YEARLY GEOTIFF (Float32, nodata = -9999) HAS THESE BANDS, IN ORDER:
//   class            1 Forest, 2 Karst forest, 3 Quarry, 4 Agriculture, 5 Urban, 6 Other
//   conf             model probability (0-100) of the assigned class
//   NDVI, NDMI, MSAVI, BSI, CarbonateIndex, SWIR_CarbVeg, PC4_Proxy,
//   Elevation, Slope  (Sentinel-2 indices are -9999 where no clear data exists)
//   road             1 = OSM road (buffered), 0 = no road, -9999 if no OSM data for that year
// ============================================================

// ------------------------------------------------------------
// 0. SETTINGS
// ------------------------------------------------------------
var MODE = 'EVALUATE';   // 'EVALUATE' -> 'CLASSIFY' -> 'POSTPROCESS'

var YEARS = [2025];
var TRAIN_YEAR = 2025;   // year the training polygons were labelled on
var YEAR_TO_VIEW = 2025; // year shown on the map

// Training samples (fixed pixels per class, sampled inside polygons)
var SAMPLES_TRAIN_FOREST = 3000;        // more forest, to favour forest recall
var SAMPLES_TRAIN_OTHER_CLASSES = 1500;
var SAMPLES_TEST_PER_CLASS = 400;
var TRAIN_POLYGON_RATIO = 0.8;          // share of POLYGONS used for training
var NUMBER_OF_TREES = 200;
var RF_SEED = 7;

// Decision rule: minimum probability for a driver class to be assigned.
// Higher = stricter (fewer, more certain pixels of that class).
// FINAL CHOICE: all zero = no thresholds, so each pixel gets the model's plain top class.
// (Tested in EVALUATE: forest recall was already ~99.8% without any threshold.)
var THRESHOLDS = {quarry: 0, urban: 0, agriculture: 0};

// Sentinel-2 (used only for the exported indices and the map basemap)
var USE_CLOUD_SCORE_PLUS = true;
var CS_THRESHOLD = 0.6;

// Post-processing
var SMOOTHING_RADIUS = 2;        // 1 = 3x3, 2 = 5x5, 3 = 7x7 majority filter
var MIN_KARST_PATCH_PIXELS = 50; // karst patches smaller than this become forest (<= 256)

// Training assets (input). Class numbers are assigned in this script.
var BASE = 'projects/YOUR-PROJECT-HERE/assets/';
var ASSET_FOREST = BASE + 'training_forests_v2';          // -> class 1
var ASSET_QUARRY = BASE + 'training_quarries_v4';         // -> class 3
var ASSET_AGRICULTURE = BASE + 'training_agriculture_v2'; // -> class 4
var ASSET_URBAN = BASE + 'training_urban_v2';             // -> class 5
var ASSET_OTHER = BASE + 'training_other_v2';             // -> class 6

// Where NEW assets are written. If someone else runs this script, change this one
// line to a folder in THEIR project, e.g. 'projects/their-project-id/assets/'
var OUTPUT_BASE = BASE;

// Karst forest polygons (class 2). null = Stage 2 uses the suspected-range proxy.
var KARST_ASSET = null;

// OSM road snapshots, one per year (31 Dec). null = no road data for that year.
var OSM_ROADS_ASSETS = {
  2017: BASE + 'osm_roads_2017', 2018: BASE + 'osm_roads_2018',
  2019: BASE + 'osm_roads_2019', 2020: BASE + 'osm_roads_2020',
  2021: BASE + 'osm_roads_2021', 2022: BASE + 'osm_roads_2022',
  2023: BASE + 'osm_roads_2023', 2024: BASE + 'osm_roads_2024',
  2025: BASE + 'osm_roads_2025'
};
var ROAD_BUFFER_M = 5;   // default metres each side, for road types not listed below
var ROAD_BUFFER_BY_TYPE = {
  motorway: 12, trunk: 10, primary: 8, secondary: 6,
  tertiary: 5, unclassified: 5, residential: 5
};

// Hansen forest loss (map overlay only)
var HANSEN_ASSET = 'UMD/hansen/global_forest_change_2024_v1_12';
var HANSEN_LOSS_FROM = 2017;
var HANSEN_LOSS_TO = 2025;
var HANSEN_TREECOVER_MIN = 30;

// ------------------------------------------------------------
// 1. CONSTANTS
// ------------------------------------------------------------
// Stage 1 classes in ascending order. The probability array follows this order.
var LABELS = [1, 3, 4, 5, 6];
var NAMES = ['Forest', 'Quarry', 'Agriculture', 'Urban', 'Other'];
var PROB_BANDS = ['pF', 'pQ', 'pA', 'pU', 'pO'];

var VIS = {
  min: 1, max: 6,
  palette: ['90EE90', '006400', 'ff0000', 'ffff00', 'ff8c00', '808080']
};

var S2_BANDS = ['B2', 'B3', 'B4', 'B8', 'B8A', 'B11', 'B12'];
var EMPTY_S2 = ee.Image.constant([0, 0, 0, 0, 0, 0, 0]).rename(S2_BANDS).selfMask();

// ------------------------------------------------------------
// 2. STUDY AREA
// ------------------------------------------------------------
var officialCurrentRange = ee.FeatureCollection(
  'projects/YOUR-PROJECT-HERE/assets/svw_current_langur_range_2020'
);
var privateCurrentAreas = ee.FeatureCollection(
  'projects/YOUR-PROJECT-HERE/assets/svw_current_langur_areas'
).filterBounds(officialCurrentRange.geometry());
var studyArea = officialCurrentRange.geometry();

Map.setOptions('SATELLITE');
Map.centerObject(officialCurrentRange, 9);

// ------------------------------------------------------------
// 3. FEATURE FUNCTIONS (definitions only, nothing runs yet)
// ------------------------------------------------------------

// Model inputs: 64 embedding bands + elevation + slope
function getModelStack(year) {
  var start = ee.Date.fromYMD(year, 1, 1);
  var emb = ee.ImageCollection('GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL')
    .filterDate(start, start.advance(1, 'year'))
    .filterBounds(studyArea)
    .mosaic();

  var embBandNames = [];
  for (var i = 0; i < 64; i++) {
    embBandNames.push('A' + (i < 10 ? '0' + i : i));
  }
  var dem = ee.Image('USGS/SRTMGL1_003').clip(studyArea);
  return emb.select(embBandNames)
    .addBands(dem.rename('Elevation').toFloat())
    .addBands(ee.Terrain.slope(dem).rename('Slope').toFloat());
}

// Sentinel-2 annual median, scaled to 0-1. Empty years return a fully masked image.
function getS2Composite(startDate, endDate) {
  var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
    .filterBounds(studyArea)
    .filterDate(startDate, endDate);

  var scaled;
  if (USE_CLOUD_SCORE_PLUS) {
    var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
    // Inner join: scenes without a Cloud Score+ match are dropped
    var joined = ee.Join.saveFirst('cs').apply({
      primary: s2,
      secondary: csPlus,
      condition: ee.Filter.equals({leftField: 'system:index', rightField: 'system:index'})
    });
    scaled = ee.ImageCollection(joined).map(function(img) {
      var cs = ee.Image(img.get('cs')).select('cs_cdf');
      return ee.Image(img).select(S2_BANDS)
        .updateMask(cs.gte(CS_THRESHOLD))
        .divide(10000);
    });
  } else {
    scaled = s2.filter(ee.Filter.lte('CLOUDY_PIXEL_PERCENTAGE', 80))
      .map(function(img) { return img.select(S2_BANDS).divide(10000); });
  }
  var composite = ee.Image(ee.Algorithms.If(scaled.size().gt(0), scaled.median(), EMPTY_S2));
  return composite.clip(studyArea);
}

// Indices and terrain, exported as extra bands (not used by the classifier)
function getIndexStack(year) {
  var s2 = getS2Composite(ee.Date.fromYMD(year, 1, 1), ee.Date.fromYMD(year + 1, 1, 1))
    .resample('bilinear');

  var ndvi = s2.normalizedDifference(['B8', 'B4']).rename('NDVI').toFloat();
  var ndmi = s2.normalizedDifference(['B8', 'B11']).rename('NDMI').toFloat();
  var msavi = s2.expression(
    '(2 * NIR + 1 - sqrt((2 * NIR + 1) * (2 * NIR + 1) - 8 * (NIR - RED))) / 2',
    {NIR: s2.select('B8'), RED: s2.select('B4')}
  ).rename('MSAVI').toFloat();
  var bsi = s2.expression(
    '((SWIR1 + RED) - (NIR + BLUE)) / ((SWIR1 + RED) + (NIR + BLUE))',
    {SWIR1: s2.select('B11'), RED: s2.select('B4'),
     NIR: s2.select('B8'), BLUE: s2.select('B2')}
  ).rename('BSI').toFloat();
  var carbonateIndex = s2.select('B11').divide(s2.select('B12'))
    .rename('CarbonateIndex').toFloat();
  var swirContrast = s2.select('B12').divide(s2.select('B8A'))
    .rename('SWIR_CarbVeg').toFloat();
  var pc4Proxy = s2.select('B12').subtract(s2.select('B11'))
    .rename('PC4_Proxy').toFloat();

  var dem = ee.Image('USGS/SRTMGL1_003').clip(studyArea);
  var elevation = dem.rename('Elevation').toFloat();
  var slope = ee.Terrain.slope(dem).rename('Slope').toFloat();

  return ee.Image.cat([ndvi, ndmi, msavi, bsi, carbonateIndex, swirContrast,
                       pc4Proxy, elevation, slope]);
}

// OSM road mask for a year: 1 on roads, masked elsewhere. null if no data for that year.
function buildRoadMask(year) {
  var path = OSM_ROADS_ASSETS[year];
  if (!path) { return null; }
  var roads = ee.FeatureCollection(path);
  var lookup = ee.Dictionary(ROAD_BUFFER_BY_TYPE);
  var buffered = roads.map(function(f) {
    var half = ee.Number(lookup.get(ee.String(f.get('highway')), ROAD_BUFFER_M));
    return f.buffer(half);
  });
  return ee.Image().byte().paint(buffered, 1);
}

function roadBand(year) {
  var m = buildRoadMask(year);
  if (m === null) { return ee.Image.constant(-9999).rename('road'); }
  return m.unmask(0).rename('road');
}

// ------------------------------------------------------------
// 4. TRAINING AND RULE HELPERS
// ------------------------------------------------------------
function loadAssets(paths) {
  var fc = ee.FeatureCollection(paths[0]);
  for (var i = 1; i < paths.length; i++) {
    fc = fc.merge(ee.FeatureCollection(paths[i]));
  }
  return fc;
}

// Split POLYGONS into train / test so no polygon appears in both
function splitPolygons(fc, seed) {
  var withRand = fc.randomColumn('rand', seed);
  return {
    train: withRand.filter(ee.Filter.lt('rand', TRAIN_POLYGON_RATIO)),
    test: withRand.filter(ee.Filter.gte('rand', TRAIN_POLYGON_RATIO))
  };
}

function samplePixels(stack, fc, numPixels, seed, prop, value) {
  return stack.sample({
    region: fc.geometry(),
    scale: 10,
    numPixels: numPixels,
    seed: seed,
    geometries: false,
    tileScale: 8,
    dropNulls: true
  }).map(function(f) { return f.set(prop, value); });
}

function newForest(mode) {
  var rf = ee.Classifier.smileRandomForest({numberOfTrees: NUMBER_OF_TREES, seed: RF_SEED});
  return mode ? rf.setOutputMode(mode) : rf;
}

// Apply the conservative rule to an image of class probabilities.
// Returns {label, argmax, conf}: label = final class, argmax = plain top class.
function applyRule(stack, classifier, thr) {
  var pb = stack.classify(classifier).arrayFlatten([PROB_BANDS]);
  var top = pb.reduce(ee.Reducer.max());
  var idx = pb.toArray().arrayArgmax().arrayGet([0]);    // 0..4
  var argmaxLabel = idx.remap([0, 1, 2, 3, 4], LABELS);

  var demote = idx.eq(1).and(top.lt(thr.quarry))
    .or(idx.eq(2).and(top.lt(thr.agriculture)))
    .or(idx.eq(3).and(top.lt(thr.urban)));

  // A demoted pixel becomes Forest, or Other if Other is more likely than Forest
  var fallback = ee.Image(1).where(pb.select('pO').gt(pb.select('pF')), 6);
  var label = argmaxLabel.where(demote, fallback);

  var conf = pb.select('pF')
    .where(label.eq(3), pb.select('pQ'))
    .where(label.eq(4), pb.select('pA'))
    .where(label.eq(5), pb.select('pU'))
    .where(label.eq(6), pb.select('pO'))
    .multiply(100).round();

  return {label: label, argmax: argmaxLabel, conf: conf};
}

// Majority filter, then small karst patches -> regular forest
function cleanClass(cls) {
  var smoothed = cls.focal_mode({
    radius: SMOOTHING_RADIUS,
    kernelType: 'square',
    iterations: 1
  });
  var karstOnly = smoothed.eq(2).selfMask();
  var karstSize = karstOnly.connectedPixelCount({
    maxSize: MIN_KARST_PATCH_PIXELS,
    eightConnected: true
  });
  var smallKarst = karstSize.lt(MIN_KARST_PATCH_PIXELS).unmask(0);
  return smoothed.where(smallKarst, 1).rename('class');
}

function legendRow(color, text) {
  return ui.Panel([
    ui.Label({style: {backgroundColor: '#' + color, padding: '8px', margin: '0 8px 4px 0'}}),
    ui.Label({value: text, style: {margin: '0 0 4px 0'}})
  ], ui.Panel.Layout.Flow('horizontal'));
}

// ============================================================
// TRAINING (EVALUATE and CLASSIFY modes)
// ============================================================
if (MODE === 'EVALUATE' || MODE === 'CLASSIFY') {

  print('MODE: ' + MODE + ' | training year ' + TRAIN_YEAR);

  var modelStackTrain = getModelStack(TRAIN_YEAR);
  var allBandNames = modelStackTrain.bandNames();
  print('Model features:', allBandNames.size());

  // ---- Stage 1 samples (6 classes minus karst, which is merged into forest) ----
  var forestPaths = [ASSET_FOREST];
  if (KARST_ASSET) { forestPaths.push(KARST_ASSET); }

  var STAGE1_CLASSES = [
    {name: 'Forest', id: 1, nTrain: SAMPLES_TRAIN_FOREST, fc: loadAssets(forestPaths)},
    {name: 'Quarry', id: 3, nTrain: SAMPLES_TRAIN_OTHER_CLASSES, fc: loadAssets([ASSET_QUARRY])},
    {name: 'Agriculture', id: 4, nTrain: SAMPLES_TRAIN_OTHER_CLASSES, fc: loadAssets([ASSET_AGRICULTURE])},
    {name: 'Urban', id: 5, nTrain: SAMPLES_TRAIN_OTHER_CLASSES, fc: loadAssets([ASSET_URBAN])},
    {name: 'Other', id: 6, nTrain: SAMPLES_TRAIN_OTHER_CLASSES, fc: loadAssets([ASSET_OTHER])}
  ];

  var trainS1 = ee.FeatureCollection([]);
  var testS1 = ee.FeatureCollection([]);

  STAGE1_CLASSES.forEach(function(c, idx) {
    var sp = splitPolygons(c.fc, 10 + idx);
    var tr = samplePixels(modelStackTrain, sp.train, c.nTrain, 100 + idx, 'class', c.id);
    var te = samplePixels(modelStackTrain, sp.test, SAMPLES_TEST_PER_CLASS, 200 + idx, 'class', c.id);
    if (MODE === 'EVALUATE') {
      print(c.name + ' polygons (train, test):', sp.train.size(), sp.test.size());
      print(c.name + ' pixels (train, test):', tr.size(), te.size());
    }
    trainS1 = trainS1.merge(tr);
    testS1 = testS1.merge(te);
  });

  // Model trained on train polygons only (for honest evaluation)
  var rfTrain = newForest('MULTIPROBABILITY')
    .train({features: trainS1, classProperty: 'class', inputProperties: allBandNames});
  // Model trained on all polygons (used for the maps)
  var rfFinal = newForest('MULTIPROBABILITY')
    .train({features: trainS1.merge(testS1), classProperty: 'class', inputProperties: allBandNames});

  // ---- Stage 2: karst (1) vs regular forest (0), trained on TRAIN_YEAR forest ----
  var s1Train = applyRule(modelStackTrain, rfFinal, THRESHOLDS);
  var forestMaskTrain = s1Train.label.eq(1);
  var trainS2, testS2;

  if (KARST_ASSET) {
    var karstSplit = splitPolygons(ee.FeatureCollection(KARST_ASSET), 300);
    var regSplit = splitPolygons(ee.FeatureCollection(ASSET_FOREST), 301);
    trainS2 = samplePixels(modelStackTrain, karstSplit.train, SAMPLES_TRAIN_OTHER_CLASSES, 310, 'karst', 1)
      .merge(samplePixels(modelStackTrain, regSplit.train, SAMPLES_TRAIN_OTHER_CLASSES, 311, 'karst', 0));
    testS2 = samplePixels(modelStackTrain, karstSplit.test, SAMPLES_TEST_PER_CLASS, 312, 'karst', 1)
      .merge(samplePixels(modelStackTrain, regSplit.test, SAMPLES_TEST_PER_CLASS, 313, 'karst', 0));
  } else {
    // Proxy: forest inside the suspected range = karst, forest outside = regular
    var karstRegionMask = ee.Image(0).paint(privateCurrentAreas, 1).eq(1);
    var nProxy = SAMPLES_TRAIN_OTHER_CLASSES + SAMPLES_TEST_PER_CLASS;

    var karstPx = modelStackTrain
      .updateMask(forestMaskTrain)
      .updateMask(karstRegionMask)
      .sample({
        region: privateCurrentAreas.geometry(), scale: 10, numPixels: nProxy,
        seed: 100, geometries: false, tileScale: 8, dropNulls: true
      })
      .map(function(f) { return f.set('karst', 1); });

    var regularPx = modelStackTrain
      .updateMask(forestMaskTrain)
      .updateMask(karstRegionMask.not())
      .sample({
        region: studyArea, scale: 10, numPixels: nProxy,
        seed: 101, geometries: false, tileScale: 8, dropNulls: true
      })
      .map(function(f) { return f.set('karst', 0); });

    var proxyAll = karstPx.merge(regularPx).randomColumn('split2', 42);
    trainS2 = proxyAll.filter(ee.Filter.lt('split2', TRAIN_POLYGON_RATIO));
    testS2 = proxyAll.filter(ee.Filter.gte('split2', TRAIN_POLYGON_RATIO));
  }

  var stage2Train = newForest(null)
    .train({features: trainS2, classProperty: 'karst', inputProperties: allBandNames});
  var stage2Final = newForest(null)
    .train({features: trainS2.merge(testS2), classProperty: 'karst', inputProperties: allBandNames});

  // ---- Raw 6-class map for any year (bands: class, conf) ----
  var classifyYear = function(year) {
    var stack = getModelStack(year);
    var s1 = applyRule(stack, rfFinal, THRESHOLDS);
    var karst = stack.updateMask(s1.label.eq(1)).classify(stage2Final).eq(1).unmask(0);
    var cls = s1.label.where(karst, 2);
    return ee.Image.cat([cls.rename('class'), s1.conf.rename('conf')])
      .toByte()
      .clip(studyArea);
  };
}

// ============================================================
// MODE 1: EVALUATE
// ============================================================
if (MODE === 'EVALUATE') {

  // Score the held-out test pixels with the rule for a set of thresholds
  var testProbs = testS1.classify(rfTrain);

  var scoreTest = function(thr) {
    var scored = testProbs.map(function(f) {
      var p = ee.Array(f.get('classification'));
      var idx = ee.Number(p.argmax().get(0));
      var label = ee.Number(ee.List(LABELS).get(idx));
      var pTop = ee.Number(p.get(ee.List([idx])));
      var thrTop = ee.Number(ee.List([0, thr.quarry, thr.agriculture, thr.urban, 0]).get(idx));
      var fallback = ee.Number(ee.Algorithms.If(
        ee.Number(p.get([4])).gt(ee.Number(p.get([0]))), 6, 1));
      var pred = ee.Number(ee.Algorithms.If(pTop.lt(thrTop), fallback, label));
      return f.set('pred', pred);
    });
    return scored.errorMatrix('class', 'pred', LABELS);
  };

  var GRID = [0, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  var rows = GRID.map(function(t) {
    return {
      name: (t === 0 ? 'No threshold (plain top class)' : 'All driver classes >= ' + t),
      thr: {quarry: t, agriculture: t, urban: t}
    };
  });
  rows.push({
    name: 'YOUR SETTINGS (quarry ' + THRESHOLDS.quarry + ', urban ' + THRESHOLDS.urban +
          ', agriculture ' + THRESHOLDS.agriculture + ')',
    thr: THRESHOLDS
  });

  // Rough share of each class in the study area, from the model's own predictions
  var shareHist = modelStackTrain
    .sample({
      region: studyArea, scale: 100, numPixels: 5000, seed: 5,
      geometries: false, tileScale: 8, dropNulls: true
    })
    .classify(rfFinal)
    .map(function(f) {
      var p = ee.Array(f.get('classification'));
      var idx = ee.Number(p.argmax().get(0));
      return f.set('label', ee.List(LABELS).get(idx));
    })
    .aggregate_histogram('label');

  var evalPayload = ee.Dictionary({
    cms: ee.List(rows.map(function(r) { return scoreTest(r.thr).array(); })),
    hist: shareHist
  });

  var fmt = function(v) { return (v * 100).toFixed(1) + '%'; };
  var perClass = function(arr) {
    return NAMES.map(function(n, i) { return n + ' ' + fmt(arr[i]); }).join(', ');
  };

  // Recall, balanced-test precision, and precision adjusted to estimated class shares
  var metrics = function(A, shares) {
    var n = A.length;
    var R = A.map(function(row) {
      var tot = row.reduce(function(a, b) { return a + b; }, 0);
      return row.map(function(v) { return tot > 0 ? v / tot : 0; });
    });
    var recall = [], precBal = [], precAdj = [];
    var correct = 0, total = 0;
    for (var j = 0; j < n; j++) {
      var colBal = 0, colAdj = 0;
      for (var i = 0; i < n; i++) {
        colBal += A[i][j];
        colAdj += shares[i] * R[i][j];
        total += A[i][j];
      }
      correct += A[j][j];
      recall.push(R[j][j]);
      precBal.push(colBal > 0 ? A[j][j] / colBal : 0);
      precAdj.push(colAdj > 0 ? shares[j] * R[j][j] / colAdj : 0);
    }
    return {recall: recall, precBal: precBal, precAdj: precAdj,
            accuracy: total > 0 ? correct / total : 0};
  };

  evalPayload.evaluate(function(res, err) {
    if (err) { print('Evaluation failed:', err); return; }
    var hist = res.hist || {};
    var total = 0;
    LABELS.forEach(function(l) { total += (hist[String(l)] || 0); });
    var shares = LABELS.map(function(l) { return total > 0 ? (hist[String(l)] || 0) / total : 0; });

    print('=== STAGE 1 THRESHOLD TABLE (held-out polygons) ===');
    print('Estimated share of the study area (rough, from the model itself): ' + perClass(shares));
    print('"Precision (landscape)" re-weights the test results by those shares. It is the ' +
          'figure closest to what you will see on the full map. "Precision (test)" uses the ' +
          'balanced test set and is optimistic for rare classes.');

    rows.forEach(function(r, k) {
      var m = metrics(res.cms[k], shares);
      print(r.name + '\n' +
        '  Overall test accuracy: ' + fmt(m.accuracy) + '\n' +
        '  Recall: ' + perClass(m.recall) + '\n' +
        '  Precision (test): ' + perClass(m.precBal) + '\n' +
        '  Precision (landscape): ' + perClass(m.precAdj));
    });
    print('Pick thresholds so Forest recall stays high and the driver-class landscape ' +
          'precision is acceptable, then set THRESHOLDS at the top.');
  });

  // Stage 2 accuracy
  var cm2 = testS2.classify(stage2Train).errorMatrix('karst', 'classification');
  print('=== STAGE 2 (karst vs regular forest) ===');
  print('Accuracy:', cm2.accuracy());
  print('Confusion Matrix (rows = true, 0 = regular, 1 = karst):', cm2);

  // Map layers for YEAR_TO_VIEW (heavy, off by default)
  var viewStack = getModelStack(YEAR_TO_VIEW);
  var viewRule = applyRule(viewStack, rfFinal, THRESHOLDS);
  Map.addLayer(classifyYear(YEAR_TO_VIEW).select('class'), VIS,
    'Raw classification ' + YEAR_TO_VIEW + ' (with threshold rule)', false);
  Map.addLayer(viewRule.argmax.clip(studyArea),
    {min: 1, max: 6, palette: ['90EE90', '006400', 'ff0000', 'ffff00', 'ff8c00', '808080']},
    'Plain top class (no threshold), before karst split', false);
  Map.addLayer(viewRule.label.neq(viewRule.argmax).selfMask().clip(studyArea),
    {palette: ['00ffff']},
    'Pixels changed by the thresholds (cyan)', false);

  print('=== EVALUATE COMPLETE ===');
  print('Next: choose THRESHOLDS, set MODE = "CLASSIFY", run, then run every task in the Tasks tab.');
}

// ============================================================
// MODE 2: CLASSIFY (one raw asset per year)
// ============================================================
if (MODE === 'CLASSIFY') {

  YEARS.forEach(function(year) {
    Export.image.toAsset({
      image: classifyYear(year),
      description: 'langur_v2_raw_' + year + '_asset',
      assetId: OUTPUT_BASE + 'langur_v2_raw_' + year,
      region: studyArea,
      scale: 10,
      crs: 'EPSG:32648',
      maxPixels: 1e13,
      pyramidingPolicy: {'.default': 'mode'}
    });
  });

  print('=== CLASSIFY COMPLETE ===');
  print('Created ' + YEARS.length + ' asset-export tasks (langur_v2_raw_YEAR_asset).');
  print('Run them all from the Tasks tab. When they have all finished, set MODE = "POSTPROCESS".');
}

// ============================================================
// MODE 3: POSTPROCESS (one all-band GeoTIFF per year)
// ============================================================
if (MODE === 'POSTPROCESS') {

  YEARS.forEach(function(year) {
    var raw = ee.Image(OUTPUT_BASE + 'langur_v2_raw_' + year);
    var allBands = ee.Image.cat([
      cleanClass(raw.select('class')).toFloat(),
      raw.select('conf').toFloat(),
      getIndexStack(year).toFloat(),
      roadBand(year).toFloat()
    ]).clip(studyArea).unmask(-9999);

    Export.image.toDrive({
      image: allBands,
      description: 'langur_v2_' + year + '_allbands',
      folder: 'Earth Engine Exports',
      fileNamePrefix: 'langur_v2_' + year + '_allbands',
      region: studyArea,
      scale: 10,
      crs: 'EPSG:32648',
      maxPixels: 1e13,
      fileFormat: 'GeoTIFF',
      formatOptions: {cloudOptimized: true}
    });
  });

  // Map layers for YEAR_TO_VIEW
  var viewRaw = ee.Image(OUTPUT_BASE + 'langur_v2_raw_' + YEAR_TO_VIEW);
  Map.addLayer(viewRaw.select('class'), VIS, 'Raw classification ' + YEAR_TO_VIEW, false);
  Map.addLayer(cleanClass(viewRaw.select('class')), VIS,
    'Final clean map ' + YEAR_TO_VIEW, true);

  print('=== POSTPROCESS COMPLETE ===');
  print('Created ' + YEARS.length + ' GeoTIFF-export tasks (langur_v2_YEAR_allbands).');
  print('Run them all from the Tasks tab. Nodata in every band is -9999.');
}

// ============================================================
// MODE 4: LIGHTWEIGHT (Export ONLY the cleaned class map)
// ============================================================
if (MODE === 'LIGHTWEIGHT') {

  YEARS.forEach(function(year) {
    var raw = ee.Image(OUTPUT_BASE + 'langur_v2_raw_' + year);
    
    // Only export the cleaned class and the confidence band
    var lightExport = ee.Image.cat([
      cleanClass(raw.select('class')).toByte(),
      raw.select('conf').toByte()
    ]).rename(['class', 'conf']).clip(studyArea);

    Export.image.toDrive({
      image: lightExport,
      description: 'langur_v2_' + year + '_light',
      folder: 'Earth Engine Exports',
      fileNamePrefix: 'langur_v2_' + year + '_light',
      region: studyArea,
      scale: 10,
      crs: 'EPSG:32648',
      maxPixels: 1e13,
      fileFormat: 'GeoTIFF',
      formatOptions: {cloudOptimized: true}
    });
  });

  print('=== LIGHTWEIGHT EXPORT COMPLETE ===');
  print('Run the tasks. These will be very fast and use minimal compute.');
}

// ============================================================
// MODE 5: VERIFY (Checks permissions for all GeoTIFF inputs)
// ============================================================
if (MODE === 'VERIFY') {
  print('--- STARTING ASSET PERMISSION CHECK ---');
  
  // 1. Check Study Area
  try {
    var saSize = officialCurrentRange.size().getInfo();
    print('tudy Area loaded. Features:');
  } catch (e) {
    print('❌ FAILED to load Study Area. Check permissions for: projects/YOUR-PROJECT-HERE/assets/svw_current_langur_range_2020');
  }

  // 2. Check Raw Assets and Roads for each year in your YEARS array
  YEARS.forEach(function(year) {
    var rawPath = OUTPUT_BASE + 'langur_v2_raw_' + year;
    var roadPath = OSM_ROADS_ASSETS[year];

    // Check Raw Classification Asset
    try {
      var rawBands = ee.Image(rawPath).bandNames().getInfo().length;
      print('\u2705 Raw Asset for ' + year + ' loaded. Bands:');
    } catch (e) {
      print('\u274C FAILED to load Raw Asset for ' + year + '. Check permissions for:');
    }

    // Check OSM Roads Asset
    if (roadPath) {
      try {
        var roadSize = ee.FeatureCollection(roadPath).size().getInfo();
        print('\u2705 Roads for ' + year + ' loaded. Features:');
      } catch (e) {
        print('\u274C FAILED to load Roads for ' + year + '. Check permissions for:');
      }
    } else {
      print('⚠️ No road asset defined for ' + year + '. (Skipped)');
    }
  });

  print('--- ASSET PERMISSION CHECK COMPLETE ---');
}

// ============================================================
// PIXEL CONFIDENCE LAYERS + STATS
// Paste into the SHARED section, just before `var legend = ui.Panel({...`.
// Works in EVALUATE, POSTPROCESS and LIGHTWEIGHT modes.
// ============================================================
var LOW_CONF_THRESHOLD = 60;   // % ; pixels below this are flagged on the map

var confStack = null;   // bands: class, conf
if (MODE === 'EVALUATE') {
  confStack = classifyYear(YEAR_TO_VIEW);
} else if (MODE === 'POSTPROCESS' || MODE === 'LIGHTWEIGHT') {
  confStack = ee.Image(OUTPUT_BASE + 'langur_v2_raw_' + YEAR_TO_VIEW);
}

if (confStack !== null) {
  var confView = confStack.select('conf');

  // Continuous confidence (red = low, green = high)
  Map.addLayer(
    confView,
    {min: 30, max: 100, palette: ['ff0000', 'ffa500', 'ffff00', '90ee90', '006400']},
    'Pixel confidence ' + YEAR_TO_VIEW + ' (%)',
    false
  );

  // Only the low-confidence pixels
  Map.addLayer(
    confView.lt(LOW_CONF_THRESHOLD).selfMask(),
    {palette: ['ff1493']},
    'Low confidence (< ' + LOW_CONF_THRESHOLD + '%)',
    false
  );

  // Overall stats: mean, 10th / 50th / 90th percentile
  var confSummary = confView.reduceRegion({
    reducer: ee.Reducer.mean().combine({
      reducer2: ee.Reducer.percentile([10, 50, 90]),
      sharedInputs: true
    }),
    geometry: studyArea,
    scale: 100,
    maxPixels: 1e9,
    bestEffort: true,
    tileScale: 8
  });
  print('Confidence summary ' + YEAR_TO_VIEW + ' (mean, p10, p50, p90):', confSummary);

  // Share of the study area below the low-confidence threshold
  var lowShare = confView.lt(LOW_CONF_THRESHOLD).reduceRegion({
    reducer: ee.Reducer.mean(),
    geometry: studyArea,
    scale: 100,
    maxPixels: 1e9,
    bestEffort: true,
    tileScale: 8
  });
  print('Share of pixels below ' + LOW_CONF_THRESHOLD + '% (0-1):', lowShare);

  // Mean confidence per class (1 Forest ... 6 Other)
  var confByClass = confStack.select(['conf', 'class']).reduceRegion({
    reducer: ee.Reducer.mean().group({groupField: 1, groupName: 'class'}),
    geometry: studyArea,
    scale: 100,
    maxPixels: 1e9,
    bestEffort: true,
    tileScale: 8
  });
  print('Mean confidence by class:', confByClass);
}

// ============================================================
// SHARED: BASEMAP, OVERLAYS, LEGEND
// ============================================================
var viewS2 = getS2Composite(YEAR_TO_VIEW + '-01-01', (YEAR_TO_VIEW + 1) + '-01-01');
var trueColourDisplay = viewS2.visualize({
  bands: ['B4', 'B3', 'B2'], min: 0.02, max: 0.30, gamma: 1.15
});
Map.layers().insert(0, ui.Map.Layer(trueColourDisplay, {}, YEAR_TO_VIEW + ' basemap', true));

var viewRoadMask = buildRoadMask(YEAR_TO_VIEW);
if (viewRoadMask !== null) {
  Map.addLayer(viewRoadMask, {palette: ['ffffff']}, 'OSM roads ' + YEAR_TO_VIEW + ' (buffered)', true);
}

var gfc = ee.Image(HANSEN_ASSET);
var hansenLoss = gfc.select('lossyear')
  .gte(HANSEN_LOSS_FROM - 2000)
  .and(gfc.select('lossyear').lte(HANSEN_LOSS_TO - 2000))
  .and(gfc.select('treecover2000').gte(HANSEN_TREECOVER_MIN))
  .selfMask()
  .clip(studyArea);
Map.addLayer(hansenLoss, {palette: ['ff00ff']},
  'Hansen forest loss ' + HANSEN_LOSS_FROM + '-' + HANSEN_LOSS_TO, false);

Map.addLayer(
  privateCurrentAreas.style({color: '00ffff', fillColor: '00ffff00', width: 3}),
  {}, 'Suspected Langur Range (Karst Forest target)', true
);
Map.addLayer(
  officialCurrentRange.style({color: 'ffe600', fillColor: 'ffe60000', width: 2}),
  {}, 'SVW official range', false
);

var legend = ui.Panel({
  style: {position: 'bottom-left', padding: '10px', backgroundColor: 'white'}
});
legend.add(ui.Label({
  value: '6-Class Land Cover',
  style: {fontWeight: 'bold', fontSize: '14px', margin: '0 0 6px 0'}
}));
legend.add(legendRow('90EE90', '1 Forest'));
legend.add(legendRow('006400', '2 Karst forest (langur habitat)'));
legend.add(legendRow('ff0000', '3 Quarry'));
legend.add(legendRow('ffff00', '4 Agriculture'));
legend.add(legendRow('ff8c00', '5 Urban (buildings)'));
legend.add(legendRow('808080', '6 Other (water etc.)'));
legend.add(ui.Label({
  value: 'Overlays (not classes)',
  style: {fontWeight: 'bold', fontSize: '12px', margin: '6px 0 4px 0'}
}));
legend.add(legendRow('ffffff', 'OSM roads (buffered)'));
legend.add(legendRow('ff00ff', 'Hansen forest loss'));
legend.add(ui.Label({
  value: 'Cyan outline = suspected langur range',
  style: {fontSize: '11px', margin: '6px 0 0 0'}
}));
Map.add(legend);