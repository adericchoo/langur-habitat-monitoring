import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { QuarryBasis } from './quarryScope'

/** A pinned figure/intervention, captured at pin time with enough display data
 *  for the Report step (H2) to render it without reaching back into the source. */
export interface PinnedItem {
  /** Globally unique, e.g. "habitat-loss:kim-bang:remaining" or "policy:pfes". */
  id: string
  /** Step slug the item came from — H2 groups by this. */
  step: string
  label: string
  /** Metrics carry a value; policy interventions don't. */
  value?: string
  unit?: string
  /** Small secondary line: site name, risk level, country. */
  detail?: string
  /** Exact policy "How it fits" text, captured when the option is pinned. */
  fit?: string
  /** Reporting period represented by the finding; null when the source has no year. */
  period: { start: number; end: number } | null
  /** Public-facing, coarsened study-area label. */
  area: string
  /** Human-readable source or processing script for the pinned value. */
  source: string
  /** Optional source records carried through the UI so reports can link them. */
  sourceLinks?: Array<{ title: string; url: string; locator?: string }>
  /** Never infer validation from a score or the presence of pipeline data. */
  validation: 'sample' | 'screening' | 'validated'
  limitations: string
  /** New quarry findings record their display basis; absent means legacy inside-only. */
  quarryBasis?: QuarryBasis
  /** Add only imagery explicitly cleared for inclusion in a shared report. */
  image?: {
    url: string
    alt: string
    caption: string
    approvedForReport: true
  }
}

/** Map year to select when a pin action adds an item with a reporting period.
 *  Removals and additions without a period leave the current year unchanged. */
export function mapYearFromNewPins(
  previouslyPinnedIds: ReadonlySet<string>,
  currentItems: readonly PinnedItem[],
): number | undefined {
  const added = currentItems.filter((item) => !previouslyPinnedIds.has(item.id))
  const latestAdded = added[added.length - 1]
  return latestAdded?.period?.end
}

interface PinStore {
  items: PinnedItem[]
  overviewImage: PinnedItem['image'] | undefined
  setOverviewImage: (image: PinnedItem['image'] | undefined) => void
  isPinned: (id: string) => boolean
  /** Add the item if absent, remove it if already pinned (keyed by id). */
  toggle: (item: PinnedItem) => void
  setImage: (id: string, image: PinnedItem['image'] | undefined) => void
  count: number
}

const PinContext = createContext<PinStore | null>(null)

/** Holds the pinned items for the whole app. Mounted inside App (the layout
 *  route), which stays mounted across step navigation, so pins persist. */
export function PinProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<PinnedItem[]>([])
  const [overviewImage, setOverviewImage] = useState<PinnedItem['image']>()

  const toggle = useCallback((item: PinnedItem) => {
    setItems((prev) =>
      prev.some((p) => p.id === item.id)
        ? prev.filter((p) => p.id !== item.id)
        : [...prev, item],
    )
  }, [])

  const setImage = useCallback((id: string, image: PinnedItem['image'] | undefined) => {
    setItems((prev) => prev.map((item) => item.id === id ? { ...item, image } : item))
  }, [])

  const value = useMemo<PinStore>(
    () => ({
      items,
      overviewImage,
      setOverviewImage,
      isPinned: (id) => items.some((p) => p.id === id),
      toggle,
      setImage,
      count: items.length,
    }),
    [items, overviewImage, toggle, setImage],
  )

  return <PinContext.Provider value={value}>{children}</PinContext.Provider>
}

/** Access the shared pin store. Throws if used outside a PinProvider. */
export function usePins(): PinStore {
  const ctx = useContext(PinContext)
  if (!ctx) throw new Error('usePins must be used within a PinProvider')
  return ctx
}
