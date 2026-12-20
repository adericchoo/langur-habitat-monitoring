import { useMemo } from 'react'
import type { FeatureCollection, Polygon } from 'geojson'
import { Layer, Source, Marker, Popup } from 'react-map-gl/maplibre'
import { driverFill, driverOutline } from '../map/layers'
import { DRIVER_FILL_OPACITY, MAP_TOKENS, type DriverKind } from '../map/mapTokens'
import type { ConfidenceLabel, DriverBlobProps, DriverFeature } from '../types/drivers'
import DriverCallout from './DriverCallout'

/**
 * Driver blobs on the map (Step 01 · Habitat loss). Agriculture uses a solid,
 * translucent zone; quarry uses a hatch for its auto-flagged footprint. Shared
 * driverFill/driverOutline builders + MAP_TOKENS
 * — no hardcoded hex. Auto-confidence modulates fill opacity; `verified` (always
 * false for now) is the seam for a future solid-fill state. Red stays reserved for
 * lost corridors — drivers are warm fills, distinct from corridor lines.
 *
 * `blobs` are already scoped to the active region, above the min-area highlight,
 * and limited to enabled drivers (MapStage). Dark text-tag pins show one
 * representative feature per driver and region; click a tag to open its details.
 */
// Auto-confidence → fill-opacity factor (× the per-kind base). High reads boldest.
const CONF_FACTOR: Record<ConfidenceLabel, number> = { High: 1, Moderate: 0.78, Low: 0.55 }

// Quarries are OBJECTS (true rim + bright outline); agriculture is a clipped ZONE,
// drawn SOFTER + outline-less so its clip edge doesn't read as a boundary.
// Quarries draw on top of agriculture.
const KIND_SOFT: Record<DriverKind, number> = { quarry: 1, agriculture: 0.6 }
const KIND_ORDER: DriverKind[] = ['agriculture', 'quarry']
const DRIVER_NAME: Record<DriverKind, string> = { quarry: 'Quarry', agriculture: 'Agriculture' }
const fmt = (n: number) => n.toLocaleString('en-US')
const signed = (n: number) => `${n >= 0 ? '+' : ''}${fmt(n)}`
const labelFor = (blob: DriverBlobProps) =>
  `${DRIVER_NAME[blob.driver]}${blob.scope === 'within-3km' ? ' · within 3 km' : ''} · ${fmt(blob.areaHa)} ha · ${signed(blob.deltaHa)} ha`

function centroid(geom: Polygon): [number, number] {
  const pts = geom.coordinates[0].slice(0, -1) // drop the closing vertex
  const sum = pts.reduce((acc, [lng, lat]) => [acc[0] + lng, acc[1] + lat], [0, 0])
  return [sum[0] / pts.length, sum[1] / pts.length]
}

export default function DriverLayers({
  blobs,
  pinnedId,
  onPin,
}: {
  blobs: DriverFeature[]
  pinnedId: string | null
  onPin: (id: string | null) => void
}) {
  const activeBlob = blobs.find((b) => b.properties.id === pinnedId)

  // One Source per driver kind present, each feature carrying a precomputed
  // `_opacity` (auto-confidence × base) that the fill reads per feature.
  const sources = useMemo(() => {
    const byKind = new Map<DriverKind, FeatureCollection<Polygon, DriverBlobProps & { _opacity: number }>>()
    for (const b of blobs) {
      const kind = b.properties.driver
      let fc = byKind.get(kind)
      if (!fc) {
        fc = { type: 'FeatureCollection', features: [] }
        byKind.set(kind, fc)
      }
      const _opacity = DRIVER_FILL_OPACITY[kind] * CONF_FACTOR[b.properties.confidence.label] * KIND_SOFT[kind]
      fc.features.push({ ...b, properties: { ...b.properties, _opacity } })
    }
    return byKind
  }, [blobs])

  return (
    <>
      {KIND_ORDER.filter((kind) => sources.has(kind)).map((kind) => (
        <Source key={kind} id={`drivers-${kind}`} type="geojson" data={sources.get(kind)!}>
          <Layer {...driverFill(kind, { opacity: ['get', '_opacity'] })} />
          {/* Draw each driver boundary in its matching color. */}
          <Layer {...driverOutline(kind)} />
          {kind === 'quarry' && <Layer
            id="driver-quarry-within-3km-outline"
            type="line"
            filter={['==', ['get', 'scope'], 'within-3km']}
            paint={{ 'line-color': MAP_TOKENS.quarryOutline, 'line-width': 2, 'line-dasharray': [2, 1.5], 'line-opacity': 1 }}
          />}
        </Source>
      ))}

      {blobs.filter((blob) => blob.properties.scope !== 'within-3km' || blob.properties.id === pinnedId).map((blob) => {
        const [longitude, latitude] = centroid(blob.geometry)
        const { id } = blob.properties
        const isPinned = id === pinnedId
        return (
          <Marker key={id} longitude={longitude} latitude={latitude} anchor="center">
            <button
              type="button"
              aria-label={`Open ${labelFor(blob.properties)} details`}
              aria-expanded={isPinned}
              title="Click to view driver details"
              onClick={(event) => {
                event.stopPropagation()
                onPin(isPinned ? null : id)
              }}
              className="cursor-pointer whitespace-nowrap rounded-pill border px-2 py-0.5 text-[11px] font-semibold focus:outline-none focus-visible:ring-2"
              style={{
                color: MAP_TOKENS.label,
                background: 'rgba(11,18,33,0.82)',
                borderColor: isPinned ? MAP_TOKENS.label : 'rgba(248,250,252,0.45)',
                textShadow: `0 1px 2px ${MAP_TOKENS.labelHalo}`,
                boxShadow: '0 1px 4px rgba(0,0,0,.65)',
              }}
            >
              {labelFor(blob.properties)}
            </button>
          </Marker>
        )
      })}

      {activeBlob && (
        <Popup
          longitude={centroid(activeBlob.geometry)[0]}
          latitude={centroid(activeBlob.geometry)[1]}
          anchor="bottom"
          offset={14}
          closeButton
          closeOnClick={false}
          onClose={() => onPin(null)}
          className="font-sans"
        >
          <DriverCallout blob={activeBlob.properties} />
        </Popup>
      )}
    </>
  )
}
