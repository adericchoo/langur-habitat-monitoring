import { useEffect, useId, useRef, useState } from 'react'
import Sidebar from '../components/Sidebar'
import PolicyBox, { resolvePolicySources } from '../components/PolicyBox'
import { usePins } from '../report/pins'
import type policyResult from '../../../pipeline/policy-bank/results/policy-briefs-2025.json'
import { useCompare } from '../compare/CompareContext'
import { useRegion } from '../regions/RegionContext'
import { analysisYearsIncluding, hasAnnualAnalysisData } from '../samples/compareYears'
import { buildPolicyLimitationsText } from '../report/policyDisplay'
import { deepLink } from '../lib/deepLink'
import type { PolicyCitation } from '../components/PolicyBox'

export const policySiteIds: Record<string, string> = {
  'pu-luong': 'pu-luong-karst',
  'cuc-phuong': 'cuc-phuong',
  'hoa-lu-trang-an': 'hoa-lu-trang-an',
  'tam-diep': 'tam-diep-forest-nb',
  'huong-son-lac-thuy': 'huong-son-lac-thuy',
  'kim-bang': 'kim-bang',
  'van-long-dong-tam': 'van-long-dong-tam',
}

type PolicyPair = typeof policyResult
type PolicyRegion = { id: string; name: string; kind: string } | null

export const POLICY_SHORT_CAVEAT = 'Screening output: suspected land-cover changes matched to a curated case bank by fixed rules. SVW reviews every brief before use.'
export const POLICY_GRADE_NOTE = 'Grades describe the status of prerequisites in the saved screening run; they are not probabilities, effectiveness ratings, or approvals.'

export function suspectedPatchCountLabel(count: number) {
  return `${count} suspected ${count === 1 ? 'patch' : 'patches'}`
}

export function policySourceLinks(sources: PolicyCitation[]) {
  return sources.map((source) => ({ title: source.title, url: deepLink(source), locator: source.locator }))
}

export function policySiteIdForRegion(region: PolicyRegion): string | undefined {
  return region?.kind === 'predefined' ? policySiteIds[region.id] : undefined
}

export function policyBriefForRegion(
  briefs: PolicyPair['briefs'] | undefined,
  region: PolicyRegion,
) {
  const siteId = policySiteIdForRegion(region)
  return siteId ? briefs?.find((item) => item.site_id === siteId) : undefined
}

export function missingRegionBriefMessage(regionName: string, baselineYear: number, currentYear: number) {
  return `No hotspot near ${regionName} in this comparison (${baselineYear}→${currentYear}). This does not mean zero risk.`
}

export function missingRegionShortNote(regionName: string, baselineYear: number, currentYear: number) {
  return `Land-cover change was detected in the wider landscape between these two maps (${baselineYear}→${currentYear}). None of it was within 1 km of the ${regionName} study area, so the screening set it aside and there is no policy brief to show. This does not mean the area is risk-free. Changes smaller than 0.5 ha, and changes more than 1 km away, are not assessed. Try a different pair of years.`
}

export const MISSING_REGION_HOW_TO_READ = 'Policy briefs are created only for sites where the screening step finds a suspected land-cover change between the two maps you chose. For this pair of years none was found at this site, so there is nothing to match to a policy option. This is not evidence that the forest was untouched. The screening ignores very small changes and looks only within a set distance of each site. Whether a change is detected also depends on the two years you compare, so a site can show a brief for one pair and none for another. Compare a different pair of years or check the other sites listed. A brief, or the lack of one, is a screening result for reviewers and not a finding.'

/** Load one saved pair safely. Missing, malformed, and failed requests return
 *  null so the page can show its unavailable state instead of throwing. */
export async function loadPolicyPair(
  url: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<PolicyPair | null> {
  try {
    const response = await request(url, { signal })
    if (!response.ok) return null
    const candidate: unknown = await response.json()
    if (!candidate || typeof candidate !== 'object') return null
    const value = candidate as Partial<PolicyPair>
    if (!Array.isArray(value.briefs) || !value.provenance || !value.caveat) return null
    return candidate as PolicyPair
  } catch {
    return null
  }
}

/** Pair-specific screening brief for the region selected in Step 00. */
export default function PolicyStep() {
  const [comparisonOpen, setComparisonOpen] = useState(false)
  const comparisonTriggerRef = useRef<HTMLButtonElement>(null)
  const comparisonControlsId = useId()
  const { isPinned, toggle, count } = usePins()
  const { baselineYear, currentYear, setBaselineYear, setCurrentYear } = useCompare()
  const { activeRegion } = useRegion()
  const [loaded, setLoaded] = useState<typeof policyResult | null>(null)
  const [pending, setPending] = useState(false)
  const analysisAvailable = hasAnnualAnalysisData(baselineYear) && hasAnnualAnalysisData(currentYear)
  const policyYearOptions = analysisYearsIncluding(baselineYear, currentYear)
  useEffect(() => {
    const controller = new AbortController()
    setLoaded(null)
    setPending(analysisAvailable)
    if (!analysisAvailable) return () => controller.abort()
    loadPolicyPair(`/dev/policy-briefs-${baselineYear}-${currentYear}.json`, controller.signal)
      .then((value) => { if (!controller.signal.aborted) setLoaded(value) })
      .finally(() => { if (!controller.signal.aborted) setPending(false) })
    return () => controller.abort()
  }, [baselineYear, currentYear, analysisAvailable])
  const selectedSiteId = policySiteIdForRegion(activeRegion)
  const brief = policyBriefForRegion(loaded?.briefs, activeRegion)

  return (
    <Sidebar
      title="Policy"
      subtitle="Options for review"
      headerAction={
        <span className="rounded-pill bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal">
          Report · {count} pinned
        </span>
      }
    >
      <section className="mb-4 rounded-card border border-brd bg-card p-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-secondary">Change being reviewed</h2>
            <p className="mt-1 text-sm font-semibold text-navy">
              Land-cover comparison: {baselineYear} → {currentYear}
            </p>
          </div>
          <button
            ref={comparisonTriggerRef}
            type="button"
            aria-expanded={comparisonOpen}
            aria-controls={comparisonControlsId}
            onClick={() => setComparisonOpen((open) => !open)}
            className="shrink-0 rounded-pill border border-brd bg-card px-3 py-1.5 text-sm font-semibold text-navy hover:bg-teal-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
          >
            {comparisonOpen ? 'Hide' : 'Change'}
          </button>
        </div>
        <div
          id={comparisonControlsId}
          hidden={!comparisonOpen}
          className="mt-3 border-t border-brd pt-3"
          aria-labelledby={`${comparisonControlsId}-heading`}
        >
          {!analysisAvailable ? <p className="text-sm text-secondary">Not available for this year.</p> : <>
            <h3 id={`${comparisonControlsId}-heading`} className="text-sm font-semibold text-navy">
              Choose map years to compare
            </h3>
            <div
              className="mt-2 grid gap-2"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))' }}
            >
              <label htmlFor={`${comparisonControlsId}-earlier`} className="text-xs text-secondary">
                Earlier map
                <select
                  id={`${comparisonControlsId}-earlier`}
                  value={baselineYear}
                  onChange={(event) => setBaselineYear(Number(event.target.value))}
                  className="mt-1 w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
                >
                  {policyYearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <label htmlFor={`${comparisonControlsId}-later`} className="text-xs text-secondary">
                Later map
                <select
                  id={`${comparisonControlsId}-later`}
                  value={currentYear}
                  onChange={(event) => setCurrentYear(Number(event.target.value))}
                  className="mt-1 w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
                >
                  {policyYearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
            </div>
            <p className="mt-2 text-xs text-secondary">
              Loads the saved screening brief for the selected comparison.
            </p>
          </>}
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setComparisonOpen(false)
                comparisonTriggerRef.current?.focus()
              }}
              className="rounded-pill border border-brd bg-card px-3 py-1.5 text-sm font-semibold text-navy hover:bg-teal-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2"
            >
              Done
            </button>
          </div>
        </div>
      </section>
      <p className="mb-3 text-xs text-secondary">Policy: inside region only.</p>
      {!analysisAvailable ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">Not available for this year.</p>
      ) : !loaded ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
          {pending
            ? `Loading policy calculations for ${baselineYear}→${currentYear}…`
            : `Policy calculations for ${baselineYear}→${currentYear} are unavailable. A hotspot, priority, and policy run is needed for this pair before its options can be added to a report.`}
        </p>
      ) : !selectedSiteId ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
          Choose one of the seven protected-area regions in Step 00 to see its policy brief. The overall landscape does not have a single region-specific brief.
        </p>
      ) : !brief ? (
        <section className="rounded-card border border-brd bg-teal-tint p-4 text-sm text-secondary" aria-label="No policy brief for this comparison">
          <p className="font-semibold text-navy">
            {missingRegionBriefMessage(activeRegion?.name ?? 'the selected region', baselineYear, currentYear)}
          </p>
          <p className="mt-2 leading-snug">
            {missingRegionShortNote(activeRegion?.name ?? 'the selected region', baselineYear, currentYear)}
          </p>
          <details className="mt-3 border-t border-brd pt-3">
            <summary className="cursor-pointer font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">
              How to read this
            </summary>
            <p className="mt-2 leading-relaxed">{MISSING_REGION_HOW_TO_READ}</p>
          </details>
        </section>
      ) : <>
      <section className="mb-4 rounded-card border border-brd bg-card p-3" aria-label="Selected region summary">
        <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-teal">Selected region</p>
        <h2 className="mt-1 break-words text-lg font-bold leading-tight text-navy">{brief.site_name}</h2>
        <div
          className="mt-3 grid items-stretch gap-2"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr))' }}
          role="group"
          aria-label="Saved site summary"
        >
          <SummaryTile label="Suspected patches" value={String(brief.patches.count)} />
          <SummaryTile label="Possible change area" value={`${brief.patches.area_ha} ha`} />
          <SummaryTile label="Highest priority" value={`${brief.top_priority} · ${brief.top_tier}`} />
        </div>
      </section>
      <section className="mb-4 rounded-card border border-brd bg-teal-tint p-3 text-sm text-secondary" aria-label="Screening caveat">
        <p className="font-semibold text-navy">Screening note</p>
        <p className="mt-1 leading-snug">{POLICY_SHORT_CAVEAT}</p>
        <details className="mt-2 border-t border-brd pt-2">
          <summary className="cursor-pointer font-semibold text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal">How to read this</summary>
          <p className="mt-2 leading-relaxed">Suspected changes between land-cover maps, not policy dates.</p>
          <p className="mt-2 leading-relaxed">{loaded.caveat}</p>
          <p className="mt-2 leading-relaxed">{POLICY_GRADE_NOTE}</p>
          <p className="mt-2 font-semibold text-navy">Transferability grades</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li>Ready to raise: all of it is met.</li>
            <li>Conditions to confirm first: some of it is unknown or only partly met, and nothing fails.</li>
            <li>Needs groundwork first: at least one condition is not met.</li>
            <li>Already in place here: the measure exists at this site, so the question is whether it is working.</li>
          </ul>
        </details>
      </section>
      <div className="space-y-4">
        {brief.groups.map((group, groupIndex) => (
          <section key={groupIndex} className="space-y-3 rounded-card border border-brd bg-card p-3">
            <header className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 className="text-sm font-bold text-navy">Matched context</h2>
              <span className="text-xs font-medium text-secondary">{suspectedPatchCountLabel(group.patch_count)}</span>
            </header>
            <div className="grid grid-cols-2 gap-2 border-y border-brd py-3">
              <ContextValue label="Loss driver" value={contextValue(group.context, 'Loss driver')} />
              <ContextValue label="Protection status" value={contextValue(group.context, 'Protection status')} />
              <ContextValue label="Langur evidence" value={contextValue(group.context, 'Langur evidence')} />
              <ContextValue label="Quarry licence status" value={contextValue(group.context, 'Licence status')} />
            </div>
            {group.options.map((option) => {
              const id = `policy:${baselineYear}-${currentYear}:${brief.site_id}:${groupIndex}:${option.case_id}`
              const legacySource = (option as typeof option & { source?: unknown }).source
              const sources = resolvePolicySources(option.sources, legacySource)
              const source = sources.length > 0
                ? sources.map((item) => `${item.title} (${item.locator})`).join('; ')
                : typeof legacySource === 'string' ? legacySource : ''
              const limitations = buildPolicyLimitationsText(
                option.grade_label,
                option.assumed,
                option.conditions,
                option.limitations,
              )
              return <div key={id}>
                <PolicyBox
                  name={option.name} country={option.country} description={option.description}
                  gradeLabel={option.grade_label} source={source} sources={sources}
                  howItFits={option.howItFits} limitations={option.limitations}
                  conditions={option.conditions} assumed={option.assumed}
                  pinned={isPinned(id)}
                  onTogglePin={() => toggle({
                    id, step: 'policy', label: option.name, detail: option.grade_label, fit: option.howItFits,
                    period: { start: baselineYear, end: currentYear }, area: brief.site_name,
                    source,
                    sourceLinks: policySourceLinks(sources),
                    validation: 'screening', limitations,
                  })}
                />
              </div>
            })}
          </section>
        ))}
      </div>
      <p className="mt-4 text-xs text-secondary">
        Source: policy bank {loaded.provenance.bank_version}, config {loaded.provenance.config_version}.
        Options require partner and legal review before client use.
      </p>
      </>}
    </Sidebar>
  )
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return <div className="flex min-h-[5.25rem] min-w-0 flex-col justify-between rounded-card border border-brd bg-card px-2.5 py-2">
    <p className="text-[0.68rem] font-medium leading-tight text-secondary">{label}</p>
    <p className="break-words text-lg font-bold leading-tight text-navy">{value}</p>
  </div>
}

function contextValue(context: string[], label: string) {
  const line = context.find((item) => item.startsWith(`${label}:`))
  return line ? line.slice(label.length + 1).trim() || 'Unknown' : 'Unknown'
}

function ContextValue({ label, value }: { label: string; value: string }) {
  const displayValue = value.trim()
  const capitalizedValue = displayValue
    ? `${displayValue.charAt(0).toUpperCase()}${displayValue.slice(1)}`
    : 'Unknown'

  return <div className="min-w-0 rounded-md border border-brd bg-offwhite p-2">
    <p className="text-[0.68rem] font-medium leading-tight text-secondary">{label}</p>
    <p className="mt-1 break-words text-sm font-semibold leading-snug text-navy">{capitalizedValue}</p>
  </div>
}
