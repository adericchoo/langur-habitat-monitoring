import { describe, expect, it } from 'vitest'
import { COMPARE_EARLY_SOURCE_NOTE } from '../compare/CompareControls'
import CompareMap, { compareOverlayUrl } from './CompareMap'
import compareMapSource from './CompareMap.tsx?raw'

describe('Compare patch and corridor overlays', () => {
  it('builds per-pane overlay URLs for 2000-2025 and rejects years outside the range', () => {
    expect(compareOverlayUrl('habitat_patches', 2000)).toBe('/dev/habitat_patches_2000.geojson')
    expect(compareOverlayUrl('habitat_corridors', 2016)).toBe('/dev/habitat_corridors_2016.geojson')
    expect(compareOverlayUrl('habitat_patches', 2017)).toBe('/dev/habitat_patches_2017.geojson')
    expect(compareOverlayUrl('habitat_corridors', 2025)).toBe('/dev/habitat_corridors_2025.geojson')
    expect(compareOverlayUrl('habitat_patches', 1999)).toBeNull()
    expect(compareOverlayUrl('habitat_corridors', 2026)).toBeNull()
  })

  it('keeps the shared outline toggle off by default and loads each pane using its own year', () => {
    expect(compareMapSource).toContain('const [showHabitatOutlines, setShowHabitatOutlines] = useState(false)')
    expect(compareMapSource).toContain('Habitat patches and corridors</label>')
    expect(compareMapSource).not.toContain('CompareOutlineLegend')
    expect(compareMapSource).toContain('year={baselineYear}')
    expect(compareMapSource).toContain('year={currentYear}')
    expect(compareMapSource).toContain("useYearOverlay('habitat_patches', year, privateDataAccess && showHabitatOutlines)")
    expect(compareMapSource).toContain("useYearOverlay('habitat_corridors', year, privateDataAccess && showHabitatOutlines)")
    expect(compareMapSource).toContain("fetch(url, { signal: controller.signal })")
    expect(compareMapSource).toContain('return () => controller.abort()')
    expect(compareMapSource).toContain('Loading outlines...')
    COMPARE_EARLY_SOURCE_NOTE.forEach((line) => expect(compareMapSource).not.toContain(line))
    expect(CompareMap).toBeTypeOf('function')
  })
})
