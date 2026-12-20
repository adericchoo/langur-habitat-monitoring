import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { MapYearContext } from '../App'
import Sidebar from '../components/Sidebar'
import MetricCard, { type MetricCardVariant } from '../components/MetricCard'
import { usePins } from '../report/pins'
import { useMetricSites } from '../report/metrics'
import { habitatLossSites } from '../samples/habitatLoss'
import type { MetricSite } from '../types/contract'
import { useCompare } from '../compare/CompareContext'
import CompareDashboard from '../compare/RasterCompareDashboard'
import LayerSection, { type HabitatLayer } from '../components/LayerSection'
import { availableAnalysisYears } from '../samples/compareYears'
import { useRegion } from '../regions/RegionContext'
import { QUARRY_METHOD_NOTE, selectQuarryScope, useQuarryScopeData } from '../report/quarryScope'
import './HabitatLossStep.css'

const ACTIVE_QUARRY_BASIS = 'inside-plus-3km' as const
const ACTIVE_QUARRY_BASIS_TITLE = 'Quarry: inside region + within 3 km (nearest-region assignment). Forest loss: inside region only.'
const HISTORICAL_YEARS = Array.from({ length: 17 }, (_, index) => 2000 + index)
const HABITAT_SOURCE_NOTE = '2000-2016 uses a different map source than 2017+. Compare with care across 2016/2017 and treat year-to-year swings in small regions with caution.'

/** Select adjacent-year historical rows by their end year. 2000 is a baseline
 *  with no transition values; current metrics retain their existing period. */
export function metricSiteForHabitatYear(
  currentSites: MetricSite[],
  historicalSites: MetricSite[],
  annualSites: MetricSite[],
  siteId: string,
  selection: number | 'total',
): MetricSite {
  const current = currentSites.find((site) => site.id === siteId)
  if (selection === 'total') return current ?? { id: siteId, name: siteId, metrics: [] }
  const year = selection
  const sourceSites = year < 2017 ? historicalSites : annualSites
  const selected = sourceSites.find((site) => site.id === siteId)
  if (year === 2000 || year === 2017) return { ...(current ?? selected ?? { id: siteId, name: siteId }), metrics: [] }
  return { ...(selected ?? current ?? { id: siteId, name: siteId }), metrics: selected?.metrics.filter((row) => row.year_end === year) ?? [] }
}

export function habitatLossSiteIdForRegion(
  region: { name: string; kind: string } | null,
  sites: MetricSite[],
): string | undefined {
  if (!region) return undefined
  const target = region.kind === 'overall' ? 'All regions (overall)' : region.name
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—]/g, '-').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return sites.find((site) => normalize(site.name) === normalize(target))?.id
}

interface CardSpec {
  key: string
  metric: string
  /** Label + caption take the layer noun ('Habitat' | 'Forest') so the same spec
   *  renders both tracks; the time window comes from the data (year_start…year). */
  label: (noun: string, yearStart: number, yearEnd: number) => string
  variant?: MetricCardVariant
  caption?: (noun: string, yearStart: number, yearEnd: number) => string
}

// Which metrics become cards, in order, with their look + a screening-grade note.
// `noun` is the layer ('Habitat' or 'Forest'); the window is read from the data so
// captions show the real epoch span (2017–…), not a hard-coded baseline.
const CARD_SPECS: CardSpec[] = [
  { key: 'remaining', metric: 'habitat_remaining', label: (n) => `${n} area remaining`, variant: 'featured', caption: (_n, ys, y) => `${ys} to ${y} snapshot · suspected extent (screening)` },
  { key: 'lost', metric: 'habitat_lost', label: (n) => `${n} cleared`, caption: (_n, ys, y) => `${ys} to ${y} snapshot · class transition (screening)` },
  { key: 'gain', metric: 'forest_gain', label: (n) => `${n} regained`, caption: (n, ys, y) => `${ys} to ${y} snapshot · non-${n.toLowerCase()} → ${n.toLowerCase()} (screening)` },
  { key: 'rate', metric: 'loss_rate', label: (_n, ys, y) => `Mean annual gross loss rate · ${ys} to ${y}`, variant: 'accent', caption: (_n, ys, y) => `${ys} to ${y} snapshot · annual mean (screening)` },
  { key: 'quarry', metric: 'quarry_footprint', label: () => 'Quarry footprint', caption: (_n, ys, y) => `${ys} to ${y} snapshot · registered extent (screening)` },
]

const DRIVERS = [
  { label: 'Mining', metric: 'driver_mining' },
  { label: 'Farming', metric: 'driver_farming' },
  { label: 'Other', metric: 'driver_other' },
]

const fmt = (value: number) =>
  Number.isInteger(value) ? value.toLocaleString('en-US') : String(value)

/** Step 01 — Habitat loss. Two real pipeline tracks (habitat_loss.py), one per
 *  LayerSection: FOREST = total tree cover (classes 1+2), HABITAT = karst-forest
 *  class (2 = langur habitat), a subset of Forest. Both load via the B4 loader from
 *  web/public/data/ (gitignored,
 *  aggregated tier), falling back to the sample until staged. Pins are local to
 *  this step for D1 (H1 lifts them to a shared store). */
export default function HabitatLossStep() {
  // One MetricSite[] per track; same study areas (same slugged ids) in each, so a
  // single siteId indexes both. Sample fallback until the JSONs are staged.
  const forestSites = useMetricSites('/data/forest_loss.json', habitatLossSites)
  const habitatSites = useMetricSites('/data/habitat_loss.json', habitatLossSites)
  const historicalForestSites = useMetricSites('/data/historical/forest_loss_2000_2016.json', [])
  const historicalHabitatSites = useMetricSites('/data/historical/habitat_loss_2000_2016.json', [])
  const annualForestSites = useMetricSites('/data/historical/forest_loss_2017_2025_annual.json', [])
  const annualHabitatSites = useMetricSites('/data/historical/habitat_loss_2017_2025_annual.json', [])
  const quarryScopeData = useQuarryScopeData()
  const [siteId, setSiteId] = useState(habitatLossSites[0].id)
  const [showTotal, setShowTotal] = useState(false)
  const [compareDataLoaded, setCompareDataLoaded] = useState(false)
  const { activeRegion } = useRegion()
  // Year is shared with the map (via App's Outlet context) so the selector below
  // also switches the satellite basemap to the nearest available year.
  const { mapYear: year, setHabitatLossMapYear: setYear } = useOutletContext<MapYearContext>()
  const { isPinned, toggle, count } = usePins()
  const { compareOn, baselineYear, currentYear } = useCompare()

  useEffect(() => {
    if (!compareOn) setCompareDataLoaded(false)
  }, [compareOn])

  useEffect(() => {
    const matchingSiteId = habitatLossSiteIdForRegion(activeRegion, habitatSites)
      ?? habitatLossSites[0].id
    setSiteId(matchingSiteId)
  }, [activeRegion, habitatSites])

  // Resolve the selection in each track; when a data source swaps (sample → real)
  // the old id may not exist, so fall back to the first site (the overall rollup).
  const selection: number | 'total' = showTotal ? 'total' : year
  const habitatSite = metricSiteForHabitatYear(habitatSites, historicalHabitatSites, annualHabitatSites, siteId, selection)
  const forestSite = metricSiteForHabitatYear(forestSites, historicalForestSites, annualForestSites, siteId, selection)
  const quarrySelection = quarryScopeData
    ? selectQuarryScope(quarryScopeData, year, activeRegion?.id ?? null, activeRegion?.kind === 'overall', ACTIVE_QUARRY_BASIS)
    : undefined
  const years = [...new Set([...availableAnalysisYears, ...HISTORICAL_YEARS])].sort((a, b) => b - a)

  return (
    <Sidebar
      title="Habitat loss"
      compareReadingNoteReady={compareDataLoaded}
      subtitle={
        <div className="habitat-loss-wide-copy">
          {compareOn ? (
            <span>Comparing {baselineYear} → {currentYear} · screening</span>
          ) : (
            <label className="habitat-loss-year-picker">
              <span>Year selection</span>
              <select
                value={showTotal ? 'total' : year}
                onChange={(e) => {
                  if (e.target.value === 'total') {
                    setShowTotal(true)
                    setYear(2025)
                  } else {
                    setShowTotal(false)
                    setYear(Number(e.target.value))
                  }
                }}
                aria-label="Display year"
                className="w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm font-semibold text-ink"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
                <option value="total">2017-2025 total</option>
              </select>
            </label>
          )}
          <span className="habitat-loss-scope">{ACTIVE_QUARRY_BASIS_TITLE}</span>
          {!compareOn && year < 2017 && <span className="habitat-loss-caution">{HABITAT_SOURCE_NOTE}</span>}
          <details className="habitat-loss-nearby-hint">
            <summary>Nearby definition</summary>
            <p>{QUARRY_METHOD_NOTE}</p>
          </details>
        </div>
      }
      headerAction={
        <span className="rounded-pill bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal">
          Report · {count} pinned
        </span>
      }
    >
      {compareOn ? (
        <CompareDashboard onDataLoadedChange={setCompareDataLoaded} />
      ) : (
        <SingleYearBody
          regionName={activeRegion?.name ?? habitatSite.name}
          forestSite={forestSite}
          habitatSite={habitatSite}
          isPinned={isPinned}
          toggle={toggle}
          quarrySelection={quarrySelection}
          mapYear={year}
          selection={selection}
        />
      )}
    </Sidebar>
  )
}

function SingleYearBody({
  regionName,
  forestSite,
  habitatSite,
  isPinned,
  toggle,
  quarrySelection,
  mapYear,
  selection,
}: {
  regionName: string
  forestSite: MetricSite
  habitatSite: MetricSite
  isPinned: (id: string) => boolean
  toggle: ReturnType<typeof usePins>['toggle']
  quarrySelection: ReturnType<typeof selectQuarryScope> | undefined
  mapYear: number
  selection: number | 'total'
}) {
  return (
    <>
      <div className="mb-3 block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">
          Region
        </span>
        <p className="text-sm text-ink">{regionName}</p>
      </div>

      {selection === 2000 ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">2000 is the baseline year; no change value is available.</p>
      ) : selection === 2017 ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">2017 is the first year of the new map source; no annual change is available.</p>
      ) : typeof selection === 'number' && forestSite.metrics.length === 0 ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">Not available for this year.</p>
      ) : <div className="space-y-4">
        <LayerSection layer="forest">
          <LayerMetrics
            layer="forest"
            noun="Forest"
            site={forestSite}
            isPinned={isPinned}
            toggle={toggle}
            quarrySelection={quarrySelection}
            mapYear={mapYear}
          />
        </LayerSection>

        <LayerSection layer="habitat">
          <LayerMetrics
            layer="habitat"
            noun="Habitat"
            site={habitatSite}
            isPinned={isPinned}
            toggle={toggle}
            quarrySelection={quarrySelection}
            mapYear={mapYear}
          />
        </LayerSection>
      </div>}

      <p className="mt-4 text-xs text-secondary">
        Pinned figures carry into Step 05 · Report. Screening product — not confirmed loss.
      </p>
    </>
  )
}

/** The metric cards + driver breakdown for one track (forest or habitat), read
 *  from that track's selected study area. */
function LayerMetrics({
  layer,
  noun,
  site,
  isPinned,
  toggle,
  quarrySelection,
  mapYear,
}: {
  layer: HabitatLayer
  noun: string
  site: MetricSite
  isPinned: (id: string) => boolean
  toggle: ReturnType<typeof usePins>['toggle']
  quarrySelection: ReturnType<typeof selectQuarryScope> | undefined
  mapYear: number
}) {
  const valueOf = (metric: string) => site.metrics.find((x) => x.metric === metric)
  const drivers = DRIVERS.map((d) => {
    const row = valueOf(d.metric)
    return {
      label: d.label,
      pct: row?.value ?? 0,
      yearStart: row?.year_start ?? site.metrics[0]?.year_start ?? 2017,
      yearEnd: row?.year_end ?? site.metrics[0]?.year_end ?? 2025,
      sample: row?.source_script.includes('(sample)') ?? false,
    }
  })

  return (
    <div className="space-y-3">
      {CARD_SPECS.map((spec) => {
        const existingMetricRow = valueOf(spec.metric)
        const metricRow = spec.key === 'quarry' && quarrySelection && existingMetricRow
          ? { ...existingMetricRow, value: quarrySelection.valueHa, year_start: mapYear, year_end: mapYear, source_script: 'quarry_scope.py' }
          : spec.key === 'quarry' ? undefined : existingMetricRow
        if (!metricRow) return null
        // Namespaced by layer so the forest + habitat cards never share a pin id.
        const id = `habitat-loss:${layer}:${site.id}:${spec.key}`
        const label = spec.label(noun, metricRow.year_start, metricRow.year_end)
        const basisText = 'Quarry: inside region + 3 km nearby (nearest-region assignment)'
        const caption = spec.key === 'quarry'
          ? `${quarrySelection?.wholeMap ? 'Whole map total' : `${mapYear} map`} · ${basisText}`
          : spec.caption?.(noun, metricRow.year_start, metricRow.year_end)
        // Net loss also as a % of the start-year extent (remaining + lost = extent
        // at year_start). Shown on the delta line; falls back to the caption otherwise.
        let delta: string | undefined
        if (spec.key === 'lost') {
          const baseline = (valueOf('habitat_remaining')?.value ?? 0) + metricRow.value
          if (baseline > 0) {
            const sampleNote = metricRow.source_script.includes('(sample)') ? 'Sample figures · ' : ''
            delta = `${sampleNote}${metricRow.year_start} to ${metricRow.year_end} snapshot · −${Math.round((metricRow.value / baseline) * 100)}% of ${metricRow.year_start}`
          }
        }
        return (
          <div key={spec.key}>
            <MetricCard
              variant={spec.variant}
              label={label}
              value={fmt(metricRow.value)}
              unit={metricRow.unit}
              delta={delta}
              trend={delta ? 'down' : undefined}
              caption={metricRow.source_script.includes('(sample)') ? `Sample figures · ${caption ?? `${metricRow.year_start}–${metricRow.year_end} snapshot`}` : caption}
              pinned={isPinned(id)}
              onTogglePin={() =>
                toggle({
                  id,
                  step: 'habitat-loss',
                  label,
                  value: fmt(metricRow.value),
                  unit: metricRow.unit,
                  detail: `${noun} · ${site.name}`,
                  period: { start: metricRow.year_start, end: metricRow.year_end },
                  area: site.name,
                  source: metricRow.source_script,
                  validation: metricRow.source_script.includes('(sample)') ? 'sample' : 'screening',
                  limitations: metricRow.limitations,
                  ...(spec.key === 'quarry' ? { quarryBasis: ACTIVE_QUARRY_BASIS } : {}),
                })
              }
            />
            {spec.key === 'quarry' && quarrySelection?.elsewhereHa !== undefined && (
              <p className="mt-1 rounded-card border border-brd bg-card px-3 py-2 text-xs text-secondary">
                Elsewhere in the mapped range <strong className="text-navy">{fmt(quarrySelection.elsewhereHa)} ha</strong>
              </p>
            )}
          </div>
        )
      })}

      <DriverBreakdown drivers={drivers} />
    </div>
  )
}

function DriverBreakdown({ drivers }: { drivers: { label: string; pct: number; yearStart: number; yearEnd: number; sample: boolean }[] }) {
  // Literal classes so Tailwind's scanner keeps them.
  const segColors = ['bg-navy', 'bg-teal', 'bg-navy-tint']
  return (
    <div className="rounded-card border border-brd bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-secondary">
        Loss by driver · {drivers[0]?.yearStart ?? 2017} to {drivers[0]?.yearEnd ?? 2025} snapshot
      </p>
      {drivers.some((driver) => driver.sample) && (
        <p className="mt-1 text-xs text-secondary">Sample figures</p>
      )}
      <div className="mt-2 flex h-2.5 overflow-hidden rounded-pill">
        {drivers.map((d, i) => (
          <div key={d.label} className={segColors[i % segColors.length]} style={{ width: `${d.pct}%` }} />
        ))}
      </div>
      <p className="mt-2 text-xs text-secondary">
        {drivers.map((d) => `${d.label.toLowerCase()} ${d.pct}%`).join(' · ')}
      </p>
    </div>
  )
}
