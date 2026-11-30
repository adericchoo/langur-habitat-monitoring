import type { PinnedItem } from './pins'
import { STEPS } from '../steps'

export interface ReportSection {
  step: string
  title: string
  findings: PinnedItem[]
}

/** A snapshot of approved display data assembled when Generate report is clicked. */
export interface ReportDocument {
  title: string
  generatedAt: string
  itemCount: number
  areas: string[]
  periods: { start: number; end: number }[]
  containsSampleData: boolean
  sources: string[]
  limitations: string[]
  sections: ReportSection[]
}

export function buildReportDocument(items: PinnedItem[], generatedAt = new Date()): ReportDocument {
  const sections = STEPS.filter((step) => step.slug !== 'report')
    .map((step) => ({
      step: step.slug,
      title: step.label,
      findings: items
        .filter((item) => item.step === step.slug)
        .map((item) => ({
          ...item,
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

  return {
    title: 'Habitat screening report',
    generatedAt: generatedAt.toISOString(),
    itemCount: findings.length,
    areas: [...new Set(findings.map((item) => item.area))],
    periods: [...periods.values()],
    containsSampleData: findings.some((item) => item.validation === 'sample'),
    sources: [...new Set(findings.map((item) => item.source))],
    limitations: [...new Set(findings.map((item) => item.limitations))],
    sections,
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
