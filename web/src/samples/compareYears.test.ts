import { describe, expect, it } from 'vitest'
import { analysisYearsIncluding, availableAnalysisYears, availableCompareYears, availableMapYears, hasAnnualAnalysisData } from './compareYears'

describe('map and analysis year ranges', () => {
  it('offers imagery years 2000-2025 while keeping analysis data at 2017-2025', () => {
    expect(availableCompareYears[0]).toBe(2000)
    expect(availableCompareYears[availableCompareYears.length - 1]).toBe(2025)
    expect(availableCompareYears).toHaveLength(26)
    expect(availableCompareYears).toEqual(availableMapYears)
    expect(availableMapYears).toEqual(Array.from({ length: 26 }, (_, index) => 2000 + index))
    expect(availableAnalysisYears).toEqual(Array.from({ length: 9 }, (_, index) => 2017 + index))
    expect(hasAnnualAnalysisData(2016)).toBe(false)
    expect(hasAnnualAnalysisData(2017)).toBe(true)
    expect(hasAnnualAnalysisData(2025)).toBe(true)
    expect(hasAnnualAnalysisData(2026)).toBe(false)
  })

  it('does not reintroduce selected early years into analysis controls', () => {
    expect(analysisYearsIncluding(2000, 2012)).toEqual(availableAnalysisYears)
  })
})
