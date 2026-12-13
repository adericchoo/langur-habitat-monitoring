export interface ReportItem {
  label: string
  value?: string
  status?: string
  period?: string
}

export interface ReportGroupProps {
  title: string
  items: ReportItem[]
}

/** A grouped list for the Report step: header + label/value rows with dividers. */
export default function ReportGroup({ title, items }: ReportGroupProps) {
  return (
    <div className="rounded-card border border-brd bg-card font-sans text-ink">
      <h3 className="border-b border-brd px-4 py-3 text-sm font-bold uppercase tracking-wide text-navy">
        {title}
      </h3>
      <dl className="divide-y divide-brd">
        {items.map((item, i) => (
          <div key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div className="min-w-0">
              <dt className="break-words text-sm text-secondary">{item.label}</dt>
              {item.status && <dd className="mt-1">
                <span className="inline-flex max-w-full rounded-pill border border-brd bg-offwhite px-2 py-0.5 text-xs font-medium leading-snug text-secondary">
                  {item.status}
                </span>
              </dd>}
              {item.period && <dd className="mt-1 text-xs text-secondary">Period · {item.period}</dd>}
            </div>
            {item.value && <dd className="shrink-0 text-sm font-semibold text-navy">{item.value}</dd>}
          </div>
        ))}
      </dl>
    </div>
  )
}
