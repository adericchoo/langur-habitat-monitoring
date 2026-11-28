import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { PinnedItem } from './pins'
import type { ReportDocument } from './document'
import './report-preview.css'

const statusLabel = {
  sample: 'Illustrative sample',
  screening: 'Screening estimate',
  validated: 'Independently validated',
} as const

function displayValue(item: PinnedItem) {
  return item.value ? `${item.value}${item.unit ? ` ${item.unit}` : ''}` : item.detail ?? '—'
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
                    <strong>{displayValue(item)}</strong>
                  </div>
                  <p>{item.area} · {displayPeriod(item)} · {statusLabel[item.validation]}</p>
                  {item.detail && <p>{item.detail}</p>}
                  <p><b>Source:</b> {item.source}</p>
                  <p><b>Limitations:</b> {item.limitations}</p>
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
            <p>This preview records the sources supplied with the selected findings. A full method description and dataset acknowledgements must be added before publication.</p>
            <ul>{report.sources.map((source) => <li key={source}>{source}</li>)}</ul>
            <h4>Known limitations</h4>
            <ul>{report.limitations.map((limit) => <li key={limit}>{limit}</li>)}</ul>
          </section>

          {report.sections.some((section) => section.step === 'habitat-risk') && (
            <section className="report-section" aria-labelledby="report-risk-method">
              <p className="report-kicker">APPENDIX A · CALCULATION METHOD</p>
              <h3 id="report-risk-method">Risk calculation</h3>
              <p><b>Current report scores are samples.</b> They are not calculated by the formula below. Risk bands and confidence are samples too.</p>
              <p><b>Planned hotspot priority method:</b> Convert each indicator to 0–1, then average available indicators within each group:</p>
              <ul>
                <li>Threat activity (T): 30%</li>
                <li>Habitat value at risk (V): 30%</li>
                <li>Adjacent exposure (E): 25%</li>
                <li>Governance leverage (G): 15%</li>
              </ul>
              <p className="report-formula">Priority = 100 × max(T, 0.05)<sup>0.30</sup> × max(V, 0.05)<sup>0.30</sup> × max(E, 0.05)<sup>0.25</sup> × max(G, 0.05)<sup>0.15</sup></p>
              <p><b>Priority bands:</b> P1 ≥ 60 · P2 40–59.9 · P3 &lt; 40. If less than half a group’s indicators are available, the patch is unscored.</p>
              <p><b>Note:</b> Weights are provisional. Confidence is checked before scoring, not multiplied into the score. Source: priority_config.yaml v0.6 and score_priority.py.</p>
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
