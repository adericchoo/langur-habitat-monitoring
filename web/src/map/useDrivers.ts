import { useEffect, useState } from 'react'
import type { DriverCollection, DriverFeature } from '../types/drivers'
import type { Region } from '../regions/registry'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'
/**
 * Load the local, gitignored year-specific GeoJSON. Missing data must be visible
 * as unavailable rather than silently substituting a different time period.
 */
export type DriverStatus = 'loading' | 'ready' | 'error' | 'unavailable'

export interface DriversResult {
  status: DriverStatus
  blobs: DriverFeature[]
  /** Quarry 3 km context is published only for 2017-2025. */
  quarryContextAvailable: boolean | null
}

export function isDriverYearAvailable(year: number): boolean {
  return year >= 2001 && year <= 2025
}

export function hasQuarryContextForYear(year: number): boolean {
  return year >= 2017 && year <= 2025
}

export function useDrivers(year: number): DriversResult {
  const enabled = usePrivateDataAccess()
  const [state, setState] = useState<DriversResult>({ status: 'loading', blobs: [], quarryContextAvailable: null })

  useEffect(() => {
    let alive = true
    if (!isDriverYearAvailable(year)) {
      setState({ status: 'unavailable', blobs: [], quarryContextAvailable: false })
      return () => { alive = false }
    }
    if (!enabled) {
      setState({ status: 'error', blobs: [], quarryContextAvailable: false })
      return () => { alive = false }
    }
    setState({ status: 'loading', blobs: [], quarryContextAvailable: null })
    const load = hasQuarryContextForYear(year)
      ? Promise.all([
          fetch(`/data/drivers/drivers_${year}.geojson`),
          fetch(`/data/quarry-3km/quarries_${year}.geojson`),
        ]).then(async ([driversResponse, nearbyResponse]) => {
          if (!driversResponse.ok) throw new Error(`Driver data for ${year} unavailable (${driversResponse.status})`)
          if (!nearbyResponse.ok) throw new Error(`Quarry data for ${year} unavailable (${nearbyResponse.status})`)
          const [drivers, nearby] = await Promise.all([
            driversResponse.json() as Promise<DriverCollection>,
            nearbyResponse.json() as Promise<DriverCollection>,
          ])
          return { collection: { ...drivers, features: [...drivers.features, ...nearby.features] }, quarryContextAvailable: true }
        })
      : fetch(`/data/drivers/drivers_${year}.geojson`).then(async (driversResponse) => {
        if (!driversResponse.ok) throw new Error(`Driver data for ${year} unavailable (${driversResponse.status})`)
        return { collection: await driversResponse.json() as DriverCollection, quarryContextAvailable: false }
      })
    load.then(({ collection, quarryContextAvailable }) => {
        if (!alive) return
        const feats = collection && Array.isArray(collection.features) ? collection.features : []
        if (!feats.length) throw new Error(`Driver data for ${year} contains no features`)
        // Namespacing prevents a pin from a previous year opening on the new map.
        const yearFeatures = feats.map((feature) => ({
          ...feature,
          properties: {
            ...feature.properties,
            id: `${year}-${feature.properties.scope === 'within-3km' ? 'nearby-' : ''}${feature.properties.id}`,
          },
        }))
        setState({ status: 'ready', blobs: yearFeatures, quarryContextAvailable })
      })
      .catch(() => {
        if (!alive) return
        setState({ status: 'error', blobs: [], quarryContextAvailable: false })
      })
    return () => {
      alive = false
    }
  }, [enabled, year])

  return state
}

/**
 * Scope blobs to the active region (pure — unit-tested). Overall shows the whole
 * landscape; a predefined region shows blobs attributed to it; outside/custom show
 * only blobs explicitly tagged to them (none in the sample → empty state). One
 * active region at a time.
 */
export function scopeDriverBlobs(blobs: DriverFeature[], region: Region | null): DriverFeature[] {
  if (!region) return []
  if (region.kind === 'overall') return blobs
  return blobs.filter((b) => b.properties.regionId === region.id)
}
