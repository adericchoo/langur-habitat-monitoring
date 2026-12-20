import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { MapYearContext } from '../App'
import { useCompare } from '../compare/CompareContext'
import Sidebar from '../components/Sidebar'
import MetricCard, { type MetricCardVariant } from '../components/MetricCard'
import { usePins } from '../report/pins'
import { groupMetricSites } from '../report/metrics'
import type { SummaryMetric } from '../types/contract'
import type { MetricSite } from '../types/contract'
import { useRegion } from '../regions/RegionContext'
import { habitatLossSiteIdForRegion } from './HabitatLossStep'
import { availableMapYears } from '../samples/compareYears'

export const FRAGMENTATION_EARLY_SOURCE_NOTE = 'Patch count and edge density are sensitive to the 30 m to 10 m resampling. Treat 2000-2016 values as indicative.'

export function hasFragmentationData(year: number): boolean {
  return Number.isInteger(year) && year >= 2000 && year <= 2025
}

export function shouldShowFragmentationSourceCaution(
  compareOn: boolean, year: number, baselineYear: number, currentYear: number,
): boolean {
  return compareOn ? baselineYear < 2017 || currentYear < 2017 : year < 2017
}

interface CardSpec {
  key: string
  metric: string
  label: string
  variant?: MetricCardVariant
  caption?: string
}

// Which fragmentation metrics become cards, in order, with their look + note.
const CARD_SPECS: CardSpec[] = [
  { key: 'mesh', metric: 'effective_mesh_size', label: 'Effective mesh size', variant: 'featured', caption: 'MESH — connectivity proxy (screening)' },
  { key: 'patches', metric: 'num_patches', label: 'Number of patches', caption: 'NP — distinct habitat fragments' },
  { key: 'lpi', metric: 'largest_patch_index', label: 'Largest patch index', variant: 'accent', caption: 'LPI — share in the biggest fragment' },
  { key: 'edge', metric: 'edge_density', label: 'Edge density', caption: 'ED — habitat/non-habitat boundary' },
  { key: 'core', metric: 'core_area', label: 'Core area', caption: 'interior, screening' },
]

const fmt = (value: number) =>
  Number.isInteger(value) ? value.toLocaleString('en-US') : String(value)
const signed = (value: number) => {
  const rounded = Math.round(value * 100) / 100
  return `${rounded > 0 ? '+' : ''}${fmt(rounded)}`
}

async function loadYear(year: number, signal: AbortSignal): Promise<MetricSite[]> {
  const response = await fetch(`/data/fragmentation_${year}.json`, { signal })
  if (!response.ok) throw new Error('Annual fragmentation output unavailable')
  const rows = await response.json() as SummaryMetric[]
  if (!Array.isArray(rows) || rows.length !== 40 || rows.some((row) =>
    row.year_start !== year || row.year_end !== year ||
    !Number.isFinite(row.value) || row.source_script !== `fragmentation_metrics_${year}`)) {
    throw new Error('Invalid annual fragmentation output')
  }
  return groupMetricSites(rows)
}

/** Annual, single-snapshot landscape metrics derived from the class-2 raster. */
export default function FragmentationStep() {
  const [sites, setSites] = useState<MetricSite[]>([])
  const [baselineSites, setBaselineSites] = useState<MetricSite[]>([])
  const [loading, setLoading] = useState(true)
  const { activeRegion } = useRegion()
  const { mapYear: year, setMapYear: setYear } = useOutletContext<MapYearContext>()
  const { compareOn, baselineYear, currentYear } = useCompare()
  const { isPinned, toggle, count } = usePins()
  const siteId = habitatLossSiteIdForRegion(activeRegion, sites) ?? 'all-regions-overall'
  const analysisAvailable = hasFragmentationData(compareOn ? baselineYear : year) &&
    (!compareOn || hasFragmentationData(currentYear))
  useEffect(() => {
    const controller = new AbortController()
    setSites([])
    setBaselineSites([])
    setLoading(analysisAvailable)
    if (!analysisAvailable) {
      return () => controller.abort()
    }
    const shownYear = compareOn ? currentYear : year
    Promise.all([
      loadYear(shownYear, controller.signal),
      compareOn ? loadYear(baselineYear, controller.signal) : Promise.resolve([]),
    ])
      .then(([current, baseline]) => {
        setSites(current)
        setBaselineSites(baseline)
      })
      .catch(() => { if (!controller.signal.aborted) setSites([]) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [year, compareOn, baselineYear, currentYear, analysisAvailable])

  // Resolve the Step 00 site; unmatched regions use the overall rollup.
  const site = sites.find((s) => s.id === siteId) ?? sites[0]
  const baselineSite = baselineSites.find((s) => s.id === site?.id)
  const years = [...availableMapYears].sort((a, b) => b - a)
  const valueOf = (metric: string) => site?.metrics.find((x) => x.metric === metric)

  return (
    <Sidebar
      title="Fragmentation"
      subtitle={compareOn ? `${baselineYear} → ${currentYear} · screening snapshots` :
        <span className="flex flex-wrap items-center gap-1.5">
          <span>Year displayed ·</span>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Display year"
            className="rounded-pill border border-brd bg-card px-2 py-0.5 text-sm font-semibold text-ink"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </span>}
      headerAction={
        <span className="rounded-pill bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal">
          Report · {count} pinned
        </span>
      }
    >
      <div className="mb-3 block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">Region</span>
        <p className="text-sm text-ink">{activeRegion?.name ?? 'All regions (overall)'}</p>
      </div>
      <p className="mb-3 text-xs text-secondary">Fragmentation: inside region only.</p>
      {shouldShowFragmentationSourceCaution(compareOn, year, baselineYear, currentYear) &&
        <p className="mb-3 rounded-card border border-brd bg-card p-3 text-xs leading-relaxed text-secondary">
          {FRAGMENTATION_EARLY_SOURCE_NOTE}
        </p>}

      {!analysisAvailable && <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">Not available for this year.</p>}
      {analysisAvailable && !site && <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
        {loading ? 'Loading calculated fragmentation metrics…' :
          `Calculated fragmentation metrics for ${compareOn ? `${baselineYear}–${currentYear}` : year} are unavailable. No sample figures are shown.`}
      </p>}

      {analysisAvailable && site && <div className="space-y-3">
        {CARD_SPECS.map((spec) => {
          const metricRow = valueOf(spec.metric)
          if (!metricRow) return null
          const baselineRow = baselineSite?.metrics.find((row) => row.metric === spec.metric)
          const comparison = compareOn && baselineRow
          const shownYear = compareOn ? currentYear : year
          const id = `fragmentation:${compareOn ? `${baselineYear}-${currentYear}` : shownYear}:${site.id}:${spec.key}`
          const difference = baselineRow ? signed(metricRow.value - baselineRow.value) : ''
          const differenceUnit = metricRow.unit === '%' ? 'percentage points' : metricRow.unit
          return (
            <MetricCard
              key={spec.key}
              variant={spec.variant}
              label={spec.label}
              value={fmt(metricRow.value)}
              unit={metricRow.unit}
              caption={comparison ? `${baselineYear}: ${fmt(baselineRow.value)} ${metricRow.unit} · difference ${difference} ${differenceUnit}` : spec.caption}
              pinned={isPinned(id)}
              onTogglePin={() =>
                toggle({
                  id,
                  step: 'fragmentation',
                  label: spec.label,
                  value: fmt(metricRow.value),
                  unit: metricRow.unit,
                  detail: comparison ? `${site.name}; ${baselineYear}: ${fmt(baselineRow.value)} ${metricRow.unit}; difference ${difference} ${differenceUnit}` : site.name,
                  period: { start: compareOn ? baselineYear : shownYear, end: shownYear },
                  area: site.name,
                  source: metricRow.source_script,
                  validation: 'screening',
                  limitations: `${metricRow.limitations}${comparison ? ' The difference is arithmetic between two classified snapshots; it is not an independently validated habitat trend.' : ''}`,
                })
              }
            />
          )
        })}
      </div>}

      <p className="mt-4 text-xs text-secondary">
        Pinned figures carry into Step 05 · Report. Screening product — landscape
        metrics from land-cover classification, not field-verified.
      </p>
    </Sidebar>
  )
}
