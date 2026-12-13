import { describe, expect, it } from 'vitest'
import { deepLink } from './deepLink'

describe('deepLink', () => {
  it('builds a text fragment from the quote for an HTML page', () => {
    expect(deepLink({ url: 'https://ex.org/law', quote: 'one kilometre from the boundary' })).toBe(
      'https://ex.org/law#:~:text=one%20kilometre%20from%20the%20boundary',
    )
  })

  it('percent-encodes the dash, a text-directive delimiter', () => {
    expect(deepLink({ url: 'https://ex.org/a', quote: 'buffer-zone rules' })).toBe(
      'https://ex.org/a#:~:text=buffer%2Dzone%20rules',
    )
  })

  it.each([
    ['3,182ha', '3%2C182ha'],
    ['special-use', 'special%2Duse'],
    ['54/2024/QH15', '54%2F2024%2FQH15'],
    ['81.4%', '81.4%25'],
  ])('encodes special characters in the quote %s', (quote, encoded) => {
    expect(deepLink({ url: 'https://ex.org/source', quote })).toBe(
      `https://ex.org/source#:~:text=${encoded}`,
    )
  })

  it('uses a page anchor for a PDF with a known page', () => {
    expect(deepLink({ url: 'https://ex.org/order.pdf', quote: 'q', page: 7 })).toBe(
      'https://ex.org/order.pdf#page=7',
    )
  })

  it('leaves a PDF without a page number alone', () => {
    expect(deepLink({ url: 'https://ex.org/order.PDF', quote: 'q' })).toBe('https://ex.org/order.PDF')
  })

  it('leaves a URL that already has a fragment alone', () => {
    expect(deepLink({ url: 'https://ex.org/a#s3', quote: 'q' })).toBe('https://ex.org/a#s3')
  })

  it('leaves a source with no quote alone', () => {
    expect(deepLink({ url: 'https://ex.org/a' })).toBe('https://ex.org/a')
  })

  it('prefers a ready-made deep_url from the pipeline', () => {
    expect(deepLink({ url: 'https://ex.org/a', quote: 'q', deep_url: 'https://ex.org/a#:~:text=q' })).toBe(
      'https://ex.org/a#:~:text=q',
    )
  })

  it('normalizes special characters in a saved text fragment', () => {
    expect(deepLink({
      url: 'https://ex.org/source',
      deep_url: 'https://ex.org/source#:~:text=3,182ha-special-use%2681.4%25',
    })).toBe('https://ex.org/source#:~:text=3%2C182ha%2Dspecial%2Duse%2681.4%25')
  })

  it('falls back to a generated quote link when the saved deep URL is malformed or points elsewhere', () => {
    expect(deepLink({ url: 'https://ex.org/source', quote: '54/2024/QH15', deep_url: 'not a URL' })).toBe(
      'https://ex.org/source#:~:text=54%2F2024%2FQH15',
    )
    expect(deepLink({
      url: 'https://ex.org/source',
      quote: '54/2024/QH15',
      deep_url: 'https://other.example/source#:~:text=wrong',
    })).toBe('https://ex.org/source#:~:text=54%2F2024%2FQH15')
  })
})
