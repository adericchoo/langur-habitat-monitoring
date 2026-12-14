import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import PolicyBox, { resolvePolicySources, type PolicyCitation } from './PolicyBox'

const primary: PolicyCitation = {
  title: 'Primary policy source',
  url: 'https://example.test/primary',
  locator: 'Article 1',
  quote: 'Primary quote',
  deep_url: 'https://example.test/primary#:~:text=Primary%20quote',
  checked: '2026-12-01',
}

const additional: PolicyCitation = {
  title: 'Additional source',
  url: 'https://example.test/additional',
  locator: 'Section 2',
  quote: 'Additional quote',
  deep_url: 'https://example.test/additional#:~:text=Additional%20quote',
  checked: '2026-12-01',
}

describe('PolicyBox citations and review caveat', () => {
  it('uses the first source as the main citation and links the remaining sources', () => {
    const markup = renderToStaticMarkup(createElement(PolicyBox, {
      name: 'Example option',
      country: 'Vietnam',
      description: 'Description',
      source: 'Primary policy source (Article 1); Additional source (Section 2)',
      sources: [primary, additional],
      gradeLabel: 'Conditions to confirm first',
      howItFits: 'Conditional fit',
      limitations: 'Limitations',
      conditions: [
        { text: 'First requirement', status: 'met' },
        { text: 'Second requirement', status: 'partial' },
        { text: 'Third requirement', status: 'unknown' },
        { text: 'Fourth requirement', status: 'not_met' },
      ],
    }))

    expect(markup).toContain('Primary policy source')
    expect(markup).toContain('href="https://example.test/primary#:~:text=Primary%20quote"')
    expect(markup).toContain('href="https://example.test/additional#:~:text=Additional%20quote"')
    expect(markup).toContain('target="_blank" rel="noopener noreferrer"')
    expect(markup).toContain('Primary policy source</a><span class="text-secondary"> — Article 1</span>')
    expect(markup).toContain('+1 more')
    expect(markup).toContain('Additional source</a><span> — Section 2</span>')
    const header = markup.match(/<header[\s\S]*?<\/header>/)?.[0] ?? ''
    expect(header).toContain('Conditions to confirm first')
    expect(header).not.toContain('Precondition status')
    expect(header).not.toContain('Vietnam')
    expect(markup).toContain('>Met</span>')
    expect(markup).toContain('>Partial</span>')
    expect(markup).toContain('>Unknown</span>')
    expect(markup).toContain('>Unmet</span>')
    expect(markup).not.toContain('bg-map-loss')
    expect(markup).not.toContain('bg-map-habitat')
    expect(markup).not.toContain('SVW review pending')
  })

  it('falls back to the legacy single-source record when sources[] is absent', () => {
    expect(resolvePolicySources(undefined, primary)).toEqual([primary])
  })
})
