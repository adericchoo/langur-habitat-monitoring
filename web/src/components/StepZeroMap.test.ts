import { describe, expect, it } from 'vitest'
import stepZeroMapSource from './StepZeroMap.tsx?raw'

describe('Step Zero map timelapse years', () => {
  it('offers annual driver overlays from 2001 and marks the 2000 baseline and early-source note', () => {
    expect(stepZeroMapSource).toContain('const TIMELAPSE_MIN = 2000')
    expect(stepZeroMapSource).toContain('const TIMELAPSE_MAX = 2025')
    expect(stepZeroMapSource).toContain('showDrivers && privateDataAccess && year >= 2001')
    expect(stepZeroMapSource).toContain('2000 is the baseline year; annual driver outlines are not available.')
    expect(stepZeroMapSource).toContain('2000-2016 outlines come from 30 m Landsat-derived maps resampled to the app grid and differ in source from 2017+; compare with care.')
    expect(stepZeroMapSource).toContain('Quarry 3 km context: Not available for this year.')
  })
})
