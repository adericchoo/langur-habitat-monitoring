import { useRef, useState } from 'react'
import type { PinnedItem } from './pins'
import { STEPS } from '../steps'

const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']
const maxBytes = 8 * 1024 * 1024

type PinnedImage = NonNullable<PinnedItem['image']>
const OVERVIEW_TARGET = '__area-overview__'

export function availableImageTargets(items: readonly PinnedItem[]): PinnedItem[] {
  return items.filter((item) => !item.image)
}

export function availableImageTargetGroups(items: readonly PinnedItem[]) {
  const targets = availableImageTargets(items)
  return STEPS.map((step) => ({
    label: step.label,
    items: targets.filter((item) => item.step === step.slug),
  })).filter((group) => group.items.length > 0)
}

export function attachedImageRows(items: readonly PinnedItem[]): Array<{ item: PinnedItem; image: PinnedImage }> {
  return items.flatMap((item) => item.image ? [{ item, image: item.image }] : [])
}

export function canAddMapImage(hasFile: boolean, selectedItemId: string, approved: boolean, hasTargets: boolean): boolean {
  return hasFile && Boolean(selectedItemId) && approved && hasTargets
}

export function createPinnedImage(item: PinnedItem, url: string, caption: string): PinnedImage {
  return {
    url,
    alt: `Map snip for ${item.label} in ${item.area}`,
    caption: caption.trim() || `${item.label} · ${item.area}`,
    approvedForReport: true,
  }
}

export function saveImageToPin(
  item: PinnedItem,
  url: string,
  caption: string,
  onChange: (id: string, image: PinnedImage | undefined) => void,
): void {
  onChange(item.id, createPinnedImage(item, url, caption))
}

function asDataUrl(image: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this image.'))
    reader.readAsDataURL(image)
  })
}

export default function ReportImagePicker({ items, onChange, overviewImage, onOverviewChange }: {
  items: PinnedItem[]
  onChange: (id: string, image: PinnedImage | undefined) => void
  overviewImage: PinnedItem['image']
  onOverviewChange: (image: PinnedItem['image'] | undefined) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const targets = availableImageTargets(items)
  const groups = availableImageTargetGroups(items)
  const rows = attachedImageRows(items)
  const [selectedItemId, setSelectedItemId] = useState('')
  const [approved, setApproved] = useState(false)
  const [caption, setCaption] = useState('')
  const [draft, setDraft] = useState<{ url: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const selectedId = selectedItemId === OVERVIEW_TARGET && !overviewImage
    ? selectedItemId
    : targets.some((item) => item.id === selectedItemId)
      ? selectedItemId
      : ''
  const selectedItem = targets.find((item) => item.id === selectedId)
  const canAdd = canAddMapImage(Boolean(draft), selectedId, approved, !overviewImage || targets.length > 0)

  async function chooseImage(image: Blob) {
    if (!allowedTypes.includes(image.type)) {
      setError('Use a PNG, JPG, or WebP image.')
      return
    }
    if (image.size > maxBytes) {
      setError('Image is too large. Choose a snip smaller than 8 MB.')
      return
    }
    setBusy(true)
    setError('')
    try {
      setDraft({ url: await asDataUrl(image) })
    } catch {
      setError('Could not read this image. Try saving the snip as a PNG.')
    } finally {
      setBusy(false)
    }
  }

  async function pasteSnip() {
    if (!navigator.clipboard?.read) {
      setError('Clipboard images are unavailable here. Save the snip as a PNG and choose the file.')
      return
    }
    try {
      const entries = await navigator.clipboard.read()
      for (const entry of entries) {
        const type = entry.types.find((candidate) => allowedTypes.includes(candidate))
        if (type) {
          await chooseImage(await entry.getType(type))
          return
        }
      }
      setError('No image found on the clipboard. Make a snip with Win + Shift + S, then try again.')
    } catch {
      setError('Clipboard access was blocked. Save the snip as a PNG and choose the file.')
    }
  }

  function addImage() {
    if (!draft || !canAdd) return
    if (selectedId === OVERVIEW_TARGET) {
      const finalCaption = caption.trim() || 'Study area overview'
      onOverviewChange({
        url: draft.url,
        alt: `Map overview of the study area: ${finalCaption}`,
        caption: finalCaption,
        approvedForReport: true,
      })
    } else if (selectedItem) {
      saveImageToPin(selectedItem, draft.url, caption, onChange)
    } else return
    setDraft(null)
    setCaption('')
    setApproved(false)
    setError('')
  }

  return (
    <div className="space-y-3">
      <div className="rounded-card border border-brd bg-card p-3 text-sm">
        <h3 className="font-semibold text-navy">Add map image</h3>
        {overviewImage && targets.length === 0 ? (
          <p className="mt-2 text-xs text-secondary">The overview and all pinned findings have an image.</p>
        ) : (
          <>
            <label className="mt-3 block text-xs font-semibold text-navy" htmlFor="report-image-target">
              Belongs to
            </label>
            <select id="report-image-target" value={selectedId}
              onChange={(event) => setSelectedItemId(event.target.value)}
              className="mt-1 w-full min-w-0 rounded border border-brd bg-card px-2 py-2 text-xs">
              <option value="" disabled>Choose a destination</option>
              {!overviewImage && <optgroup label="Map overview">
                <option value={OVERVIEW_TARGET}>Study area map</option>
              </optgroup>}
              {groups.map((group) => <optgroup key={group.label} label={group.label}>
                {group.items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </optgroup>)}
            </select>
            <label className="mt-3 block text-xs font-semibold text-navy" htmlFor="report-image-caption">
              Image caption
            </label>
            <input id="report-image-caption" type="text" value={caption}
              onChange={(event) => setCaption(event.target.value)}
              className="mt-1 w-full min-w-0 rounded border border-brd px-2 py-2 text-xs"
              placeholder="What does this image show?" />
            <label className="mt-2 flex min-w-0 items-start gap-2 text-xs text-secondary">
              <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
              <span>I checked this image is safe to share and hides precise langur locations.</span>
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={pasteSnip} disabled={busy}
                className="rounded border border-brd px-2 py-1.5 text-xs font-semibold text-navy disabled:opacity-50">
                Paste snip
              </button>
              <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}
                className="rounded border border-brd px-2 py-1.5 text-xs font-semibold text-navy disabled:opacity-50">
                Choose image
              </button>
              <button type="button" onClick={addImage} disabled={!canAdd || busy}
                className="rounded border border-brd bg-teal px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                Add image
              </button>
            </div>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp"
              className="hidden" aria-label="Choose map image"
              onChange={async (event) => {
                const file = event.target.files?.[0]
                if (file) await chooseImage(file)
                event.target.value = ''
              }} />
            {draft && <p className="mt-2 text-xs text-secondary">Image selected. Add it after confirming it is safe to share.</p>}
            {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
          </>
        )}
      </div>

      {(overviewImage || rows.length > 0) && <ul aria-label="Attached map images" className="space-y-2">
        {overviewImage && <AttachedImageRow key={OVERVIEW_TARGET} rowId={OVERVIEW_TARGET}
          label="Map overview" fallbackCaption="Study area overview" image={overviewImage}
          onChange={onOverviewChange} />}
        {rows.map(({ item, image }) => (
          <AttachedImageRow key={item.id} rowId={item.id} label={item.label}
            fallbackCaption={`${item.label} · ${item.area}`} image={image}
            onChange={(nextImage) => onChange(item.id, nextImage)} />
        ))}
      </ul>}
    </div>
  )
}

function AttachedImageRow({ rowId, label, fallbackCaption, image, onChange }: {
  rowId: string
  label: string
  fallbackCaption: string
  image: PinnedImage
  onChange: (image: PinnedImage | undefined) => void
}) {
  const [editing, setEditing] = useState(false)
  const [caption, setCaption] = useState(image.caption)

  function saveCaption() {
    onChange({ ...image, caption: caption.trim() || fallbackCaption })
    setEditing(false)
  }

  return (
    <li className="flex min-w-0 items-start gap-3 rounded-card border border-brd bg-card p-2">
      <img src={image.url} alt={image.alt} className="h-12 w-16 shrink-0 rounded object-cover" />
      <div className="min-w-0 flex-1">
        {editing ? (
          <>
            <label className="sr-only" htmlFor={`edit-image-caption-${rowId}`}>Edit caption for {image.caption}</label>
            <input id={`edit-image-caption-${rowId}`} value={caption}
              onChange={(event) => setCaption(event.target.value)}
              className="w-full min-w-0 rounded border border-brd px-2 py-1 text-xs" />
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              <button type="button" onClick={saveCaption} className="font-semibold text-teal underline">Save caption</button>
              <button type="button" onClick={() => { setCaption(image.caption); setEditing(false) }} className="text-secondary underline">Cancel</button>
            </div>
          </>
        ) : (
          <>
            <p className="break-words text-xs font-semibold text-navy">{image.caption}</p>
            <p className="mt-0.5 break-words text-xs text-secondary">Belongs to: {label}</p>
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              <button type="button" onClick={() => setEditing(true)} className="font-semibold text-teal underline">Edit caption</button>
              <button type="button" onClick={() => onChange(undefined)}
                aria-label={`Remove image: ${image.caption}`} className="text-secondary underline">Remove</button>
            </div>
          </>
        )}
      </div>
    </li>
  )
}

