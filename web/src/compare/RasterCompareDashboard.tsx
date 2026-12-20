import { useEffect, useState } from 'react'
import { useCompare } from './CompareContext'
import { useRegion } from '../regions/RegionContext'
import LayerSection from '../components/LayerSection'
import { usePins } from '../report/pins'
import { isCrossSourceComparePeriod } from './compareSourceNotice'

type RecordRow = {
  baseline: number
  current: number
  area: string
  track: 'forest' | 'habitat'
  startHa: number
  endHa: number
  grossLossHa: number
  grossGainHa: number
  lossRatePctPerYr: number | null
  quarryHa: number
  drivers: { mining: number; farming: number; other: number }
}
type Dataset = { method: string; records: RecordRow[] }
const ha = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 1 })} ha`

export function annualizedGrossLossRateLabel(from: number, to: number) {
  return `Annualized gross loss rate · ${from}–${to}`
}

export type CompareDataSelection =
  | { kind: 'available'; url: string; crossSource?: boolean }
  | { kind: 'unavailable' }

export function compareDataSelectionForPair(baseline: number, current: number): CompareDataSelection {
  if (baseline < 2000 || current > 2025 || baseline >= current) return { kind: 'unavailable' }
  if (isCrossSourceComparePeriod(baseline, current)) {
    return { kind: 'available', url: '/data/historical/annual_compare_cross_2000_2016_to_2017_2025.json', crossSource: true }
  }
  if (current <= 2016) {
    return { kind: 'available', url: '/data/historical/annual_compare_2000_2016.json' }
  }
  return { kind: 'available', url: '/data/annual_compare.json' }
}

export default function RasterCompareDashboard({ onDataLoadedChange }: {
  onDataLoadedChange?: (loaded: boolean) => void
}) {
  const { baselineYear, currentYear } = useCompare()
  const { activeRegion } = useRegion()
  const { isPinned, toggle } = usePins()
  const [data, setData] = useState<Dataset | null>(null)
  const [error, setError] = useState(false)
  const selection = compareDataSelectionForPair(baselineYear, currentYear)
  const datasetUrl = selection.kind === 'available' ? selection.url : null

  useEffect(() => {
    onDataLoadedChange?.(false)
    if (!datasetUrl) {
      setData(null)
      setError(false)
      return () => onDataLoadedChange?.(false)
    }
    let active = true
    setData(null)
    setError(false)
    fetch(datasetUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<Dataset>
      })
      .then((value) => {
        if (active) {
          setData(value)
          onDataLoadedChange?.(true)
        }
      })
      .catch(() => { if (active) setError(true) })
    return () => {
      active = false
      onDataLoadedChange?.(false)
    }
  }, [datasetUrl, onDataLoadedChange])

  const area = activeRegion?.kind === 'predefined' ? activeRegion.name : 'All regions (overall)'
  const find = (track: RecordRow['track']) => data?.records.find(
    (row) => row.baseline === baselineYear && row.current === currentYear &&
      row.area === area && row.track === track,
  )

  if (selection.kind === 'unavailable') return <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">Not available for this year.</p>

  if (!data) return <div className="space-y-3">
    <div className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
      {error ? 'Calculated comparison data is unavailable on this installation.' : 'Loading calculated comparison…'}
    </div>
  </div>

  return <div className="space-y-5">
    {(['forest', 'habitat'] as const).map((track) => {
      const row = find(track)
      const pinId = `compare:${track}:${area}:${baselineYear}-${currentYear}`
      return <LayerSection key={track} layer={track}>
        {row ? <div className="space-y-3 text-sm text-ink">
          <p className="text-xs text-secondary">{area} · {baselineYear} → {currentYear} · raster screening estimate</p>
          <div className="grid grid-cols-2 gap-2">
            <Metric label={track === 'forest' ? 'Gross loss of total tree cover' : 'Gross loss to non-forest'} value={ha(row.grossLossHa)} />
            <Metric label={track === 'forest' ? 'Gain in total tree cover' : 'Gain from non-forest'} value={ha(row.grossGainHa)} />
            <Metric label={track === 'forest' ? 'Total tree cover at baseline' : 'Area at baseline'} value={ha(row.startHa)} />
            <Metric label={track === 'forest' ? 'Total tree cover at current' : 'Area at current'} value={ha(row.endHa)} />
            <Metric label={annualizedGrossLossRateLabel(row.baseline, row.current)} value={row.lossRatePctPerYr == null ? 'Unavailable' : `${row.lossRatePctPerYr} %/yr`} />
            <Metric label="Compare to quarry footprint" value={ha(row.quarryHa)} />
          </div>
          <p className="text-xs text-secondary">Loss destination: quarry {row.drivers.mining}% · agriculture {row.drivers.farming}% · other {row.drivers.other}%.</p>
          <button type="button" aria-pressed={isPinned(pinId)} onClick={() => toggle({
            id: pinId, step: 'habitat-loss',
            label: `${track === 'forest' ? 'Forest (total tree cover)' : 'Karst forest'} gross loss ${baselineYear} → ${currentYear}`,
            value: ha(row.grossLossHa), detail: area,
            period: { start: baselineYear, end: currentYear }, area,
            source: 'annual_compare.py; aligned six-class classifier rasters',
            validation: 'screening',
            limitations: 'Modelled class transition, not field verified. Forest-type switches excluded; independent validation pending.',
          })} className="w-full rounded-pill border border-brd bg-card px-3 py-2 font-semibold text-navy hover:bg-offwhite">
            {isPinned(pinId) ? 'Pinned to Report' : `Pin ${track === 'forest' ? 'total tree-cover' : 'karst-forest'} loss`}
          </button>
        </div> : <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">No calculated figures for this area and year pair.</p>}
      </LayerSection>
    })}
  </div>
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-card border border-brd bg-card p-3">
    <p className="text-xs text-secondary">{label}</p>
    <p className="mt-1 font-bold text-navy tabular-nums">{value}</p>
  </div>
}
