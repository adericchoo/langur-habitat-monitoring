import { describe, expect, it } from 'vitest'
import { corridorStatusLabel } from './mapTokens'

describe('corridor status labels', () => {
  it('maps internal statuses to the user-facing corridor labels', () => {
    expect(corridorStatusLabel('intact')).toBe('Intact')
    expect(corridorStatusLabel('partial')).toBe('At risk')
    expect(corridorStatusLabel('lost')).toBe('Compromised')
  })
})
