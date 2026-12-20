import { describe, expect, it } from 'vitest'
import {
  LOST_HABITAT_CLASSIFICATION_CAVEAT,
  lostHabitatScopeText,
  type LostHabitatProperties,
} from './lostHabitatOverlay'

const base: LostHabitatProperties = {
  driver: 'quarry',
  scope: 'inside-boundary',
  areaHa: 12.34,
  regionId: 'hoa-lu-trang-an',
}

describe('lost-habitat overlay callout copy', () => {
  it('names the current boundary for an inside blob', () => {
    expect(lostHabitatScopeText(base, 'Hoa Lu / Trang An'))
      .toBe("Inside Hoa Lu / Trang An's current boundary.")
  })

  it('hedges the baseline-patch link for an outside blob', () => {
    expect(lostHabitatScopeText({ ...base, scope: 'outside-boundary', linkedRegionId: 'kim-bang' }, 'Kim Bang'))
      .toBe("Outside current boundary. The baseline-patch link suggests it may be connected to Kim Bang's former forest.")
    expect(LOST_HABITAT_CLASSIFICATION_CAVEAT).toContain('may reflect map classification differences')
  })

  it('does not imply a regional link when the outside blob is unlinked', () => {
    expect(lostHabitatScopeText({ ...base, scope: 'outside-boundary', linkedRegionId: null }))
      .toBe('Outside current boundary. Not clearly connected to a protected-area forest.')
  })
})
