import type { PinnedItem } from './pins'
import { STEPS } from '../steps'
import type { ModelConfidenceReport } from './modelConfidence'
import { INTERNAL_TEST_METRICS_CAPTION, type InternalTestMetricsReport } from './internalTestMetrics'

export interface ReportSection {
  step: string
  title: string
  findings: PinnedItem[]
}

export interface ReportSource {
  label: string
  url?: string
}

/** A snapshot of approved display data assembled when Generate report is clicked. */
export interface ReportDocument {
  title: string
  generatedAt: string
  itemCount: number
  areas: string[]
  selectedRegion?: string
  periods: { start: number; end: number }[]
  containsSampleData: boolean
  sources: ReportSource[]
  limitations: string[]
  sections: ReportSection[]
  overviewImage?: PinnedItem['image']
  /** New optional report field; older saved pins and report payloads remain valid. */
  modelConfidence?: ModelConfidenceReport
  /** Optional static model evaluation; older saved report payloads remain valid. */
  internalTestMetrics?: InternalTestMetricsReport
}

export function buildReportDocument(
  items: PinnedItem[], generatedAt = new Date(), overviewImage?: PinnedItem['image'],
  selectedRegion?: string, modelConfidence?: ModelConfidenceReport,
  internalTestMetrics?: InternalTestMetricsReport,
): ReportDocument {
  const sections = STEPS.filter((step) => step.slug !== 'report')
    .map((step) => ({
      step: step.slug,
      title: step.label,
      findings: items
        .filter((item) => item.step === step.slug)
        .map((item) => ({
          ...item,
          ...(item.step === 'policy' && item.fit !== undefined ? { fit: item.fit } : {}),
          period: item.period ? { ...item.period } : null,
          image: item.image?.approvedForReport ? { ...item.image } : undefined,
        })),
    }))
    .filter((section) => section.findings.length > 0)

  const findings = sections.flatMap((section) => section.findings)
  const periods = new Map<string, { start: number; end: number }>()
  for (const item of findings) {
    if (item.period) {
      periods.set(`${item.period.start}-${item.period.end}`, item.period)
    }
  }

  const sourcesByKey = new Map<string, ReportSource>()
  for (const item of findings) {
    const linked = item.sourceLinks?.filter((source) => source.title && source.url) ?? []
    const itemSources: ReportSource[] = linked.length > 0
      ? linked.map((source) => ({
          label: source.locator ? `${source.title} — ${source.locator}` : source.title,
          url: source.url,
        }))
      : item.source ? [{ label: item.source }] : []
    for (const source of itemSources) {
      const key = source.url ? `${source.url}\n${source.label}` : source.label
      if (!sourcesByKey.has(key)) sourcesByKey.set(key, source)
    }
  }

  return {
    title: 'Habitat screening report',
    generatedAt: generatedAt.toISOString(),
    itemCount: findings.length,
    areas: [...new Set(findings.map((item) => item.area))],
    ...(selectedRegion ? { selectedRegion } : {}),
    periods: [...periods.values()],
    containsSampleData: findings.some((item) => item.validation === 'sample'),
    sources: [...sourcesByKey.values()],
    limitations: [...new Set(findings.map((item) => item.limitations))],
    sections,
    overviewImage: overviewImage?.approvedForReport ? { ...overviewImage } : undefined,
    ...(modelConfidence ? { modelConfidence } : {}),
    ...(internalTestMetrics ? { internalTestMetrics } : {}),
  }
}

/** Existing text preview, generated from the same data as the future page layout. */
export function formatReportPreview(document: ReportDocument): string {
  const lines = [
    `# ${document.title}`,
    '',
    `Generated ${document.generatedAt.slice(0, 10)} · ${document.itemCount} pinned item${document.itemCount === 1 ? '' : 's'}`,
    '',
    `_Screening product — suspected / likelihood, not confirmed.${document.containsSampleData ? ' Includes sample data.' : ''}_`,
    '',
  ]

  for (const section of document.sections) {
    lines.push(`## ${section.title}`)
    for (const item of section.findings) {
      const value = item.value
        ? `${item.value}${item.unit ? ` ${item.unit}` : ''}`
        : item.detail ?? '—'
      const label = item.value && item.detail ? `${item.label} · ${item.detail}` : item.label
      lines.push(`- ${label}: ${value}`)
    }
    lines.push('')
  }

  if (document.modelConfidence) {
    lines.push('## Model confidence by class')
    lines.push("Model confidence is the classifier's probability for the class it assigned. It is not validated accuracy, and it is not precision or recall.")
    if (document.modelConfidence.earlySourceNote) {
      lines.push('2000-2016 maps are based on 30 m Landsat data; 2017 onward uses a different source. Compare areas in hectares, and do not read changes across 2016/2017 as a trend.')
    }
    lines.push('Quarry confidence is low in every year and should be read with caution.')
    for (const year of document.modelConfidence.years) {
      lines.push(`### ${year.label} · ${year.year}`)
      if (!year.classes) {
        lines.push(`confidence unavailable for ${year.year}`)
      } else {
        for (const row of year.classes) {
          lines.push(`- ${row.label}: mean ${row.mean_conf}%; median ${row.median_conf}%; ${row.pct_ge_80}% at or above 80%; ${row.area_ha} ha`)
        }
      }
    }
    lines.push('')
  }

  lines.push('## Internal test accuracy')
  lines.push(INTERNAL_TEST_METRICS_CAPTION)
  const internalMetrics = document.internalTestMetrics?.metrics ?? null
  if (!internalMetrics) {
    lines.push('internal test accuracy unavailable')
  } else {
    lines.push('2025 model')
    lines.push(`Stage 1 overall test accuracy: ${internalMetrics.stage1.overall_test_accuracy}%`)
    lines.push(`Stage 2 karst vs plain forest accuracy: ${internalMetrics.stage2.accuracy}% (${internalMetrics.stage2.correct}/${internalMetrics.stage2.total})`)
  }
  lines.push('')

  return lines.join('\n').trimEnd()
}
