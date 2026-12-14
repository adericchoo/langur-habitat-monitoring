import { useEffect, useState } from 'react'
import Map, { Layer, Source } from 'react-map-gl/maplibre'
import type { ViewStateChangeEvent } from 'react-map-gl/maplibre'
import type { FeatureCollection } from 'geojson'
import { useDevStudyAreas } from '../map/useDevStudyAreas'
import protectedAreasJson from '../map/protectedAreas.json'
import {
  BASEMAP_BOUNDS,
  BASEMAP_INITIAL_VIEW,
  BASEMAP_TILES_BY_YEAR,
  resolveBasemapYearAtOrBefore,
  satelliteRaster,
} from '../map/basemap'
import { corridorLineFor, protectedLine, habitatOutline, regionOutline, labelSymbol } from '../map/layers'
import { CORRIDOR_STATUSES } from '../map/mapTokens'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'

const protectedAreas = protectedAreasJson as FeatureCollection

type SharedView = {
  longitude: number
  latitude: number
  zoom: number
  bearing: number
  pitch: number
}

/**
 * D2 split map: two panes side by side (baseline left, current right) locked to
 * ONE shared camera — pan/zoom either and both move, because both <Map>s are
 * controlled by the same viewState. They share the demotiles style and the vector
 * highlight layers. Each pane uses its selected year's imagery and matching
 * classified land-cover raster, served through the authenticated Worker.
 */
export default function CompareMap({
  baselineYear,
  currentYear,
}: {
  baselineYear: number
  currentYear: number
}) {
  const [view, setView] = useState<SharedView>({
    ...BASEMAP_INITIAL_VIEW,
    bearing: 0,
    pitch: 0,
  })
  const [showLandcover, setShowLandcover] = useState(false)
  const privateDataAccess = usePrivateDataAccess()
  const studyAreas = useDevStudyAreas()
  const onMove = (e: ViewStateChangeEvent) =>
    setView({
      longitude: e.viewState.longitude,
      latitude: e.viewState.latitude,
      zoom: e.viewState.zoom,
      bearing: e.viewState.bearing,
      pitch: e.viewState.pitch,
    })

  return (
    <div className="relative flex h-full w-full">
      <MapPane year={baselineYear} role="Compare from" view={view} onMove={onMove} showLandcover={showLandcover} studyAreas={studyAreas} privateDataAccess={privateDataAccess} />
      <div className="w-px shrink-0 bg-brd" aria-hidden />
      <MapPane year={currentYear} role="Compare to" view={view} onMove={onMove} showLandcover={showLandcover} studyAreas={studyAreas} privateDataAccess={privateDataAccess} />
      <label className="absolute right-3 top-3 z-10 rounded-pill border border-brd bg-card px-3 py-1 text-xs font-semibold text-navy shadow-sm"><input type="checkbox" checked={showLandcover} onChange={(e) => setShowLandcover(e.target.checked)} className="mr-2 align-middle" />Land-cover classes</label>
    </div>
  )
}

function MapPane({
  year,
  role,
  view,
  onMove,
  showLandcover,
  studyAreas,
  privateDataAccess,
}: {
  year: number
  role: string
  view: SharedView
  onMove: (e: ViewStateChangeEvent) => void
  showLandcover: boolean
  studyAreas: FeatureCollection | null
  privateDataAccess: boolean
}) {
  const patches = useYearOverlay('habitat_patches', year, privateDataAccess)
  const corridors = useYearOverlay('habitat_corridors', year, privateDataAccess)
  // Fall back to the newest available imagery at or before the selected year.
  const imageryYear = resolveBasemapYearAtOrBefore(year)
  const tiles = BASEMAP_TILES_BY_YEAR[imageryYear]
  const classificationUrl = `${window.location.origin}/rasters/landcover_${year}.tif`

  return (
    <div className="relative h-full min-w-0 flex-1">
      <Map
        key={year}
        {...view}
        onMove={onMove}
        mapStyle="https://demotiles.maplibre.org/style.json"
        style={{ width: '100%', height: '100%' }}
        attributionControl={false}
      >
        <Source
          key={imageryYear}
          id="satellite"
          type="raster"
          tiles={[tiles]}
          tileSize={256}
          minzoom={8}
          maxzoom={13}
          bounds={BASEMAP_BOUNDS}
        >
          <Layer {...satelliteRaster} />
        </Source>
        {showLandcover && (
          <Source
            id={`classification-source-${year}`}
            type="raster"
            url={`cog://${classificationUrl}`}
            tileSize={256}
          >
            <Layer
              id={`classification-raster-${year}`}
              type="raster"
              paint={{ 'raster-opacity': 0.72 }}
            />
          </Source>
        )}
        {privateDataAccess && patches.data && <Source id={`patches-${year}`} type="geojson" data={patches.data}><Layer {...habitatOutline()} /></Source>}
        {privateDataAccess && corridors.data && <Source id={`corridors-${year}`} type="geojson" data={corridors.data}>
          {CORRIDOR_STATUSES.map((status) => (
            <Layer key={status} {...corridorLineFor(status)} />
          ))}
        </Source>}
        <Source id="pa" type="geojson" data={protectedAreas}>
          <Layer {...protectedLine()} />
        </Source>
        {privateDataAccess && studyAreas && <Source id={`study-areas-${year}`} type="geojson" data={studyAreas}><Layer {...regionOutline()} /><Layer {...labelSymbol('name')} /></Source>}
      </Map>

      {privateDataAccess && (patches.status === 'missing' || corridors.status === 'missing') && (
        <div className="absolute bottom-3 left-3 z-10 rounded-card border border-brd bg-card/95 px-3 py-2 text-xs text-secondary shadow-sm">
          {year} outlines unavailable: {[patches.status === 'missing' ? 'habitat patches' : null, corridors.status === 'missing' ? 'corridors' : null].filter(Boolean).join(', ')}.
        </div>
      )}

      {/* Pane label. */}
      <div className="absolute left-3 top-3 z-10 rounded-pill border border-brd bg-card px-3 py-1 font-sans shadow-sm">
        <span className="text-sm font-bold text-navy">{year}</span>
        <span className="ml-1.5 text-xs font-semibold uppercase tracking-wide text-secondary">
          {role}
        </span>
        {imageryYear !== year && (
          <span className="ml-1.5 text-xs text-secondary">· imagery {imageryYear}</span>
        )}
      </div>
    </div>
  )
}

type YearOverlay = { year: number; data: FeatureCollection | null; status: 'loading' | 'ready' | 'missing' }

function useYearOverlay(kind: 'habitat_patches' | 'habitat_corridors', year: number, enabled: boolean): YearOverlay {
  const [overlay, setOverlay] = useState<YearOverlay>({ year, data: null, status: 'loading' })
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    fetch(`/dev/${kind}_${year}.geojson`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`No ${kind} file for ${year}`)
        return response.json() as Promise<FeatureCollection>
      })
      .then((data) => setOverlay({ year, data, status: 'ready' }))
      .catch(() => { if (!controller.signal.aborted) setOverlay({ year, data: null, status: 'missing' }) })
    return () => controller.abort()
  }, [enabled, kind, year])
  return overlay.year === year ? overlay : { year, data: null, status: 'loading' }
}
