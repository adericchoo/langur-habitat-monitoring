export interface DisplayCondition {
  text: string
  status: string
}

export interface DisplayLimitations {
  assumptions: string[]
  checks: DisplayCondition[]
  note: string
}

const POLICY_GRADES = [
  'Ready to raise',
  'Conditions to confirm first',
  'Needs groundwork first',
  'Already in place here',
]

const CONDITION_STATUS = /:\s*(met|partial|unknown|not_met|unmet|assumed)\s*$/i

/** Assemble the display-only text saved with a policy pin for report rendering. */
export function buildPolicyLimitationsText(
  grade: string,
  assumed: string[],
  conditions: DisplayCondition[],
  limitations: string,
) {
  const assumptionLabels = assumed.map((value) =>
    value === 'licence' ? 'Quarry licence status' : value.split('_').join(' '),
  )
  const lines = [
    assumptionLabels.length > 0 ? `Assumed: ${assumptionLabels.join('; ')}.` : '',
    conditions.length > 0
      ? `Check: ${conditions.map((condition) => `${condition.text}: ${condition.status}`).join('; ')}.`
      : '',
    limitations.trim(),
  ].filter(Boolean)
  return `${grade}. ${lines.join(' ')}`
}

export function removeUnmappedCitationMarkers(text: string) {
  return text.replace(/\s*\[\d+\]/g, '').replace(/\s{2,}/g, ' ').trim()
}

function withoutGradePrefix(text: string, grade?: string) {
  const candidates = grade ? [grade, ...POLICY_GRADES] : POLICY_GRADES
  for (const label of candidates) {
    const prefix = `${label}. `
    if (text.startsWith(prefix)) return text.slice(prefix.length).trim()
  }
  return text.trim()
}

function statusLabel(status: string) {
  switch (status.toLowerCase()) {
    case 'met': return 'Met'
    case 'partial': return 'Partial'
    case 'not_met':
    case 'unmet': return 'Unmet'
    case 'assumed': return 'Assumed'
    default: return 'Unknown'
  }
}

/** Format the saved policy limitation string for display without changing the pinned value. */
export function parsePolicyLimitations(text: string, grade?: string): DisplayLimitations {
  let clean = removeUnmappedCitationMarkers(withoutGradePrefix(text, grade))
  let assumptions: string[] = []
  const assumedPrefix = /^Assumed:\s*(.*?)\.(?=\s|$)\s*/.exec(clean)
  if (assumedPrefix) {
    assumptions = assumedPrefix[1].split(/;\s*/).map((item) => item.trim()).filter(Boolean)
    clean = clean.slice(assumedPrefix[0].length).trimStart()
  }
  if (!clean.startsWith('Check:')) return { assumptions, checks: [], note: clean }

  const body = clean.slice('Check:'.length).trimStart()
  const boundary = /:\s*(?:met|partial|unknown|not_met|unmet|assumed)\.(?=\s|$)/i.exec(body)
  let conditionText = ''
  let note = ''

  if (boundary) {
    const periodIndex = boundary.index + boundary[0].lastIndexOf('.')
    conditionText = body.slice(0, periodIndex)
      note = removeUnmappedCitationMarkers(body.slice(periodIndex + 1))
  } else {
    const segments = body.split(/;\s*/)
    const conditionSegments: string[] = []
    while (segments.length > 0 && CONDITION_STATUS.test(segments[0])) {
      conditionSegments.push(segments.shift()!.trim())
    }
    if (conditionSegments.length > 0) {
      conditionText = conditionSegments.join('; ')
      note = removeUnmappedCitationMarkers(segments.join('; '))
    } else {
      return { assumptions, checks: [], note: body }
    }
  }

  const checks = conditionText.split(/;\s*/).flatMap((segment) => {
    const match = CONDITION_STATUS.exec(segment)
    if (!match) return []
    const textPart = segment.slice(0, match.index).trim()
    return textPart ? [{ text: textPart, status: statusLabel(match[1]) }] : []
  })

  return checks.length > 0 ? { assumptions, checks, note } : { assumptions, checks: [], note: clean }
}

export function safeSourceHref(url: string) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? url : undefined
  } catch {
    return undefined
  }
}
