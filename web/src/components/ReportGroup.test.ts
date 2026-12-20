import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ReportGroup, { groupReportItems } from './ReportGroup'

describe('ReportGroup pinned rows', () => {
  it('groups matching layer, area, and period together and splits differing areas', () => {
    const items = [
      { label: 'Area remaining', value: '2,458 ha', layer: 'Forest', area: 'All regions (overall)', period: '2017 to 2025' },
      { label: 'Cleared', value: '149 ha', layer: 'Forest', area: 'All regions (overall)', period: '2017 to 2025' },
      { label: 'Gross loss', value: '21 ha', layer: 'Forest', area: 'Pu Luong Karst', period: '2017 to 2025' },
    ]
    const groups = groupReportItems(items)
    const markup = renderToStaticMarkup(createElement(ReportGroup, {
      title: 'Habitat loss',
      items,
    }))

    expect(groups).toHaveLength(2)
    expect(groups[0].items).toHaveLength(2)
    expect(groups[1].area).toBe('Pu Luong Karst')
    expect(markup.match(/Forest · All regions \(overall\) · 2017 to 2025/g)).toHaveLength(1)
    expect(markup).toContain('2 pinned')
    expect(markup).toContain('1 pinned')
    expect(markup).toContain('Pu Luong Karst')
    expect(markup).toContain('Area remaining')
    expect(markup).toContain('2,458 ha')
  })

  it('shows a policy grade as the right-side row value', () => {
    const markup = renderToStaticMarkup(createElement(ReportGroup, {
      title: 'Policy',
      items: [{ label: 'Example option', status: 'Conditions to confirm first', layer: 'Policy option', area: 'Tam Diep', period: '2018 to 2024' }],
    }))

    expect(markup).toContain('Example option')
    expect(markup).toContain('Conditions to confirm first')
    expect(markup).toContain('Policy option · Tam Diep · 2018 to 2024')
  })

  it('renders a cross-source notice above the pinned figures', () => {
    const notice = '2000–2016 maps use 30 m Landsat-derived land cover, resampled to the app grid. 2017–2025 maps use a different 10 m source. Differences between the two may reflect the change of source and classification, not only real change on the ground. Treat these figures as indicative, not as validated change estimates.'
    const markup = renderToStaticMarkup(createElement(ReportGroup, {
      title: 'Compare',
      items: [{ label: 'Forest gross loss', value: '42 ha', layer: 'Forest', area: 'Kim Bang', period: '2016 to 2017', notice }],
    }))
    expect(markup.indexOf(notice)).toBeLessThan(markup.indexOf('42 ha'))
    expect(markup).toContain('role="note"')
  })
})
