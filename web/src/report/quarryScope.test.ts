import { describe, expect, it } from 'vitest'
import { quarryBasisDisplay, quarryBasisTitle, quarryScopePixelAlpha, selectQuarryScope, type QuarryScopeData } from './quarryScope'

const data: QuarryScopeData = {
  method: 'edge distance', crs: 'EPSG:32648', pixelSizeM: 10, pixelAreaHa: 0.01,
  regionIds: ['cuc-phuong', 'pu-luong'],
  records: [
    { year: 2025, regionId: 'pu-luong', area: 'Pu Luong Karst', insideHa: 12.34, nearbyHa: 5.67, insidePlusNearbyHa: 18.01 },
    { year: 2025, regionId: 'cuc-phuong', area: 'Cuc Phuong', insideHa: 20, nearbyHa: 3.21, insidePlusNearbyHa: 23.21 },
  ],
  totals: [{ year: 2025, wholeMapHa: 4303.57, insideAllRegionsHa: 32.34, nearbyAllRegionsHa: 8.88, elsewhereHa: 4262.35, partitionDifferencePixels: 0 }],
  rasterCodes: {},
}

describe('quarry scope selection', () => {
  it('uses inside plus nearby by default and preserves the current inside-only figure', () => {
    expect(selectQuarryScope(data, 2025, 'pu-luong', false, 'inside-plus-3km')?.valueHa).toBe(18.01)
    expect(selectQuarryScope(data, 2025, 'pu-luong', false, 'inside-only')?.valueHa).toBe(12.34)
  })

  it('returns whole-map totals and an Elsewhere amount for Overall or no selected region', () => {
    expect(selectQuarryScope(data, 2025, 'overall', true, 'inside-only')).toEqual({
      valueHa: 4303.57, elsewhereHa: 4262.35, wholeMap: true,
    })
    expect(selectQuarryScope(data, 2025, null, false, 'inside-plus-3km')?.valueHa).toBe(4303.57)
  })

  it('falls back to whole-map totals for an unknown region and reports the active basis', () => {
    expect(selectQuarryScope(data, 2025, 'unknown', false, 'inside-plus-3km')?.wholeMap).toBe(true)
    expect(quarryBasisTitle('inside-plus-3km')).toBe('Quarry: inside region + 3 km nearby (nearest-region assignment)')
    expect(quarryBasisDisplay('inside-only')).toBe('Inside region only')
  })

  it('does not fabricate data for a year that is absent', () => {
    expect(selectQuarryScope(data, 2024, 'pu-luong', false, 'inside-only')).toBeUndefined()
  })

  it('emphasizes the selected assignment in default mode and dims outside pixels in inside-only mode', () => {
    expect(quarryScopePixelAlpha(12, 'pu-luong', 'inside-plus-3km', data.regionIds)).toBe(220)
    expect(quarryScopePixelAlpha(11, 'pu-luong', 'inside-plus-3km', data.regionIds)).toBe(38)
    expect(quarryScopePixelAlpha(21, 'pu-luong', 'inside-plus-3km', data.regionIds)).toBe(38)
    expect(quarryScopePixelAlpha(12, 'pu-luong', 'inside-only', data.regionIds)).toBe(35)
    expect(quarryScopePixelAlpha(1, 'pu-luong', 'inside-only', data.regionIds)).toBe(35)
    expect(quarryScopePixelAlpha(0, null, 'inside-plus-3km', data.regionIds)).toBe(0)
  })
})
