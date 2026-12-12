import { useEffect, useState } from 'react'
import Sidebar from '../components/Sidebar'
import PolicyBox from '../components/PolicyBox'
import { usePins } from '../report/pins'
import { deepLink } from '../lib/deepLink'
import type policyResult from '../../../pipeline/policy-bank/results/policy-briefs-2025.json'
import { useCompare } from '../compare/CompareContext'

/** Pair-specific screening briefs. Only the three briefed sites have option details. */
export default function PolicyStep() {
  const [siteId, setSiteId] = useState('')
  const { isPinned, toggle, count } = usePins()
  const { baselineYear, currentYear, setBaselineYear, setCurrentYear, availableYears } = useCompare()
  const [loaded, setLoaded] = useState<typeof policyResult | null>(null)
  const [pending, setPending] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setLoaded(null)
    setPending(true)
    fetch(`/dev/policy-briefs-${baselineYear}-${currentYear}.json`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Policy result unavailable')
        return response.json()
      })
      .then((value: typeof policyResult) => {
        if (!Array.isArray(value.briefs) || !value.provenance || !value.caveat) throw new Error('Invalid policy result')
        setLoaded(value)
      })
      .catch(() => { if (!controller.signal.aborted) setLoaded(null) })
      .finally(() => { if (!controller.signal.aborted) setPending(false) })
    return () => controller.abort()
  }, [baselineYear, currentYear])
  const brief = loaded?.briefs.find((item) => item.site_id === siteId) ?? loaded?.briefs[0]

  return (
    <Sidebar
      title="Policy"
      subtitle={`${baselineYear}–${currentYear} suspected change · policy screening`}
      headerAction={
        <span className="rounded-pill bg-teal-tint px-2.5 py-0.5 text-xs font-semibold text-teal">
          Report · {count} pinned
        </span>
      }
    >
      <div className="mb-3 flex gap-2">
        <label className="flex-1 text-xs text-secondary">Baseline
          <select value={baselineYear} onChange={(event) => setBaselineYear(Number(event.target.value))}
            className="mt-1 w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink">
            {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
        <label className="flex-1 text-xs text-secondary">Current
          <select value={currentYear} onChange={(event) => setCurrentYear(Number(event.target.value))}
            className="mt-1 w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink">
            {availableYears.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </label>
      </div>
      {!loaded || !brief ? (
        <p className="rounded-card border border-brd bg-card p-4 text-sm text-secondary">
          {pending ? `Loading policy calculations for ${baselineYear}→${currentYear}…` :
            `Policy calculations for ${baselineYear}→${currentYear} are unavailable. A hotspot, priority, and policy run is needed for this pair before its options can be added to a report.`}
        </p>
      ) : <>
      <p className="mb-3 text-sm text-secondary">{loaded.caveat}</p>
      <label className="mb-3 block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-secondary">Briefed site</span>
        <select value={brief.site_id} onChange={(event) => setSiteId(event.target.value)}
          className="w-full rounded-pill border border-brd bg-card px-3 py-1.5 text-sm text-ink">
          {loaded.briefs.map((item) => <option key={item.site_id} value={item.site_id}>{item.site_name}</option>)}
        </select>
      </label>
      <p className="mb-4 text-sm text-secondary">
        {brief.patches.count} suspected patches · {brief.patches.area_ha} ha · highest priority {brief.top_priority} ({brief.top_tier}).
        These are results from the saved {baselineYear}→{currentYear} run; only the highest ranked sites were briefed.
      </p>
      <div className="space-y-5">
        {brief.groups.map((group, groupIndex) => (
          <section key={groupIndex} className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-secondary">
              {group.patch_count} suspected patches · {group.context.join(' · ')}
            </h2>
            {group.options.map((option) => {
              const id = `policy:${baselineYear}-${currentYear}:${brief.site_id}:${groupIndex}:${option.case_id}`
              const source = option.sources.map((item) => `${item.title} (${item.locator})`).join('; ')
              // The card links the main source straight to the quoted passage
              // (deepLink: text fragment on a web page, #page= on a PDF) and
              // prints its locator + quote as the "Where to read" line.
              const mainSource = option.sources[0]
              const conditions = option.conditions.map((item) => `${item.text}: ${item.status}`).join('; ')
              const limitations = `${option.grade_label}. ${conditions ? `Check: ${conditions}. ` : ''}${option.limitations}`
              return <div key={id}>
                <p className="mb-1 text-xs font-semibold text-teal">{option.grade_label}</p>
                <PolicyBox
                  name={option.name} country={option.country} description={option.description}
                  source={mainSource ? mainSource.title : source}
                  sourceUrl={mainSource?.url ? deepLink(mainSource) : undefined}
                  sourceLocator={mainSource?.locator}
                  sourceQuote={mainSource?.quote}
                  howItFits={option.howItFits} limitations={limitations}
                  pinned={isPinned(id)}
                  onTogglePin={() => toggle({
                    id, step: 'policy', label: option.name, detail: option.grade_label,
                    period: { start: baselineYear, end: currentYear }, area: brief.site_name,
                    source, validation: 'screening', limitations,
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
