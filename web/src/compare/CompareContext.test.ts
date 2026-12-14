import { describe, expect, it } from 'vitest'
import {
  applyProgrammaticMapYear,
  initialYearSelections,
  proposePairChange,
  resolveYearSharePrompt,
} from './CompareContext'

describe('per-tab year sharing', () => {
  it('asks to share a manually changed pair and updates only that tab first', () => {
    const result = proposePairChange(initialYearSelections(), 'policy', { baseline: 2017, current: 2021 })

    expect(result.prompt).toEqual({
      kind: 'pair',
      tab: 'policy',
      pair: { baseline: 2017, current: 2021 },
    })
    expect(result.state.pairs.policy).toEqual({ baseline: 2017, current: 2021 })
    expect(result.state.pairs['habitat-loss']).toEqual({ baseline: 2017, current: 2025 })
  })

  it('applies Yes to all five tabs, including their single-year map displays', () => {
    const result = proposePairChange(initialYearSelections(), 'policy', { baseline: 2017, current: 2021 })
    if (!result.prompt) throw new Error('Expected a share prompt')

    const shared = resolveYearSharePrompt(result.state, result.prompt, true)
    expect(Object.values(shared.pairs).every((pair) => pair.baseline === 2017 && pair.current === 2021)).toBe(true)
    expect(Object.values(shared.mapYears).every((year) => year === 2021)).toBe(true)
    expect(shared.pairs['habitat-loss'].baseline).toBe(2017)
    expect(shared.pairs.fragmentation.current).toBe(2021)
    expect(shared.pairs['habitat-risk'].current).toBe(2021)
    expect(shared.pairs.policy.current).toBe(2021)
    expect(shared.pairs.report.current).toBe(2021)
  })

  it('applies No only to the tab that changed', () => {
    const result = proposePairChange(initialYearSelections(), 'policy', { baseline: 2018, current: 2024 })
    if (!result.prompt) throw new Error('Expected a share prompt')

    const local = resolveYearSharePrompt(result.state, result.prompt, false)
    expect(local.pairs.policy).toEqual({ baseline: 2018, current: 2024 })
    expect(local.pairs['habitat-risk']).toEqual({ baseline: 2017, current: 2025 })
    expect(local.mapYears.policy).toBe(2025)
    expect(local.mapYears['habitat-loss']).toBe(2025)
  })

  it('applies app-driven year changes without creating a prompt', () => {
    const result = applyProgrammaticMapYear(initialYearSelections(), 'report', 2024)

    expect(result.prompt).toBeNull()
    expect(result.state.mapYears.report).toBe(2024)
    expect(result.state.mapYears['habitat-loss']).toBe(2025)
  })
})
