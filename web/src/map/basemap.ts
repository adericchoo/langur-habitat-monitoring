import type { LayerProps } from 'react-map-gl/maplibre'

// Satellite basemap tiles: XYZ PNG pyramid (EPSG:3857, z8–13) built with
// gdal2tiles from the per-year Sentinel-2 / Landsat export. PNG tiles carry their
// own alpha, so the area outside the study polygon is transparent (demotiles
// shows through) and MapLibre composites them natively — no cog:// reader/decode.
// Dev serves from web/public/basemap/tiles*; prod sets the VITE_* templates to
// hosted paths. Tiles are gitignored, never committed. Add a row when a new
// year's tiles land.
//
// Extracted here (out of MapStage) so the single-year map and the D2 compare
// split-map resolve basemaps from ONE source of truth. See docs/basemap-protocol.md
// for the production (manifest-driven) direction.
export const BASEMAP_TILES_BY_YEAR: Record<number, string> = Object.fromEntries(
  Array.from({ length: 2025 - 2000 + 1 }, (_, index) => {
    const year = 2000 + index
    const folder = year === 2000 ? 'tiles-2000-landsat' : year === 2025 ? 'tiles' : `tiles-${year}`
    const template = `/basemap/${folder}/{z}/{x}/{y}.png`
    return [year, year === 2000
      ? import.meta.env.VITE_BASEMAP_TILES_2000 ?? template
      : year === 2025 ? import.meta.env.VITE_BASEMAP_TILES ?? template : template]
  }),
)

/** Years with complete pyramids in the current runtime inventory. */
export const BASEMAP_YEARS = Array.from({ length: 2025 - 2000 + 1 }, (_, index) => 2000 + index)
export const LATEST_BASEMAP_YEAR = 2025

/** Missing years use the underlying vector map; never substitute another year's imagery. */
export function basemapTilesForYear(year: number): string | null {
  return BASEMAP_YEARS.includes(year) ? BASEMAP_TILES_BY_YEAR[year] ?? null : null
}

// Geographic extent of the tiled imagery [west, south, east, north]. Without
// this, MapLibre requests tiles outside the image; those 404 to the SPA
// index.html and throw "source image could not be decoded". Bounds confine
// requests to tiles that actually exist.
export const BASEMAP_BOUNDS: [number, number, number, number] = [
  104.963, 19.9627, 106.0809, 20.7939,
]

// Shared initial camera for both the single-year and compare maps.
export const BASEMAP_INITIAL_VIEW = { longitude: 105.52, latitude: 20.38, zoom: 8.5 }

// Satellite basemap raster layer. No colour tokens: it's real imagery, not a
// highlight. Kept fully opaque; it sits UNDER the vector highlight layers.
export const satelliteRaster: LayerProps = {
  id: 'satellite-raster',
  type: 'raster',
  paint: { 'raster-opacity': 1 },
}
