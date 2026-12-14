# 2025 Raster Preview — Local Setup and Comparison Handoff

## Purpose

This note records how the local Langur Habitat web preview was prepared from the TIFF files currently on Valer's computer, so a teammate can check whether the same 2025 source raster was used on their side.

The preview shows the **class band** from the 2025 `langur_v2_*_allbands` export. It does not use `classification_2025.tif`.

## Source files currently present

### 2025 allbands export parts used for the preview

Folder: `C:\studio\data\allbands\`

- `langur_v2_2025_allbands-0000000000-0000000000.tif`
- `langur_v2_2025_allbands-0000000000-0000009472.tif`

These are adjoining pieces of one raster. Both are 12-band Float32 GeoTIFFs, 10 m pixels, EPSG:32648 (WGS 84 / UTM zone 48N). Their shared boundary is at easting `590870 m`: the western part ends there and the eastern part begins there.

The 12 band descriptions from GDAL are:

1. `class`
2. `conf`
3. `NDVI`
4. `NDMI`
5. `MSAVI`
6. `BSI`
7. `CarbonateIndex`
8. `SWIR_CarbVeg`
9. `PC4_Proxy`
10. `Elevation`
11. `Slope`
12. `road`

The source script's allbands export uses `-9999` as nodata. For the map preview, only band 1 (`class`) was extracted. The original two TIFFs were not edited.

### Other classification TIFFs in `C:\studio\docs\`

- `classification_2017.tif`
- `classification_2025.tif`

The separately inspected `classification_2025.tif` is a single-band Byte raster named `class_2025`, with values ranging from 0 to 4. Its schema is different from the allbands raster's six-class scheme. **It was not used for the current web preview.** Do not assume these two files are equivalent based on their filenames or dates.

## Conversion used for the web preview

GDAL is available from the QGIS installation:

```text
C:\Program Files\QGIS 3.44.14\bin\gdalbuildvrt.exe
C:\Program Files\QGIS 3.44.14\bin\gdalwarp.exe
C:\Program Files\QGIS 3.44.14\bin\gdalinfo.exe
```

The local steps were:

```powershell
New-Item -ItemType Directory -Force C:\studio\data\raster_trial
New-Item -ItemType Directory -Force C:\studio\web\public\rasters

& 'C:\Program Files\QGIS 3.44.14\bin\gdalbuildvrt.exe' -b 1 `
  C:\studio\data\raster_trial\class_2025_mosaic.vrt `
  C:\studio\data\allbands\langur_v2_2025_allbands-0000000000-0000000000.tif `
  C:\studio\data\allbands\langur_v2_2025_allbands-0000000000-0000009472.tif

& 'C:\Program Files\QGIS 3.44.14\bin\gdalwarp.exe' -overwrite -of COG `
  -t_srs EPSG:3857 -r near `
  -srcnodata -9999 -dstnodata -9999 `
  -co COMPRESS=DEFLATE -co PREDICTOR=FLOATING_POINT `
  -co BLOCKSIZE=512 -co RESAMPLING=NEAREST `
  C:\studio\data\raster_trial\class_2025_mosaic.vrt `
  C:\studio\web\public\rasters\landcover_2025.tif
```

The generated preview COG is about 11.2 MB, EPSG:3857, and has dimensions 11,639 × 9,232. The VRT is a virtual mosaic; it does not duplicate or modify the input TIFFs.

## Web UI wiring

The COG is displayed locally through the installed `@geomatico/maplibre-cog-protocol` package.

Changed app files:

- `web/src/main.tsx` — registers the `cog://` MapLibre protocol and the discrete class palette.
- `web/src/components/MapStage.tsx` — adds the dev-only `2025 land-cover classes` raster layer.
- `web/src/components/MapLegendCanvas.tsx` — adds the six-class legend.
- `web/public/rasters/landcover_2025.tif` — generated, gitignored COG used by local Vite preview.

Palette / class names used by the preview:

| Code | Label | Color |
|---:|---|---|
| 1 | Forest | `#90EE90` |
| 2 | Karst forest proxy | `#006400` |
| 3 | Quarry | `#FF0000` |
| 4 | Agriculture | `#FFFF00` |
| 5 | Urban / buildings | `#FF8C00` |
| 6 | Other | `#808080` |

Class 2 is a proxy derived from suspected langur areas in the source pipeline; it is not independently verified karst mapping. The overlay uses 72% opacity so the satellite background remains visible. The layer is dev-only.

## How to open the preview

From PowerShell:

```powershell
cd C:\studio\web
npm.cmd run dev
```

Then open `http://127.0.0.1:5173/` and use **Layers → 2025 land-cover classes**. The production build was run successfully after adding the preview layer.

## How the teammate can compare their raster

Please compare the teammate's **same export product**, preferably the two original 2025 `langur_v2_2025_allbands` TIFF parts, rather than comparing it to the separate `classification_2025.tif`.

Run GDAL metadata inspection on both files:

```powershell
& 'C:\Program Files\QGIS 3.44.14\bin\gdalinfo.exe' -nomd -noct `
  'PATH_TO_FILE\langur_v2_2025_allbands-0000000000-0000000000.tif'
& 'C:\Program Files\QGIS 3.44.14\bin\gdalinfo.exe' -nomd -noct `
  'PATH_TO_FILE\langur_v2_2025_allbands-0000000000-0000009472.tif'
```

Compare these items:

1. Same product/date and year (2025 `langur_v2_*_allbands`).
2. Same 12 band names and order listed above.
3. Same CRS (EPSG:32648), pixel size (10 m), dimensions, origins, and extents for each tile.
4. Same nodata value (`-9999`) and data type (Float32).
5. Same class legend / model version and processing settings.
6. For a definitive check, compute SHA-256 hashes of the corresponding source TIFFs. Matching hashes establish byte-identical copies. Different hashes do not by themselves prove the raster values differ; exports can vary in metadata or compression. In that case, compare pixel values on the same grid or compare summaries per class.

No pixel-by-pixel comparison against the friend's files has been performed yet. So far, the local files' metadata, adjacency, and the preview conversion have been checked; this does **not** establish that the friend's independently stored TIFFs are identical.

## Current coverage and limits

- Allbands source TIFF parts are present locally for 2017–2025 (two parts per year).
- Only the 2025 class band has been converted and wired into the UI preview so far.
- The other 11 bands and years 2017–2024 are not displayed by this trial layer.
- The local raster folder and generated COG are gitignored/local artifacts; do not commit or upload these sensitive spatial outputs to a public repository.
