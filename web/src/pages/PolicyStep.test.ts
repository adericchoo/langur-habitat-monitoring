import { describe, expect, it, vi } from 'vitest'
import policyStepSource from './PolicyStep.tsx?raw'
import {
  loadPolicyPair,
  missingRegionBriefMessage,
  missingRegionShortNote,
  MISSING_REGION_HOW_TO_READ,
  policySourceLinks,
  POLICY_GRADE_NOTE,
  POLICY_SHORT_CAVEAT,
  policyBriefForRegion,
  policySiteIdForRegion,
  suspectedPatchCountLabel,
} from './PolicyStep'

const regionMappings = [
  ['pu-luong', 'Pu Luong Karst', 'pu-luong-karst'],
  ['cuc-phuong', 'Cuc Phuong', 'cuc-phuong'],
  ['hoa-lu-trang-an', 'Hoa Lu / Trang An', 'hoa-lu-trang-an'],
  ['tam-diep', 'Tam Diep', 'tam-diep-forest-nb'],
  ['huong-son-lac-thuy', 'Huong Son – Lac Thuy', 'huong-son-lac-thuy'],
  ['kim-bang', 'Kim Bang', 'kim-bang'],
  ['van-long-dong-tam', 'Van Long NR – Dong Tam', 'van-long-dong-tam'],
] as const

describe('PolicyStep region and pair handling', () => {
  it('does not fetch an unsupported early-year pair or show another pair\'s policy brief', () => {
    expect(policyStepSource).toContain('if (!analysisAvailable) return')
    expect(policyStepSource).toContain('Not available for this year.')
  })

  it.each(regionMappings)('maps Step 00 %s to brief site %s', (id, name, siteId) => {
    expect(policySiteIdForRegion({ id, name, kind: 'predefined' })).toBe(siteId)
  })

  it('does not fall back to a brief from a different region', () => {
    const region = { id: 'pu-luong', name: 'Pu Luong Karst', kind: 'predefined' }
    const briefs = [{ site_id: 'tam-diep-forest-nb' }] as unknown as
      Parameters<typeof policyBriefForRegion>[0]

    expect(policyBriefForRegion(briefs, region)).toBeUndefined()
  })

  it('explains that a missing scored hotspot is not zero risk', () => {
    expect(missingRegionBriefMessage('Pu Luong Karst', 2017, 2025)).toBe(
      'No hotspot near Pu Luong Karst in this comparison (2017→2025). This does not mean zero risk.',
    )
  })

  it('provides the requested always-visible note and expandable explanation for a missing brief', () => {
    expect(missingRegionShortNote('Pu Luong Karst', 2017, 2025)).toBe(
      'Land-cover change was detected in the wider landscape between these two maps (2017→2025). None of it was within 1 km of the Pu Luong Karst study area, so the screening set it aside and there is no policy brief to show. This does not mean the area is risk-free. Changes smaller than 0.5 ha, and changes more than 1 km away, are not assessed. Try a different pair of years.',
    )
    expect(MISSING_REGION_HOW_TO_READ).toBe(
      'Policy briefs are created only for sites where the screening step finds a suspected land-cover change between the two maps you chose. For this pair of years none was found at this site, so there is nothing to match to a policy option. This is not evidence that the forest was untouched. The screening ignores very small changes and looks only within a set distance of each site. Whether a change is detected also depends on the two years you compare, so a site can show a brief for one pair and none for another. Compare a different pair of years or check the other sites listed. A brief, or the lack of one, is a screening result for reviewers and not a finding.',
    )
  })

  it('keeps suspected in patch totals and summary labels', () => {
    expect(suspectedPatchCountLabel(1)).toBe('1 suspected patch')
    expect(suspectedPatchCountLabel(4)).toBe('4 suspected patches')
  })

  it('keeps the short SVW caveat visible and explains what grades mean', () => {
    expect(POLICY_SHORT_CAVEAT).toContain('SVW reviews every brief before use.')
    expect(POLICY_GRADE_NOTE).toContain('status of prerequisites')
    expect(POLICY_GRADE_NOTE).toContain('not probabilities')
  })

  it('returns the unavailable result when the pair request fails', async () => {
    const request = vi.fn().mockRejectedValue(new Error('network failure'))
    const result = await loadPolicyPair(
      '/dev/policy-briefs-2017-2025.json',
      new AbortController().signal,
      request as typeof fetch,
    )

    expect(result).toBeNull()
  })
})

describe('Policy selected-region area summary', () => {
  it('uses the new display label while keeping the saved area and patch values', () => {
    expect(policyStepSource).toContain('<SummaryTile label="Possible change area" value={`${brief.patches.area_ha} ha`} />')
    expect(policyStepSource).not.toContain('label="Suspected area"')
    expect(policyStepSource).toContain('<SummaryTile label="Suspected patches" value={String(brief.patches.count)} />')
    expect(policyStepSource).not.toContain('where the map comparison suggests land cover may have changed')
    expect(policyStepSource).not.toContain('combined mapped area')
    expect(policyStepSource).not.toContain('not field-confirmed clearing or proof that all')
  })
})

describe('Policy pin source links', () => {
  it('saves the passage URL for quoted sources, PDF page for paginated sources, and plain URL otherwise', () => {
    const saved = policySourceLinks([
      {
        title: 'Quoted law', url: 'https://example.test/law', locator: 'Article 37',
        quote: 'buffer-zone rules', checked: '2026-12-01',
      },
      {
        title: 'PDF order', url: 'https://example.test/order.pdf', locator: 'page 4',
        quote: 'Order excerpt', checked: '2026-12-01', page: 4,
      },
      {
        title: 'News article', url: 'https://example.test/news', locator: 'Article',
        quote: '', checked: '2026-12-01',
      },
    ])

    expect(saved).toEqual([
      { title: 'Quoted law', url: 'https://example.test/law#:~:text=buffer%2Dzone%20rules', locator: 'Article 37' },
      { title: 'PDF order', url: 'https://example.test/order.pdf#page=4', locator: 'page 4' },
      { title: 'News article', url: 'https://example.test/news', locator: 'Article' },
    ])
    expect(saved.map((source) => Object.keys(source).sort())).toEqual([
      ['locator', 'title', 'url'], ['locator', 'title', 'url'], ['locator', 'title', 'url'],
    ])
  })
})
