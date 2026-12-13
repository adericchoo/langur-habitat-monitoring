import { describe, expect, it } from 'vitest'
import { buildReportDocument } from './document'
import type { PinnedItem } from './pins'

const item: PinnedItem = {
  id: 'policy:2018-2024:site:group:case',
  step: 'policy',
  label: 'Example option',
  detail: 'Conditions to confirm first',
  period: { start: 2018, end: 2024 },
  area: 'Example site',
  source: 'Primary source (Article 4); Additional source (Section 2)',
  sourceLinks: [
    { title: 'Primary source', url: 'https://example.test/primary', locator: 'Article 4' },
    { title: 'Additional source', url: 'https://example.test/additional', locator: 'Section 2' },
  ],
  validation: 'screening',
  limitations: 'Conditions to confirm first. Check: Permit: unknown. Review permit [1].',
}

describe('report document source links', () => {
  it('carries saved source URLs and locators into the report data-sources list', () => {
    const report = buildReportDocument([item], new Date('2026-12-13T00:00:00Z'))

    expect(report.sources).toEqual([
      { label: 'Primary source — Article 4', url: 'https://example.test/primary' },
      { label: 'Additional source — Section 2', url: 'https://example.test/additional' },
    ])
  })

  it('keeps legacy source strings as plain report text when no URLs were pinned', () => {
    const legacy = { ...item, sourceLinks: undefined, source: 'Legacy source title' }
    expect(buildReportDocument([legacy]).sources).toEqual([{ label: 'Legacy source title' }])
  })
})
