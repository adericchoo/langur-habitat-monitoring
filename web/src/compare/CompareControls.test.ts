import { describe, expect, it } from 'vitest'
import { COMPARE_EARLY_SOURCE_NOTE, shouldShowCompareReadingNote, shouldShowCompareSourceNote } from './CompareControls'
import controlsSource from './CompareControls.tsx?raw'

describe('Compare early-source disclosure', () => {
  it('shows only for Compare pairs that include a 2000-2016 year', () => {
    expect(shouldShowCompareSourceNote(true, 2016, 2017)).toBe(true)
    expect(shouldShowCompareSourceNote(true, 2005, 2025)).toBe(true)
    expect(shouldShowCompareSourceNote(true, 2017, 2025)).toBe(false)
    expect(shouldShowCompareSourceNote(false, 2016, 2025)).toBe(false)
  })

  it('shows the reading note only after comparison data loads, even without the source note', () => {
    expect(shouldShowCompareReadingNote(true, true)).toBe(true)
    expect(shouldShowCompareReadingNote(true, false)).toBe(false)
    expect(shouldShowCompareReadingNote(false, true)).toBe(false)
    expect(shouldShowCompareSourceNote(true, 2017, 2025)).toBe(false)
    expect(controlsSource).toContain('{showSourceNote &&')
    expect(controlsSource).toContain('{showReadingNote &&')
    expect(controlsSource.indexOf('<span>Data source note</span>')).toBeLessThan(
      controlsSource.indexOf('<span>How to read these figures</span>'),
    )
  })

  it('keeps the exact text in a keyboard-accessible independent disclosure', () => {
    expect(COMPARE_EARLY_SOURCE_NOTE).toEqual([
      '2000–2016: 30 m Landsat-derived land cover, resampled to the app grid.',
      '2017–2025: a different 10 m source.',
      'Differences between the two may reflect the source and classification change, not only real change on the ground.',
      'Treat these figures as indicative, not as validated change estimates.',
    ])
    expect(controlsSource).toContain('aria-expanded={sourceNoteOpen}')
    expect(controlsSource).toContain('aria-controls="compare-source-note-content"')
    expect(controlsSource).toContain('type="button"')
    expect(controlsSource).toContain('Data source note')
    expect(controlsSource).toContain('hidden={!sourceNoteOpen}')
    expect(controlsSource).toContain('<ul className="list-disc space-y-1 pl-5">')
    expect(controlsSource).toContain('aria-expanded={readingNoteOpen}')
    expect(controlsSource).toContain('aria-controls="compare-reading-note-content"')
    expect(controlsSource).toContain('hidden={!readingNoteOpen}')
    expect(controlsSource).toContain('const [sourceNoteOpen, setSourceNoteOpen] = useState(false)')
    expect(controlsSource).toContain('const [readingNoteOpen, setReadingNoteOpen] = useState(false)')
  })
})
