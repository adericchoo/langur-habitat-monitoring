import { describe, expect, it } from 'vitest'
import { isDevOverlayYearAvailable } from './useDevPatches'
import patchHookSource from './useDevPatches.ts?raw'
import corridorHookSource from './useDevCorridors.ts?raw'
import mapStageSource from '../components/MapStage.tsx?raw'

describe('development overlay year range', () => {
  it('includes 2000 through 2025 and keeps the upper bound', () => {
    expect(isDevOverlayYearAvailable(1999)).toBe(false)
    expect(isDevOverlayYearAvailable(2000)).toBe(true)
    expect(isDevOverlayYearAvailable(2016)).toBe(true)
    expect(isDevOverlayYearAvailable(2025)).toBe(true)
    expect(isDevOverlayYearAvailable(2026)).toBe(false)
  })

  it('reports large overlay fetches and renders a loading indicator', () => {
    expect(patchHookSource).toContain("setResult({ data: null, loading: true })")
    expect(corridorHookSource).toContain("setResult({ data: null, loading: true })")
    expect(mapStageSource).toContain('Loading outlines...')
  })
})
