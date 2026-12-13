import { deepLink } from '../lib/deepLink'

export interface PolicyCondition {
  text: string
  status: 'met' | 'partial' | 'not_met' | 'unknown' | string
  note?: string
}

export interface PolicyCitation {
  title: string
  url: string
  locator: string
  quote?: string
  checked?: string
  deep_url?: string
  page?: number
}

/** Prefer the ordered multi-source field; accept the older single-source field
 *  when a saved pair predates `sources[]`. The source records are returned as-is. */
export function resolvePolicySources(sources: unknown, legacySource?: unknown): PolicyCitation[] {
  if (Array.isArray(sources)) {
    const valid = sources.filter(isPolicyCitation)
    if (valid.length > 0) return valid
  }
  return isPolicyCitation(legacySource) ? [legacySource] : []
}

function isPolicyCitation(value: unknown): value is PolicyCitation {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.title === 'string' && typeof record.url === 'string' &&
    typeof record.locator === 'string'
}

export interface PolicyBoxProps {
  name: string
  /** Country of the cited policy or precedent. */
  country: string
  description: string
  source: string
  sources?: PolicyCitation[]
  gradeLabel?: string
  howItFits: string
  limitations: string
  conditions?: PolicyCondition[]
  assumed?: string[]
  pinned?: boolean
  onTogglePin?: () => void
}

/** A policy screening brief. The card presents saved content without scoring
 *  or endorsing the option; pin behavior is supplied by the caller. */
export default function PolicyBox({
  name,
  country,
  description,
  source,
  sources,
  gradeLabel,
  howItFits,
  limitations,
  conditions = [],
  assumed = [],
  pinned = false,
  onTogglePin,
}: PolicyBoxProps) {
  const orderedConditions = [...conditions].sort((a, b) => conditionOrder(a.status) - conditionOrder(b.status))

  const sourceList = sources ?? []
  const firstSource = sourceList[0]

  return (
    <article className="rounded-card border border-brd bg-card p-3 font-sans text-ink sm:p-4">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2">
        <h3 className="min-w-0 break-words text-base font-bold leading-snug text-navy">{name}</h3>
        <button
          type="button"
          onClick={onTogglePin}
          aria-pressed={pinned}
          className={[
            'shrink-0 rounded-pill px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2',
            pinned ? 'bg-teal-tint text-navy' : 'border border-brd text-navy hover:bg-teal-tint',
          ].join(' ')}
        >
          {pinned ? 'Pinned' : <><span className="mr-1 text-teal" aria-hidden="true">●</span>Add</>}
        </button>
        <div className="col-span-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 text-sm leading-snug text-secondary">
          {gradeLabel && <>
            <span className="text-[0.68rem] font-semibold uppercase tracking-wide">Precondition status</span>
            <span className="font-semibold text-navy">{gradeLabel}</span>
          </>}
          <span aria-hidden="true">·</span>
          <span>{country}</span>
        </div>
      </header>

      <section className="mt-3 rounded-card bg-offwhite p-2.5" aria-label="Primary source">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1 text-xs leading-snug">
          <span className="shrink-0 font-semibold text-secondary">Source:</span>
        {firstSource ? <>
          <a href={deepLink(firstSource)} target="_blank" rel="noopener noreferrer" title={firstSource.title}
            className="min-w-0 break-words font-semibold text-navy underline decoration-teal underline-offset-2 hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
            {firstSource.title}
          </a>
          <span className="text-secondary"> — {firstSource.locator}</span>
          {sourceList.length > 1 && <span className="shrink-0 text-secondary">+{sourceList.length - 1} more</span>}
        </> : <span className="min-w-0 truncate text-secondary" title={source}>{source}</span>}
        </div>
        {sourceList.length > 0 && <details className="mt-2 border-t border-brd pt-2 text-xs text-secondary">
          <summary className="cursor-pointer font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">Sources</summary>
          <ul className="mt-2 space-y-2">
            {sourceList.map((item, index) => <li key={`${item.url}-${index}`} className="break-words leading-relaxed">
              <a href={deepLink(item)} target="_blank" rel="noopener noreferrer" className="font-semibold text-navy underline decoration-teal underline-offset-2 hover:text-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
                {item.title}
              </a>
              <span> — {item.locator}</span>
            </li>)}
          </ul>
        </details>}
      </section>

      <section className="mt-3">
        <h4 className="text-sm font-semibold text-navy">Option context</h4>
        <p className="mt-1 text-sm leading-relaxed text-ink">{description}</p>
      </section>

      <section className="mt-4">
        <h4 className="text-sm font-semibold text-navy">How it fits</h4>
        <p className="mt-1 text-sm leading-relaxed text-ink">{howItFits}</p>
      </section>

      <section className="mt-4 border-t border-brd pt-3">
        <h4 className="text-sm font-semibold text-navy">Limitations</h4>
        {assumed.length > 0 && <ul className="mt-1">
          {assumed.map((item) => <li key={item} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 border-b border-brd py-2 text-sm leading-snug">
            <span className="text-xs font-semibold text-secondary">Assumed</span>
            <span>{assumptionLabel(item)}</span>
          </li>)}
        </ul>}
        {orderedConditions.length > 0 && <ul className="mt-1">
          {orderedConditions.map((condition, index) => <li key={`${condition.text}-${index}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 border-b border-brd py-2 text-sm leading-snug">
            <span className="text-xs font-semibold text-secondary">{conditionLabel(condition.status)}</span>
            <span>{condition.text}</span>
            {condition.note && <span className="col-start-2 text-secondary">{condition.note}</span>}
          </li>)}
        </ul>}
        <p className="mt-2 text-xs font-semibold text-secondary">Note</p>
        <p className="mt-1 text-sm leading-relaxed text-ink">{limitations}</p>
      </section>

    </article>
  )
}

function conditionOrder(status: string) {
  if (status === 'not_met') return 0
  if (status === 'unknown') return 1
  if (status === 'partial') return 2
  return 3
}

function conditionLabel(status: string) {
  if (status === 'not_met' || status === 'unmet') return 'Unmet'
  if (status === 'unknown') return 'Unknown'
  if (status === 'partial') return 'Partial'
  if (status === 'met') return 'Met'
  if (status === 'assumed') return 'Assumed'
  return 'Unknown'
}

function assumptionLabel(value: string) {
  if (value === 'licence') return 'Quarry licence status'
  return value.split('_').join(' ')
}
