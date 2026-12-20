import { describe, expect, it } from 'vitest'
import {
  applyProgrammaticMapYear,
  initialYearSelections,
  proposeMapYearChange,
  proposePairChange,
  resolveYearSharePrompt,
} from './CompareContext'

describe('per-tab year sharing', () => {
  it('allows early imagery years in compare pairs but clamps analysis map years', () => {
    const pairResult = proposePairChange(initialYearSelections(), 'policy', { baseline: 2000, current: 2012 })
    expect(pairResult.state.pairs.policy).toEqual({ baseline: 2000, current: 2012 })

    const mapResult = proposeMapYearChange(initialYearSelections(), 'report', 2010)
    expect(mapResult.state.mapYears.report).toBe(2017)
  })

  it('allows early single years on Habitat loss and Fragmentation only', () => {
    const habitatYear = proposeMapYearChange(initialYearSelections(), 'habitat-loss', 2015, true)
    expect(habitatYear.state.mapYears['habitat-loss']).toBe(2015)
    const fragmentationYear = proposeMapYearChange(initialYearSelections(), 'fragmentation', 2015, true)
    expect(fragmentationYear.state.mapYears.fragmentation).toBe(2015)
    const otherTab = proposeMapYearChange(initialYearSelections(), 'policy', 2015, true)
    expect(otherTab.state.mapYears.policy).toBe(2017)
  })

  it('keeps a shared early single year on Habitat loss and clamps other tabs', () => {
    const result = proposeMapYearChange(initialYearSelections(), 'habitat-loss', 2015, true)
    if (!result.prompt) throw new Error('Expected a share prompt')
    const shared = resolveYearSharePrompt(result.state, result.prompt, true)
    expect(shared.mapYears['habitat-loss']).toBe(2015)
    expect(shared.mapYears.fragmentation).toBe(2017)
    expect(shared.mapYears.policy).toBe(2017)
  })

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

  it('keeps analysis map years in range when an early pair is shared', () => {
    const result = proposePairChange(initialYearSelections(), 'habitat-loss', { baseline: 2000, current: 2012 })
    if (!result.prompt) throw new Error('Expected a share prompt')

    const shared = resolveYearSharePrompt(result.state, result.prompt, true)
    expect(Object.values(shared.pairs).every((pair) => pair.baseline === 2000 && pair.current === 2012)).toBe(true)
    expect(Object.values(shared.mapYears).every((year) => year === 2025)).toBe(true)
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
