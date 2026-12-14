import { describe, expect, it } from 'vitest'
import { habitatLossSiteIdForRegion } from './HabitatLossStep'
import { groupMetricSites } from '../report/metrics'
import type { SummaryMetric } from '../types/contract'

const row = (study_area: string, value: number): SummaryMetric => ({
  metric: 'effective_mesh_size', value, unit: 'ha', year_start: 2025, year_end: 2025,
  study_area, source_script: 'fragmentation_metrics_2025', limitations: 'screening',
})

const regionNames = [
  'Pu Luong Karst', 'Cuc Phuong', 'Hoa Lu / Trang An', 'Tam Diep',
  'Huong Son – Lac Thuy', 'Kim Bang', 'Van Long NR – Dong Tam',
]

const sites = groupMetricSites([
  row('All regions (overall)', 100), ...regionNames.map((name, index) => row(name, index + 1)),
])

describe('Fragmentation Step 00 site mapping', () => {
  it.each(regionNames)('maps %s to its matching site and data row', (name) => {
    const id = habitatLossSiteIdForRegion({ name, kind: 'predefined' }, sites)
    const site = sites.find((entry) => entry.id === id)
    expect(site?.name).toBe(name)
    expect(site?.metrics[0]).toEqual(row(name, regionNames.indexOf(name) + 1))
  })

  it('maps Overall to all-regions-overall and preserves its metric value', () => {
    const id = habitatLossSiteIdForRegion({ name: 'Overall · landscape', kind: 'overall' }, sites)
    const site = sites.find((entry) => entry.id === id)
    expect(id).toBe('all-regions-overall')
    expect(site?.metrics[0].value).toBe(100)
  })

  it('returns no site for an unmatched region so the step can use its overall fallback', () => {
    expect(habitatLossSiteIdForRegion({ name: 'Unmatched', kind: 'predefined' }, sites)).toBeUndefined()
  })

  it('retains the existing pin fields, selected area, metric value, period and source', () => {
    const site = sites.find((entry) => entry.name === 'Kim Bang')!
    const data = site.metrics[0]
    const pin = {
      id: `fragmentation:${data.year_end}:${site.id}:mesh`, step: 'fragmentation',
      label: 'Effective mesh size', value: String(data.value), unit: data.unit,
      detail: site.name, period: { start: data.year_end, end: data.year_end },
      area: site.name, source: data.source_script, validation: 'screening',
      limitations: data.limitations,
    }
    expect(pin).toMatchObject({ value: '6', area: 'Kim Bang', period: { start: 2025, end: 2025 }, source: 'fragmentation_metrics_2025' })
    expect(Object.keys(pin).sort()).toEqual(['area','detail','id','label','limitations','period','source','step','unit','validation','value'])
  })
})
