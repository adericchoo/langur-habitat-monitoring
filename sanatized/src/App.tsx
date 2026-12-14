import { useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowUpRight, ChevronDown, CircleHelp,
  FileText, Layers, MapPin, Maximize2, MoreHorizontal, ShieldCheck,
  Trees,
} from 'lucide-react'

type Page = 'Overview' | 'Habitat loss' | 'Fragmentation' | 'Risk' | 'Policy' | 'Report'

const PAGES: Page[] = ['Overview', 'Habitat loss', 'Fragmentation', 'Risk', 'Policy', 'Report']
const YEARS = Array.from({ length: 9 }, (_, i) => 2025 - i)
const MAP_PINS = [
  { id: 0, x: 365, y: 301, label: 'Sample area' },
  { id: 1, x: 675, y: 364, label: 'Sample site' },
  { id: 2, x: 485, y: 492, label: 'Sample area' },
]

const DEMO = {
  region: 'Sample region',
  remaining: '57,200',
  loss: '1,700',
  rate: '0.37',
  risk: 'Moderate',
}

function App() {
  const [page, setPage] = useState<Page>('Habitat loss')
  const [region, setRegion] = useState('Sample region')
  const [year, setYear] = useState(2025)
  const [baseline, setBaseline] = useState(2017)
  const [compare, setCompare] = useState(false)
  const [showCover, setShowCover] = useState(false)
  const [activePin, setActivePin] = useState<number | null>(null)
  const [layersOpen, setLayersOpen] = useState(false)

  const intervalLabel = useMemo(() => year === 2017 ? '2017 baseline' : `${year - 1}–${year}`, [year])

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Trees size={17} /></span><span>Habitat <b>Monitor</b></span></div>
        <div className="top-meta"><span className="eyebrow">WORKSPACE</span><button className="region-pill" onClick={() => setRegion(region === 'Sample region' ? 'Example region B' : 'Sample region')}><span className="live-dot" />{region}<ChevronDown size={14} /></button></div>
        <button className="help-button" title="Help"><CircleHelp size={19} /></button>
      </header>

      <section className="workspace">
        <div className="map-column">
          {compare ? (
            <div className="compare-maps">
              <MapPanel year={baseline} title="BASELINE" showCover={showCover} activePin={activePin} onPin={setActivePin} onLayers={() => setLayersOpen(!layersOpen)} />
              <MapPanel year={year} title="CURRENT" showCover={showCover} activePin={activePin} onPin={setActivePin} onLayers={() => setLayersOpen(!layersOpen)} />
            </div>
          ) : (
            <MapPanel year={year} title="CURRENT" showCover={showCover} activePin={activePin} onPin={setActivePin} onLayers={() => setLayersOpen(!layersOpen)} />
          )}
          {layersOpen && <div className="layer-popover"><b>Map layers</b><label><input type="checkbox" checked={showCover} onChange={(e) => setShowCover(e.target.checked)} /> Land-cover preview</label><label><input type="checkbox" defaultChecked /> Protected-area outline</label><label><input type="checkbox" defaultChecked /> Driver markers</label></div>}
          <div className="map-footnote"><span className="status-dot" /> Illustrative interface preview · no live map data</div>
        </div>

        <aside className="panel">
          <div className="panel-head">
            <div><div className="kicker">LANDSCAPE MONITORING</div><h1>{page}</h1><p>{compare ? `Comparing ${baseline} → ${year} · illustrative` : `${region} · ${year} · illustrative preview`}</p></div>
            <button className="icon-button" title="More options"><MoreHorizontal size={19} /></button>
          </div>

          <div className="panel-scroll">
            <section className="control-block">
              <div className="section-title"><b>Time period</b><span className="tiny-label">ANNUAL VIEW</span></div>
              <div className="year-controls">
                <label>DISPLAY YEAR<select value={year} onChange={(e) => setYear(Number(e.target.value))}>{YEARS.map((y) => <option key={y}>{y}</option>)}</select></label>
                <button className={`toggle ${compare ? 'on' : ''}`} onClick={() => setCompare(!compare)} aria-label="Toggle year comparison"><span /></button>
              </div>
              {compare && <label className="baseline-select">BASELINE YEAR<select value={baseline} onChange={(e) => setBaseline(Number(e.target.value))}>{YEARS.filter((y) => y < year).map((y) => <option key={y}>{y}</option>)}</select></label>}
            </section>

            <section className="metric-section">
              <div className="section-title"><b>Habitat overview</b><span className="tiny-label">SCREENING</span></div>
              <Metric label="Forest area remaining" value={DEMO.remaining} unit="ha" trend="Stable overview" icon={<Trees size={16} />} />
              <Metric label="Possible forest loss" value={DEMO.loss} unit="ha" trend={`${intervalLabel} interval`} icon={<ArrowDownRight size={16} />} negative />
              <Metric label="Mean annual rate" value={DEMO.rate} unit="% / yr" trend="Illustrative estimate" icon={<Activity size={16} />} />
            </section>

            <section className="notice"><ShieldCheck size={17} /><div><b>Sample values</b><p>Figures and map marks are placeholders for demonstrating the interface. They are not observations or validated results.</p></div></section>

            <section className="pin-section">
              <div className="section-title"><b>Pinned findings</b><span className="count-badge">{activePin === null ? 0 : 1} pinned</span></div>
              {activePin === null ? <p className="empty-copy">Select a map marker to preview a finding card.</p> : <div className="finding-card"><div className="finding-top"><span className="finding-icon"><MapPin size={16} /></span><div><b>{activePin === 1 ? 'Sample land-cover change' : 'Sample pressure area'}</b><small>{region} · {intervalLabel}</small></div><button onClick={() => setActivePin(null)} aria-label="Remove pin">×</button></div><p>Illustrative area: <b>{activePin === 1 ? '24 ha' : '11 ha'}</b></p><div className="confidence"><span>Model score · sample</span><b>0.76</b></div></div>}
            </section>

            {page === 'Report' && <section className="report-preview"><div className="section-title"><b>Report preview</b><FileText size={16} /></div><h2>Habitat screening report</h2><p>Sample report content will be assembled from reviewed, connected data in a future version.</p><button className="primary-button"><FileText size={15} /> Preview report</button></section>}
          </div>
          <div className="panel-bottom"><button className="primary-button" onClick={() => setPage('Report')}><FileText size={15} /> Open report preview</button><span>UI DEMONSTRATION</span></div>
        </aside>
      </section>

      <nav className="bottom-nav" aria-label="Workflow">
        {PAGES.map((item, index) => <button key={item} className={page === item ? 'active' : ''} onClick={() => setPage(item)}><span className="step-num">{String(index).padStart(2, '0')}</span>{item}</button>)}
        <div className="nav-credit">UI preview</div>
      </nav>
    </main>
  )
}

function Metric({ label, value, unit, trend, icon, negative = false }: { label: string; value: string; unit: string; trend: string; icon: React.ReactNode; negative?: boolean }) {
  return <article className="metric-card"><div className={`metric-icon ${negative ? 'warn' : ''}`}>{icon}</div><div className="metric-content"><div className="metric-label">{label}</div><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-trend">{negative ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}{trend}</div></div><button className="pin-action" title="Pin sample finding"><MapPin size={15} /></button></article>
}

function MapPanel({ year, title, showCover, activePin, onPin, onLayers }: { year: number; title: string; showCover: boolean; activePin: number | null; onPin: (id: number | null) => void; onLayers: () => void }) {
  return <div className="map-panel">
    <div className="map-title-pill"><b>{year}</b><span>{title}</span></div>
    <div className="map-toolbar"><button onClick={onLayers}><Layers size={15} /> Layers</button><button title="Expand map"><Maximize2 size={15} /></button></div>
    <svg className="illustration-map" viewBox="0 0 900 700" preserveAspectRatio="xMidYMid slice" aria-label="Abstract illustrative map">
      <defs><linearGradient id="terrain" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#315e57"/><stop offset=".5" stopColor="#73917a"/><stop offset="1" stopColor="#b0ad83"/></linearGradient><pattern id="grain" width="42" height="42" patternUnits="userSpaceOnUse"><path d="M0 28 Q12 4 25 22 T50 9" fill="none" stroke="#edf0d2" strokeOpacity=".16" strokeWidth="5"/><circle cx="10" cy="10" r="3" fill="#1c4541" fillOpacity=".28"/></pattern></defs>
      <rect width="900" height="700" fill="#88c9dd"/><path d="M0 0H900V700H0Z" fill="url(#terrain)"/><path d="M0 0H900V700H0Z" fill="url(#grain)"/>
      <path d="M68 129 174 91 240 118 310 88 385 126 451 110 500 159 578 151 644 188 723 166 813 223 841 316 793 374 818 434 763 511 704 554 671 632 581 613 537 565 470 576 422 534 353 551 313 491 245 480 214 425 158 391 141 326 83 293Z" fill={showCover ? 'rgba(17,91,58,.74)' : 'rgba(242,239,216,.12)'} stroke="#e7f1d7" strokeWidth="4"/>
      <path d="M115 196 Q191 157 250 206 T381 220 T511 267 T641 245 T774 297" fill="none" stroke="#f2c164" strokeWidth="5" strokeDasharray="13 9" opacity=".9"/>
      <path d="M130 353 Q215 313 277 371 T410 389 T550 435 T713 410" fill="none" stroke="#77d7ce" strokeWidth="4" strokeDasharray="8 7" opacity=".94"/>
      <path d="M265 114 Q340 176 317 235 T351 342 T330 488" fill="none" stroke="#e2ebe2" strokeWidth="3" opacity=".7"/>
      <path d="M605 164 Q543 227 590 305 T570 431 T633 574" fill="none" stroke="#e2ebe2" strokeWidth="3" opacity=".65"/>
      <path d="M440 141 Q494 173 471 229 T508 337" fill="none" stroke="#b6d2bd" strokeWidth="20" opacity=".48"/>
      <path d="M183 296 Q221 272 248 295 T302 310 Q329 338 307 365 T247 381 Q208 367 183 342Z" fill="#0f5b43" fillOpacity=".74" stroke="#42b5a6" strokeWidth="3"/>
      <path d="M505 443 Q552 412 588 435 T643 473 Q653 508 614 526 T548 508 Q515 482 505 443Z" fill="#0f5b43" fillOpacity=".7" stroke="#42b5a6" strokeWidth="3"/>
      {MAP_PINS.map(({ id, x, y, label }) => <g key={id} transform={`translate(${x} ${y})`} onClick={() => onPin(activePin === id ? null : id)} role="button" tabIndex={0} style={{ cursor: 'pointer' }}><circle r="17" fill={activePin === id ? '#fff' : '#142d3d'} stroke="#fff" strokeWidth="3"/><circle r="6" fill={id === 1 ? '#e27950' : '#f2bd4c'}/><text x="23" y="5" fill="#fff" fontSize="14" fontWeight="600" paintOrder="stroke" stroke="#1a2c37" strokeWidth="4">{label}</text></g>)}
    </svg>
    <div className="map-scale"><span /> Illustrative map only</div>
  </div>
}

export default App
