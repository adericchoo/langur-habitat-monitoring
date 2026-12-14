import { describe, expect, it } from 'vitest'
import { mapYearFromNewPins, type PinnedItem } from './pins'
import { toRow } from '../pages/ReportStep'

function pin(id: string, period: PinnedItem['period'], step = 'policy'): PinnedItem {
  return {
    id,
    step,
    label: 'Example pin',
    period,
    area: 'Example area',
    source: 'Example source',
    validation: 'screening',
    limitations: '',
  }
}

describe('mapYearFromNewPins', () => {
  it('selects the later year of the most recently added pin with a period', () => {
    const current = [pin('first', { start: 2017, end: 2021 }), pin('latest', { start: 2018, end: 2024 })]

    expect(mapYearFromNewPins(new Set(['first']), current)).toBe(2024)
  })

  it('does not change the year when an item is unpinned or has no period', () => {
    expect(mapYearFromNewPins(new Set(['removed']), [])).toBeUndefined()
    expect(mapYearFromNewPins(new Set(), [pin('no-period', null)])).toBeUndefined()
  })

  it('keeps an existing manual year when the pinned items have not changed', () => {
    const existing = [pin('existing', { start: 2018, end: 2024 })]

    expect(mapYearFromNewPins(new Set(['existing']), existing)).toBeUndefined()
  })

  it('uses periods from non-policy pins too', () => {
    expect(mapYearFromNewPins(new Set(), [pin('fragmentation', { start: 2020, end: 2025 }, 'fragmentation')]))
      .toBe(2025)
  })
})

describe('ReportStep pinned policy row', () => {
  it('keeps the period and shows the grade chip status', () => {
    const row = toRow({
      ...pin('policy', { start: 2018, end: 2024 }),
      detail: 'Conditions to confirm first',
    })

    expect(row.period).toBe('2018 to 2024')
    expect(row.status).toBe('Conditions to confirm first')
  })
})
