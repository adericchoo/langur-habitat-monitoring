export interface ReportItem {
  label: string
  value?: string
  status?: string
  layer?: string
  area?: string
  period?: string
  notice?: string
}

export interface ReportGroupProps {
  title: string
  items: ReportItem[]
}

export interface ReportItemSubgroup {
  layer: string
  area: string
  period: string
  items: ReportItem[]
}

export function groupReportItems(items: ReportItem[]): ReportItemSubgroup[] {
  const groups = new Map<string, ReportItemSubgroup>()
  for (const item of items) {
    const group = {
      layer: item.layer || 'Layer not specified',
      area: item.area || 'Area not specified',
      period: item.period || 'Period not specified',
    }
    const key = JSON.stringify([group.layer, group.area, group.period])
    const existing = groups.get(key)
    if (existing) existing.items.push(item)
    else groups.set(key, { ...group, items: [item] })
  }
  return [...groups.values()]
}

/** A grouped list for the Report step: shared context once, then compact rows. */
export default function ReportGroup({ title, items }: ReportGroupProps) {
  const subgroups = groupReportItems(items)
  return (
    <div className="rounded-card border border-brd bg-card font-sans text-ink">
      <h3 className="border-b border-brd px-4 py-3 text-sm font-bold uppercase tracking-wide text-navy">
        {title}
      </h3>
      <div>
        {subgroups.map((group) => (
          <section key={JSON.stringify([group.layer, group.area, group.period])}>
            <h4 className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-brd bg-offwhite px-4 py-2 text-xs font-semibold text-navy">
              <span className="min-w-0 break-words">{group.layer} · {group.area} · {group.period}</span>
              <span className="shrink-0 whitespace-nowrap text-secondary">{group.items.length} pinned</span>
            </h4>
            {group.items.find((item) => item.notice)?.notice && <p role="note" className="border-b border-amber-700 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-ink">{group.items.find((item) => item.notice)?.notice}</p>}
            <dl className="divide-y divide-brd">
              {group.items.map((item, index) => (
                <div key={`${item.label}-${index}`} className="flex min-w-0 items-center justify-between gap-3 px-4 py-2.5">
                  <dt className="min-w-0 flex-1 break-words text-sm text-secondary">{item.label}</dt>
                  {(item.value || item.status) && <dd className="max-w-[45%] shrink-0 break-words text-right text-sm font-semibold tabular-nums text-navy">
                    {item.value ?? item.status}
                  </dd>}
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  )
}
