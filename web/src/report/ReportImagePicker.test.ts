import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { buildReportDocument } from './document'
import ReportImagePicker, {
  attachedImageRows,
  availableImageTargetGroups,
  availableImageTargets,
  canAddMapImage,
  createPinnedImage,
  saveImageToPin,
} from './ReportImagePicker'
import type { PinnedItem } from './pins'

function pin(id: string, image?: PinnedItem['image']): PinnedItem {
  return {
    id,
    step: 'habitat-loss',
    label: `Finding ${id}`,
    period: { start: 2017, end: 2025 },
    area: `Site ${id}`,
    source: 'Example source',
    validation: 'screening',
    limitations: '',
    ...(image ? { image } : {}),
  }
}

const approvedImage: NonNullable<PinnedItem['image']> = {
  url: 'data:image/png;base64,AA==',
  alt: 'Map snip for Finding one in Site one',
  caption: 'Map view one',
  approvedForReport: true,
}

describe('Report map image controls', () => {
  it('saves an image to the chosen finding using the unchanged pin image shape', () => {
    const onChange = vi.fn()
    const chosen = pin('chosen')

    saveImageToPin(chosen, 'data:image/png;base64,AA==', 'Forest edge', onChange)

    expect(onChange).toHaveBeenCalledWith('chosen', {
      url: 'data:image/png;base64,AA==',
      alt: 'Map snip for Finding chosen in Site chosen',
      caption: 'Forest edge',
      approvedForReport: true,
    })
    expect(Object.keys(createPinnedImage(chosen, 'data:image/png;base64,AA==', 'Forest edge')).sort())
      .toEqual(['alt', 'approvedForReport', 'caption', 'url'])
  })

  it('keeps Add disabled until a file, a finding and the approval tick are present', () => {
    expect(canAddMapImage(false, 'finding', false, true)).toBe(false)
    expect(canAddMapImage(true, 'finding', false, true)).toBe(false)
    expect(canAddMapImage(true, '', true, true)).toBe(false)
    expect(canAddMapImage(true, 'finding', true, false)).toBe(false)
    expect(canAddMapImage(true, 'finding', true, true)).toBe(true)

    const markup = renderToStaticMarkup(createElement(ReportImagePicker, {
      items: [pin('one')], onChange: vi.fn(), overviewImage: undefined, onOverviewChange: vi.fn(),
    }))
    expect(markup).toContain('Add image')
    expect(markup).toContain('disabled=""')
    expect(markup).not.toContain('checked=""')
  })

  it('removes a finding from the target list when imaged and returns it after removal', () => {
    const withoutImage = pin('one')
    const withImage = { ...withoutImage, image: approvedImage }

    expect(availableImageTargets([withoutImage]).map((item) => item.id)).toEqual(['one'])
    expect(availableImageTargets([withImage])).toEqual([])
    expect(availableImageTargets([{ ...withImage, image: undefined }]).map((item) => item.id)).toEqual(['one'])
  })

  it('shows existing attached images in the single image list with their finding', () => {
    const first = pin('first', approvedImage)
    const second = pin('second', { ...approvedImage, caption: 'Map view two' })
    const available = pin('available')
    const items = [first, second, available]
    const rows = attachedImageRows(items)
    const markup = renderToStaticMarkup(createElement(ReportImagePicker, {
      items, onChange: vi.fn(), overviewImage: undefined, onOverviewChange: vi.fn(),
    }))
    expect(markup).toContain('Choose a destination')
    const targetSelect = markup.slice(markup.indexOf('<select'), markup.indexOf('</select>'))

    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.item.id)).toEqual(['first', 'second'])
    expect(targetSelect).toContain('value="available"')
    expect(targetSelect).not.toContain('value="first"')
    expect(targetSelect).not.toContain('value="second"')
    expect(markup).toContain('Map view one')
    expect(markup).toContain('Map view two')
    expect(markup).toContain('Belongs to: Finding first')
    expect(markup).toContain('Remove image: Map view one')
    expect(markup).toContain('Edit caption')
    expect(markup.match(/Choose image/g)?.length).toBe(1)
    expect(markup.match(/I checked this image is safe to share/g)?.length).toBe(1)
  })

  it('keeps both approved pin images in the generated report document', () => {
    const items = [
      { ...pin('first', approvedImage), step: 'habitat-loss' },
      { ...pin('second', { ...approvedImage, caption: 'Map view two' }), step: 'fragmentation' },
      pin('third'),
    ]
    const report = buildReportDocument(items, new Date('2026-12-13T12:00:00Z'))
    const images = report.sections.flatMap((section) => section.findings)
      .flatMap((item) => item.image ? [item.image.caption] : [])

    expect(images).toEqual(['Map view one', 'Map view two'])
    expect(report.overviewImage).toBeUndefined()

    const withOverview = buildReportDocument(items, new Date('2026-12-13T12:00:00Z'), {
      ...approvedImage,
      caption: 'Study area map',
    })
    expect(withOverview.overviewImage?.caption).toBe('Study area map')
    expect(withOverview.sections.flatMap((section) => section.findings)
      .flatMap((item) => item.image ? [item.image.caption] : [])).toEqual(images)
  })

  it('groups the overview and findings by report section in one dropdown', () => {
    const items = [
      pin('forest'),
      { ...pin('patches'), step: 'fragmentation', label: 'Number of patches' },
      { ...pin('risk'), step: 'habitat-risk', label: 'Top hotspot priority' },
    ]
    expect(availableImageTargetGroups(items).map((group) => group.label))
      .toEqual(['Habitat loss', 'Fragmentation', 'Habitat risk'])

    const markup = renderToStaticMarkup(createElement(ReportImagePicker, {
      items, onChange: vi.fn(), overviewImage: undefined, onOverviewChange: vi.fn(),
    }))
    expect(markup).toContain('<optgroup label="Map overview"><option value="__area-overview__"')
    expect(markup).toContain('<optgroup label="Habitat loss">')
    expect(markup).toContain('<optgroup label="Fragmentation">')
    expect(markup).toContain('<optgroup label="Habitat risk">')
    expect(markup).toContain('disabled=""')
    expect(markup).not.toContain('checked=""')

    const withOverview = renderToStaticMarkup(createElement(ReportImagePicker, {
      items, onChange: vi.fn(), overviewImage: { ...approvedImage, caption: 'Study area' },
      onOverviewChange: vi.fn(),
    }))
    expect(withOverview).not.toContain('<optgroup label="Map overview">')
    expect(withOverview).toContain('Belongs to: Map overview')
  })
})
