import { describe, expect, it } from 'vitest'
import { buildPolicyLimitationsText, parsePolicyLimitations, safeSourceHref } from './policyDisplay'

describe('policy report display formatting', () => {
  it('removes the repeated grade from limitations and formats each Check condition separately', () => {
    expect(parsePolicyLimitations(
      'Conditions to confirm first. Check: Quarry licence: unknown; Closure plan: partial. Review the plan [1].',
      'Conditions to confirm first',
    )).toEqual({
      assumptions: [],
      checks: [
        { text: 'Quarry licence', status: 'Unknown' },
        { text: 'Closure plan', status: 'Partial' },
      ],
      note: 'Review the plan.',
    })
  })

  it('keeps ordinary limitation text unchanged after removing only its grade prefix', () => {
    expect(parsePolicyLimitations(
      'Ready to raise. Screening estimate; field verification is still needed.',
      'Ready to raise',
    )).toEqual({ assumptions: [], checks: [], note: 'Screening estimate; field verification is still needed.' })
  })

  it('carries assumed rows into the report limitations and renders them separately from checks', () => {
    const text = buildPolicyLimitationsText(
      'Conditions to confirm first',
      ['licence'],
      [
        { text: 'Deposit amount', status: 'unknown' },
        { text: 'Closure plan', status: 'partial' },
        { text: 'Permit', status: 'met' },
      ],
      'Review the plan before use.',
    )

    expect(text).toBe(
      'Conditions to confirm first. Assumed: Quarry licence status. Check: Deposit amount: unknown; Closure plan: partial; Permit: met. Review the plan before use.',
    )
    expect(parsePolicyLimitations(text)).toEqual({
      assumptions: ['Quarry licence status'],
      checks: [
        { text: 'Deposit amount', status: 'Unknown' },
        { text: 'Closure plan', status: 'Partial' },
        { text: 'Permit', status: 'Met' },
      ],
      note: 'Review the plan before use.',
    })
  })

  it('removes source-number markers from report limitations when their global mapping is ambiguous', () => {
    expect(parsePolicyLimitations('Review source [1] and the order [2].').note)
      .toBe('Review source and the order.')
  })

  it('links only HTTP and HTTPS source URLs', () => {
    expect(safeSourceHref('https://example.test/source')).toBe('https://example.test/source')
    expect(safeSourceHref('javascript:alert(1)')).toBeUndefined()
    expect(safeSourceHref('not a URL')).toBeUndefined()
  })
})
