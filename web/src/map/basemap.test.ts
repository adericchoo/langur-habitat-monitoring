import { describe, expect, it } from 'vitest'
import { BASEMAP_TILES_BY_YEAR, BASEMAP_YEARS, basemapTilesForYear } from './basemap'

describe('year-specific basemap tiles', () => {
  it('builds exact-year XYZ paths across the requested range', () => {
    expect(BASEMAP_TILES_BY_YEAR[2000]).toContain('/tiles-2000-landsat/{z}/{x}/{y}.png')
    expect(BASEMAP_TILES_BY_YEAR[2001]).toContain('/tiles-2001/{z}/{x}/{y}.png')
    expect(BASEMAP_TILES_BY_YEAR[2016]).toContain('/tiles-2016/{z}/{x}/{y}.png')
    expect(BASEMAP_TILES_BY_YEAR[2025]).toContain('/tiles/{z}/{x}/{y}.png')
    expect(BASEMAP_YEARS).toEqual(Array.from({ length: 26 }, (_, index) => 2000 + index))
  })

  it('uses the exact Landsat year folders and returns null outside the configured range', () => {
    expect(basemapTilesForYear(2000)).toBe(BASEMAP_TILES_BY_YEAR[2000])
    expect(basemapTilesForYear(2017)).toBe(BASEMAP_TILES_BY_YEAR[2017])
    expect(basemapTilesForYear(2001)).toBe(BASEMAP_TILES_BY_YEAR[2001])
    expect(basemapTilesForYear(2016)).toBe(BASEMAP_TILES_BY_YEAR[2016])
    expect(basemapTilesForYear(1999)).toBeNull()
  })
})
