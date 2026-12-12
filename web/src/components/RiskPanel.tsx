import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { MapYearContext } from '../App'
import { useCompare } from '../compare/CompareContext'
import { REGIONS } from '../regions/registry'
import Sidebar from './Sidebar'
import RiskSiteCard from './RiskSiteCard'
import { usePins } from '../report/pins'
import type { RiskDimension, RiskSite } from '../types/risk'

type DimensionKey = RiskDimension['key']
type SortKey = 'composite' | DimensionKey
interface SiteSummary {
  id: string
  name: string
  priority: number
  tier: 'P1' | 'P2' | 'P3'
  patch_count: number
  scored_count: number
  classifier_confidence: number | null
  confidence_pixels: number
  dimensions: Record<DimensionKey, number>
}
interface RiskSummary {
  baseline: number
  current: number
  metric: 'highest_scored_hotspot_priority_by_site'
  source_script: string
  config_hash: string
  validation: string
  limitations: string
  sites: SiteSummary[]
}
const DIMENSIONS: { key: DimensionKey; label: string; weight: number }[] = [
  { key: 'threat', label: 'Threat activity', weight: 0.30 },
  { key: 'value', label: 'Habitat value at risk', weight: 0.30 },
  { key: 'exposure', label: 'Adjacent exposure', weight: 0.25 },
  { key: 'governance', label: 'Governance leverage', weight: 0.15 },
]
function asRiskSite(site: SiteSummary, result: RiskSummary): RiskSite {
  return {
    id: site.id, name: site.name, sample: false, score: site.priority / 100,
    band: site.tier === 'P1' ? 'high' : site.tier === 'P2' ? 'med' : 'low',
    pinned: false, patchCount: site.patch_count,
    confidence: site.classifier_confidence === null ? undefined : {
      score: site.classifier_confidence / 100, verifyFirst: false,
    },
    period: { start: result.baseline, end: result.current },
    source: `${result.source_script}; priority_config.yaml (${result.config_hash})`,
    limitations: result.limitations,
    dimensions: DIMENSIONS.map((d) => ({ ...d, score: site.dimensions[d.key],
      sentence: 'Dimension read for the highest scored suspected-change patch in this site.' })),
  }
}

/** Measured hotspot priority, clearly labelled as a site-risk proxy. */
export default function RiskPanel() {
  const { baselineYear, currentYear, setBaselineYear, setCurrentYear, availableYears } = useCompare()
  const { setMapYear } = useOutletContext<MapYearContext>()
  const { isPinned, toggle, count } = usePins()
  const [result, setResult] = useState<RiskSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [region, setRegion] = useState('overall')
  const [sort, setSort] = useState<SortKey>('composite')
  useEffect(() => setMapYear(currentYear), [currentYear, setMapYear])
  useEffect(() => {
    const controller = new AbortController()
    setResult(null)
    setLoading(true)
    fetch(`/dev/risk-summary-${baselineYear}-${currentYear}.json`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Risk proxy unavailable')
        return response.json() as Promise<RiskSummary>
      })
      .then((value) => {
        if (value.baseline !== baselineYear || value.current !== currentYear ||
          value.metric !== 'highest_scored_hotspot_priority_by_site' || !Array.isArray(value.sites)) {
          throw new Error('Invalid risk proxy output')
        }
        setResult(value)
      })
      .catch(() => { if (!controller.signal.aborted) setResult(null) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [baselineYear, currentYear])

  const sites = result?.sites.map((site) => asRiskSite(site, result)) ?? []
  const filtered = region === 'overall' ? sites : sites.filter((site) => site.id === region)
  const visible = [...filtered].sort((a, b) => {
    const value = (site: RiskSite) => sort === 'composite' ? site.score :
      site.dimensions.find((dimension) => dimension.key === sort)?.score ?? 0
    return value(b) - value(a)
  })

  return <Sidebar title="Habitat risk" subtitle={<span className="flex flex-wrap items-center gap-1.5">
    <span>Year displayed ·</span>
    <select value={currentYear} onChange={(event) => setCurrentYear(Number(event.target.value))}
      aria-label="Display year" className="rounded-pill border border-brd bg-card px-2 py-0.5 text-sm font-semibold text-ink">
      {[...availableYears].filter((year) => year > availableYears[0]).reverse().map((year) => <option key={year} value={year}>{year}</option>)}
    </select>
  </span>}
    headerAction={<span className="rounded-pill bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal">Report · {count} pinned</span>}>
    <p className="mb-3 text-xs text-secondary">Risk scores compare suspected changes between two years. 2017 is the earliest baseline, so the first year with a risk score is 2018.</p>
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">Baseline year</span>
      <select value={baselineYear} onChange={(event) => setBaselineYear(Number(event.target.value))}
        className="w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink">
        {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
      </select>
    </label>
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">Region</span>
      <select value={region} onChange={(event) => setRegion(event.target.value)}
        className="w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink">
        <option value="overall">All regions (overall)</option>
        {REGIONS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <label className="mb-3 block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">Sort by · highest first</span>
      <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}
        aria-label="Sort sites by" className="w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink">
        <option value="composite">Composite priority score</option>
        {DIMENSIONS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>
    {!result ? <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
      {loading ? 'Loading calculated hotspot priorities…' : `No calculated priority summary for ${baselineYear}–${currentYear}.`}
    </p> : visible.length ? <div className="space-y-3">{visible.map((site) => {
      const id = `habitat-risk:${baselineYear}-${currentYear}:${site.id}`
      return <RiskSiteCard key={id} site={site} pinned={isPinned(id)} onTogglePin={() => toggle({
        id, step: 'habitat-risk', label: `${site.name} · top hotspot priority`,
        value: (site.score * 100).toFixed(1), unit: '/100',
        detail: `${site.patchCount} suspected patches; highest scored patch`,
        period: site.period ?? null, area: site.name,
        source: site.source ?? result.source_script, validation: 'screening',
        limitations: site.limitations ?? result.limitations,
      })} />
    })}</div> : <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
      No scored suspected-change patch for this site and period. This does not mean low risk.
    </p>}
    <p className="mt-4 text-xs text-secondary">Pinned sites carry into Step 05 · Report. Highest hotspot priority for {baselineYear}–{currentYear}; weights provisional. Confidence averages the classifier's assigned-class score across non-karst pixels in the whole region in {currentYear}; it is not independent accuracy. Karst not included due to lack of accurate ground truth.</p>
  </Sidebar>
}
