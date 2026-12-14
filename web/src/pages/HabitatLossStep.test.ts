import { describe, expect, it } from 'vitest'
import habitatLossSource from './HabitatLossStep.tsx?raw'
import { habitatLossSiteIdForRegion } from './HabitatLossStep'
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
    expect(habitatLossSource).toContain('Mean annual gross loss rate · ${ys}–${y}')
    expect(habitatLossSource).toContain('spec.label(noun, metricRow.year_start, metricRow.year_end)')
    expect(habitatLossSource).toContain('value={fmt(metricRow.value)}')
  })
})

describe('Habitat loss map-year display', () => {
  it('omits the two subtitle notes while retaining the map-year control and metric data periods', () => {
    expect(habitatLossSource).not.toContain('Driver overlay ·')
    expect(habitatLossSource).not.toContain('Numbers below cover')
    expect(habitatLossSource).toContain('aria-label="Display year"')
    expect(habitatLossSource).toContain('value={year}')
    expect(habitatLossSource).toContain('onChange={(e) => setYear(Number(e.target.value))}')
    expect(habitatLossSource).toContain('value={fmt(metricRow.value)}')
    expect(habitatLossSource).toContain('${ys}–${y} snapshot')
    expect(habitatLossSource).toContain('yearStart: row?.year_start')
    expect(habitatLossSource).toContain('yearEnd: row?.year_end')
    expect(habitatLossSource).toContain('Loss by driver · {drivers[0]?.yearStart')
  })
})
