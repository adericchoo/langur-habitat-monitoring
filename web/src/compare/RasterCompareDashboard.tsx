import { useEffect, useState } from 'react'
import { useCompare } from './CompareContext'
import { useRegion } from '../regions/RegionContext'
import LayerSection from '../components/LayerSection'
import { usePins } from '../report/pins'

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

export default function RasterCompareDashboard() {
  const { baselineYear, currentYear } = useCompare()
  const { activeRegion } = useRegion()
  const { isPinned, toggle } = usePins()
  const [data, setData] = useState<Dataset | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/data/annual_compare.json')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<Dataset>
      })
      .then((value) => { if (active) setData(value) })
      .catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [])

  const area = activeRegion?.kind === 'predefined' ? activeRegion.name : 'All regions (overall)'
  const find = (track: RecordRow['track']) => data?.records.find(
    (row) => row.baseline === baselineYear && row.current === currentYear &&
      row.area === area && row.track === track,
  )

  if (!data) return (
    <div className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
      {error ? 'Calculated comparison data is unavailable on this installation.' : 'Loading calculated comparison…'}
    </div>
  )

  return <div className="space-y-5">
    {(['forest', 'habitat'] as const).map((track) => {
      const row = find(track)
      const pinId = `compare:${track}:${area}:${baselineYear}-${currentYear}`
      return <LayerSection key={track} layer={track}>
        {row ? <div className="space-y-3 text-sm text-ink">
          <p className="text-xs text-secondary">{area} · {baselineYear} → {currentYear} · raster screening estimate</p>
          <div className="grid grid-cols-2 gap-2">
            <Metric label="Gross loss to non-forest" value={ha(row.grossLossHa)} />
            <Metric label="Gain from non-forest" value={ha(row.grossGainHa)} />
            <Metric label="Area at baseline" value={ha(row.startHa)} />
            <Metric label="Area at current" value={ha(row.endHa)} />
            <Metric label={annualizedGrossLossRateLabel(row.baseline, row.current)} value={row.lossRatePctPerYr == null ? 'Unavailable' : `${row.lossRatePctPerYr} %/yr`} />
            <Metric label="Compare to quarry footprint" value={ha(row.quarryHa)} />
          </div>
          <p className="text-xs text-secondary">Loss destination: quarry {row.drivers.mining}% · agriculture {row.drivers.farming}% · other {row.drivers.other}%.</p>
          <button type="button" aria-pressed={isPinned(pinId)} onClick={() => toggle({
            id: pinId, step: 'habitat-loss',
            label: `${track === 'forest' ? 'Forest' : 'Karst forest'} gross loss ${baselineYear} → ${currentYear}`,
            value: ha(row.grossLossHa), detail: area,
            period: { start: baselineYear, end: currentYear }, area,
            source: 'annual_compare.py; aligned six-class classifier rasters',
            validation: 'screening',
            limitations: 'Modelled class transition, not field verified. Forest-type switches excluded; independent validation pending.',
          })} className="w-full rounded-pill border border-brd bg-card px-3 py-2 font-semibold text-navy hover:bg-offwhite">
            {isPinned(pinId) ? 'Pinned to Report' : `Pin ${track === 'forest' ? 'forest' : 'karst-forest'} loss`}
          </button>
        </div> : <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">No calculated figures for this area and year pair.</p>}
      </LayerSection>
    })}
    <p className="text-xs text-secondary">Class transitions are model estimates from pixels valid in both years. Gross loss and gain exclude switches between plain and karst forest; the separate area totals can still change because of those switches. Area uses latitude-adjusted pixel size. Independent validation is pending; these figures do not confirm clearing, quarry activity, or langur presence.</p>
  </div>
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-card border border-brd bg-card p-3">
    <p className="text-xs text-secondary">{label}</p>
    <p className="mt-1 font-bold text-navy tabular-nums">{value}</p>
  </div>
}
