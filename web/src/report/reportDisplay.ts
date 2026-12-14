export const SECTION_CAVEATS: Record<string, string> = {
  'habitat-loss': 'Screening estimate from 2017 and 2025 land-cover maps. Not field-verified. Shows gross habitat loss, so it overstates lasting change. Two dates only, so there is no trend.',
  fragmentation: 'Screening estimate from a single-year land-cover map. Not field-verified. A snapshot, so there is no trend.',
  'habitat-risk': 'Score of the highest-ranked suspected-change patch at each site. It is not a site-wide risk or a probability. Weights are provisional. Sites with no scored patches are omitted, which does not mean low risk. Partner review is required.',
}

export const POLICY_SECTION_CAVEAT = "Options are matched to suspected land-cover changes using fixed rules and site context. Missing information is treated as an assumption. Options need Save Vietnam's Wildlife and legal review and are not legal conclusions."
export const POLICY_KNOWN_LIMITATION = 'Policy options depend on assumed or unknown site conditions and on a translation that may predate later amendments. See the Policy section.'

// Mirrors priority_config.yaml; provisional
export const PRIORITY_P1_THRESHOLD = 60
export const PRIORITY_P2_THRESHOLD = 40

export function priorityBand(score: number): 'P1' | 'P2' | 'P3' {
  if (score >= PRIORITY_P1_THRESHOLD) return 'P1'
  if (score >= PRIORITY_P2_THRESHOLD) return 'P2'
  return 'P3'
}

export function reportSectionHeading(title: string): string {
  return title.replace(/^Pinned\s*·\s*/i, '').trim()
}

export function reportGlanceValue(value: string | undefined, unit: string | undefined, step: string): string | undefined {
  const formatted = formatReportValue(value, unit)
  if (step !== 'habitat-risk' || value === undefined || !Number.isFinite(Number(value))) return formatted
  return `${formatted} · ${priorityBand(Number(value))}`
}

export function reportGlanceDescription(label: string, area: string, step: string): string {
  const cleanLabel = cleanReportText(label).trim()
  const cleanArea = cleanReportText(area).trim()
  if (step === 'habitat-risk') {
    const withoutRepeatedArea = cleanLabel.replace(new RegExp(`\\s*·\\s*${escapeRegExp(cleanArea)}$`, 'i'), '').trim()
    return withoutRepeatedArea.toLocaleLowerCase().includes(cleanArea.toLocaleLowerCase())
      ? withoutRepeatedArea
      : `${cleanArea} · ${withoutRepeatedArea}`
  }
  return `${cleanLabel} · ${cleanArea}`
}

export function reportDetailWithoutRepeatedScope(detail: string | undefined, area: string): string | undefined {
  if (!detail) return undefined
  const scope = cleanReportText(area).trim().toLocaleLowerCase()
  const parts = cleanReportText(detail).split(/\s*·\s*/).filter((part) => part.trim().toLocaleLowerCase() !== scope)
  return parts.join(' · ').trim() || undefined
}

export function formatPolicyCondition(status: string, text: string): string {
  const value = cleanReportText(text).trim().replace(/[.\s]+$/, '')
  if (status === 'Assumed' && /^quarry licence status$/i.test(value)) {
    return 'Assumed: quarry licence status.'
  }
  if (status === 'Unknown' && /^the quarry holds a licence, so a deposit and a remediation plan exist$/i.test(value)) {
    return 'Unknown: whether the quarry holds a licence, a deposit and a remediation plan.'
  }
  if (status === 'Unknown' && /^the deposit is large enough to pay for restoring karst forest$/i.test(value)) {
    return 'Unknown: whether the deposit is large enough to pay for restoring karst forest.'
  }
  return `${status}: ${value}${/[.!?]$/.test(text.trim()) ? '.' : ''}`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function formatReportValue(value: string | undefined, unit: string | undefined): string | undefined {
  if (value === undefined) return undefined
  if (unit?.toLowerCase() !== 'ha') return `${value}${unit ? ` ${unit}` : ''}`
  const numeric = Number(value.replace(/,/g, ''))
  return Number.isFinite(numeric)
    ? `${Math.round(numeric).toLocaleString('en-US')} ha`
    : `${value} ha`
}

export function cleanReportText(text: string): string {
  return text
    .replace(/\b(\d+)\s+suspected patch(?:es)?\b/gi, (_match, count: string) =>
      `${count} suspected patch${Number(count) === 1 ? '' : 'es'}`)
    .replace(/private record context/gi, 'local context')
    .replace(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/gi, (identifier) => identifier.replace(/_/g, ' '))
    .replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s+ha\b/gi, (_match, value: string) =>
      `${Math.round(Number(value.replace(/,/g, ''))).toLocaleString('en-US')} ha`)
}

export function readableSourceName(source: string): string {
  const forestLoss = source.match(/forest_loss_(\d{4})_(\d{4})/i)
  if (forestLoss) return `Forest loss ${forestLoss[1]} to ${forestLoss[2]}`
  const fragmentation = source.match(/fragmentation_metrics_(\d{4})/i)
  if (fragmentation) return `Fragmentation metrics ${fragmentation[1]}`
  if (/build_site_summaries|priority_config/i.test(source)) return 'Habitat risk priority summary'
  if (/\.(?:py|yaml|json|csv|tif)\b/i.test(source) || /\b[a-z]+_[a-z0-9_]+\b/i.test(source)) {
    return 'Screening data and calculation source'
  }
  return cleanReportText(source)
}

export function uniqueSectionCaveats(steps: string[]): string[] {
  return [...new Set(steps.map((step) => SECTION_CAVEATS[step]).filter((value): value is string => Boolean(value)))]
}

