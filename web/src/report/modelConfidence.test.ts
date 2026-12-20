import { describe, expect, it } from 'vitest'
import { buildModelConfidenceReport, MODEL_CONFIDENCE_CLASS_IDS } from './modelConfidence'

function yearData(year: number) {
  return {
    year,
    classes: MODEL_CONFIDENCE_CLASS_IDS.map((id) => ({
      id, label: id, mean_conf: 61, median_conf: 62, pct_ge_80: 30, area_ha: 123.4,
    })),
  }
}

describe('report model confidence payload', () => {
  it('includes one selected year and its six classes plus combined Forest', () => {
    const report = buildModelConfidenceReport([2025], { years: [yearData(2025)] })
    expect(report.earlySourceNote).toBe(false)
    expect(report.years).toHaveLength(1)
    expect(report.years[0].label).toBe('Selected year')
    expect(report.years[0].classes).toHaveLength(7)
  })

  it('labels a Compare pair Earlier and Later and enables the early-source note', () => {
    const report = buildModelConfidenceReport([2025, 2008], { years: [yearData(2008), yearData(2025)] })
    expect(report.earlySourceNote).toBe(true)
    expect(report.years.map(({ label, year }) => [label, year])).toEqual([
      ['Earlier', 2008], ['Later', 2025],
    ])
  })

  it('does not show the early-source note for 2017 and later', () => {
    const report = buildModelConfidenceReport([2017, 2025], { years: [yearData(2017), yearData(2025)] })
    expect(report.earlySourceNote).toBe(false)
  })

  it('marks missing files or years unavailable instead of returning zero values', () => {
    const missingFile = buildModelConfidenceReport([2008], undefined)
    const missingYear = buildModelConfidenceReport([2008], { years: [yearData(2025)] })
    expect(missingFile.years[0].classes).toBeNull()
    expect(missingYear.years[0].classes).toBeNull()
  })
})
