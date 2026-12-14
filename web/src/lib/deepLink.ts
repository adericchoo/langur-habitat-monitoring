/**
 * The source's URL with a jump to the quoted passage, where the format allows.
 *
 * Mirrors deep_url in pipeline/policy-bank/overview.py. An HTML page gets a
 * text fragment (#:~:text=...) built from the source's verbatim quote, so the
 * browser scrolls to the quoted sentence and highlights it. PDF viewers
 * ignore text fragments, so a PDF gets #page=N when a page number is known.
 * A URL that already has a fragment, or a source with no quote, is returned
 * unchanged. Fragments fail soft: an unmatched quote or an ignored page
 * anchor opens the source at the top, today's behaviour.
 *
 * Newer pipeline runs ship the link ready-made as `deep_url`; this builds the
 * same link for result files written before that field existed.
 */
export function deepLink(src: { url: string; quote?: string; deep_url?: string; page?: number }): string {
  const url = src.url
  if (!url) return url

  const base = parseHttpUrl(url)
  if (!base) return url
  if (base.hash) return base.href

  if (src.deep_url) {
    const ready = parseHttpUrl(src.deep_url)
    if (ready && ready.origin === base.origin && ready.pathname === base.pathname && ready.search === base.search) {
      const fragment = ready.hash
      if (fragment.startsWith('#:~:text=')) {
        const encodedText = fragment.slice('#:~:text='.length)
        try {
          const decodedText = decodeURIComponent(encodedText)
          return `${base.href}#:~:text=${encodeTextFragment(decodedText)}`
        } catch {
          // Fall back to the source URL/quote when a saved fragment is malformed.
        }
      } else if (/^#page=[1-9]\d*$/.test(fragment)) {
        return `${base.href}${fragment}`
      } else if (fragment && !/%(?![0-9a-f]{2})/i.test(fragment)) {
        return `${base.href}${fragment}`
      }
    }
  }

  if (url.split('?')[0].toLowerCase().endsWith('.pdf')) {
    return Number.isInteger(src.page) && src.page! > 0 ? `${base.href}#page=${src.page}` : base.href
  }
  if (!src.quote) return base.href
  return `${base.href}#:~:text=${encodeTextFragment(src.quote)}`
}

function parseHttpUrl(value: string): URL | undefined {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : undefined
  } catch {
    return undefined
  }
}

function encodeTextFragment(value: string): string {
  // Encode punctuation that the text-directive grammar treats as separators.
  return encodeURIComponent(value).replace(/[-!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}
