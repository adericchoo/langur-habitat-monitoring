import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  availableCompareYears,
  clampAnalysisYear,
  clampCompareYear,
  DEFAULT_BASELINE_YEAR,
  DEFAULT_CURRENT_YEAR,
  hasAnnualAnalysisData,
} from '../samples/compareYears'

export type YearTab = 'habitat-loss' | 'fragmentation' | 'habitat-risk' | 'policy' | 'report'
type YearPair = { baseline: number; current: number }

export interface YearSelections {
  pairs: Record<YearTab, YearPair>
  mapYears: Record<YearTab, number>
}

export type YearSharePrompt =
  | { kind: 'pair'; tab: YearTab; pair: YearPair }
  | { kind: 'single'; tab: YearTab; year: number }

type ChangeResult = { state: YearSelections; prompt: YearSharePrompt | null }

const YEAR_TABS: YearTab[] = ['habitat-loss', 'fragmentation', 'habitat-risk', 'policy', 'report']

export function initialYearSelections(): YearSelections {
  const pair = {
    baseline: clampAnalysisYear(DEFAULT_BASELINE_YEAR),
    current: clampAnalysisYear(DEFAULT_CURRENT_YEAR),
  }
  return {
    pairs: {
      'habitat-loss': { ...pair },
      fragmentation: { ...pair },
      'habitat-risk': { ...pair },
      policy: { ...pair },
      report: { ...pair },
    },
    mapYears: {
      'habitat-loss': DEFAULT_CURRENT_YEAR,
      fragmentation: DEFAULT_CURRENT_YEAR,
      'habitat-risk': DEFAULT_CURRENT_YEAR,
      policy: DEFAULT_CURRENT_YEAR,
      report: DEFAULT_CURRENT_YEAR,
    },
  }
}

/** Apply a manual pair edit locally and produce the confirmation prompt. */
export function proposePairChange(state: YearSelections, tab: YearTab, pair: YearPair): ChangeResult {
  pair = {
    baseline: clampCompareYear(pair.baseline),
    current: clampCompareYear(pair.current),
  }
  pair = orderPair(pair.baseline, pair.current, availableCompareYears)
  const current = state.pairs[tab]
  if (current.baseline === pair.baseline && current.current === pair.current) {
    return { state, prompt: null }
  }
  return {
    state: { ...state, pairs: { ...state.pairs, [tab]: pair } },
    prompt: { kind: 'pair', tab, pair },
  }
}

/** Apply a manual single-year edit locally and produce the confirmation prompt. */
export function proposeMapYearChange(
  state: YearSelections,
  tab: YearTab,
  year: number,
  allowHistorical = false,
): ChangeResult {
  year = allowHistorical && (tab === 'habitat-loss' || tab === 'fragmentation')
    ? clampCompareYear(year)
    : clampAnalysisYear(year)
  if (state.mapYears[tab] === year) return { state, prompt: null }
  return {
    state: { ...state, mapYears: { ...state.mapYears, [tab]: year } },
    prompt: { kind: 'single', tab, year },
  }
}

/** Programmatic changes update only their target tab and never request sharing. */
export function applyProgrammaticMapYear(state: YearSelections, tab: YearTab, year: number): ChangeResult {
  year = clampAnalysisYear(year)
  if (state.mapYears[tab] === year) return { state, prompt: null }
  return {
    state: { ...state, mapYears: { ...state.mapYears, [tab]: year } },
    prompt: null,
  }
}

/** A Yes response copies the manually selected kind of year to every tab. */
export function resolveYearSharePrompt(
  state: YearSelections,
  prompt: YearSharePrompt,
  shareWithAll: boolean,
): YearSelections {
  if (!shareWithAll) return state
  if (prompt.kind === 'pair') {
    const pairs = { ...state.pairs }
    const mapYears = { ...state.mapYears }
    for (const tab of YEAR_TABS) {
      pairs[tab] = { ...prompt.pair }
      // A map-only early pair must not become an analysis tab's single-map year.
      if (hasAnnualAnalysisData(prompt.pair.current)) mapYears[tab] = prompt.pair.current
    }
    return { ...state, pairs, mapYears }
  }
  const mapYears = { ...state.mapYears }
  for (const tab of YEAR_TABS) {
    mapYears[tab] = tab === prompt.tab ? prompt.year : clampAnalysisYear(prompt.year)
  }
  return { ...state, mapYears }
}

function scopeFromPath(pathname: string): YearTab {
  const slug = pathname.replace(/^\//, '').split('/')[0]
  return YEAR_TABS.includes(slug as YearTab) ? slug as YearTab : 'habitat-loss'
}

/** Shared comparison mode, with independent year values for each analysis tab. */
interface CompareStore {
  compareOn: boolean
  setCompareOn: (on: boolean) => void
  years: YearSelections
  setYears: (next: YearSelections) => void
  setProgrammaticMapYear: (tab: YearTab, year: number) => void
  requestPairChange: (tab: YearTab, pair: YearPair) => void
  requestMapYearChange: (tab: YearTab, year: number, allowHistorical?: boolean) => void
  availableYears: number[]
  resolvePrompt: (shareWithAll: boolean) => void
  pendingPrompt: (YearSharePrompt & { opener: HTMLElement | null }) | null
}

const CompareContext = createContext<CompareStore | null>(null)

/** Order a pair: distinct and ascending. If equal, nudge to a nearby year. */
function orderPair(a: number, b: number, years: number[]): YearPair {
  let lo = a
  let hi = b
  if (lo === hi) {
    const alt = [...years]
      .sort((y1, y2) => Math.abs(y1 - hi) - Math.abs(y2 - hi))
      .find((y) => y !== hi) ?? hi
    hi = alt
  }
  return lo <= hi ? { baseline: lo, current: hi } : { baseline: hi, current: lo }
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const [compareOn, setCompareOn] = useState(false)
  const [years, setYears] = useState<YearSelections>(initialYearSelections)
  const yearsRef = useRef(years)
  const [pendingPrompt, setPendingPrompt] = useState<(YearSharePrompt & { opener: HTMLElement | null }) | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  const captureOpener = () => typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null

  const requestPairChange = useCallback((tab: YearTab, pair: YearPair) => {
    const result = proposePairChange(yearsRef.current, tab, pair)
    if (!result.prompt) return
    yearsRef.current = result.state
    setYears(result.state)
    const opener = captureOpener()
    restoreFocusRef.current = opener
    setPendingPrompt({ ...result.prompt, opener })
  }, [])

  const requestMapYearChange = useCallback((tab: YearTab, year: number, allowHistorical = false) => {
    const result = proposeMapYearChange(yearsRef.current, tab, year, allowHistorical)
    if (!result.prompt) return
    yearsRef.current = result.state
    setYears(result.state)
    const opener = captureOpener()
    restoreFocusRef.current = opener
    setPendingPrompt({ ...result.prompt, opener })
  }, [])

  const setProgrammaticMapYear = useCallback((tab: YearTab, year: number) => {
    const next = applyProgrammaticMapYear(yearsRef.current, tab, year).state
    if (next === yearsRef.current) return
    yearsRef.current = next
    setYears(next)
  }, [])

  const resolvePrompt = useCallback((shareWithAll: boolean) => {
    if (!pendingPrompt) return
    const next = resolveYearSharePrompt(yearsRef.current, pendingPrompt, shareWithAll)
    if (next !== yearsRef.current) {
      yearsRef.current = next
      setYears(next)
    }
    setPendingPrompt(null)
  }, [pendingPrompt])

  useEffect(() => {
    if (pendingPrompt || !restoreFocusRef.current) return
    const opener = restoreFocusRef.current
    restoreFocusRef.current = null
    if (opener.isConnected) opener.focus()
  }, [pendingPrompt])

  const value = useMemo<CompareStore>(() => ({
    compareOn,
    setCompareOn,
    years,
    setYears,
    setProgrammaticMapYear,
    requestPairChange,
    requestMapYearChange,
    availableYears: availableCompareYears,
    resolvePrompt,
    pendingPrompt,
  }), [compareOn, years, setProgrammaticMapYear, requestPairChange, requestMapYearChange, resolvePrompt, pendingPrompt])

  return <CompareContext.Provider value={value}>
    {children}
    {pendingPrompt && <YearShareDialog prompt={pendingPrompt} onResolve={resolvePrompt} />}
  </CompareContext.Provider>
}

function YearShareDialog({ prompt, onResolve }: {
  prompt: YearSharePrompt
  onResolve: (shareWithAll: boolean) => void
}) {
  const yesRef = useRef<HTMLButtonElement>(null)
  const noRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { yesRef.current?.focus() }, [])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onResolve(false)
    } else if (event.key === 'Tab') {
      const active = document.activeElement
      if (event.shiftKey && active === yesRef.current) {
        event.preventDefault()
        noRef.current?.focus()
      } else if (!event.shiftKey && active === noRef.current) {
        event.preventDefault()
        yesRef.current?.focus()
      }
    }
  }

  const question = prompt.kind === 'pair'
    ? `Show ${prompt.pair.baseline}→${prompt.pair.current} in the other tabs too?`
    : `Show ${prompt.year} in the other tabs too?`

  return <div className="fixed inset-0 z-[100] grid place-items-center bg-navy/40 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="year-share-question"
      onKeyDown={handleKeyDown}
      className="w-full max-w-sm rounded-card border border-brd bg-card p-4 text-ink shadow-xl"
    >
      <p id="year-share-question" className="text-sm font-semibold text-navy">{question}</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <button
          ref={yesRef}
          type="button"
          onClick={() => onResolve(true)}
          className="rounded-pill bg-navy px-3 py-2 text-sm font-semibold text-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
        >
          Yes, all tabs
        </button>
        <button
          ref={noRef}
          type="button"
          onClick={() => onResolve(false)}
          className="rounded-pill border border-brd bg-card px-3 py-2 text-sm font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
        >
          No, only this tab
        </button>
      </div>
    </div>
  </div>
}

/** Shared via the app shell and year controls. */
interface ScopedCompareStore {
  compareOn: boolean
  setCompareOn: (on: boolean) => void
  baselineYear: number
  currentYear: number
  setBaselineYear: (year: number) => void
  setCurrentYear: (year: number) => void
  availableYears: number[]
  mapYear: number
  setMapYear: (year: number) => void
  setHabitatLossMapYear: (year: number) => void
  setMapYearFromApp: (year: number) => void
  setMapYearForTab: (tab: YearTab, year: number) => void
}

function useScopedCompare(): ScopedCompareStore | null {
  const store = useContext(CompareContext)
  const { pathname } = useLocation()
  if (!store) return null

  const tab = scopeFromPath(pathname)
  const pair = store.years.pairs[tab]
  const setBaselineYear = (year: number) => {
    store.requestPairChange(tab, orderPair(year, pair.current, store.availableYears))
  }
  const setCurrentYear = (year: number) => {
    store.requestPairChange(tab, orderPair(pair.baseline, year, store.availableYears))
  }
  const setMapYear = (year: number) => store.requestMapYearChange(tab, year, tab === 'fragmentation')
  const setHabitatLossMapYear = (year: number) => store.requestMapYearChange(tab, year, tab === 'habitat-loss')
  const setMapYearFromApp = (year: number) => store.setProgrammaticMapYear(tab, year)

  return {
    compareOn: store.compareOn,
    setCompareOn: store.setCompareOn,
    baselineYear: pair.baseline,
    currentYear: pair.current,
    setBaselineYear,
    setCurrentYear,
    availableYears: store.availableYears,
    mapYear: store.years.mapYears[tab],
    setMapYear,
    setHabitatLossMapYear,
    setMapYearFromApp,
    setMapYearForTab: store.setProgrammaticMapYear,
  }
}

/** Compare-years is a two-epoch diff used by Habitat loss and Fragmentation. */
export const COMPARE_STEPS = ['habitat-loss', 'fragmentation'] as const

export function stepSupportsCompare(slug: string): boolean {
  return (COMPARE_STEPS as readonly string[]).includes(slug)
}

export function useCompare(): ScopedCompareStore {
  const store = useScopedCompare()
  if (!store) throw new Error('useCompare must be used within a CompareProvider')
  return store
}

/** Sidebar may render outside CompareProvider on standalone routes such as Gallery. */
export function useCompareOptional(): ScopedCompareStore | null {
  return useScopedCompare()
}
