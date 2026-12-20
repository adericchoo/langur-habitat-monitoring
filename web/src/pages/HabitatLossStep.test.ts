import { describe, expect, it } from 'vitest'
import habitatLossSource from './HabitatLossStep.tsx?raw'
import mapStageSource from '../components/MapStage.tsx?raw'
import { habitatLossSiteIdForRegion, metricSiteForHabitatYear } from './HabitatLossStep'
import { groupMetricSites } from '../report/metrics'
import type { SummaryMetric } from '../types/contract'


const metric = (study_area: string, value: number): SummaryMetric => ({
  metric: 'habitat_lost', value, unit: 'ha', year_start: 2017, year_end: 2025,
  study_area, source_script: 'forest_loss_2017_2025', limitations: 'screening',
})

const sites = groupMetricSites([
  metric('All regions (overall)', 100), metric('Pu Luong Karst', 12), metric('Kim Bang', 8),
])

describe('Habitat loss region selection', () => {
  it('loads historical metrics in Habitat loss without widening other analysis selectors', () => {
    expect(habitatLossSource).toContain("/data/historical/forest_loss_2000_2016.json")
    expect(habitatLossSource).toContain("/data/historical/habitat_loss_2000_2016.json")
    expect(habitatLossSource).toContain('HISTORICAL_YEARS')
    expect(habitatLossSource).toContain('metricSiteForHabitatYear')
  })

  it('maps a specific Step 00 region name to its metric site ID', () => {
    expect(habitatLossSiteIdForRegion({ name: 'Pu Luong Karst', kind: 'predefined' }, sites))
      .toBe('pu-luong-karst')
  })

  it('maps Overall to the overall metric rollup', () => {
    expect(habitatLossSiteIdForRegion({ name: 'Overall · landscape', kind: 'overall' }, sites))
      .toBe('all-regions-overall')
  })

  it('returns no match so the caller can fall back to the overall rollup', () => {
    expect(habitatLossSiteIdForRegion({ name: 'Unmatched region', kind: 'predefined' }, sites)).toBeUndefined()
  })

  it('resolves every Step 00 region and Overall to the corresponding data-site slug', () => {
    const mapping = [
      ['Pu Luong Karst', 'pu-luong-karst'], ['Cuc Phuong', 'cuc-phuong'],
      ['Hoa Lu / Trang An', 'hoa-lu-trang-an'], ['Tam Diep', 'tam-diep'],
      ['Huong Son – Lac Thuy', 'huong-son-lac-thuy'], ['Kim Bang', 'kim-bang'],
      ['Van Long NR – Dong Tam', 'van-long-nr-dong-tam'],
    ]
    const allSites = groupMetricSites(mapping.map(([name]) => metric(name, 1)).concat(metric('All regions (overall)', 9)))
    for (const [name, id] of mapping) {
      expect(habitatLossSiteIdForRegion({ name, kind: 'predefined' }, allSites)).toBe(id)
    }
    expect(habitatLossSiteIdForRegion({ name: 'Overall · landscape', kind: 'overall' }, allSites))
      .toBe('all-regions-overall')
  })

  it('keeps selected metric values and the saved pin area unchanged', () => {
    const selected = sites.find((site) => site.id === 'pu-luong-karst')!
    const value = selected.metrics[0].value
    const pin = {
      id: `habitat-loss:forest:${selected.id}:lost`, step: 'habitat-loss',
      label: 'Forest cleared', value: String(value), unit: 'ha',
      detail: `Forest · ${selected.name}`,
      period: { start: selected.metrics[0].year_start, end: selected.metrics[0].year_end },
      area: selected.name, source: selected.metrics[0].source_script,
      validation: 'screening', limitations: selected.metrics[0].limitations,
    }
    expect(pin.value).toBe('12')
    expect(pin.area).toBe('Pu Luong Karst')
    expect(Object.keys(pin).sort()).toEqual([
      'area', 'detail', 'id', 'label', 'limitations', 'period', 'source', 'step', 'unit', 'validation', 'value',
    ])
  })

  it('builds the mean annual gross loss title from each metric row period without changing the value binding', () => {
    expect(habitatLossSource).toContain('Mean annual gross loss rate · ${ys} to ${y}')
    expect(habitatLossSource).toContain('spec.label(noun, metricRow.year_start, metricRow.year_end)')
    expect(habitatLossSource).toContain('value={fmt(metricRow.value)}')
  })
})

describe('Habitat loss historical year selection', () => {
  const row = (year_start: number, year_end: number, metricName = 'habitat_lost'): SummaryMetric => ({
    metric: metricName, value: year_end, unit: 'ha', year_start, year_end,
    study_area: 'Kim Bang', source_script: `forest_loss_${year_start}_${year_end}`, limitations: 'screening',
  })

  it('offers the historical years only in the Habitat loss page and displays the approved source note', () => {
    expect(habitatLossSource).toContain('HISTORICAL_YEARS = Array.from({ length: 17 }, (_, index) => 2000 + index)')
    expect(habitatLossSource).toContain('2000-2016 uses a different map source than 2017+. Compare with care across 2016/2017 and treat year-to-year swings in small regions with caution.')
    expect(habitatLossSource).toContain('2000 is the baseline year; no change value is available.')
    expect(habitatLossSource).toContain('2017 is the first year of the new map source; no annual change is available.')
    expect(habitatLossSource).toContain('value="total">2017-2025 total</option>')
    expect(habitatLossSource).toContain("/data/historical/forest_loss_2017_2025_annual.json")
    expect(habitatLossSource).toContain("/data/historical/habitat_loss_2017_2025_annual.json")
  })

  it('selects distinct annual rows for 2005, 2015, 2018 and 2025, and retains the total option', () => {
    const current = groupMetricSites([row(2017, 2025, 'habitat_lost')])
    current[0].metrics[0].value = 999
    const history = groupMetricSites([row(2004, 2005), row(2014, 2015)])
    const annual = groupMetricSites([row(2017, 2018), row(2024, 2025)])
    const values = [2005, 2015, 2018, 2025].map((year) => {
      const site = metricSiteForHabitatYear(current, history, annual, 'kim-bang', year)
      expect(site.metrics[0].year_end).toBe(year)
      expect(site.metrics[0].year_start).toBe(year - 1)
      return site.metrics[0].value
    })
    expect(new Set(values).size).toBe(4)
    expect(metricSiteForHabitatYear(current, history, annual, 'kim-bang', 'total').metrics[0].value).toBe(999)
  })

  it('shows no annual metric values for baseline 2000 or first new-source year 2017', () => {
    const current = groupMetricSites([row(2017, 2025)])
    const history = groupMetricSites([row(2000, 2001)])
    const annual = groupMetricSites([row(2017, 2018)])
    expect(metricSiteForHabitatYear(current, history, annual, 'kim-bang', 2000).metrics).toEqual([])
    expect(metricSiteForHabitatYear(current, history, annual, 'kim-bang', 2017).metrics).toEqual([])
  })
})

describe('Habitat loss map-year display', () => {
  it('omits the two subtitle notes while retaining the map-year control and metric data periods', () => {
    expect(habitatLossSource).not.toContain('Driver overlay ·')
    expect(habitatLossSource).not.toContain('Numbers below cover')
    expect(habitatLossSource).toContain('aria-label="Display year"')
    expect(habitatLossSource).toContain("value={showTotal ? 'total' : year}")
    expect(habitatLossSource).toContain('setYear(Number(e.target.value))')
    expect(habitatLossSource).toContain('setHabitatLossMapYear: setYear')
    expect(habitatLossSource).toContain('value={fmt(metricRow.value)}')
    expect(habitatLossSource).toContain('${ys} to ${y} snapshot')
    expect(habitatLossSource).toContain('yearStart: row?.year_start')
    expect(habitatLossSource).toContain('yearEnd: row?.year_end')
    expect(habitatLossSource).toContain('Loss by driver · {drivers[0]?.yearStart')
  })
})

describe('Habitat loss quarry scope control', () => {
  it('has no basis toggle and always selects, displays, and pins the 3 km basis', () => {
    expect(habitatLossSource).not.toContain('Inside region only</button>')
    expect(habitatLossSource).not.toContain('setQuarryBasis')
    expect(habitatLossSource).toContain("const ACTIVE_QUARRY_BASIS = 'inside-plus-3km'")
    expect(habitatLossSource).toContain('Quarry: inside region + within 3 km (nearest-region assignment). Forest loss: inside region only.')
    expect(habitatLossSource).toContain("...(spec.key === 'quarry' ? { quarryBasis: ACTIVE_QUARRY_BASIS } : {})")
    expect(habitatLossSource).toContain('{QUARRY_METHOD_NOTE}')
    expect(habitatLossSource).toContain('Elsewhere in the mapped range')
    expect(mapStageSource).toContain('quarry_scope_${classificationYear}.tif')
    expect(mapStageSource).not.toContain('Not counted in this region.')
    expect(mapStageSource).toContain("quarryScopePixelAlpha(code, selectedRegionId, 'inside-plus-3km', regionIds)")
  })

  it('uses full-width year and note blocks with the Nearby definition available on demand', () => {
    expect(habitatLossSource).toContain('className="habitat-loss-wide-copy"')
    expect(habitatLossSource).toContain('className="habitat-loss-year-picker"')
    expect(habitatLossSource).toContain('<summary>Nearby definition</summary>')
    expect(habitatLossSource).toContain('className="habitat-loss-caution"')
  })
})
