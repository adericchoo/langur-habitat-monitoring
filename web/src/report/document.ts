import type { PinnedItem } from './pins'
import { STEPS } from '../steps'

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
}

export function buildReportDocument(items: PinnedItem[], generatedAt = new Date(), overviewImage?: PinnedItem['image'], selectedRegion?: string): ReportDocument {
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

  return lines.join('\n').trimEnd()
}
