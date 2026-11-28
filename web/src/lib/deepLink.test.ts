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
})
