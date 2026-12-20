// ============================================================
// LANGUR HABITAT CLASSIFICATION, LANDSAT 2000-2016 (HYBRID)
// ============================================================

// 0. SETTINGS
var MODE = 'LIGHTWEIGHT'; // 'EVALUATE' -> 'CLASSIFY' -> 'LIGHTWEIGHT'
var YEARS = [2000, 2005, 2010, 2015];
var TRAIN_YEAR = 2017;

var SAMPLES_TRAIN_FOREST = 3000;
var SAMPLES_TRAIN_OTHER_CLASSES = 1500;
var SAMPLES_TEST_PER_CLASS = 400;
var TRAIN_POLYGON_RATIO = 0.8;
var NUMBER_OF_TREES = 200;
var RF_SEED = 7;

// Thresholds set to 0 to disable demotion logic (plain argmax)
var THRESHOLDS = {quarry: 0, urban: 0, agriculture: 0};

var SMOOTHING_RADIUS = 2;
var MIN_KARST_PATCH_PIXELS = 50;

// ASSETS (UPDATE THESE PATHS)
var BASE = 'projects/YOUR_PROJECT/assets/';
var HYBRID_2017_ASSET = BASE + 'hybrid_2017_training'; // Output from Script 1
var AE_2017_IMAGE = BASE + 'your_ae_2017_classification'; // Used for Stage 2 Karst sampling
var OUTPUT_BASE = BASE;

var OSM_ROADS_ASSETS = {
  2000: BASE + 'osm_roads_2000', 
  2005: BASE + 'osm_roads_2005',
  2010: BASE + 'osm_roads_2010', 
  2015: BASE + 'osm_roads_2015'
};
var ROAD_BUFFER_M = 5;
var ROAD_BUFFER_BY_TYPE = {
  motorway: 12, trunk: 10, primary: 8, secondary: 6,
  tertiary: 5, unclassified: 5, residential: 5
};

var STUDY_AREA = ee.Geometry.Polygon([[[100.0, 10.0], [101.0, 10.0], [101.0, 11.0], [100.0, 11.0]]]); // REPLACE

var LABELS = [1, 3, 4, 5, 6];
var PROB_BANDS = ['pF', 'pQ', 'pA', 'pU', 'pO'];
var VIS = {min: 1, max: 6, palette: ['90EE90', '006400', 'ff0000', 'ffff00', 'ff8c00', '808080']};

// 1. FEATURE FUNCTIONS
function getLandsatComposite(year) {
  var start = ee.Date.fromYMD(year - 1, 1, 1);
  var end = ee.Date.fromYMD(year + 1, 12, 31);

  var maskLandsat = function(img) {
    var qa = img.select('QA_PIXEL');
    var cloudMask = qa.bitwiseAnd(1 << 3).eq(0).and(qa.bitwiseAnd(1 << 4).eq(0)).and(qa.bitwiseAnd(1 << 5).eq(0));
    var optical = img.select('SR_B.').multiply(0.0000275).add(-0.2);
    return img.addBands(optical, null, true).updateMask(cloudMask);
  };

  var standardize = function(img) {
    var id = img.get('SATELLITE');
    return ee.Image(ee.Algorithms.If(
      id.equals('LANDSAT_5').or(id.equals('LANDSAT_7')),
      img.select(['SR_B1', 'SR_B2', 'SR_B3', 'SR_B4', 'SR_B5', 'SR_B7'], ['blue', 'green', 'red', 'nir', 'swir1', 'swir2']),
      img.select(['SR_B2', 'SR_B3', 'SR_B4', 'SR_B5', 'SR_B6', 'SR_B7'], ['blue', 'green', 'red', 'nir', 'swir1', 'swir2'])
    ));
  };

  var l5 = ee.ImageCollection('LANDSAT/LT05/C02/T1_L2').filterDate(start, end).map(maskLandsat).map(standardize);
  var l7 = ee.ImageCollection('LANDSAT/LE07/C02/T1_L2').filterDate(start, end).map(maskLandsat).map(standardize);
  var l8 = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2').filterDate(start, end).map(maskLandsat).map(standardize);

  var composite = l5.merge(l7).merge(l8).median();
  var dem = ee.Image('USGS/SRTMGL1_003').clip(STUDY_AREA);
  
  return ee.Image(ee.Algorithms.If(l5.merge(l7).merge(l8).size().gt(0), composite, ee.Image(0)))
    .clip(STUDY_AREA)
    .addBands(dem.rename('Elevation').toFloat())
    .addBands(ee.Terrain.slope(dem).rename('Slope').toFloat());
}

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

// 2. TRAINING HELPERS
function splitPolygons(fc, seed) {
  var withRand = fc.randomColumn('rand', seed);
  return {
    train: withRand.filter(ee.Filter.lt('rand', TRAIN_POLYGON_RATIO)),
    test: withRand.filter(ee.Filter.gte('rand', TRAIN_POLYGON_RATIO))
  };
}

function newForest(mode) {
  var rf = ee.Classifier.smileRandomForest({numberOfTrees: NUMBER_OF_TREES, seed: RF_SEED});
  return mode ? rf.setOutputMode(mode) : rf;
}

function applyRule(stack, classifier, thr) {
  var pb = stack.classify(classifier).arrayFlatten([PROB_BANDS]);
  var top = pb.reduce(ee.Reducer.max());
  var idx = pb.toArray().arrayArgmax().arrayGet([0]);
  var argmaxLabel = idx.remap([0, 1, 2, 3, 4], LABELS);

  // Thresholds are 0, so demote will always be false, preserving plain argmax
  var demote = idx.eq(1).and(top.lt(thr.quarry))
    .or(idx.eq(2).and(top.lt(thr.agriculture)))
    .or(idx.eq(3).and(top.lt(thr.urban)));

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

function cleanClass(cls) {
  var smoothed = cls.focal_mode({radius: SMOOTHING_RADIUS, kernelType: 'square', iterations: 1});
  var karstOnly = smoothed.eq(2).selfMask();
  var karstSize = karstOnly.connectedPixelCount({maxSize: MIN_KARST_PATCH_PIXELS, eightConnected: true});
  var smallKarst = karstSize.lt(MIN_KARST_PATCH_PIXELS).unmask(0);
  return smoothed.where(smallKarst, 1).rename('class');
}

// 3. MAIN TRAINING LOGIC
if (MODE === 'EVALUATE' || MODE === 'CLASSIFY' || MODE === 'LIGHTWEIGHT') {
  print('MODE: ' + MODE + ' | training year ' + TRAIN_YEAR);

  var modelStackTrain = getLandsatComposite(TRAIN_YEAR);
  var allBandNames = modelStackTrain.bandNames();

  // Stage 1: Load unified hybrid training data
  var hybridFC = ee.FeatureCollection(HYBRID_2017_ASSET);
  var sp = splitPolygons(hybridFC, 10);
  
  // Note: The hybrid asset already contains the 'class' property from Script 1
  var trainS1 = sp.train; 
  var testS1 = sp.test;

  var rfTrain = newForest('MULTIPROBABILITY').train({features: trainS1, classProperty: 'class', inputProperties: allBandNames});
  var rfFinal = newForest('MULTIPROBABILITY').train({features: hybridFC, classProperty: 'class', inputProperties: allBandNames});

  // Stage 2: Karst vs Regular Forest sampling from 2017 AE Image
  var ae2017 = ee.Image(AE_2017_IMAGE).clip(STUDY_AREA);
  var s1Train = applyRule(modelStackTrain, rfFinal, THRESHOLDS);
  var forestMaskTrain = s1Train.label.eq(1);

  var karstPx = modelStackTrain.updateMask(forestMaskTrain).updateMask(ae2017.eq(2)).sample({
    region: STUDY_AREA, scale: 30, numPixels: 1500, seed: 100, geometries: false, tileScale: 8, dropNulls: true
  }).map(function(f) { return f.set('karst', 1); });

  var regularPx = modelStackTrain.updateMask(forestMaskTrain).updateMask(ae2017.eq(1)).sample({
    region: STUDY_AREA, scale: 30, numPixels: 1500, seed: 101, geometries: false, tileScale: 8, dropNulls: true
  }).map(function(f) { return f.set('karst', 0); });

  var proxyAll = karstPx.merge(regularPx).randomColumn('split2', 42);
  var trainS2 = proxyAll.filter(ee.Filter.lt('split2', TRAIN_POLYGON_RATIO));
  var testS2 = proxyAll.filter(ee.Filter.gte('split2', TRAIN_POLYGON_RATIO));

  var stage2Final = newForest(null).train({features: trainS2.merge(testS2), classProperty: 'karst', inputProperties: allBandNames});

  var classifyYear = function(year) {
    var stack = getLandsatComposite(year);
    var s1 = applyRule(stack, rfFinal, THRESHOLDS);
    var karst = stack.updateMask(s1.label.eq(1)).classify(stage2Final).eq(1).unmask(0);
    var cls = s1.label.where(karst, 2);
    return ee.Image.cat([cls.rename('class'), s1.conf.rename('conf')]).toByte().clip(STUDY_AREA);
  };
}

// 4. MODE EXECUTION
if (MODE === 'EVALUATE') {
  var cm2 = testS2.classify(newForest(null).train({features: trainS2, classProperty: 'karst', inputProperties: allBandNames})).errorMatrix('karst', 'classification');
  print('=== STAGE 2 (karst vs regular forest) Accuracy ===');
  print(cm2.accuracy());
}

if (MODE === 'CLASSIFY') {
  YEARS.forEach(function(year) {
    Export.image.toAsset({
      image: classifyYear(year),
      description: 'langur_ls_raw_' + year + '_asset',
      assetId: OUTPUT_BASE + 'langur_ls_raw_' + year,
      region: STUDY_AREA,
      scale: 30,
      crs: 'EPSG:32648',
      maxPixels: 1e13,
      pyramidingPolicy: {'.default': 'mode'}
    });
  });
  print('=== CLASSIFY COMPLETE ===');
}

if (MODE === 'LIGHTWEIGHT') {
  YEARS.forEach(function(year) {
    var raw = ee.Image(OUTPUT_BASE + 'langur_ls_raw_' + year);
    var lightExport = ee.Image.cat([
      cleanClass(raw.select('class')).toByte(),
      raw.select('conf').toByte(),
      roadBand(year).toByte()
    ]).rename(['class', 'conf', 'road']).clip(STUDY_AREA).unmask(-9999);

    Export.image.toDrive({
      image: lightExport,
      description: 'langur_ls_' + year + '_light',
      folder: 'Earth Engine Exports',
      fileNamePrefix: 'langur_ls_' + year + '_light',
      region: STUDY_AREA,
      scale: 30,
      crs: 'EPSG:32648',
      maxPixels: 1e13,
      fileFormat: 'GeoTIFF',
      formatOptions: {cloudOptimized: true}
    });
  });
  print('=== LIGHTWEIGHT EXPORT COMPLETE ===');
}