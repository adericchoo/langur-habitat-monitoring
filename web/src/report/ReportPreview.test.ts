import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ReportDocument } from './document'
import type { PinnedItem } from './pins'
import { QUARRY_METHOD_NOTE } from './quarryScope'

vi.mock('react-dom', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-dom')>()
  return { ...original, createPortal: (children: ReactNode) => children }
})

import ReportPreview, { formatReportGeneratedAt } from './ReportPreview'
import reportPreviewSource from './ReportPreview.tsx?raw'
import { CROSS_SOURCE_COMPARE_NOTICE } from '../compare/compareSourceNotice'
import { buildModelConfidenceReport, MODEL_CONFIDENCE_CLASS_IDS, MODEL_CONFIDENCE_EARLY_SOURCE_NOTE, MODEL_CONFIDENCE_METHOD_NOTE, MODEL_CONFIDENCE_QUARRY_NOTE } from './modelConfidence'
import { buildInternalTestMetricsReport, INTERNAL_TEST_METRICS_CAPTION } from './internalTestMetrics'

const base = (id: string, step: string, label: string): PinnedItem => ({
  id, step, label, area: 'Example area', period: { start: 2017, end: 2025 },
  validation: 'screening', source: 'Example source', limitations: 'Example limitation.',
})

const loss = { ...base('loss', 'habitat-loss', 'Forest cleared'), value: '149.2', unit: 'ha' }
const fragmentation = { ...base('fragmentation', 'fragmentation', 'Largest patch index'), value: '36.08', unit: '%' }
const risk = { ...base('risk', 'habitat-risk', 'Top hotspot priority'), value: '64.3', unit: '/100' }
const policy: PinnedItem = {
  ...base('policy', 'policy', 'Environmental remediation deposit'),
  detail: 'Conditions to confirm first',
  limitations: 'Conditions to confirm first. Assumed: Quarry licence status. Check: Permit: unknown. Review the permit.',
  sourceLinks: [
    { title: 'Primary source', url: 'https://example.test/primary', locator: 'Article 37' },
    { title: 'Additional source', url: 'https://example.test/additional', locator: 'page 2' },
  ],
}

const report: ReportDocument = {
  title: 'Habitat screening report', generatedAt: '2026-12-14T00:00:00.000Z',
  itemCount: 4, areas: ['Example area'], periods: [{ start: 2017, end: 2025 }],
  containsSampleData: false, sources: [
    { label: 'Example source' },
    { label: 'Primary source — Article 37', url: 'https://example.test/primary' },
    { label: 'Additional source — page 2', url: 'https://example.test/additional' },
  ],
  limitations: [loss.limitations, fragmentation.limitations, risk.limitations, policy.limitations],
  sections: [
    { step: 'habitat-loss', title: 'Habitat loss', findings: [loss] },
    { step: 'fragmentation', title: 'Fragmentation', findings: [fragmentation] },
    { step: 'habitat-risk', title: 'Habitat risk', findings: [risk] },
    { step: 'policy', title: 'Policy', findings: [policy] },
  ],
}

function renderReport(documentToRender: ReportDocument) {
  vi.stubGlobal('document', { body: {} })
  try {
    return renderToStaticMarkup(createElement(ReportPreview, { report: documentToRender, onClose: () => {} }))
  } finally {
    vi.unstubAllGlobals()
  }
}

describe('report preview text', () => {
  const confidenceLabels = {
    plain_forest: 'Plain forest',
    karst_forest: 'Karst forest',
    quarry: 'Quarry',
    agriculture: 'Agriculture',
    urban: 'Urban',
    other: 'Other',
    forest: 'Forest (plain + karst forest)',
  } as const

  const confidenceData = {
    years: [2010, 2017, 2025].map((year) => ({
      year,
      classes: MODEL_CONFIDENCE_CLASS_IDS.map((id) => ({
        id, label: confidenceLabels[id], mean_conf: 61, median_conf: 62, pct_ge_80: 30, area_ha: 123.4,
      })),
    })),
  }
  const internalTestData = {
    schema_version: 1,
    model_year: 2025,
    stage1: {
      threshold: 'none', overall_test_accuracy: 99.3,
      classes: [
        { id: 'forest', label: 'Forest', recall: 100, precision_test: 99.3, precision_landscape: 99.7 },
        { id: 'quarry', label: 'Quarry', recall: 100, precision_test: 100, precision_landscape: 100 },
        { id: 'agriculture', label: 'Agriculture', recall: 99.5, precision_test: 97.3, precision_landscape: 99.7 },
        { id: 'urban', label: 'Urban', recall: 99, precision_test: 100, precision_landscape: 100 },
        { id: 'other', label: 'Other', recall: 98, precision_test: 100, precision_landscape: 100 },
      ],
    },
    stage2: {
      accuracy: 80.6, correct: 133, total: 165,
      confusion_matrix: { labels: ['Plain forest', 'Karst forest'], rows: [[26, 24], [8, 107]] },
      classes: [
        { id: 'plain_forest', label: 'Plain forest', recall: 52, precision_test: 76.5 },
        { id: 'karst_forest', label: 'Karst forest', recall: 93, precision_test: 81.7 },
      ],
    },
  }

  it('renders display labels for every model-confidence class key', () => {
    const modelConfidence = buildModelConfidenceReport([2025], confidenceData)
    const html = renderReport({ ...report, modelConfidence })
    for (const id of MODEL_CONFIDENCE_CLASS_IDS) {
      expect(html).toContain(confidenceLabels[id])
      expect(html).not.toContain(`<th scope="row">${id}</th>`)
    }
  })

  it('renders single-year model confidence with both required caveats', () => {
    const modelConfidence = buildModelConfidenceReport([2025], confidenceData)
    const html = renderReport({ ...report, modelConfidence })
    expect(html).toContain('Model confidence by class')
    expect(html).toContain('Selected year · 2025')
    expect(html.replace(/&#x27;/g, "'")).toContain(MODEL_CONFIDENCE_METHOD_NOTE)
    expect(html).toContain(MODEL_CONFIDENCE_QUARRY_NOTE)
    expect(html).toContain('Plain forest')
    expect(html).toContain('123.4')
  })

  it('renders Earlier and Later rows and the early-source note for a Compare pair', () => {
    const modelConfidence = buildModelConfidenceReport([2010, 2025], confidenceData)
    const html = renderReport({ ...report, modelConfidence })
    expect(html).toContain('Earlier · 2010')
    expect(html).toContain('Later · 2025')
    expect(html).toContain(MODEL_CONFIDENCE_EARLY_SOURCE_NOTE)
  })

  it('omits the early-source note when all report years are 2017 or later', () => {
    const modelConfidence = buildModelConfidenceReport([2017, 2025], confidenceData)
    const html = renderReport({ ...report, modelConfidence })
    expect(html).not.toContain(MODEL_CONFIDENCE_EARLY_SOURCE_NOTE)
  })

  it('prints unavailable text for missing data without substituting zeroes', () => {
    const modelConfidence = buildModelConfidenceReport([2010], undefined)
    const html = renderReport({ ...report, modelConfidence })
    expect(html).toContain('confidence unavailable for 2010')
    expect(html).not.toContain('0.00')
  })

  it('renders the same 2025 model accuracy section in single-year and Compare reports', () => {
    const internalTestMetrics = buildInternalTestMetricsReport(internalTestData)
    for (const years of [[2025], [2017, 2025]]) {
      const modelConfidence = buildModelConfidenceReport(years, confidenceData)
      const html = renderReport({ ...report, modelConfidence, internalTestMetrics })
      expect(html).toContain('Internal test accuracy')
      expect(html).toContain('2025 model')
      expect(html).toContain('99.3%')
      expect(html).toContain('80.6% (133/165)')
      expect(html.replace(/&#x27;/g, "'")).toContain(INTERNAL_TEST_METRICS_CAPTION)
      expect(html).toContain('26')
      expect(html).toContain('107')
    }
  })

  it('shows the required unavailable message and caption when internal metrics are missing', () => {
    const html = renderReport({ ...report, internalTestMetrics: undefined })
    expect(html).toContain('internal test accuracy unavailable')
    expect(html.replace(/&#x27;/g, "'")).toContain(INTERNAL_TEST_METRICS_CAPTION)
  })

  it('shows the cross-source notice for pinned Compare findings in the printable report', () => {
    const crossCompare = {
      ...base('compare-cross', 'habitat-loss', 'Forest gross loss 2016 → 2017'),
      source: 'annual_compare.py; aligned six-class classifier rasters',
      period: { start: 2016, end: 2017 }, value: '421.7', unit: 'ha',
    }
    const html = renderReport({ ...report,
      sections: [{ step: 'habitat-loss', title: 'Habitat loss', findings: [crossCompare] }],
    })
    expect(html).toContain(CROSS_SOURCE_COMPARE_NOTICE)
    const noticeIndex = html.indexOf(CROSS_SOURCE_COMPARE_NOTICE)
    const findingIndex = html.indexOf('report-finding-head', noticeIndex)
    expect(findingIndex).toBeGreaterThan(noticeIndex)
    expect(reportPreviewSource).toContain('isCrossSourceComparePeriod(item.period.start, item.period.end)')
  })

  it('prints the saved quarry basis per figure and includes the method note once', () => {
    const quarry = {
      ...base('quarry', 'habitat-loss', 'Quarry footprint'),
      value: '25.75', unit: 'ha', quarryBasis: 'inside-plus-3km' as const,
    }
    const html = renderReport({
      ...report,
      sections: [{ step: 'habitat-loss', title: 'Habitat loss', findings: [quarry] }],
      limitations: [quarry.limitations],
    })
    expect(html).toContain('Inside region + 3 km nearby (nearest-region assignment)')
    expect(html.match(new RegExp(QUARRY_METHOD_NOTE, 'g'))).toHaveLength(1)
  })

  it('labels a quarry pin without a saved basis as inside-only for legacy pins', () => {
    const quarry = { ...base('quarry-legacy', 'habitat-loss', 'Quarry footprint'), value: '10', unit: 'ha' }
    const html = renderReport({
      ...report,
      sections: [{ step: 'habitat-loss', title: 'Habitat loss', findings: [quarry] }],
      limitations: [quarry.limitations],
    })
    expect(html).toContain('Inside region only')
    expect(html).not.toContain('nearest-region assignment')
  })

  it('renders a saved source URL with its passage fragment unchanged', () => {
    const passageUrl = 'https://example.test/law#:~:text=buffer%2Dzone%20rules'
    const html = renderReport({
      ...report,
      sources: [{ label: 'Decree — Article 37', url: passageUrl }],
    })

    expect(html).toContain(`href="${passageUrl}"`)
  })

  it('renders the approved methods copy while retaining the generated sources in print output', () => {
    const html = renderReport(report)
    expect(html).not.toContain('This preview records the sources supplied with the selected findings.')
    const methodHtml = html.match(/<div class="report-method-list">([\s\S]*?)<\/div><h4 class="report-subheading">Data sources/)?.[1] ?? ''
    const rows = [...methodHtml.matchAll(/<div class="report-method-row"><h4 class="report-method-label">([\s\S]*?)<\/h4><p class="report-method-text">([\s\S]*?)<\/p><\/div>/g)]
    expect(rows).toHaveLength(6)
    expect(methodHtml).not.toContain('<b>')
    const methodText = (value: string) => value.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"')
    const expected = [
      ['Land cover and habitat loss', 'Habitat loss is screened by comparing classified land-cover maps for 2017 and 2025. Both maps come from the same source and use a six-class legend at 10 m resolution. Loss means gross conversion of habitat classes to other classes. The quarry and agriculture shares come from the class each area changed into, not from a separate driver dataset. The v3 2025 classification used Google Earth Engine\'s Satellite Embedding V1 Annual and USGS SRTM elevation and slope as inputs.'],
      ['Annual loss rate', 'Rates use two endpoints only (2017 and 2025) and describe an average, not a trend. Gross loss can overstate lasting change.'],
      ['Fragmentation', 'Patch count, mesh size, largest patch index, edge density and core area come from one classified map per year, 2017 to 2025, on a 10 m grid. Patches are 8-connected after one-pixel denoising, and core area excludes a 100 m edge band. These measure habitat pattern, not animal movement.'],
      ['Habitat risk', 'A screening score ranks suspected-change patches by change and threat, habitat value and langur evidence, adjacent exposure, and governance and protection context. It is a priority for review, not a probability or confirmed risk. It uses partner-supplied data; full acknowledgements will be added.'],
      ['Study areas', 'Metrics are clipped to named study areas and an overall landscape rollup. "Pu Luong Karst" is the analysis region. "Pu Luong" is the name on the protected-area layer. Study-area boundaries were supplied by Save Wildlife Vietnam.'],
      ['Limitations', 'Land-cover changes are suspected from classification and are not field-verified.'],
    ]
    rows.forEach((row, index) => {
      expect([methodText(row[1]), methodText(row[2])]).toEqual(expected[index])
    })
    expect(html).toContain('Study-area boundaries were supplied by Save Wildlife Vietnam.')
    expect(html).toContain('Example source')
    expect(methodHtml).not.toContain('Land cover and habitat loss:</b>')
    expect(reportPreviewSource).toContain('onClick={() => window.print()}')
    expect(reportPreviewSource).toContain('report-documentation-section')
  })

  it('shows shared Habitat loss context and Forest measure once for five unchanged values', () => {
    const labels = ['Forest area remaining', 'Forest cleared', 'Forest regained', 'Mean annual gross loss rate · 2017–2025', 'Quarry footprint']
    const values = ['2458.3', '149.2', '141.1', '0.68', '1081.8']
    const findings = labels.map((label, index) => ({
      ...base(`forest-${index}`, 'habitat-loss', label),
      area: 'All regions (overall)', source: 'forest_loss_2017_2025',
      detail: 'Forest · All regions (overall)', value: values[index],
      unit: index === 3 ? '%/yr' : 'ha',
    }))
    const html = renderReport({ ...report, selectedRegion: 'Pu Luong Karst',
      sections: [{ step: 'habitat-loss', title: 'Habitat loss', findings }] })
    const section = html.match(/<section class="report-section"[^>]*>([\s\S]*?)<section class="report-section report-documentation-section"/)?.[1] ?? ''
    expect((section.match(/All regions \(overall\) · 2017 to 2025/g) ?? [])).toHaveLength(1)
    expect((section.match(/Source:<\/b> Forest loss 2017 to 2025/g) ?? [])).toHaveLength(1)
    expect((section.match(/<span>Forest<\/span>/g) ?? [])).toHaveLength(1)
    for (const label of labels) expect(section).toContain(label)
    for (const value of ['2,458 ha', '149 ha', '141 ha', '0.68 %/yr', '1,082 ha']) expect(section).toContain(value)
    expect(html).toContain('Pu Luong Karst · Generated')
  })

  it('starts another context for a different area or period and retains a single finding context', () => {
    const findings = [
      { ...loss, area: 'Kim Bang' },
      { ...loss, id: 'other-area', area: 'Tam Diep' },
      { ...loss, id: 'other-period', area: 'Tam Diep', period: { start: 2018, end: 2024 } },
    ]
    const html = renderReport({ ...report, sections: [{ step: 'habitat-loss', title: 'Habitat loss', findings }] })
    expect(html).toContain('Kim Bang · 2017 to 2025')
    expect(html).toContain('Tam Diep · 2017 to 2025')
    expect(html).toContain('Tam Diep · 2018 to 2024')
    expect((html.match(/Source:<\/b> Example source/g) ?? [])).toHaveLength(3)
  })

  it('shows only the Step 00 region on the cover, even when findings span other areas', () => {
    const withOtherAreas = { ...report, selectedRegion: 'Kim Bang', areas: ['Example area', 'Tam Diep', 'Pu Luong Karst'] }
    const html = renderReport(withOtherAreas)
    const cover = html.match(/<header class="report-cover">([\s\S]*?)<\/header>/)?.[1]
    expect(cover).toContain('Kim Bang · Generated')
    expect(cover).not.toContain('Tam Diep')
    expect(cover).not.toContain('Pu Luong Karst')
    expect(html).toContain('Example area · 2017 to 2025')
  })

  it('keeps the saved region on an existing report and uses the Step 00 label for Overall', () => {
    const existing = { ...report, selectedRegion: 'Kim Bang' }
    let liveStep00Selection = 'Kim Bang'
    const before = renderReport(existing)
    liveStep00Selection = 'Overall · landscape'
    const after = renderReport(existing)
    expect(liveStep00Selection).toBe('Overall · landscape')
    expect(after).toBe(before)
    expect(after).toContain('Kim Bang · Generated')

    const regenerated = { ...existing, selectedRegion: liveStep00Selection }
    expect(renderReport(regenerated)).toContain('Overall · landscape · Generated')
  })

  it('uses the saved finding area for an older snapshot without a selected region', () => {
    expect(renderReport(report)).toContain('Example area · Generated')
    expect(renderReport({ ...report, areas: [] })).toContain('Area not specified · Generated')
  })

  it('shows the report generation date and time in Singapore time', () => {
    expect(formatReportGeneratedAt('2026-12-14T02:55:00.000Z')).toBe('14 Dec 2026 · 10:55 AM (GMT+8)')
  })

  it('preserves every visible text string in a full report fixture', () => {
    const html = renderReport(report)
    expect(html).not.toMatch(/\s(?:hidden|aria-hidden="true")\b|display\s*:\s*none/i)
    const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    expect(text).toContain('Land cover and habitat loss')
    expect(text).toContain('Forest means classes 1 + 2 (plain + karst forest; total tree cover). Habitat means class 2 (karst forest), a subset of Forest. Do not sum Forest and Habitat.')
    expect(text).not.toContain('Forest means non-karst forest.')
    expect(text).not.toContain('Land cover and habitat loss:')
    expect(text).not.toContain('This preview records the sources supplied with the selected findings.')
    expect(text).toMatchInlineSnapshot(`"Report preview · 4 pinned Export PDF Close HABITAT SCREENING REPORT · PUBLIC REVIEW DRAFT Habitat screening report Example area · Generated 14 Dec 2026 · 8:00 AM (GMT+8) READ AS SCREENING, NOT PROOF Satellite-derived estimates identify places for further review. They do not confirm clearing, quarry activity, karst habitat, or langur presence. Model scores are not verified accuracy. Public locations must be approved and generalized before sharing. At a glance All figures are screening estimates. 149 ha Forest cleared · Example area 36.08 % Largest patch index · Example area 64.3 /100 · P1 Example area · Top hotspot priority Habitat loss Forest loss: inside region only. Screening estimate from 2017 and 2025 land-cover maps. Not field-verified. Shows gross habitat loss, so it overstates lasting change. Two dates only, so there is no trend. Forest means classes 1 + 2 (plain + karst forest; total tree cover). Habitat means class 2 (karst forest), a subset of Forest. Do not sum Forest and Habitat. Example area · 2017 to 2025 Source: Example source Forest cleared 149 ha Fragmentation Fragmentation: inside region only. Screening estimate from a single-year land-cover map. Not field-verified. A snapshot, so there is no trend. Example area · 2017 to 2025 Source: Example source Largest patch index 36.08 % The largest single habitat patch makes up about 36.08% of the landscape. Habitat risk Habitat risk: inside region only. Score of the highest-ranked suspected-change patch at each site. It is not a site-wide risk or a probability. Weights are provisional. Sites with no scored patches are omitted, which does not mean low risk. Partner review is required. Example area · 2017 to 2025 Source: Example source Top hotspot priority P1 · 64.3 /100 Policy Policy: inside region only. Options are matched to suspected land-cover changes using fixed rules and site context. Missing information is treated as an assumption. Options need Save Vietnam&#x27;s Wildlife and legal review and are not legal conclusions. Example area · 2017 to 2025 Source: Primary source — Article 37; Additional source — page 2 Environmental remediation deposit Conditions to confirm first Assumed: quarry licence status. Unknown: Permit Review the permit. Internal test accuracy These figures come from the model&#x27;s own held-out test polygons. They are not an independent validation of the maps. Quarry&#x27;s 100% should be read with caution, because quarry model confidence is low. Karst vs plain forest is the weakest split (80.6%). Figures are for the 2025 model and have not been checked for 2000-2016. internal test accuracy unavailable DOCUMENTATION Methods and data sources Land cover and habitat loss Habitat loss is screened by comparing classified land-cover maps for 2017 and 2025. Both maps come from the same source and use a six-class legend at 10 m resolution. Loss means gross conversion of habitat classes to other classes. The quarry and agriculture shares come from the class each area changed into, not from a separate driver dataset. The v3 2025 classification used Google Earth Engine&#x27;s Satellite Embedding V1 Annual and USGS SRTM elevation and slope as inputs. Annual loss rate Rates use two endpoints only (2017 and 2025) and describe an average, not a trend. Gross loss can overstate lasting change. Fragmentation Patch count, mesh size, largest patch index, edge density and core area come from one classified map per year, 2017 to 2025, on a 10 m grid. Patches are 8-connected after one-pixel denoising, and core area excludes a 100 m edge band. These measure habitat pattern, not animal movement. Habitat risk A screening score ranks suspected-change patches by change and threat, habitat value and langur evidence, adjacent exposure, and governance and protection context. It is a priority for review, not a probability or confirmed risk. It uses partner-supplied data; full acknowledgements will be added. Study areas Metrics are clipped to named study areas and an overall landscape rollup. &quot;Pu Luong Karst&quot; is the analysis region. &quot;Pu Luong&quot; is the name on the protected-area layer. Study-area boundaries were supplied by Save Wildlife Vietnam. Limitations Land-cover changes are suspected from classification and are not field-verified. Data sources Example source Primary source — Article 37 Additional source — page 2 Known limitations 01 Screening estimate from 2017 and 2025 land-cover maps. Not field-verified. Shows gross habitat loss, so it overstates lasting change. Two dates only, so there is no trend. 02 Screening estimate from a single-year land-cover map. Not field-verified. A snapshot, so there is no trend. 03 Score of the highest-ranked suspected-change patch at each site. It is not a site-wide risk or a probability. Weights are provisional. Sites with no scored patches are omitted, which does not mean low risk. Partner review is required. 04 Policy options depend on assumed or unknown site conditions and on a translation that may predate later amendments. See the Policy section. How these figures were calculated Fragmentation Each figure is a snapshot from a single year&#x27;s land-cover map. A comparison between two years is not a verified trend. These figures describe the shape of the habitat on the map and do not measure animal movement. Habitat risk The score shown for each site is its highest-scoring suspected-change patch (0 to 100). It is not a site-wide risk, a probability, or a measure of model accuracy. Sites with no scored patch are omitted, which does not mean low risk. Each patch is scored on four dimensions: Threat activity (T): 30% Habitat value at risk (V): 30% Adjacent exposure (E): 25% Governance leverage (G): 15% Bands: P1 is 60 or above, P2 is 40 to 59.9, P3 is below 40. Weights and scoring anchors are provisional. Policy options Options are matched to suspected land-cover changes using fixed rules and site context. Missing information is treated as an assumption. Grades: already in place; ready when all conditions are met; confirm first when a condition is partial or unknown; groundwork when a condition is unmet. Options need Save Vietnam&#x27;s Wildlife and legal review and are not legal conclusions."`)
  })

  it('shows the exact saved fit text between conditions and limitations', () => {
    const fit = 'The saved explanation stays exactly as written.\nA second line remains separate.'
    const withFit: ReportDocument = {
      ...report,
      sections: report.sections.map((section) => section.step === 'policy'
        ? { ...section, findings: [{ ...policy, fit }] }
        : section),
    }
    const html = renderReport(withFit)
    expect(html).toContain('<h5>How it fits</h5><p>The saved explanation stays exactly as written.\nA second line remains separate.</p>')
    expect(html.indexOf('Assumed: quarry licence status.')).toBeLessThan(html.indexOf('How it fits</h5>'))
    expect(html.indexOf('How it fits</h5>')).toBeLessThan(html.indexOf('Review the permit.'))
    expect(html.indexOf('Primary source')).toBeLessThan(html.indexOf('How it fits</h5>'))
  })

  it('shows no fit heading or empty fit block for an older pin without the field', () => {
    const html = renderReport(report)
    expect(html).not.toContain('class="report-policy-fit"')
    expect(html).not.toContain('<h5>How it fits</h5>')
  })

  it('shows approved images without a caption line in the report', () => {
    const findingImage = {
      url: 'data:image/png;base64,AA', alt: 'Finding map',
      caption: 'Finding caption stays saved', approvedForReport: true as const,
    }
    const overviewImage = {
      url: 'data:image/png;base64,BB', alt: 'Area map',
      caption: 'Overview caption stays saved', approvedForReport: true as const,
    }
    const withImages: ReportDocument = {
      ...report,
      overviewImage,
      sections: report.sections.map((section) => section.step === 'habitat-loss'
        ? { ...section, findings: [{ ...loss, image: findingImage }] }
        : section),
    }
    const html = renderReport(withImages)
    expect(html).toContain('alt="Finding map"')
    expect(html).toContain('alt="Area map"')
    expect(html).not.toContain('Finding caption stays saved')
    expect(html).not.toContain('Overview caption stays saved')
    expect(html).not.toContain('<figcaption>')
    expect(findingImage.caption).toBe('Finding caption stays saved')
    expect(overviewImage.caption).toBe('Overview caption stays saved')
  })
})
