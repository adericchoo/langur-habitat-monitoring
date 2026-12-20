import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { PinnedItem } from './pins'
import type { ReportDocument } from './document'
import { quarryBasisDisplay, QUARRY_METHOD_NOTE } from './quarryScope'
import { parsePolicyLimitations, safeSourceHref } from './policyDisplay'
import {
  cleanReportText,
  formatPolicyCondition,
  formatReportValue,
  priorityBand,
  POLICY_KNOWN_LIMITATION,
  POLICY_SECTION_CAVEAT,
  readableSourceName,
  reportDetailWithoutRepeatedScope,
  reportGlanceDescription,
  reportGlanceValue,
  reportSectionHeading,
  SECTION_CAVEATS,
  uniqueSectionCaveats,
} from './reportDisplay'
import './report-preview.css'
import { CROSS_SOURCE_COMPARE_NOTICE, isCrossSourceComparePeriod } from '../compare/compareSourceNotice'
import { INTERNAL_TEST_METRICS_CAPTION } from './internalTestMetrics'

function displayValue(item: PinnedItem) {
  if (item.value) return formatReportValue(item.value, item.unit)
  if (item.step === 'policy') return undefined
  return item.detail ? cleanReportText(item.detail) : '—'
}

function displayPeriod(item: PinnedItem) {
  if (!item.period) return 'Year not specified'
  return item.period.start === item.period.end
    ? String(item.period.end)
    : `${item.period.start} to ${item.period.end}`
}

function isQuarryFinding(item: PinnedItem): boolean {
  return item.step === 'habitat-loss' && /quarry footprint/i.test(item.label)
}

function glanceDescription(item: PinnedItem): string {
  const base = reportGlanceDescription(item.label, item.area, item.step)
  return isQuarryFinding(item)
    ? `${base} · Quarry: ${quarryBasisDisplay(item.quarryBasis ?? 'inside-only')}`
    : base
}

export function formatReportGeneratedAt(isoTime: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Singapore', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).formatToParts(new Date(isoTime))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value ?? ''
  return `${part('day')} ${part('month')} ${part('year')} · ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()} (GMT+8)`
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

  const allFindings = report.sections.flatMap((section) => section.findings)
  const figures = allFindings.filter((item) => item.value !== undefined).slice(0, 4)
  const quarryFigures = allFindings.filter(isQuarryFinding)
  const overviewImage = report.overviewImage?.approvedForReport ? report.overviewImage : undefined
  const internalMetrics = report.internalTestMetrics?.metrics ?? null
  const caveats = uniqueSectionCaveats(report.sections.map((section) => section.step))
  const limitationEntries = new Map<string, { grade?: string; caveat: boolean }>()
  for (const caveat of caveats) limitationEntries.set(caveat, { caveat: true })
  for (const section of report.sections) {
    if (section.step === 'policy' && section.findings.length > 0) {
      limitationEntries.set(POLICY_KNOWN_LIMITATION, { caveat: true })
      continue
    }
    if (!SECTION_CAVEATS[section.step]) for (const item of section.findings) {
      if (!limitationEntries.has(item.limitations)) {
        limitationEntries.set(item.limitations, {
          grade: undefined,
          caveat: false,
        })
      }
    }
  }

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
            <span>{report.selectedRegion?.trim() || report.areas.join(' · ') || 'Area not specified'} · Generated {formatReportGeneratedAt(report.generatedAt)}</span>
          </header>

          <aside className="report-screening-note">
            <strong>READ AS SCREENING, NOT PROOF</strong>
            <p>Satellite-derived estimates identify places for further review. They do not confirm clearing, quarry activity, karst habitat, or langur presence. Model scores are not verified accuracy. Public locations must be approved and generalized before sharing.</p>
          </aside>

          {report.containsSampleData && (
            <div className="report-sample-banner">
              Includes illustrative sample data. Figures must be replaced and reviewed before client use.
            </div>
          )}

          <section aria-labelledby="report-glance">
            <h3 id="report-glance">At a glance</h3>
            <p className="report-section-note">All figures are screening estimates.</p>
            {figures.length ? (
              <div className="report-glance-grid">
                {figures.map((item) => (
                  <div className="report-glance-card" key={item.id}>
                    <strong>{reportGlanceValue(item.value, item.unit, item.step)}</strong>
                    <span>{glanceDescription(item)}</span>
                  </div>
                ))}
              </div>
            ) : <p>No numeric findings were pinned.</p>}
          </section>

          {overviewImage && <section aria-labelledby="report-overview">
            <h3 id="report-overview">Map overview</h3>
            {
              <figure className="report-map-figure">
                <img src={overviewImage.url} alt={overviewImage.alt} />
              </figure>
            }
          </section>}

          {report.sections.map((section) => (
            <section className="report-section" key={section.step} aria-labelledby={`report-${section.step}`}>
              <div className="report-section-opening">
                <h3 id={`report-${section.step}`}>{reportSectionHeading(section.title)}</h3>
                {section.step === 'habitat-loss' && <p className="report-section-note">Forest loss: inside region only.</p>}
                {section.step === 'fragmentation' && <p className="report-section-note">Fragmentation: inside region only.</p>}
                {section.step === 'habitat-risk' && <p className="report-section-note">Habitat risk: inside region only.</p>}
                {section.step === 'policy' && <p className="report-section-note">Policy: inside region only.</p>}
                {SECTION_CAVEATS[section.step] && <p className="report-section-caveat">{SECTION_CAVEATS[section.step]}</p>}
                {section.step === 'policy' && <p className="report-section-caveat">{POLICY_SECTION_CAVEAT}</p>}
                {section.step === 'habitat-loss' && <p className="report-section-note">Forest means classes 1 + 2 (plain + karst forest; total tree cover). Habitat means class 2 (karst forest), a subset of Forest. Do not sum Forest and Habitat.</p>}
                {groupFindings(section.findings)[0] && <ReportFindingGroup items={groupFindings(section.findings)[0]} />}
              </div>
              {groupFindings(section.findings).slice(1).map((items) => <ReportFindingGroup items={items} key={items[0].id} />)}
            </section>
          ))}

          {quarryFigures.length > 0 && <p className="report-section-note">{QUARRY_METHOD_NOTE}</p>}

          {report.modelConfidence && <section className="report-section report-confidence-section" aria-labelledby="report-model-confidence">
            <h3 id="report-model-confidence">Model confidence by class</h3>
            <p className="report-section-note">Model confidence is the classifier&apos;s probability for the class it assigned. It is not validated accuracy, and it is not precision or recall.</p>
            {report.modelConfidence.earlySourceNote && <p className="report-section-caveat">2000-2016 maps are based on 30 m Landsat data; 2017 onward uses a different source. Compare areas in hectares, and do not read changes across 2016/2017 as a trend.</p>}
            <p className="report-section-note">Quarry confidence is low in every year and should be read with caution.</p>
            {report.modelConfidence.years.map((year) => (
              <div className="report-confidence-year" key={`${year.label}-${year.year}`}>
                <h4>{year.label} · {year.year}</h4>
                {!year.classes
                  ? <p>confidence unavailable for {year.year}</p>
                  : <div className="report-confidence-table-wrap"><table className="report-confidence-table">
                    <thead><tr><th>Class</th><th>Mean conf (%)</th><th>Median conf (%)</th><th>Pixels &gt;= 80 (%)</th><th>Area (ha)</th></tr></thead>
                    <tbody>{year.classes.map((row) => <tr key={row.id}>
                      <th scope="row">{row.label}</th>
                      <td>{row.mean_conf.toFixed(2)}</td>
                      <td>{row.median_conf.toFixed(2)}</td>
                      <td>{row.pct_ge_80.toFixed(2)}</td>
                      <td>{row.area_ha.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td>
                    </tr>)}</tbody>
                  </table></div>}
              </div>
            ))}
          </section>}

          <section className="report-section report-internal-test-section" aria-labelledby="report-internal-test">
            <h3 id="report-internal-test">Internal test accuracy</h3>
            <p className="report-section-caveat">{INTERNAL_TEST_METRICS_CAPTION}</p>
            {!internalMetrics
              ? <p>internal test accuracy unavailable</p>
              : <>
                <h4>2025 model</h4>
                <p>Stage 1 overall test accuracy: {internalMetrics.stage1.overall_test_accuracy.toFixed(1)}%</p>
                <div className="report-confidence-table-wrap"><table className="report-confidence-table">
                  <caption>Stage 1: no threshold</caption>
                  <thead><tr><th>Class</th><th>Recall (%)</th><th>Precision (test) (%)</th><th>Precision (landscape) (%)</th></tr></thead>
                  <tbody>{internalMetrics.stage1.classes.map((row) => <tr key={`stage1-${row.id}`}>
                    <th scope="row">{row.label}</th><td>{row.recall.toFixed(1)}</td><td>{row.precision_test.toFixed(1)}</td>
                    <td>{row.precision_landscape?.toFixed(1) ?? '—'}</td>
                  </tr>)}</tbody>
                </table></div>
                <h4>Stage 2: karst vs plain forest · {internalMetrics.stage2.accuracy.toFixed(1)}% ({internalMetrics.stage2.correct}/{internalMetrics.stage2.total})</h4>
                <div className="report-confidence-table-wrap"><table className="report-confidence-table">
                  <caption>Confusion matrix · rows are true class, columns are predicted class</caption>
                  <thead><tr><th>True class</th>{internalMetrics.stage2.confusion_matrix.labels.map((label) => <th key={label}>{label}</th>)}</tr></thead>
                  <tbody>{internalMetrics.stage2.confusion_matrix.rows.map((row, index) => <tr key={internalMetrics.stage2.classes[index].id}>
                    <th scope="row">{internalMetrics.stage2.classes[index].label}</th><td>{row[0]}</td><td>{row[1]}</td>
                  </tr>)}</tbody>
                </table></div>
                <div className="report-confidence-table-wrap"><table className="report-confidence-table">
                  <caption>Stage 2 class performance</caption>
                  <thead><tr><th>Class</th><th>Recall (%)</th><th>Precision (test) (%)</th></tr></thead>
                  <tbody>{internalMetrics.stage2.classes.map((row) => <tr key={`stage2-${row.id}`}>
                    <th scope="row">{row.label}</th><td>{row.recall.toFixed(1)}</td><td>{row.precision_test.toFixed(1)}</td>
                  </tr>)}</tbody>
                </table></div>
              </>}
          </section>

          <section className="report-section report-documentation-section" aria-labelledby="report-sources">
            <p className="report-kicker">DOCUMENTATION</p>
            <h3 id="report-sources">Methods and data sources</h3>
            <div className="report-method-list">
              <div className="report-method-row">
                <h4 className="report-method-label">Land cover and habitat loss</h4>
                <p className="report-method-text">Habitat loss is screened by comparing classified land-cover maps for 2017 and 2025. Both maps come from the same source and use a six-class legend at 10 m resolution. Loss means gross conversion of habitat classes to other classes. The quarry and agriculture shares come from the class each area changed into, not from a separate driver dataset. The v3 2025 classification used Google Earth Engine&apos;s Satellite Embedding V1 Annual and USGS SRTM elevation and slope as inputs.</p>
              </div>
              <div className="report-method-row">
                <h4 className="report-method-label">Annual loss rate</h4>
                <p className="report-method-text">Rates use two endpoints only (2017 and 2025) and describe an average, not a trend. Gross loss can overstate lasting change.</p>
              </div>
              <div className="report-method-row">
                <h4 className="report-method-label">Fragmentation</h4>
                <p className="report-method-text">Patch count, mesh size, largest patch index, edge density and core area come from one classified map per year, 2017 to 2025, on a 10 m grid. Patches are 8-connected after one-pixel denoising, and core area excludes a 100 m edge band. These measure habitat pattern, not animal movement.</p>
              </div>
              <div className="report-method-row">
                <h4 className="report-method-label">Habitat risk</h4>
                <p className="report-method-text">A screening score ranks suspected-change patches by change and threat, habitat value and langur evidence, adjacent exposure, and governance and protection context. It is a priority for review, not a probability or confirmed risk. It uses partner-supplied data; full acknowledgements will be added.</p>
              </div>
              <div className="report-method-row">
                <h4 className="report-method-label">Study areas</h4>
                <p className="report-method-text">Metrics are clipped to named study areas and an overall landscape rollup. &quot;Pu Luong Karst&quot; is the analysis region. &quot;Pu Luong&quot; is the name on the protected-area layer. Study-area boundaries were supplied by Save Wildlife Vietnam.</p>
              </div>
              <div className="report-method-row">
                <h4 className="report-method-label">Limitations</h4>
                <p className="report-method-text">Land-cover changes are suspected from classification and are not field-verified.</p>
              </div>
            </div>
            <h4 className="report-subheading">Data sources</h4>
            <ul className="report-source-list">{report.sources.map((source, index) => {
              const href = source.url ? safeSourceHref(source.url) : undefined
              const label = readableSourceName(source.label)
              return <li key={`${source.url ?? source.label}-${index}`}>
                {href
                  ? <a href={href} target="_blank" rel="noopener noreferrer">{label}</a>
                  : label}
              </li>
            })}</ul>
            <h4 className="report-subheading">Known limitations</h4>
            <div className="report-limit-list">{[...limitationEntries.entries()].map(([limit, entry], index) => (
              <div className="report-limit-card" key={`${index}-${limit}`}>
                <span className="report-limit-number">{String(index + 1).padStart(2, '0')}</span>
                <div>{entry.caveat ? <p>{limit}</p> : <LimitationsDisplay text={limit} grade={entry.grade} />}</div>
              </div>
            ))}</div>
          </section>

          {report.sections.some((section) => ['habitat-risk', 'fragmentation', 'policy'].includes(section.step)) && (
            <section className="report-section report-calculation-section" aria-labelledby="report-risk-method">
              <h2 id="report-risk-method" className="report-calculation-title">How these figures were calculated</h2>
              <h3>Fragmentation</h3>
              <p>Each figure is a snapshot from a single year's land-cover map. A comparison between two years is not a verified trend. These figures describe the shape of the habitat on the map and do not measure animal movement.</p>
              <h3>Habitat risk</h3>
              <p>The score shown for each site is its highest-scoring suspected-change patch (0 to 100). It is not a site-wide risk, a probability, or a measure of model accuracy. Sites with no scored patch are omitted, which does not mean low risk.</p>
              <p>Each patch is scored on four dimensions:</p>
              <ul>
                <li>Threat activity (T): 30%</li>
                <li>Habitat value at risk (V): 30%</li>
                <li>Adjacent exposure (E): 25%</li>
                <li>Governance leverage (G): 15%</li>
              </ul>
              <p>Bands: P1 is 60 or above, P2 is 40 to 59.9, P3 is below 40. Weights and scoring anchors are provisional.</p>
              <h3>Policy options</h3>
              <p>Options are matched to suspected land-cover changes using fixed rules and site context. Missing information is treated as an assumption. Grades: already in place; ready when all conditions are met; confirm first when a condition is partial or unknown; groundwork when a condition is unmet. Options need Save Vietnam's Wildlife and legal review and are not legal conclusions.</p>
            </section>
          )}
        </article>
      </div>
    </div>,
    document.body,
  )
}

function groupFindings(findings: PinnedItem[]): PinnedItem[][] {
  const groups: PinnedItem[][] = []
  for (const item of findings) {
    const previous = groups[groups.length - 1]
    const sameContext = previous && previous[0].area === item.area
      && displayPeriod(previous[0]) === displayPeriod(item)
      && previous[0].source === item.source
      && JSON.stringify(previous[0].sourceLinks ?? []) === JSON.stringify(item.sourceLinks ?? [])
    if (sameContext) previous.push(item)
    else groups.push([item])
  }
  return groups
}

function ReportSources({ item }: { item: PinnedItem }) {
  return <>{item.sourceLinks?.length ? item.sourceLinks.map((source, index) => {
    const href = safeSourceHref(source.url)
    return <span className={item.step === 'policy' ? 'report-policy-source' : undefined} key={`${source.url}-${index}`}>
      {href
        ? <a href={href} target="_blank" rel="noopener noreferrer">{cleanReportText(source.title)}</a>
        : cleanReportText(source.title)}
      {source.locator ? ` — ${source.locator}` : ''}
      {index < item.sourceLinks!.length - 1 && '; '}
    </span>
  }) : readableSourceName(item.source)}</>
}

function ReportFindingGroup({ items }: { items: PinnedItem[] }) {
  const first = items[0]
  const sharedDetail = items.length > 1 && first.step !== 'policy'
    && items.every((item) => reportDetailWithoutRepeatedScope(item.detail, item.area) === reportDetailWithoutRepeatedScope(first.detail, first.area))
      ? reportDetailWithoutRepeatedScope(first.detail, first.area) : undefined
  return <div className="report-finding-group">
    {items.some((item) => item.source.includes('annual_compare.py') && item.period && isCrossSourceComparePeriod(item.period.start, item.period.end)) && <p className="report-section-note">{CROSS_SOURCE_COMPARE_NOTICE}</p>}
    <div className="report-context-opening">
      <div className="report-context-line">
        <span>{cleanReportText(first.area)} · {displayPeriod(first)}</span>
        {sharedDetail && <span>{sharedDetail}</span>}
        <span><b>Source:</b> <ReportSources item={first} /></span>
      </div>
      <ReportFinding item={first} sharedDetail={sharedDetail} />
    </div>
    {items.slice(1).map((item) => <ReportFinding item={item} sharedDetail={sharedDetail} key={item.id} />)}
  </div>
}

function ReportFinding({ item, sharedDetail }: { item: PinnedItem; sharedDetail?: string }) {
  return <div className={item.step === 'policy' ? 'report-finding report-policy-finding' : 'report-finding'}>
    <div className="report-finding-head">
      <h4>{cleanReportText(item.label)}</h4>
      {displayValue(item) && <strong>
        {item.step === 'habitat-risk' && item.value && Number.isFinite(Number(item.value))
          ? `${priorityBand(Number(item.value))} · `
          : ''}{displayValue(item)}
      </strong>}
    </div>
    {isQuarryFinding(item) && <p className="report-quarry-basis">Quarry: {quarryBasisDisplay(item.quarryBasis ?? 'inside-only')}</p>}
    {(item.validation === 'sample' || item.validation === 'validated') && <p>{item.validation === 'sample' ? 'Illustrative sample' : 'Independently validated'}</p>}
    {item.step === 'policy' && item.detail && <p>
      <span className="report-status-chip">{cleanReportText(item.detail).replace(/^./, (letter) => letter.toUpperCase())}</span>
    </p>}
    {item.step === 'policy' && <PolicyCardConditions text={item.limitations} grade={item.detail} fit={item.fit} />}
    {item.step !== 'policy' && !sharedDetail && reportDetailWithoutRepeatedScope(item.detail, item.area) && <p>{reportDetailWithoutRepeatedScope(item.detail, item.area)}</p>}
    {item.step === 'fragmentation' && item.label === 'Largest patch index' && item.value && <p className="report-section-note">
      The largest single habitat patch makes up about {item.value}% of the landscape.
    </p>}
    {item.step === 'fragmentation' && item.label === 'Effective mesh size' && <p className="report-section-note">
      Higher values mean the habitat is in larger, more connected pieces.
    </p>}
    {item.image?.approvedForReport && (
      <figure className="report-map-figure">
        <img src={item.image.url} alt={item.image.alt} />
      </figure>
    )}
  </div>
}

function PolicyCardConditions({ text, grade, fit }: { text: string; grade?: string; fit?: string }) {
  const parsed = parsePolicyLimitations(cleanReportText(text), grade)
  const conditions = [
    ...parsed.assumptions.map((assumption) => formatPolicyCondition('Assumed', assumption)),
    ...parsed.checks.map((condition) => formatPolicyCondition(condition.status, condition.text)),
  ]
  return <div className="report-policy-conditions">
    {conditions.length > 0 && <div className="report-policy-checks" aria-label="Conditions to confirm">
      {conditions.map((condition, index) => <p key={`${index}-${condition}`}>{condition}</p>)}
    </div>}
    {fit?.trim() && <div className="report-policy-fit">
      <h5>How it fits</h5>
      <p>{fit}</p>
    </div>}
    {parsed.note && <div className="report-policy-note" aria-label="Limitations"><p>{parsed.note}</p></div>}
  </div>
}

function LimitationsDisplay({ text, grade }: { text: string; grade?: string }) {
  const parsed = parsePolicyLimitations(cleanReportText(text), grade)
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
