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
  if (src.deep_url) return src.deep_url
  const url = src.url
  if (!url || url.includes('#')) return url
  if (url.split('?')[0].toLowerCase().endsWith('.pdf')) {
    return src.page ? `${url}#page=${src.page}` : url
  }
  if (!src.quote) return url
  // '-' is a delimiter in the text-directive syntax, so encode it too.
  const text = encodeURIComponent(src.quote).replace(/[-!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return `${url}#:~:text=${text}`
}
