import { useRef, useState } from 'react'
import type { PinnedItem } from './pins'

const allowedTypes = ['image/png', 'image/jpeg', 'image/webp']
const maxBytes = 8 * 1024 * 1024

function asDataUrl(image: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this image.'))
    reader.readAsDataURL(image)
  })
}

export default function ReportImagePicker({ item, onChange }: {
  item: PinnedItem
  onChange: (image: PinnedItem['image'] | undefined) => void
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [approved, setApproved] = useState(false)
  const [caption, setCaption] = useState(item.image?.caption ?? `${item.label} · ${item.area}`)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function attach(image: Blob) {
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
      onChange({
        url: await asDataUrl(image),
        alt: `Map snip for ${item.label} in ${item.area}`,
        caption: caption.trim() || `${item.label} · ${item.area}`,
        approvedForReport: true,
      })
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
          await attach(await entry.getType(type))
          return
        }
      }
      setError('No image found on the clipboard. Make a snip with Win + Shift + S, then try again.')
    } catch {
      setError('Clipboard access was blocked. Save the snip as a PNG and choose the file.')
    }
  }

  return (
    <div className="rounded-card border border-brd bg-card p-3 text-sm">
      <p className="font-semibold text-navy">{item.label}</p>
      <p className="text-xs text-secondary">{item.area}</p>
      {item.image && (
        <img src={item.image.url} alt={item.image.alt}
          className="mt-2 max-h-32 w-full rounded object-contain" />
      )}
      <label className="mt-3 block text-xs font-semibold text-navy" htmlFor={`caption-${item.id}`}>
        Image caption
      </label>
      <input id={`caption-${item.id}`} type="text" value={caption}
        onChange={(event) => setCaption(event.target.value)}
        onBlur={() => {
          if (item.image) onChange({ ...item.image, caption: caption.trim() || `${item.label} · ${item.area}` })
        }}
        className="mt-1 w-full rounded border border-brd px-2 py-1 text-xs"
        placeholder="What does this image show?" />
      <label className="mt-2 flex items-start gap-2 text-xs text-secondary">
        <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
        <span>I checked this image is safe to share and hides precise langur locations.</span>
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={pasteSnip} disabled={!approved || busy}
          className="rounded border border-brd px-2 py-1 text-xs font-semibold text-navy disabled:opacity-50">
          Paste snip
        </button>
        <button type="button" onClick={() => fileInput.current?.click()} disabled={!approved || busy}
          className="rounded border border-brd px-2 py-1 text-xs font-semibold text-navy disabled:opacity-50">
          Choose image
        </button>
        {item.image && <button type="button" onClick={() => onChange(undefined)}
          className="rounded border border-brd px-2 py-1 text-xs text-secondary">Remove image</button>}
      </div>
      <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp"
        className="hidden" aria-label={`Choose map image for ${item.label}`}
        onChange={async (event) => {
          const file = event.target.files?.[0]
          if (file) await attach(file)
          event.target.value = ''
        }} />
      {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  )
}
