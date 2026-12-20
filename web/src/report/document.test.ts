import { describe, expect, it } from 'vitest'
import { buildReportDocument } from './document'
import type { PinnedItem } from './pins'
import { buildModelConfidenceReport } from './modelConfidence'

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
  it('captures the selected region when generated and updates it only on regeneration', () => {
    let selectedRegion = 'Kim Bang'
    const first = buildReportDocument([item], new Date('2026-12-14T00:00:00Z'), undefined, selectedRegion)
    selectedRegion = 'Overall · landscape'
    expect(first.selectedRegion).toBe('Kim Bang')
    expect(first.areas).toEqual(['Example site'])
    const regenerated = buildReportDocument([item], new Date('2026-12-14T00:01:00Z'), undefined, selectedRegion)
    expect(regenerated.selectedRegion).toBe('Overall · landscape')
    expect(buildReportDocument([item])).not.toHaveProperty('selectedRegion')
  })

  it('carries saved source URLs and locators into the report data-sources list', () => {
    const report = buildReportDocument([item], new Date('2026-12-13T00:00:00Z'))

    expect(report.sources).toEqual([
      { label: 'Primary source — Article 4', url: 'https://example.test/primary' },
      { label: 'Additional source — Section 2', url: 'https://example.test/additional' },
    ])
  })

  it('keeps different passage fragments distinct and deduplicates an identical link', () => {
    const shared = { title: 'Decree', url: 'https://example.test/law#:~:text=Article%2037', locator: 'Article 37' }
    const otherPassage = { ...shared, url: 'https://example.test/law#:~:text=Article%2026', locator: 'Article 26' }
    const report = buildReportDocument([
      { ...item, sourceLinks: [shared, otherPassage] },
      { ...item, id: 'policy:second', sourceLinks: [shared] },
    ])

    expect(report.sources).toEqual([
      { label: 'Decree — Article 37', url: shared.url },
      { label: 'Decree — Article 26', url: otherPassage.url },
    ])
  })

  it('keeps legacy source strings as plain report text when no URLs were pinned', () => {
    const legacy = { ...item, sourceLinks: undefined, source: 'Legacy source title' }
    expect(buildReportDocument([legacy]).sources).toEqual([{ label: 'Legacy source title' }])
  })

  it('copies the exact optional fit text and leaves older policy pins without it', () => {
    const fit = 'Exact saved explanation, including punctuation.\nAnd a second line.'
    const current = buildReportDocument([{ ...item, fit }])
    expect(current.sections[0].findings[0].fit).toBe(fit)

    const older = buildReportDocument([item])
    expect(older.sections[0].findings[0]).not.toHaveProperty('fit')
  })

  it('keeps the image shape and per-image approval filter unchanged', () => {
    const image = {
      url: 'data:image/png;base64,AA', alt: 'Example map',
      caption: 'Example caption', approvedForReport: true as const,
    }
    const approved = buildReportDocument([{ ...item, image }], new Date('2026-12-13T00:00:00Z'), image)
    expect(Object.keys(approved.sections[0].findings[0].image ?? {}).sort()).toEqual(
      ['url', 'alt', 'caption', 'approvedForReport'].sort(),
    )
    expect(approved.sections[0].findings[0].image).toEqual(image)
    expect(approved.overviewImage).toEqual(image)

    const notApproved = { ...image, approvedForReport: false } as unknown as typeof image
    const rejected = buildReportDocument([{ ...item, image: notApproved }], new Date('2026-12-13T00:00:00Z'), notApproved)
    expect(rejected.sections[0].findings[0].image).toBeUndefined()
    expect(rejected.overviewImage).toBeUndefined()
  })

  it('adds model confidence to new report payloads while preserving older payloads', () => {
    const confidence = buildModelConfidenceReport([2011, 2025], undefined)
    const current = buildReportDocument([item], new Date('2026-12-13T00:00:00Z'), undefined, 'Example site', confidence)
    expect(current.modelConfidence?.years.map(({ label, year }) => [label, year])).toEqual([
      ['Earlier', 2011], ['Later', 2025],
    ])
    expect(current.sections[0].findings[0].id).toBe(item.id)

    const older = buildReportDocument([item])
    expect(older).not.toHaveProperty('modelConfidence')
  })
})
