import { useEffect, useState } from 'react'
import Map, { Layer, Popup, Source } from 'react-map-gl/maplibre'
import type { ViewStateChangeEvent } from 'react-map-gl/maplibre'
import type { FeatureCollection } from 'geojson'
import { useDevStudyAreas } from '../map/useDevStudyAreas'
import { REGIONS } from '../regions/registry'
import protectedAreasJson from '../map/protectedAreas.json'
import {
  BASEMAP_BOUNDS,
  BASEMAP_INITIAL_VIEW,
  basemapTilesForYear,
  satelliteRaster,
} from '../map/basemap'
import { hasAnnualAnalysisData } from '../samples/compareYears'
import { useRasterAvailability } from '../map/useRasterAvailability'
import { corridorLineFor, protectedLine, habitatOutline, regionOutline, labelSymbol } from '../map/layers'
import { CORRIDOR_STATUSES } from '../map/mapTokens'
import { isDevOverlayYearAvailable } from '../map/useDevPatches'
import {
  LOST_HABITAT_CLASSIFICATION_CAVEAT,
  LOST_HABITAT_STYLE,
  type LostHabitatCollection,
  type LostHabitatProperties,
  lostHabitatScopeText,
  useLostHabitatData,
} from '../map/lostHabitatOverlay'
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
  const [showLostHabitat, setShowLostHabitat] = useState(false)
  const [showHabitatOutlines, setShowHabitatOutlines] = useState(false)
  const privateDataAccess = usePrivateDataAccess()
  const studyAreas = useDevStudyAreas()
  const analysisAvailable = hasAnnualAnalysisData(baselineYear) && hasAnnualAnalysisData(currentYear)
  const lostHabitat = useLostHabitatData(showLostHabitat && privateDataAccess && analysisAvailable)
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
      <MapPane year={baselineYear} role="Compare from" view={view} onMove={onMove} showLandcover={showLandcover} showLostHabitat={showLostHabitat && analysisAvailable} showHabitatOutlines={showHabitatOutlines} lostHabitat={lostHabitat.data} studyAreas={studyAreas} privateDataAccess={privateDataAccess} />
      <div className="w-px shrink-0 bg-brd" aria-hidden />
      <MapPane year={currentYear} role="Compare to" view={view} onMove={onMove} showLandcover={showLandcover} showLostHabitat={showLostHabitat && analysisAvailable} showHabitatOutlines={showHabitatOutlines} lostHabitat={lostHabitat.data} studyAreas={studyAreas} privateDataAccess={privateDataAccess} />
      <div className="absolute right-3 top-3 z-10 flex flex-col items-start gap-1 rounded-card border border-[#334155] bg-[#F8FAFC]/95 px-3 py-2 text-sm font-semibold text-[#0B1221] shadow-lg">
        <label><input type="checkbox" checked={showLandcover} onChange={(e) => setShowLandcover(e.target.checked)} className="mr-2 align-middle" />Land-cover classes</label>
        {privateDataAccess && <label><input type="checkbox" checked={showHabitatOutlines} onChange={(e) => setShowHabitatOutlines(e.target.checked)} className="mr-2 align-middle" />Habitat patches and corridors</label>}
        {privateDataAccess && <label><input type="checkbox" checked={showLostHabitat} onChange={(e) => setShowLostHabitat(e.target.checked)} className="mr-2 align-middle" />Former habitat now quarry or farmland</label>}
      </div>
      {showLostHabitat && privateDataAccess && lostHabitat.status === 'loading' && (
        <div className="absolute bottom-3 left-3 z-10 rounded-card border border-[#334155] bg-[#F8FAFC]/95 px-3 py-2 text-xs text-[#0B1221] shadow-lg">Loading former-habitat overlay…</div>
      )}
      {showLostHabitat && privateDataAccess && lostHabitat.status === 'missing' && (
        <div className="absolute bottom-3 left-3 z-10 rounded-card border border-[#334155] bg-[#F8FAFC]/95 px-3 py-2 text-xs text-[#0B1221] shadow-lg">Former-habitat overlay unavailable on this installation.</div>
      )}
      {showLostHabitat && !analysisAvailable && <div className="absolute bottom-3 left-3 z-10 rounded-card border border-brd bg-card/95 px-3 py-2 text-xs text-secondary">Not available for this year.</div>}
      {showLostHabitat && privateDataAccess && lostHabitat.data && <LostHabitatLegend />}
    </div>
  )
}

function MapPane({
  year,
  role,
  view,
  onMove,
  showLandcover,
  showLostHabitat,
  showHabitatOutlines,
  lostHabitat,
  studyAreas,
  privateDataAccess,
}: {
  year: number
  role: string
  view: SharedView
  onMove: (e: ViewStateChangeEvent) => void
  showLandcover: boolean
  showLostHabitat: boolean
  showHabitatOutlines: boolean
  lostHabitat: LostHabitatCollection | null
  studyAreas: FeatureCollection | null
  privateDataAccess: boolean
}) {
  const [selectedLostFeature, setSelectedLostFeature] = useState<{
    longitude: number
    latitude: number
    properties: LostHabitatProperties
  } | null>(null)
  useEffect(() => {
    if (!showLostHabitat) setSelectedLostFeature(null)
  }, [showLostHabitat])
  const hasAnalysis = hasAnnualAnalysisData(year)
  const patches = useYearOverlay('habitat_patches', year, privateDataAccess && showHabitatOutlines)
  const corridors = useYearOverlay('habitat_corridors', year, privateDataAccess && showHabitatOutlines)
  const tiles = basemapTilesForYear(year)
  const classificationUrl = `${window.location.origin}/rasters/landcover_${year}.tif`
  const classificationAvailability = useRasterAvailability(year, showLandcover && privateDataAccess)

  return (
    <div className="relative h-full min-w-0 flex-1">
      <Map
        key={year}
        {...view}
        onMove={onMove}
        mapStyle="https://demotiles.maplibre.org/style.json"
        style={{ width: '100%', height: '100%' }}
        attributionControl={false}
        interactiveLayerIds={showLostHabitat && privateDataAccess && lostHabitat ? ['lost-habitat-fill'] : []}
        onClick={(event) => {
          const properties = event.features?.[0]?.properties as LostHabitatProperties | undefined
          if (!properties || !['quarry', 'agriculture'].includes(properties.driver) ||
              !['inside-boundary', 'outside-boundary'].includes(properties.scope) ||
              typeof properties.areaHa !== 'number') {
            setSelectedLostFeature(null)
            return
          }
          setSelectedLostFeature({
            longitude: event.lngLat.lng,
            latitude: event.lngLat.lat,
            properties,
          })
        }}
      >
        {tiles && <Source
          key={year}
          id="satellite"
          type="raster"
          tiles={[tiles]}
          tileSize={256}
          minzoom={8}
          maxzoom={13}
          bounds={BASEMAP_BOUNDS}
        >
          <Layer {...satelliteRaster} />
        </Source>}
        {showLandcover && classificationAvailability === 'available' && (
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
        {privateDataAccess && showHabitatOutlines && patches.data && <Source id={`patches-${year}`} type="geojson" data={patches.data}><Layer {...habitatOutline()} /></Source>}
        {privateDataAccess && showHabitatOutlines && corridors.data && <Source id={`corridors-${year}`} type="geojson" data={corridors.data}>
          {CORRIDOR_STATUSES.map((status) => (
            <Layer key={status} {...corridorLineFor(status)} />
          ))}
        </Source>}
        {privateDataAccess && showLostHabitat && hasAnalysis && lostHabitat && (
          <Source id={`lost-habitat-${year}`} type="geojson" data={lostHabitat}>
            <Layer
              id="lost-habitat-casing"
              type="line"
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
              paint={{
                'line-color': LOST_HABITAT_STYLE.casingColor,
                'line-width': LOST_HABITAT_STYLE.casingWidth,
                'line-opacity': 0.95,
              }}
            />
            <Layer
              id="lost-habitat-fill"
              type="fill"
              paint={{
                'fill-color': [
                  'case',
                  ['==', ['get', 'scope'], 'outside-boundary'],
                  ['match', ['get', 'driver'], 'quarry', LOST_HABITAT_STYLE.quarry.outside,
                    'agriculture', LOST_HABITAT_STYLE.agriculture.outside, LOST_HABITAT_STYLE.casingColor],
                  ['match', ['get', 'driver'], 'quarry', LOST_HABITAT_STYLE.quarry.inside,
                    'agriculture', LOST_HABITAT_STYLE.agriculture.inside, LOST_HABITAT_STYLE.casingColor],
                ],
                'fill-opacity': ['match', ['get', 'scope'], 'outside-boundary', LOST_HABITAT_STYLE.outsideOpacity,
                  LOST_HABITAT_STYLE.insideOpacity],
              }}
            />
            <Layer
              id="lost-habitat-inside-outline"
              type="line"
              filter={['==', ['get', 'scope'], 'inside-boundary']}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
              paint={{
                'line-color': ['match', ['get', 'driver'], 'quarry', LOST_HABITAT_STYLE.quarry.outline,
                  'agriculture', LOST_HABITAT_STYLE.agriculture.outline, '#0B1221'],
                'line-width': LOST_HABITAT_STYLE.outlineWidth,
                'line-opacity': 1,
              }}
            />
            <Layer
              id="lost-habitat-outside-outline"
              type="line"
              filter={['==', ['get', 'scope'], 'outside-boundary']}
              layout={{ 'line-join': 'round', 'line-cap': 'round' }}
              paint={{
                'line-color': ['match', ['get', 'driver'], 'quarry', LOST_HABITAT_STYLE.quarry.outline,
                  'agriculture', LOST_HABITAT_STYLE.agriculture.outline, '#0B1221'],
                'line-width': LOST_HABITAT_STYLE.outlineWidth,
                'line-opacity': 1,
                'line-dasharray': LOST_HABITAT_STYLE.outsideDash,
              }}
            />
          </Source>
        )}
        <Source id="pa" type="geojson" data={protectedAreas}>
          <Layer {...protectedLine()} />
        </Source>
        {privateDataAccess && studyAreas && <Source id={`study-areas-${year}`} type="geojson" data={studyAreas}><Layer {...regionOutline()} /><Layer {...labelSymbol('name')} /></Source>}
        {showLostHabitat && privateDataAccess && lostHabitat && selectedLostFeature && (
          <Popup
            longitude={selectedLostFeature.longitude}
            latitude={selectedLostFeature.latitude}
            anchor="bottom"
            closeButton
            closeOnClick={false}
            onClose={() => setSelectedLostFeature(null)}
            className="font-sans"
          >
            <LostHabitatCallout properties={selectedLostFeature.properties} />
          </Popup>
        )}
      </Map>
      {showLandcover && classificationAvailability === 'missing' && <div className="absolute left-3 top-16 z-10 rounded-card border border-brd bg-card/95 px-3 py-2 text-xs text-secondary">Not available for this year.</div>}
      {showLandcover && classificationAvailability === 'checking' && <div className="absolute left-3 top-16 z-10 rounded-card border border-brd bg-card/95 px-3 py-2 text-xs text-secondary">Checking land-cover data…</div>}

      {privateDataAccess && showHabitatOutlines && (patches.status === 'loading' || corridors.status === 'loading') && (
        <div className="absolute bottom-3 left-3 z-10 rounded-card border border-brd bg-card/95 px-3 py-2 text-xs text-secondary shadow-sm">Loading outlines...</div>
      )}

      {privateDataAccess && showHabitatOutlines && (patches.status === 'missing' || corridors.status === 'missing') && (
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
      </div>
    </div>
  )
}

export function LostHabitatCallout({ properties }: { properties: LostHabitatProperties }) {
  const regionId = properties.scope === 'inside-boundary'
    ? properties.regionId
    : properties.linkedRegionId
  const regionName = regionId ? REGIONS.find((region) => region.id === regionId)?.name : undefined
  const driverName = properties.driver === 'quarry' ? 'Quarry' : 'Agriculture'
  return (
    <div className="max-w-[250px] font-sans text-ink">
      <p className="text-sm font-bold text-navy">{driverName} · {properties.areaHa.toLocaleString('en-US', { maximumFractionDigits: 2 })} ha</p>
      <p className="mt-1 text-xs text-secondary">{lostHabitatScopeText(properties, regionName)}</p>
      <p className="mt-2 border-t border-brd pt-1.5 text-xs leading-snug text-[#334155]">
        {LOST_HABITAT_CLASSIFICATION_CAVEAT}
      </p>
    </div>
  )
}

function LostHabitatLegend() {
  return (
    <div className="absolute bottom-3 right-3 z-10 max-w-[min(22rem,90%)] rounded-card border border-[#334155] bg-[#F8FAFC]/95 p-3 font-sans text-[#0B1221] shadow-lg">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#0B1221]">Former habitat · 2017–2025</p>
      <ul className="space-y-1 text-xs leading-5 text-[#0B1221]">
        <li className="flex items-center gap-2"><LostHabitatSwatch driver="quarry" scope="inside" />Quarry inside boundary</li>
        <li className="flex items-center gap-2"><LostHabitatSwatch driver="agriculture" scope="inside" />Agriculture inside boundary</li>
        <li className="flex items-center gap-2"><span className="inline-flex items-center gap-1"><LostHabitatSwatch driver="quarry" scope="outside" /><LostHabitatSwatch driver="agriculture" scope="outside" /></span>Outside current boundary (both drivers)</li>
      </ul>
      <p className="mt-2 border-t border-brd pt-2 text-xs leading-snug text-[#334155]">
        This layer is not limited to the quarry panel&apos;s 3 km nearby zone. Its outlines may differ from panel figures where map classification differs.
      </p>
    </div>
  )
}

function LostHabitatSwatch({ driver, scope }: { driver: 'quarry' | 'agriculture'; scope: 'inside' | 'outside' }) {
  const colors = LOST_HABITAT_STYLE[driver]
  const fillColor = scope === 'inside' ? colors.inside : colors.outside
  const opacity = scope === 'inside' ? LOST_HABITAT_STYLE.insideOpacity : LOST_HABITAT_STYLE.outsideOpacity
  const [red, green, blue] = [1, 3, 5].map((index) => Number.parseInt(fillColor.slice(index, index + 2), 16))
  return (
    <span
      className="inline-block h-3 w-5 shrink-0 rounded-sm"
      style={{
        backgroundColor: `rgba(${red}, ${green}, ${blue}, ${opacity})`,
        border: `${LOST_HABITAT_STYLE.outlineWidth}px ${scope === 'outside' ? 'dashed' : 'solid'} ${colors.outline}`,
        boxShadow: `0 0 0 1.5px ${LOST_HABITAT_STYLE.casingColor}`,
      }}
      aria-hidden
    />
  )
}

type YearOverlay = { year: number; data: FeatureCollection | null; status: 'loading' | 'ready' | 'missing' }

export function compareOverlayUrl(kind: 'habitat_patches' | 'habitat_corridors', year: number): string | null {
  return isDevOverlayYearAvailable(year) ? `/dev/${kind}_${year}.geojson` : null
}

function useYearOverlay(kind: 'habitat_patches' | 'habitat_corridors', year: number, enabled: boolean): YearOverlay {
  const [overlay, setOverlay] = useState<YearOverlay>({ year, data: null, status: 'loading' })
  useEffect(() => {
    const url = compareOverlayUrl(kind, year)
    if (!enabled || !url) {
      setOverlay({ year, data: null, status: 'missing' })
      return
    }
    const controller = new AbortController()
    setOverlay({ year, data: null, status: 'loading' })
    fetch(url, { signal: controller.signal })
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

