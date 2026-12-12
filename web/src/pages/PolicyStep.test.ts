import { describe, expect, it, vi } from 'vitest'
import {
  loadPolicyPair,
  missingRegionBriefMessage,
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
      'No scored hotspot was available for Pu Luong Karst in this comparison (2017→2025); this does not mean zero risk.',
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
