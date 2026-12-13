import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { PinnedItem } from './pins'
import type { ReportDocument } from './document'
import { parsePolicyLimitations, safeSourceHref } from './policyDisplay'
import './report-preview.css'

const statusLabel = {
  sample: 'Illustrative sample',
  screening: 'Screening estimate',
  validated: 'Independently validated',
} as const

function displayValue(item: PinnedItem) {
  if (item.value) return `${item.value}${item.unit ? ` ${item.unit}` : ''}`
  if (item.step === 'policy') return undefined
  return item.detail ?? '—'
}

function displayPeriod(item: PinnedItem) {
  if (!item.period) return 'Year not specified'
  return item.period.start === item.period.end
    ? String(item.period.end)
    : `${item.period.start}–${item.period.end}`
}

export default function ReportPreview({ report, onClose }: {
  report: ReportDocument
  onClose: () => void
}) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  const figures = report.sections.flatMap((section) => section.findings)
    .filter((item) => item.value !== undefined)
    .slice(0, 4)
  const overviewImage = report.sections.flatMap((section) => section.findings)
    .find((item) => item.image?.approvedForReport)?.image

  return createPortal(
    <div className="report-overlay" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <div className="report-preview-shell" role="dialog" aria-modal="true" aria-labelledby="report-preview-title">
        <div className="report-preview-toolbar">
          <span>Report preview · {report.itemCount} pinned</span>
          <div className="report-preview-actions">
            <button type="button" onClick={() => window.print()}>Export PDF</button>
            <button type="button" onClick={onClose} aria-label="Close report preview">Close</button>
          </div>
        </div>

        <article className="report-paper">
          <header className="report-cover">
            <p>HABITAT SCREENING REPORT · PUBLIC REVIEW DRAFT</p>
            <h2 id="report-preview-title">{report.title}</h2>
            <span>{report.areas.join(' · ') || 'Area not specified'} · Generated {report.generatedAt.slice(0, 10)}</span>
          </header>

          {report.containsSampleData && (
            <div className="report-sample-banner">
              Includes illustrative sample data. Figures must be replaced and reviewed before client use.
            </div>
          )}

          <section aria-labelledby="report-glance">
            <h3 id="report-glance">At a glance</h3>
            {figures.length ? (
              <div className="report-glance-grid">
                {figures.map((item) => (
                  <div className="report-glance-card" key={item.id}>
                    <strong>{displayValue(item)}</strong>
                    <span>{item.label} · {item.area}</span>
                    <small>{statusLabel[item.validation]}</small>
                  </div>
                ))}
              </div>
            ) : <p>No numeric findings were pinned.</p>}
          </section>

          <section aria-labelledby="report-overview">
            <h3 id="report-overview">Map overview</h3>
            {overviewImage ? (
              <figure className="report-map-figure">
                <img src={overviewImage.url} alt={overviewImage.alt} />
                <figcaption>{overviewImage.caption}</figcaption>
              </figure>
            ) : (
              <div className="report-map-empty">No approved map image is attached to the selected pins.</div>
            )}
          </section>

          {report.sections.map((section) => (
            <section className="report-section" key={section.step} aria-labelledby={`report-${section.step}`}>
              <p className="report-kicker">PINNED · {section.title.toUpperCase()}</p>
              <h3 id={`report-${section.step}`}>{section.title}</h3>
              {section.findings.map((item) => (
                <div className="report-finding" key={item.id}>
                  <div className="report-finding-head">
                    <h4>{item.label}</h4>
                    {displayValue(item) && <strong>{displayValue(item)}</strong>}
                  </div>
                  <p>{item.area} · {displayPeriod(item)} · {statusLabel[item.validation]}</p>
                  {item.step === 'policy' && item.detail && <p>
                    <span className="report-status-chip">{item.detail}</span>
                  </p>}
                  {item.step !== 'policy' && item.detail && <p>{item.detail}</p>}
                  <p><b>Source:</b>{' '}
                    {item.sourceLinks?.length ? item.sourceLinks.map((source, index) => {
                      const href = safeSourceHref(source.url)
                      return <span key={`${source.url}-${index}`}>
                        {index > 0 && '; '}
                        {href
                          ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a>
                          : source.title}
                        {source.locator ? ` — ${source.locator}` : ''}
                      </span>
                    }) : item.source}
                  </p>
                  <p><b>Limitations:</b></p>
                  <LimitationsDisplay text={item.limitations} grade={item.step === 'policy' ? item.detail : undefined} />
                  {item.image?.approvedForReport && (
                    <figure className="report-map-figure">
                      <img src={item.image.url} alt={item.image.alt} />
                      <figcaption>{item.image.caption}</figcaption>
                    </figure>
                  )}
                </div>
              ))}
            </section>
          ))}

          <section className="report-section" aria-labelledby="report-sources">
            <p className="report-kicker">DOCUMENTATION</p>
            <h3 id="report-sources">Methods and data sources</h3>
            <p className="report-method-intro">This preview records the sources supplied with the selected findings. A full method description and dataset acknowledgements must be added before publication.</p>
            <h4 className="report-subheading">Data sources</h4>
            <ul className="report-source-list">{report.sources.map((source, index) => {
              const href = source.url ? safeSourceHref(source.url) : undefined
              return <li key={`${source.url ?? source.label}-${index}`}>
                {href
                  ? <a href={href} target="_blank" rel="noopener noreferrer">{source.label}</a>
                  : source.label}
              </li>
            })}</ul>
            <h4 className="report-subheading">Known limitations</h4>
            <div className="report-limit-list">{report.limitations.map((limit, index) => (
              <div className="report-limit-card" key={`${index}-${limit}`}>
                <span className="report-limit-number">{String(index + 1).padStart(2, '0')}</span>
                <div><LimitationsDisplay text={limit} /></div>
              </div>
            ))}</div>
          </section>

          {report.sections.some((section) => ['habitat-risk', 'fragmentation', 'policy'].includes(section.step)) && (
            <section className="report-section" aria-labelledby="report-risk-method">
              <p className="report-kicker">APPENDIX A · CALCULATION METHOD</p>
              <h3 id="report-risk-method">How these figures were calculated</h3>
              {report.sections.some((section) => section.step === 'fragmentation') && <>
                <h4>Fragmentation</h4>
                <p>Each metric is a single-year snapshot from that year’s 10 m classified raster. When two years are selected, the reported difference is the later snapshot minus the earlier one; it is not an independently validated trend. Habitat is class 2 (modelled karst forest). The script removes one-pixel noise, labels 8-connected patches, and keeps patches with at least one core pixel after 100 m inward erosion. The landscape denominator excludes nodata.</p>
                <p><b>Metrics:</b> patch count is the number of retained patches; effective mesh size is Σ(patch area²) / landscape area; largest patch index is 100 × largest patch area / landscape area; edge density is internal habitat/non-habitat border length / landscape area; core area is raw habitat after 100 m erosion. Source: fragmentation_metrics.py. These metrics are unverified screening estimates, not measured animal movement.</p>
              </>}
              {report.sections.some((section) => section.step === 'habitat-risk') && <>
              <h4>Hotspot priority shown in Habitat risk</h4>
              <p>The displayed site figure is the highest scored suspected-change patch for the chosen year pair. It is a triage priority (0–100), not a site-wide risk probability or model accuracy. Sites with no scored patch are omitted.</p>
              <p>For each patch, raw indicators are transformed to 0–1 using the fixed functions and anchors in priority_config.yaml. Available indicators are averaged within each dimension. A dimension is unscored if fewer than half its indicators are present. The four dimensions and provisional weights are:</p>
              <ul>
                <li>Threat activity (T): 30%</li>
                <li>Habitat value at risk (V): 30%</li>
                <li>Adjacent exposure (E): 25%</li>
                <li>Governance leverage (G): 15%</li>
              </ul>
              <p className="report-formula">Priority = 100 × max(T, 0.05)<sup>0.30</sup> × max(V, 0.05)<sup>0.30</sup> × max(E, 0.05)<sup>0.25</sup> × max(G, 0.05)<sup>0.15</sup></p>
              <p><b>Priority bands:</b> P1 ≥ 60 · P2 40–59.9 · P3 &lt; 40. Historical unsurveyed occupancy sets a 0.45 floor on the habitat-value dimension. Weights and value-function anchors are provisional. The card's confidence is the mean assigned-class `conf` band across valid non-karst pixels in the selected region from the current-year raster; class 2 (karst forest) pixels are excluded. Karst not included due to lack of accurate ground truth. The confidence value is separate from priority and is not independently validated accuracy. Source: build_hotspots.py, score_priority.py, build_site_summaries.py, priority_config.yaml v0.6 and the pinned item’s configuration hash.</p>
              </>}
              {report.sections.some((section) => section.step === 'policy') && <>
                <h4>Policy option matching</h4>
                <p>For each year pair, the 10 m class rasters identify suspected forest-to-quarry, agriculture or built-up transitions. The priority scorer ranks patches; policy_bank.py briefs up to three sites with the highest-ranked patches. Within a site, patches are grouped by driver, protection status, licence status and occupancy. Rules in policy_cases.yaml filter cases by those attributes; missing attributes are marked as assumptions.</p>
                <p><b>Option grades:</b> already in place at the site; ready when all preconditions are met; confirm when a condition is partial or unknown; groundwork when any condition is unmet. The brief keeps at most two instruments and two precedents per group. Source: policy_bank.py, policy_cases.yaml and policy_config.yaml (0.4-provisional). The rules and case applicability require Save Vietnam’s Wildlife and legal review; no option is a legal conclusion.</p>
              </>}
            </section>
          )}

          <aside className="report-screening-note">
            <strong>READ AS SCREENING, NOT PROOF</strong>
            <p>Satellite-derived estimates identify places for further review. They do not confirm clearing, quarry activity, karst habitat, or langur presence. Model scores are not verified accuracy. Public locations must be approved and generalized before sharing.</p>
          </aside>
        </article>
      </div>
    </div>,
    document.body,
  )
}

function LimitationsDisplay({ text, grade }: { text: string; grade?: string }) {
  const parsed = parsePolicyLimitations(text, grade)
  return <div className="report-limitation-content">
    {(parsed.assumptions.length > 0 || parsed.checks.length > 0) && <ul aria-label="Policy assumptions and preconditions">
      {parsed.assumptions.map((assumption, index) => <li key={`assumed-${index}-${assumption}`}>
        <span className="report-condition-status">Assumed</span>
        <span>{assumption}</span>
      </li>)}
      {parsed.checks.map((condition, index) => <li key={`${condition.text}-${index}`}>
        <span className="report-condition-status">{condition.status}</span>
        <span>{condition.text}</span>
      </li>)}
    </ul>}
    {parsed.note && <p>{parsed.note}</p>}
  </div>
}
