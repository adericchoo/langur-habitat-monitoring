import { useEffect, useState } from 'react'
import type { DriverCollection, DriverFeature } from '../types/drivers'
import type { Region } from '../regions/registry'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'
/**
 * Load the local, gitignored year-specific GeoJSON. Missing data must be visible
 * as unavailable rather than silently substituting a different time period.
 */
export type DriverStatus = 'loading' | 'ready' | 'error'

export interface DriversResult {
  status: DriverStatus
  blobs: DriverFeature[]
}

export function useDrivers(year: number): DriversResult {
  const enabled = usePrivateDataAccess()
  const [state, setState] = useState<DriversResult>({ status: 'loading', blobs: [] })

  useEffect(() => {
    let alive = true
    if (!enabled) {
      setState({ status: 'error', blobs: [] })
      return () => { alive = false }
    }
    setState({ status: 'loading', blobs: [] })
    fetch(`/data/drivers/drivers_${year}.geojson`)
      .then((r) => {
        if (!r.ok) throw new Error(`Driver data for ${year} unavailable (${r.status})`)
        return r.json() as Promise<DriverCollection>
      })
      .then((json) => {
        if (!alive) return
        const feats = json && Array.isArray(json.features) ? json.features : []
        if (!feats.length) throw new Error(`Driver data for ${year} contains no features`)
        // Namespacing prevents a pin from a previous year opening on the new map.
        const yearFeatures = feats.map((feature) => ({
          ...feature,
          properties: { ...feature.properties, id: `${year}-${feature.properties.id}` },
        }))
        setState({ status: 'ready', blobs: yearFeatures })
      })
      .catch(() => {
        if (!alive) return
        setState({ status: 'error', blobs: [] })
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
