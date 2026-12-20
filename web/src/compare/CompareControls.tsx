import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useCompareOptional, stepSupportsCompare } from './CompareContext'

export const COMPARE_EARLY_SOURCE_NOTE = [
  '2000–2016: 30 m Landsat-derived land cover, resampled to the app grid.',
  '2017–2025: a different 10 m source.',
  'Differences between the two may reflect the source and classification change, not only real change on the ground.',
  'Treat these figures as indicative, not as validated change estimates.',
] as const

export function shouldShowCompareSourceNote(compareOn: boolean, baselineYear: number, currentYear: number): boolean {
  return compareOn && (baselineYear < 2017 || currentYear < 2017)
}

export function shouldShowCompareReadingNote(compareOn: boolean, dataLoaded: boolean): boolean {
  return compareOn && dataLoaded
}

/** The "Compare years" toggle + (when on) the Compare from/Compare to selects.
 *  Rendered in the Sidebar's FIXED (non-scrolling) band, but only on the steps
 *  that support compare-years (Habitat loss, Fragmentation) — a two-epoch
 *  land-cover diff has no meaning on the other steps, so the toggle is hidden
 *  there (and the shell map stays single-year). Returns null outside a
 *  CompareProvider (e.g. the standalone /gallery route). Options are filtered so
 *  baseline is always < current and the same year can't be picked twice. */
export default function CompareControls({ readingNoteReady = false }: { readingNoteReady?: boolean }) {
  const [sourceNoteOpen, setSourceNoteOpen] = useState(false)
  const [readingNoteOpen, setReadingNoteOpen] = useState(false)
  const ctx = useCompareOptional()
  const { pathname } = useLocation()
  if (!ctx) return null
  if (!stepSupportsCompare(pathname.replace(/^\//, ''))) return null

  const {
    compareOn,
    setCompareOn,
    baselineYear,
    currentYear,
    setBaselineYear,
    setCurrentYear,
    availableYears,
  } = ctx

  const descending = [...availableYears].sort((a, b) => b - a)
  const baselineOptions = descending.filter((y) => y < currentYear)
  const currentOptions = descending.filter((y) => y > baselineYear)
  const showSourceNote = shouldShowCompareSourceNote(compareOn, baselineYear, currentYear)
  const showReadingNote = shouldShowCompareReadingNote(compareOn, readingNoteReady)

  return (
    <div className="shrink-0 border-b border-brd bg-offwhite px-5 py-3">
      <div className="flex items-center justify-between gap-3">
        <span id="compare-years-label" className="text-sm font-semibold text-navy">
          Compare years
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={compareOn}
          aria-labelledby="compare-years-label"
          onClick={() => setCompareOn(!compareOn)}
          className={[
            'relative inline-flex h-6 w-11 shrink-0 items-center rounded-pill transition-colors',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal',
            compareOn ? 'bg-teal' : 'bg-navy-tint',
          ].join(' ')}
        >
          <span
            aria-hidden
            className={[
              'inline-block h-5 w-5 transform rounded-pill bg-card transition-transform',
              compareOn ? 'translate-x-5' : 'translate-x-0.5',
            ].join(' ')}
          />
        </button>
      </div>

      {compareOn && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <YearSelect
            label="Compare from"
            value={baselineYear}
            options={baselineOptions}
            onChange={setBaselineYear}
          />
          <YearSelect
            label="Compare to"
            value={currentYear}
            options={currentOptions}
            onChange={setCurrentYear}
          />
        </div>
      )}
      {(showSourceNote || showReadingNote) && <div className="mt-3 space-y-3">
        {showSourceNote && <div className="border-t border-brd pt-2">
          <button
            type="button"
            aria-expanded={sourceNoteOpen}
            aria-controls="compare-source-note-content"
            onClick={() => setSourceNoteOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <span>Data source note</span>
            <span aria-hidden="true" className="text-xs">{sourceNoteOpen ? '▾' : '▸'}</span>
          </button>
          <div id="compare-source-note-content" hidden={!sourceNoteOpen} className="pt-2 text-xs leading-relaxed text-secondary">
            <ul className="list-disc space-y-1 pl-5">
              {COMPARE_EARLY_SOURCE_NOTE.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
        </div>}
        {showReadingNote && <div className="border-t border-brd pt-2">
          <button
            type="button"
            aria-expanded={readingNoteOpen}
            aria-controls="compare-reading-note-content"
            onClick={() => setReadingNoteOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <span>How to read these figures</span>
            <span aria-hidden="true" className="text-xs">{readingNoteOpen ? '▾' : '▸'}</span>
          </button>
          <div id="compare-reading-note-content" hidden={!readingNoteOpen} className="pt-2 text-xs leading-relaxed text-secondary">
            <ul className="list-disc space-y-1 pl-5">
              <li>Class transitions are model estimates from pixels valid in both years.</li>
              <li>Gross loss and gain exclude switches between plain and karst forest. Area totals can still change because of those switches.</li>
              <li>Area uses latitude-adjusted pixel size.</li>
              <li>Independent validation is pending. These figures do not confirm clearing, quarry activity, or langur presence.</li>
            </ul>
          </div>
        </div>}
      </div>}
    </div>
  )
}

function YearSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: number
  options: number[]
  onChange: (year: number) => void
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} year`}
        className="w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm font-semibold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        {/* The selected value is always included so the control stays controlled
            even though it's filtered out of the opposite select's options. */}
        {!options.includes(value) && (
          <option key={value} value={value}>
            {value}
          </option>
        )}
        {options.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  )
}
