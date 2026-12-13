import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ReportGroup from './ReportGroup'

describe('ReportGroup pinned rows', () => {
  it('places policy status and the item period below the title', () => {
    const markup = renderToStaticMarkup(createElement(ReportGroup, {
      title: 'Policy',
      items: [{ label: 'Example option', status: 'Conditions to confirm first', period: '2018–2024' }],
    }))

    expect(markup).toContain('Example option')
    expect(markup).toContain('Conditions to confirm first')
    expect(markup).toContain('Period · 2018–2024')
    expect(markup.indexOf('Example option')).toBeLessThan(markup.indexOf('Conditions to confirm first'))
    expect(markup.indexOf('Conditions to confirm first')).toBeLessThan(markup.indexOf('Period · 2018–2024'))
  })
})
