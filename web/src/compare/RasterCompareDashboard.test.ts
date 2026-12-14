import { describe, expect, it } from 'vitest'
import dashboardSource from './RasterCompareDashboard.tsx?raw'
import { annualizedGrossLossRateLabel } from './RasterCompareDashboard'

describe('comparison annualized loss-rate label', () => {
  it('uses the selected row period and keeps the metric value binding unchanged', () => {
    const from = 2018
    const to = 2024
    expect(annualizedGrossLossRateLabel(from, to)).toBe('Annualized gross loss rate · 2018–2024')
    expect(dashboardSource).toContain('annualizedGrossLossRateLabel(row.baseline, row.current)')
    expect(dashboardSource).toContain('row.lossRatePctPerYr == null ? \'Unavailable\' : `${row.lossRatePctPerYr} %/yr`')
  })
})
