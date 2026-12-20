import { describe, expect, it } from 'vitest'
import dashboardSource from './RasterCompareDashboard.tsx?raw'
import { annualizedGrossLossRateLabel, compareDataSelectionForPair } from './RasterCompareDashboard'

describe('comparison annualized loss-rate label', () => {
  it('uses the selected row period and keeps the metric value binding unchanged', () => {
    const from = 2018
    const to = 2024
    expect(annualizedGrossLossRateLabel(from, to)).toBe('Annualized gross loss rate · 2018–2024')
    expect(dashboardSource).toContain('annualizedGrossLossRateLabel(row.baseline, row.current)')
    expect(dashboardSource).toContain('row.lossRatePctPerYr == null ? \'Unavailable\' : `${row.lossRatePctPerYr} %/yr`')
  })

  it('labels Forest comparison figures as total tree cover while keeping Habitat labels', () => {
    expect(dashboardSource).toContain("'Gross loss of total tree cover' : 'Gross loss to non-forest'")
    expect(dashboardSource).toContain("'Gain in total tree cover' : 'Gain from non-forest'")
    expect(dashboardSource).toContain('Forest (total tree cover)')
    expect(dashboardSource).toContain("'total tree-cover' : 'karst-forest'")
  })

  it('routes early, current and cross-source year pairs to the proper data', () => {
    expect(compareDataSelectionForPair(2000, 2016)).toEqual({
      kind: 'available', url: '/data/historical/annual_compare_2000_2016.json',
    })
    expect(compareDataSelectionForPair(2017, 2025)).toEqual({
      kind: 'available', url: '/data/annual_compare.json',
    })
    expect(compareDataSelectionForPair(2016, 2017)).toEqual({
      kind: 'available', url: '/data/historical/annual_compare_cross_2000_2016_to_2017_2025.json', crossSource: true,
    })
    expect(compareDataSelectionForPair(2005, 2025)).toEqual({
      kind: 'available', url: '/data/historical/annual_compare_cross_2000_2016_to_2017_2025.json', crossSource: true,
    })
    expect(dashboardSource).not.toContain('{selection.crossSource && <p role="note"')
    expect(dashboardSource).toContain("fetch(datasetUrl)")
  })

  it('does not render the duplicate orange cross-source notice in the side panel', () => {
    expect(dashboardSource).not.toContain('CROSS_SOURCE_COMPARE_NOTICE')
    expect(dashboardSource).not.toContain('bg-amber-50')
    expect(dashboardSource).not.toContain('{selection.crossSource &&')
  })

  it('reports loaded state to the side panel and no longer renders the reading note at the bottom', () => {
    expect(dashboardSource).toContain('onDataLoadedChange?.(false)')
    expect(dashboardSource).toContain('onDataLoadedChange?.(true)')
    expect(dashboardSource).not.toContain('How to read these figures')
    expect(dashboardSource).not.toContain('compare-reading-note-content')
  })
})
