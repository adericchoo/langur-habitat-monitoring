// ============================================================
// TRAINING LABELS GENERATOR (labels only, no band values)
// WITH SPECTRAL VALIDATION (FIXED FOR WATER)
//
// Output: FeatureCollection with one numeric property 'class':
//   1 Forest (AE classes 1 + 2 merged), 3 Quarry, 4 Agriculture, 5 Urban, 6 Other (Water)
// ============================================================

// 1. SETTINGS
var BASE = 'projects/YOUR-PROJECT-HERE/assets/';

var STUDY_AREA = ee.FeatureCollection(
  'projects/YOUR-PROJECT-HERE/assets/svw_current_langur_range_2020'
).geometry();

var TRAIN_YEAR = 2018;

// AE classifications: AE_PREFIX + year. Band 1 = class, band 2 = confidence (0-100).
var AE_PREFIX = BASE + 'langur_v2_raw_';

// Where quarry labels come from:
var QUARRY_SOURCE = 'AE';
var MANUAL_QUARRY_POLYGONS = BASE + 'manual_quarries_' + TRAIN_YEAR; 
var QUARRY_EXCLUDE_BUFFER_M = 60; 

var OUTPUT_HYBRID_ASSET = BASE + 'hybrid_' + TRAIN_YEAR + '_training';

var N_FOREST = 6000;
var N_QUARRY = 3000;
var N_OTHER = 3000;
var SEED = 7;

// ---- NOISE FILTERS ----
var USE_CONF = true;
var MIN_CONF = {forest: 0, quarry: 70, agriculture: 60, urban: 60, other: 50}; // Lowered 'other' to 50 for water edges
var REQUIRE_YEAR_AGREEMENT = true;
var PURITY_RADIUS_PX = 1;
var MIN_PATCH_PX = {quarry: 100, other: 50};
var EXCLUSION_ASSET = null;

// 2. AE HELPERS
function loadAE(year) {
  var raw = ee.Image(AE_PREFIX + year);
  return raw.select(0)
    .remap([1, 2, 3, 4, 5, 6], [1, 1, 3, 4, 5, 6])
    .rename('class')
    .reproject(raw.projection());
}
function loadConf(year) {
  return ee.Image(AE_PREFIX + year).select(1).rename('conf');
}

var aeT = loadAE(TRAIN_YEAR);

// 3. BUILD THE CLEAN LABEL IMAGE
var kernel = {radius: PURITY_RADIUS_PX, kernelType: 'square', units: 'pixels'};
var labels = aeT.updateMask(aeT.focal_min(kernel).eq(aeT.focal_max(kernel)));

// Confidence filter
if (USE_CONF) {
  var thr = aeT.remap([1, 3, 4, 5, 6],
    [MIN_CONF.forest, MIN_CONF.quarry, MIN_CONF.agriculture, MIN_CONF.urban, MIN_CONF.other], 0);
  labels = labels.updateMask(loadConf(TRAIN_YEAR).gte(thr));
}

// Year agreement
if (REQUIRE_YEAR_AGREEMENT) {
  labels = labels
    .updateMask(aeT.eq(loadAE(TRAIN_YEAR - 1)))
    .updateMask(aeT.eq(loadAE(TRAIN_YEAR + 1)));
} else if (QUARRY_SOURCE === 'AE') {
  var qT = aeT.eq(3);
  labels = labels
    .updateMask(qT.eq(loadAE(TRAIN_YEAR - 1).eq(3)))
    .updateMask(qT.eq(loadAE(TRAIN_YEAR + 1).eq(3)));
}

// Minimum patch size
function bigPatches(cls, minPx) {
  return aeT.eq(cls).selfMask()
    .connectedPixelCount({maxSize: 256, eightConnected: true})
    .gte(minPx).unmask(0);
}
if (QUARRY_SOURCE === 'AE') {
  labels = labels.updateMask(aeT.neq(3).or(bigPatches(3, MIN_PATCH_PX.quarry)));
}
labels = labels.updateMask(aeT.neq(6).or(bigPatches(6, MIN_PATCH_PX.other)));

// Hand-drawn exclusions
if (EXCLUSION_ASSET) {
  var exclClass = ee.Image(0).paint(ee.FeatureCollection(EXCLUSION_ASSET), 'class');
  labels = labels.updateMask(exclClass.neq(aeT));
}

// ============================================================
// 3.5 SPECTRAL VALIDATION (FIXED FOR WATER)
// ============================================================
var s2_spectral = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(STUDY_AREA)
  .filterDate(TRAIN_YEAR + '-01-01', (TRAIN_YEAR + 1) + '-01-01') 
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 50)) 
  .median()
  .divide(10000); 

// Calculate Spectral Indices
var ndvi = s2_spectral.normalizedDifference(['B8', 'B4']).rename('NDVI');
var ndbi = s2_spectral.normalizedDifference(['B11', 'B8']).rename('NDBI'); 
var ndwi = s2_spectral.normalizedDifference(['B3', 'B8']).rename('NDWI'); 

// 1. Quarry Spectral Mask: Low vegetation (NDVI < 0.30) AND high bare soil/built-up (NDBI > -0.1)
var quarrySpectralMask = ndvi.lt(0.30).and(ndbi.gt(-0.1));

// 2. Water (Other) Spectral Mask: 
// Must have a strong water signature (NDWI > 0.2) AND low vegetation (NDVI < 0.1) 
var waterSpectralMask = ndwi.gt(0.2).and(ndvi.lt(0.1));

// Apply masks
labels = labels.updateMask(aeT.neq(3).or(quarrySpectralMask));
labels = labels.updateMask(aeT.neq(6).or(waterSpectralMask));


// 4. QUARRY SOURCE AND SAMPLING
var quarries = null;
var classValues, classPoints;

if (QUARRY_SOURCE === 'AE') {
  classValues = [1, 3, 4, 5, 6];
  classPoints = [N_FOREST, N_QUARRY, N_OTHER, N_OTHER, N_OTHER];
} else {
  quarries = ee.FeatureCollection(MANUAL_QUARRY_POLYGONS)
    .map(function(f) { return ee.Feature(f.geometry()).set('class', 3); });
  var nearQuarry = ee.Image(0).paint(
    quarries.map(function(f) { return f.buffer(QUARRY_EXCLUDE_BUFFER_M); }), 1);
  labels = labels
    .updateMask(aeT.neq(3))
    .updateMask(nearQuarry.not());
  classValues = [1, 4, 5, 6];
  classPoints = [N_FOREST, N_OTHER, N_OTHER, N_OTHER];
}

var samples = labels.stratifiedSample({
  numPoints: 0,
  classBand: 'class',
  classValues: classValues,
  classPoints: classPoints,
  region: STUDY_AREA,
  scale: 30,
  seed: SEED,
  geometries: true,
  tileScale: 16, 
  dropNulls: true
}).select(['class']);

var finalTrainingData = (QUARRY_SOURCE === 'AE')
  ? samples
  : samples.merge(quarries.select(['class']));

// 5. CHECKS AND EXPORT
print('Train year:', TRAIN_YEAR, '| quarry source:', QUARRY_SOURCE);
print('Points per class (targets: forest ' + N_FOREST + ', others ' + N_OTHER + '):',
  samples.aggregate_histogram('class'));

Map.setOptions('SATELLITE');
Map.centerObject(STUDY_AREA, 9);

var CLASS_VIS = {min: 1, max: 6,
  palette: ['90EE90', '006400', 'ff0000', 'ffff00', 'ff8c00', '808080']};
var POINT_COLORS = {1: '90EE90', 3: 'ff0000', 4: 'ffff00', 5: 'ff8c00', 6: '808080'};

// Sentinel-2 true colour for TRAIN_YEAR
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(STUDY_AREA)
  .filterDate(TRAIN_YEAR + '-01-01', (TRAIN_YEAR + 1) + '-01-01')
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 40))
  .median();
Map.addLayer(s2, {bands: ['B4', 'B3', 'B2'], min: 200, max: 2500},
  TRAIN_YEAR + ' Sentinel-2 true colour', false);

Map.addLayer(ee.Image(AE_PREFIX + TRAIN_YEAR).select(0), CLASS_VIS,
  'AE ' + TRAIN_YEAR + ' map (full, unfiltered)', false);

Map.addLayer(labels, CLASS_VIS, 'Labels used for sampling (after ALL filters)', true);

// Debug layers to see what spectral filters removed
Map.addLayer(labels.updateMask(aeT.eq(3).and(quarrySpectralMask.not())), 
  {palette: ['ff0000']}, 'Quarry REMOVED by Spectral Filter', false);
  
// FIXED: Updated variable name to waterSpectralMask
Map.addLayer(labels.updateMask(aeT.eq(6).and(waterSpectralMask.not())), 
  {palette: ['808080']}, 'Other (Water) REMOVED by Spectral Filter', false);

// The extracted points
[1, 3, 4, 5, 6].forEach(function(c) {
  Map.addLayer(
    samples.filter(ee.Filter.eq('class', c))
      .style({color: '000000', fillColor: POINT_COLORS[c], pointSize: 5, width: 1}),
    {}, 'Extracted points: class ' + c, false);
});

if (quarries !== null) {
  Map.addLayer(quarries.style({color: 'ff0000', fillColor: 'ff000055'}), {}, 'Manual quarries');
}

Export.table.toAsset({
  collection: finalTrainingData,
  description: 'Export_Hybrid_' + TRAIN_YEAR + '_Training',
  assetId: OUTPUT_HYBRID_ASSET
});

print('=== GENERATOR COMPLETE ===');
print('Run the task in the Tasks tab.');