import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import type { MapYearContext } from '../App'
import { availableCompareYears } from '../samples/compareYears'
import Sidebar from '../components/Sidebar'
import ReportGroup, { type ReportItem } from '../components/ReportGroup'
import { usePins, type PinnedItem } from '../report/pins'
import { STEPS } from '../steps'
import { buildReportDocument, type ReportDocument } from '../report/document'
import ReportPreview from '../report/ReportPreview'
import ReportImagePicker from '../report/ReportImagePicker'

// Steps that can contribute pinned items (everything but Report itself), in
// journey order so the report reads top-to-bottom like the workflow.
const REPORT_STEPS = STEPS.filter((s) => s.slug !== 'report')

/** One pinned item → a label/value row. Metrics carry a value (+unit) and show
 *  their site in the label; policy interventions have no value, so the detail
 *  (country) stands in. */
function toRow(item: PinnedItem): ReportItem {
  const value = item.step === 'policy' ? undefined : item.value
    ? `${item.value}${item.unit ? ` ${item.unit}` : ''}`
    : item.detail ?? '—'
  const label = item.value && item.detail ? `${item.label} · ${item.detail}` : item.label
  const period = item.period
    ? item.period.start === item.period.end
      ? String(item.period.end)
      : `${item.period.start}–${item.period.end}`
    : undefined
  return {
    label,
    value,
    status: item.step === 'policy' ? item.detail : undefined,
    period,
  }
}

/** Step 05 — Report. Pure consumer of the shared pin store: groups pinned items
 *  by step and assembles a preview on demand. */
export default function ReportStep() {
  const { mapYear, setMapYear } = useOutletContext<MapYearContext>()
  const { items, count, setImage } = usePins()
  const [report, setReport] = useState<ReportDocument | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)

  const grouped = REPORT_STEPS.map((step) => ({
    step,
    rows: items.filter((i) => i.step === step.slug).map(toRow),
  })).filter((g) => g.rows.length > 0)

  return (
    <Sidebar
      title="Report"
      subtitle="pinned items by step · screening"
      headerAction={
        <span className="rounded-pill bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal">
          {count} pinned
        </span>
      }
    >
      <label className="mb-4 block text-sm text-secondary">
        Map display year ·{' '}
        <select value={mapYear} onChange={(event) => setMapYear(Number(event.target.value))}
          aria-label="Report map year"
          className="rounded-pill border border-brd bg-card px-2 py-1 font-semibold text-ink">
          {[...availableCompareYears].sort((a, b) => b - a).map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      {items.length === 0 ? (
        <p className="text-sm text-secondary">
          No pinned items yet. Pin figures and interventions on the earlier steps — they
          gather here for the report.
        </p>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ step, rows }) => (
            <ReportGroup key={step.slug} title={step.label} items={rows} />
          ))}

          <section aria-labelledby="report-map-images" className="space-y-2">
            <h2 id="report-map-images" className="text-sm font-semibold text-navy">Map images</h2>
            <p className="text-xs text-secondary">
              Snip the relevant map area with Win + Shift + S, then attach it to the matching finding.
              You can also choose a saved PNG. Images stay in this browser session.
            </p>
            {items.map((item) => (
              <ReportImagePicker key={item.id} item={item} onChange={(image) => {
                setImage(item.id, image)
                setReport(null)
              }} />
            ))}
          </section>

          <button
            type="button"
            onClick={() => {
              setReport(buildReportDocument(items))
              setPreviewOpen(true)
            }}
            className="w-full rounded-pill bg-navy px-4 py-2 text-sm font-semibold text-card hover:opacity-90"
          >
            {report === null ? 'Generate report' : 'Regenerate report'}
          </button>

          {report !== null && (
            <div className="rounded-card border border-brd bg-card p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-secondary">
                Formatted preview ready
              </p>
              <p className="text-xs text-secondary">
                {report.itemCount} pinned items · {report.containsSampleData ? 'includes sample data' : 'screening data'}
              </p>
              <button type="button" onClick={() => setPreviewOpen(true)}
                className="mt-3 text-sm font-semibold text-teal underline">
                Open report preview
              </button>
            </div>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-secondary">
        Screening product — not confirmed loss or threat. Sample data.
      </p>
      {report && previewOpen && (
        <ReportPreview report={report} onClose={() => setPreviewOpen(false)} />
      )}
    </Sidebar>
  )
}
