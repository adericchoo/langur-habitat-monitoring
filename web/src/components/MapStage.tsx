import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import Map, { Layer, Source, type MapLayerMouseEvent, type MapEvent, type ViewStateChangeEvent } from 'react-map-gl/maplibre'
import LayerControl, { type LayerToggle } from './LayerControl'
import MapLegendCanvas from './MapLegendCanvas'
import {
  BASEMAP_BOUNDS,
  BASEMAP_INITIAL_VIEW,
  BASEMAP_TILES_BY_YEAR,
  LATEST_BASEMAP_YEAR,
  resolveBasemapYear,
  satelliteRaster,
} from '../map/basemap'
import {
  scrimFill,
  regionOutline,
  regionActiveOutline,
  spotlightMask,
  protectedLine,
  habitatFill,
  habitatOutline,
  corridorLineFor,
  alertPoint,
  labelSymbol,
} from '../map/layers'
import { CORRIDOR_STATUSES, DRIVER_HATCH_ID, DRIVER_COLOR, type DriverKind } from '../map/mapTokens'
import { WORLD_RECT, regionHitFill, spotlightFromGeometry } from '../map/spotlight'
import { ensureHatchImage } from '../map/hatch'
import { driverSample } from '../map/sampleLayers'
import { useDevPatches } from '../map/useDevPatches'
import { useDevCorridors } from '../map/useDevCorridors'
import { useDevStudyAreas } from '../map/useDevStudyAreas'
import { useRegion } from '../regions/RegionContext'
import { useDrivers, scopeDriverBlobs } from '../map/useDrivers'
import DriverLayers from './DriverLayers'
import DriverControls, { type DriverDisplayStatus } from './DriverControls'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'
// NOTE: the habitat-extent polygons were removed from this repo (data + full git
// history) as a precaution — even coarsened karst outlines are not published in
// the public bundle. So in PRODUCTION this map shows only satellite + scrim +
// protected areas; the full colour-system showcase (regions, habitat, corridors,
// drivers, alerts) renders DEV-only on the gitignored dev overlays and synthetic
// sample geometry. See CLAUDE.md / SECURITY.md.
// Protected areas: 6 gazetted parks/reserves overlapping the basemap extent,
// from the public WDPA (World Database on Protected Areas) — non-sensitive
// reference data. Coarsened to 0.001° on export (see protectedAreas.json).
import protectedAreasJson from '../map/protectedAreas.json'
const protectedAreas = protectedAreasJson as FeatureCollection

/**
 * Map stage — a 2025 Sentinel-2 true-colour basemap over the demotiles style,
 * styled with the map-canvas colour system (../map/mapTokens + ../map/layers).
 * Coarse regional view — no precise locations in the committed path.
 */
export interface MapStageProps {
  /** Active step slug. Reserved for step-driven map highlights. */
  activeStep?: string
  /** Display year from the sidebar; snapped to the nearest basemap we have. */
  year?: number
}

export default function MapStage({ activeStep, year }: MapStageProps) {
  const baseYear = resolveBasemapYear(year ?? LATEST_BASEMAP_YEAR)
  const basemapTiles = BASEMAP_TILES_BY_YEAR[baseYear]
  const classificationYear = year ?? LATEST_BASEMAP_YEAR
  const classificationCogUrl = `${window.location.origin}/rasters/landcover_${classificationYear}.tif`
  // Give each year's raster source and style layer distinct MapLibre IDs. Reusing
  // the same IDs while replacing a COG source can leave the old layer detached
  // until the user toggles visibility, which forces MapLibre to rebuild it.
  const classificationSourceId = `classification-source-${classificationYear}`
  const classificationRasterLayerId = `classification-raster-${classificationYear}`
  // DEV-ONLY overlays — sensitive pipeline outputs loaded at runtime from the
  // gitignored web/public/dev/ folder; absent entirely in production builds.
  const privateDataAccess = usePrivateDataAccess()
  const devPatches = useDevPatches(classificationYear)
  const devCorridors = useDevCorridors(classificationYear)
  const devStudyAreas = useDevStudyAreas()

  // Driver blobs (Step 01) — scope the selected year's polygons to the region
  // selected in Step 00; each visible polygon has a clickable detail pin.
  const onHabitatLoss = activeStep === 'habitat-loss' || activeStep === 'report'
  const { activeRegion: region } = useRegion()
  const drivers = useDrivers(year ?? LATEST_BASEMAP_YEAR)
  const [driverEnabled, setDriverEnabled] = useState<Record<DriverKind, boolean>>({
    quarry: true,
    agriculture: true,
  })
  // Keep small polygons available in the layer, while avoiding hundreds of
  // tiny map marks and labels at the default zoom. Users can lower the threshold.
  const [minHa, setMinHa] = useState(10)
  const [pinnedDriverId, setPinnedDriverId] = useState<string | null>(null)
  useEffect(() => {
    setPinnedDriverId(null)
  }, [classificationYear, region?.id])
  // Keep the camera when the map is recreated for a different COG year.
  const [mapView, setMapView] = useState(() => ({ ...BASEMAP_INITIAL_VIEW, bearing: 0, pitch: 0 }))
  const onMove = useCallback((e: ViewStateChangeEvent) => {
    const { longitude, latitude, zoom, bearing, pitch } = e.viewState
    setMapView({ longitude, latitude, zoom, bearing, pitch })
  }, [])

  const [layers, setLayers] = useState<LayerToggle[]>(() => [
    { id: 'satellite', label: 'Satellite', enabled: true },
    { id: 'scrim', label: 'Scrim', enabled: true },
    { id: 'pa', label: 'Protected areas', enabled: true },
    { id: 'classification-2025', label: 'Land-cover classes', enabled: false },
    ...(privateDataAccess
      ? [
          { id: 'study-areas', label: 'Regions', enabled: true },
          { id: 'patches', label: 'Habitat patches', enabled: true },
          { id: 'corridors-dev', label: 'Habitat corridors', enabled: true },
        ]
      : []),
    ...(import.meta.env.DEV
      ? [
          { id: 'alerts', label: 'Alerts (sample)', enabled: false },
          { id: 'cb-dashed', label: 'Colour-blind: dashed status', enabled: false },
        ]
      : []),
  ])

  const isOn = (id: string) => layers.find((l) => l.id === id)?.enabled ?? false
  const toggle = (id: string) => {
    if (id === 'quarry' || id === 'agriculture') {
      setDriverEnabled((prev) => ({ ...prev, [id]: !prev[id] }))
      return
    }
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, enabled: !l.enabled } : l)))
  }

  // Blobs in the selected region, then the visible set (min-area declutter +
  // enabled drivers) that actually renders.
  const scopedBlobs = useMemo(
    () => (onHabitatLoss ? scopeDriverBlobs(drivers.blobs, region) : []),
    [onHabitatLoss, drivers.blobs, region],
  )
  const visibleBlobs = useMemo(
    () => scopedBlobs.filter((b) => b.properties.areaHa >= minHa && driverEnabled[b.properties.driver]),
    [scopedBlobs, minHa, driverEnabled],
  )
  const driverStatus: DriverDisplayStatus =
    drivers.status === 'loading'
      ? 'loading'
      : drivers.status === 'error'
        ? 'error'
        : scopedBlobs.length === 0
          ? 'empty'
          : 'ready'

  // Scrim raises when any analysis layer (anything beyond satellite + scrim) is on,
  // so the overlays pop against a darker base.
  const analysisOn =
    isOn('pa') ||
    (onHabitatLoss && visibleBlobs.length > 0) ||
    (privateDataAccess &&
      (isOn('study-areas') || isOn('patches') || isOn('corridors-dev') || isOn('alerts')))

  // Active region (click to focus) → white outline + a spotlight dimming outside it.
  const [activeRegion, setActiveRegion] = useState<string | null>(null)
  const dashed = isOn('cb-dashed')

  const onMapClick = useCallback((e: MapLayerMouseEvent) => {
    const driverFeature = e.features?.find((feature) =>
      feature.layer.id === 'driver-quarry-fill' || feature.layer.id === 'driver-agriculture-fill',
    )
    if (driverFeature?.properties?.id) {
      setPinnedDriverId(String(driverFeature.properties.id))
      return
    }
    setPinnedDriverId(null)
    const name = e.features?.[0]?.properties?.name as string | undefined
    // Click a region to focus it; click it again (or empty space) to clear.
    setActiveRegion((cur) => (name && name !== cur ? name : null))
  }, [])


  // Register the driver hatch sprites once the map (and style) is ready, and again
  // on demand if a layer asks for one before it exists (avoids a missing-pattern
  // first paint).
  const onLoad = useCallback((e: MapEvent) => {
    const map = e.target
    const register = (id: string) => {
      if (id === DRIVER_HATCH_ID.quarry) ensureHatchImage(map, id, { color: DRIVER_COLOR.quarry })
      else if (id === DRIVER_HATCH_ID.agriculture) ensureHatchImage(map, id, { color: DRIVER_COLOR.agriculture })
    }
    register(DRIVER_HATCH_ID.quarry)
    register(DRIVER_HATCH_ID.agriculture)
    map.on('styleimagemissing', (ev: { id: string }) => register(ev.id))
  }, [])

  // Spotlight polygon: the world rectangle with the active region punched out.
  const spotlight = useMemo<FeatureCollection | null>(() => {
    if (!activeRegion || !devStudyAreas) return null
    const feat = devStudyAreas.features.find((f) => f.properties?.name === activeRegion)
    if (!feat) return null
    return spotlightFromGeometry(feat.geometry)
  }, [activeRegion, devStudyAreas])

  // Which legend groups to show, from the active toggles.
  const legendGroups = [
    privateDataAccess && isOn('study-areas') ? 'regions' : null,
    isOn('pa') ? 'pa' : null,
    isOn('classification-2025') ? 'classification' : null,
    privateDataAccess && isOn('patches') ? 'habitat' : null,
    privateDataAccess && isOn('corridors-dev') ? 'corridors' : null,
    onHabitatLoss && (driverEnabled.quarry || driverEnabled.agriculture) ? 'drivers' : null,
    import.meta.env.DEV && isOn('alerts') ? 'alert' : null,
  ].filter(Boolean) as string[]

  const regionActiveFilter = ['==', ['get', 'name'], activeRegion ?? '__none__'] as unknown as never

  return (
    <div className="relative h-full w-full">
      <Map
        key={classificationYear}
        initialViewState={mapView}
        onMove={onMove}
        mapStyle="https://demotiles.maplibre.org/style.json"
        style={{ width: '100%', height: '100%' }}
        attributionControl={false}
        interactiveLayerIds={[
          ...(privateDataAccess && isOn('study-areas') ? ['region-hit'] : []),
          ...(onHabitatLoss && driverStatus !== 'loading' && driverStatus !== 'error'
            ? ['driver-quarry-fill', 'driver-agriculture-fill']
            : []),
        ]}
        onClick={onMapClick}
        onLoad={onLoad}
      >
        {/* Satellite basemap — first child so it renders UNDER every overlay. */}
        {isOn('satellite') && (
          <Source
            key={baseYear}
            id="satellite"
            type="raster"
            tiles={[basemapTiles]}
            tileSize={256}
            minzoom={8}
            maxzoom={13}
            bounds={BASEMAP_BOUNDS}
          >
            <Layer {...satelliteRaster} />
          </Source>
        )}

        {/* Dark scrim over the imagery; raises when analysis layers are on. */}
        {isOn('scrim') && (
          <Source id="scrim" type="geojson" data={WORLD_RECT}>
            <Layer {...scrimFill(analysisOn)} />
          </Source>
        )}

        {/* The selected year's classifier is served from private R2 by the Worker.
            Keep it above the scrim and reload the source whenever the year changes. */}
        {isOn('classification-2025') && (
          <Source
            key={classificationSourceId}
            id={classificationSourceId}
            type="raster"
            url={`cog://${classificationCogUrl}`}
            tileSize={256}
          >
            <Layer
              id={classificationRasterLayerId}
              type="raster"
              paint={{ 'raster-opacity': 0.72 }}
            />
          </Source>
        )}

        {/* DEV-ONLY: habitat patches (teal fill + outline). */}
        {privateDataAccess && isOn('patches') && devPatches && (
          <Source id="patches" type="geojson" data={devPatches}>
            <Layer {...habitatFill()} />
            <Layer {...habitatOutline()} />
          </Source>
        )}

        {/* DEV-ONLY: corridors by status — one filtered layer each, lost drawn
            first so intact/partial sit on top; dashed form fallback when the
            colour-blind toggle is on. */}
        {privateDataAccess && isOn('corridors-dev') && devCorridors && (
          <Source id="corridors-dev" type="geojson" data={devCorridors}>
            {CORRIDOR_STATUSES.map((status) => (
              <Layer key={status} {...corridorLineFor(status, { dashed })} />
            ))}
          </Source>
        )}

        {/* Protected areas — dashed cyan line, reference context. */}
        {isOn('pa') && (
          <Source id="pa" type="geojson" data={protectedAreas}>
            <Layer {...protectedLine()} />
          </Source>
        )}

        {/* DEV-ONLY: analysis regions. Hit target + inactive outlines go down
            first; the spotlight dims outside the active region; the active outline
            and labels sit on top so they stay bright. */}
        {privateDataAccess && isOn('study-areas') && devStudyAreas && (
          <Source id="study-areas" type="geojson" data={devStudyAreas}>
            <Layer {...regionHitFill} />
            <Layer {...regionOutline()} />
          </Source>
        )}

        {/* Spotlight — above the base overlays, below the active-region highlight. */}
        {privateDataAccess && isOn('study-areas') && spotlight && (
          <Source id="spotlight" type="geojson" data={spotlight}>
            <Layer {...spotlightMask()} />
          </Source>
        )}

        {/* Active-region highlight + region labels, on top. */}
        {privateDataAccess && isOn('study-areas') && devStudyAreas && (
          <Source id="study-areas-top" type="geojson" data={devStudyAreas}>
            <Layer {...{ ...regionActiveOutline(), filter: regionActiveFilter }} />
            <Layer {...labelSymbol('name')} />
          </Source>
        )}

        {/* DEV-ONLY: alert points (screening clearing flags), topmost. */}
        {import.meta.env.DEV && isOn('alerts') && (
          <Source id="alerts" type="geojson" data={driverSample}>
            <Layer {...{ ...alertPoint(), filter: ['==', ['get', 'kind'], 'clearing'] }} />
          </Source>
        )}

        {/* Step 01 · Habitat loss — driver blobs for the Step 00 selected region
            and year, above the min-area highlight, enabled drivers only. */}
        {onHabitatLoss && (
          <DriverLayers
            blobs={visibleBlobs}
            pinnedId={pinnedDriverId}
            onPin={setPinnedDriverId}
          />
        )}
      </Map>

      <LayerControl
        layers={[
          ...layers.map((l) => {
            if (l.id === 'satellite') return { ...l, label: `Satellite ${baseYear}` }
            if (l.id === 'classification-2025') return { ...l, label: `Land-cover classes ${classificationYear}` }
            return l
          }),
          // Driver toggles only on Step 01, defaulting on.
          ...(onHabitatLoss
            ? [
                { id: 'quarry', label: `Quarry (${classificationYear === 2017 ? '2017 baseline' : `${classificationYear - 1}–${classificationYear}`} screening)`, enabled: driverEnabled.quarry },
                { id: 'agriculture', label: `Agriculture (${classificationYear === 2017 ? '2017 baseline' : `${classificationYear - 1}–${classificationYear}`} screening)`, enabled: driverEnabled.agriculture },
              ]
            : []),
        ]}
        onToggle={toggle}
        footer={
          onHabitatLoss ? (
            <DriverControls minHa={minHa} onMinHa={setMinHa} status={driverStatus} count={scopedBlobs.length} />
          ) : undefined
        }
      />

      {/* Token-driven legend; shows only the groups whose layers are on. */}
      <div className="absolute bottom-3 left-3 z-10">
        <MapLegendCanvas active={legendGroups} />
      </div>

      {/* Region focus hint pill hidden for now — click-to-focus + spotlight still work. */}
    </div>
  )
}
