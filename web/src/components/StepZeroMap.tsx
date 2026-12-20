import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import Map, { Layer, Source, type LayerProps, type MapLayerMouseEvent, type MapRef } from 'react-map-gl/maplibre'
import {
  BASEMAP_BOUNDS,
  BASEMAP_INITIAL_VIEW,
  BASEMAP_TILES_BY_YEAR,
  satelliteRaster,
} from '../map/basemap'
import {
  scrimFill,
  regionOutline,
  regionActiveOutline,
  spotlightMask,
  protectedLine,
  habitatFill,
  labelSymbol,
} from '../map/layers'
import { DRIVER_COLOR, MAP_TOKENS } from '../map/mapTokens'
import { WORLD_RECT, regionHitFill, spotlightFromGeometry } from '../map/spotlight'
import { useDevStudyAreas } from '../map/useDevStudyAreas'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'
import { useDrivers, scopeDriverBlobs } from '../map/useDrivers'
import type { DriverFeature } from '../types/drivers'
import { useRegion } from '../regions/RegionContext'
import { regionByName } from '../regions/registry'
import BasemapOpacityControl from './BasemapOpacityControl'
import BasemapTimelapse from './BasemapTimelapse'
import protectedAreasJson from '../map/protectedAreas.json'

const protectedAreas = protectedAreasJson as FeatureCollection

// Satellite and land-cover imagery is available for 2000–2025. Driver layers
// are available from the first year with a prior-year comparison (2001).
const TIMELAPSE_MIN = 2000
const TIMELAPSE_MAX = 2025
const TIMELAPSE_TICKS = [2000, 2005, 2010, 2015, 2020, 2025]
const YEAR_FADE_MS = 800

/**
 * Step Zero map — yearly satellite, classification and driver timelapse,
 * the shared analysis regions as neutral outlines, protected areas as dashed
 * lines, and the spotlight treatment on the active region (white outline + faint
 * habitat fill + dim outside). Year-specific land-cover and driver layers follow
 * the timeline; the detailed pins and other analysis layers remain in later steps.
 *
 * Region geometry is the sensitive tier: loaded at runtime from the gitignored dev
 * overlay (useDevStudyAreas, the same source MapStage uses), never committed. In
 * production (no dev file) this shows satellite + scrim + protected areas only, and
 * region selection still works from the panel — only the on-map outlines/spotlight
 * are absent. Selection is lifted to the shared RegionContext, so clicking a region
 * here and picking one in the panel stay in sync.
 */
export default function StepZeroMap() {
  const { activeRegion, setActiveRegion } = useRegion()
  const mapRef = useRef<MapRef | null>(null)
  const privateDataAccess = usePrivateDataAccess()
  const devStudyAreas = useDevStudyAreas()

  const [opacity, setOpacity] = useState(1)
  const [year, setYear] = useState(2025)
  const [transitionFrom, setTransitionFrom] = useState<number | null>(null)
  const [blend, setBlend] = useState(1)
  const [previousDrivers, setPreviousDrivers] = useState<{ year: number; features: DriverFeature[] } | null>(null)
  const [playing, setPlaying] = useState(false)
  const [showClassification, setShowClassification] = useState(true)
  const [showDrivers, setShowDrivers] = useState(true)
  const [showRegionOutlines, setShowRegionOutlines] = useState(true)
  const drivers = useDrivers(year)
  const scopedDrivers = useMemo(
    () => activeRegion ? scopeDriverBlobs(drivers.blobs, activeRegion) : drivers.blobs,
    [drivers.blobs, activeRegion],
  )

  const changeYear = useCallback((nextYear: number) => {
    if (nextYear === year) return
    setPreviousDrivers({ year, features: scopedDrivers })
    setTransitionFrom(year)
    setBlend(0)
    setYear(nextYear)
  }, [year, scopedDrivers])

  // Keep the current year visible while its new map sources load, then blend both
  // years together. Playback waits for the incoming imagery and classifier before
  // starting the fade so an uncached tile never produces a blank frame.
  useEffect(() => {
    if (transitionFrom === null) return
    let cancelled = false
    let frame = 0
    let fadeStart = 0
    let lastUpdate = 0
    const waitStarted = performance.now()

    const animate = (now: number) => {
      if (cancelled) return
      const progress = Math.min(1, (now - fadeStart) / YEAR_FADE_MS)
      if (now - lastUpdate >= 30 || progress === 1) {
        setBlend(progress)
        lastUpdate = now
      }
      if (progress === 1) {
        setTransitionFrom(null)
        setPreviousDrivers(null)
        return
      }
      frame = window.requestAnimationFrame(animate)
    }

    const waitForSources = () => {
      if (cancelled) return
      const map = mapRef.current?.getMap()
      const satelliteId = `satellite-${year}`
      const classificationId = `classification-${year}`
      const satelliteReady = Boolean(map?.getSource(satelliteId) && map.isSourceLoaded(satelliteId))
      const classificationReady = !showClassification ||
        Boolean(map?.getSource(classificationId) && map.isSourceLoaded(classificationId))
      const driversReady = !showDrivers || !privateDataAccess || drivers.status !== 'loading'
      const timedOut = performance.now() - waitStarted > 6000
      if (map?.isStyleLoaded() && ((satelliteReady && classificationReady && driversReady) || timedOut)) {
        fadeStart = performance.now()
        frame = window.requestAnimationFrame(animate)
        return
      }
      frame = window.requestAnimationFrame(waitForSources)
    }

    frame = window.requestAnimationFrame(waitForSources)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
    }
  }, [year, transitionFrom, showClassification, showDrivers, privateDataAccess, drivers.status])

  // Satellite raster with a controllable opacity. Built as an explicit literal (not
  // a spread of satelliteRaster) so the `type: 'raster'` discriminant is preserved.
  const rasterLayer: LayerProps = {
    id: satelliteRaster.id,
    type: 'raster',
    paint: { 'raster-opacity': opacity },
  }

  // The map spotlights only a single named region (predefined). Overall / outside /
  // custom leave every outline visible with no dim.
  const activeName = activeRegion?.kind === 'predefined' ? activeRegion.name : null
  const regionActiveFilter = ['==', ['get', 'name'], activeName ?? '__none__'] as unknown as never

  const onMapClick = useCallback(
    (e: MapLayerMouseEvent) => {
      const name = e.features?.[0]?.properties?.name as string | undefined
      if (!name) return
      const region = regionByName(name)
      if (!region) return
      // Click a region to focus it; click it again to clear back to no selection.
      setActiveRegion(
        activeRegion?.id === region.id ? null : { id: region.id, name: region.name, kind: 'predefined' },
      )
    },
    [activeRegion, setActiveRegion],
  )

  // Spotlight polygon: the world rectangle with the active region punched out.
  const spotlight = useMemo<FeatureCollection | null>(() => {
    if (!activeName || !devStudyAreas) return null
    const feat = devStudyAreas.features.find((f) => f.properties?.name === activeName)
    return feat ? spotlightFromGeometry(feat.geometry) : null
  }, [activeName, devStudyAreas])

  // Keep the fixed study-area context visible while each year's raster sources
  // change underneath it.
  const showRegions = Boolean(devStudyAreas)

  // MapLibre appends sources mounted during a year or region change to the top
  // of the style. Restore the intended stack so fresh satellite frames cannot
  // cover the region boundaries (and the spotlight stays beneath those lines).
  useEffect(() => {
    let attempts = 0
    const timer = window.setInterval(() => {
      attempts += 1
      const map = mapRef.current?.getMap()
      if (!map?.isStyleLoaded()) {
        if (attempts >= 30) window.clearInterval(timer)
        return
      }

      const satYears = transitionFrom === null ? [year] : [transitionFrom, year]
      const driverYears = transitionFrom === null ? [year] : [transitionFrom, year]
      const currentLayersReady = satYears.every((frameYear) => map.getLayer(`satellite-raster-${frameYear}`)) &&
        (!showClassification || satYears.every((frameYear) => map.getLayer(`classification-layer-${frameYear}`))) &&
        (!showDrivers || !privateDataAccess || drivers.status === 'loading' ||
          driverYears.every((frameYear) => !map.getSource(`drivers-${frameYear}`) || map.getLayer(`drivers-quarry-outline-${frameYear}`))) &&
        (!activeName || !showRegions || !spotlight || map.getLayer('region-spotlight'))
      if (!currentLayersReady && attempts < 30) return

      const moveBefore = (layerId: string, beforeId: string) => {
        if (map.getLayer(layerId) && map.getLayer(beforeId)) map.moveLayer(layerId, beforeId)
      }
      for (const frameYear of satYears) moveBefore(`satellite-raster-${frameYear}`, 'scrim')

      const classificationAnchor = showDrivers && privateDataAccess && map.getLayer(`drivers-agriculture-${year}`)
        ? `drivers-agriculture-${year}`
        : 'pa-line'
      if (showClassification) {
        for (const frameYear of satYears) moveBefore(`classification-layer-${frameYear}`, classificationAnchor)
      }
      if (showDrivers && privateDataAccess) {
        for (const frameYear of driverYears) {
          moveBefore(`drivers-agriculture-${frameYear}`, 'pa-line')
          moveBefore(`drivers-quarry-${frameYear}`, 'pa-line')
          moveBefore(`drivers-quarry-outline-${frameYear}`, 'pa-line')
        }
      }
      moveBefore('region-spotlight', 'region-outline')
      window.clearInterval(timer)
    }, 50)
    return () => window.clearInterval(timer)
  }, [year, transitionFrom, showClassification, showDrivers, privateDataAccess, drivers.status, activeName, showRegions, spotlight])

  return (
    <div className="relative h-full w-full">
      <Map
        ref={mapRef}
        initialViewState={BASEMAP_INITIAL_VIEW}
        mapStyle="https://demotiles.maplibre.org/style.json"
        style={{ width: '100%', height: '100%' }}
        attributionControl={false}
        interactiveLayerIds={showRegions ? ['region-hit'] : undefined}
        onClick={onMapClick}
      >
        {/* During a year change, keep both satellite sources mounted and fade
            between them instead of replacing one map with the next. */}
        {(transitionFrom === null ? [year] : [transitionFrom, year]).map((frameYear) => {
          const frameBlend = transitionFrom === null ? 1 : frameYear === year ? blend : 1 - blend
          const sourceYear = frameYear
          return (
            <Source
              key={`satellite-${frameYear}`}
              id={`satellite-${frameYear}`}
              type="raster"
              tiles={[BASEMAP_TILES_BY_YEAR[sourceYear]]}
              tileSize={256}
              minzoom={8}
              maxzoom={13}
              bounds={BASEMAP_BOUNDS}
            >
              <Layer
                {...rasterLayer}
                id={`satellite-raster-${frameYear}`}
                paint={{ 'raster-opacity': opacity * frameBlend }}
              />
            </Source>
          )
        })}

        {/* Dark scrim — analysis layers are off at this step, so the base wash. */}
        <Source id="scrim" type="geojson" data={WORLD_RECT}>
          <Layer {...scrimFill(false)} />
        </Source>

        {/* Selected year's classifier. The keyed source and layer IDs force a
            clean COG swap; the color palette is registered for 2017–2025. */}
        {showClassification && (transitionFrom === null ? [year] : [transitionFrom, year]).map((frameYear) => {
          const frameBlend = transitionFrom === null ? 1 : frameYear === year ? blend : 1 - blend
          return (
            <Source
              key={`classification-${frameYear}`}
              id={`classification-${frameYear}`}
              type="raster"
              url={`cog://${window.location.origin}/rasters/landcover_${frameYear}.tif`}
              tileSize={256}
            >
              <Layer id={`classification-layer-${frameYear}`} type="raster" paint={{ 'raster-opacity': 0.58 * frameBlend }} />
            </Source>
          )
        })}

        {/* One GeoJSON source per year, split into styled layers for responsive
            animation. With no region selected, show all available driver areas. */}
        {showDrivers && privateDataAccess && year >= 2001 && [
          ...(transitionFrom === null ? [] : [{
            year: transitionFrom,
            features: previousDrivers?.year === transitionFrom ? previousDrivers.features : [],
            weight: 1 - blend,
          }]),
          { year, features: drivers.status === 'ready' ? scopedDrivers : [], weight: transitionFrom === null ? 1 : blend },
        ].filter((frame) => frame.features.length > 0).map((driverFrame) => (
          <Source
            key={`drivers-${driverFrame.year}`}
            id={`drivers-${driverFrame.year}`}
            type="geojson"
            data={{ type: 'FeatureCollection', features: driverFrame.features }}
          >
            <Layer
              id={`drivers-agriculture-${driverFrame.year}`}
              type="fill"
              filter={['==', ['get', 'driver'], 'agriculture']}
              paint={{ 'fill-color': DRIVER_COLOR.agriculture, 'fill-opacity': 0.42 * driverFrame.weight }}
            />
            <Layer
              id={`drivers-quarry-${driverFrame.year}`}
              type="fill"
              filter={['==', ['get', 'driver'], 'quarry']}
              paint={{ 'fill-color': DRIVER_COLOR.quarry, 'fill-opacity': 0.58 * driverFrame.weight }}
            />
            <Layer
              id={`drivers-quarry-outline-${driverFrame.year}`}
              type="line"
              filter={['==', ['get', 'driver'], 'quarry']}
              paint={{ 'line-color': MAP_TOKENS.quarryOutline, 'line-width': 1.5, 'line-opacity': 0.9 * driverFrame.weight }}
            />
          </Source>
        ))}

        {/* Protected areas — dashed line, reference context. */}
        <Source id="pa" type="geojson" data={protectedAreas}>
          <Layer {...{ ...protectedLine(), layout: { visibility: showRegionOutlines ? 'visible' : 'none' } }} />
        </Source>

        {/* Regions: hit target + inactive outlines (dev-only geometry). */}
        {privateDataAccess && showRegions && devStudyAreas && (
          <Source id="study-areas" type="geojson" data={devStudyAreas}>
            <Layer {...regionHitFill} />
            <Layer {...{ ...regionOutline(), layout: { visibility: showRegionOutlines ? 'visible' : 'none' } }} />
          </Source>
        )}

        {/* Spotlight — dims everything outside the active region. */}
        {showRegions && spotlight && (
          <Source id="spotlight" type="geojson" data={spotlight}>
            <Layer {...spotlightMask()} />
          </Source>
        )}

        {/* Active-region highlight (faint habitat fill + white outline) + labels. */}
        {privateDataAccess && showRegions && devStudyAreas && (
          <Source id="study-areas-top" type="geojson" data={devStudyAreas}>
            <Layer {...{ ...habitatFill(), filter: regionActiveFilter }} />
            <Layer {...{ ...regionActiveOutline(), filter: regionActiveFilter, layout: { visibility: showRegionOutlines ? 'visible' : 'none' } }} />
            <Layer {...labelSymbol('name')} />
            {activeName && (
              <Layer
                id="region-selected-sublabel"
                type="symbol"
                filter={regionActiveFilter}
                layout={{
                  'text-field': 'selected region',
                  'text-font': ['Noto Sans Regular'],
                  'text-size': 10,
                  'text-offset': [0, 1.3],
                  'text-allow-overlap': true,
                }}
                paint={{
                  'text-color': MAP_TOKENS.habitatOutline,
                  'text-halo-color': MAP_TOKENS.labelHalo,
                  'text-halo-width': 1.4,
                }}
              />
            )}
          </Source>
        )}
      </Map>

      {/* Top-left study-area eyebrow. */}
      <div
        className="pointer-events-none absolute left-4 top-3 z-10 text-xs font-semibold uppercase tracking-wider"
        style={{ color: MAP_TOKENS.label, textShadow: `0 1px 3px ${MAP_TOKENS.labelHalo}` }}
      >
        Northern Vietnam · Study area
      </div>

      {/* Top-right: opacity slider + mini legend. */}
      <div className="absolute right-3 top-3 z-10">
        <BasemapOpacityControl opacity={opacity} onOpacity={setOpacity} />
        <div className="mt-2 rounded-card bg-slate-950/90 p-3 text-xs text-white shadow">
          <label className="flex items-center gap-2"><input type="checkbox" checked={showClassification} onChange={(e) => setShowClassification(e.target.checked)} />Land-cover classes</label>
          {year >= 2001 && <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={showDrivers} onChange={(e) => setShowDrivers(e.target.checked)} />Quarry and agriculture</label>}
          <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={showRegionOutlines} onChange={(e) => setShowRegionOutlines(e.target.checked)} />Region + protected-area outlines</label>
          {year === 2000 && <p className="mt-2 text-slate-300">2000 is the baseline year; annual driver outlines are not available.</p>}
          {year < 2017 && <p className="mt-2 max-w-56 text-slate-300">2000-2016 outlines come from 30 m Landsat-derived maps resampled to the app grid and differ in source from 2017+; compare with care.</p>}
          {year >= 2001 && year < 2017 && <p className="mt-2 text-slate-300">Quarry 3 km context: Not available for this year.</p>}
          {!privateDataAccess && <p className="mt-2 max-w-48 text-slate-300">Sign in to view the private driver overlays.</p>}
          {privateDataAccess && drivers.status === 'error' && <p className="mt-2 max-w-48 text-amber-200">Driver layer unavailable for {year}.</p>}
        </div>
      </div>

      {/* Bottom: timelapse scrubber. */}
      <div className="absolute inset-x-4 bottom-3 z-10">
        <BasemapTimelapse
          year={year}
          onYear={changeYear}
          minYear={TIMELAPSE_MIN}
          maxYear={TIMELAPSE_MAX}
          playing={playing}
          onPlayToggle={() => setPlaying((p) => !p)}
          ticks={TIMELAPSE_TICKS}
        />
      </div>
    </div>
  )
}
