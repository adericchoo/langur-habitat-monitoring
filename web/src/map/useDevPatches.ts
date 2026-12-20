import { useEffect, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'

export interface DevOverlayResult {
  data: FeatureCollection | null
  loading: boolean
}

export function isDevOverlayYearAvailable(year: number): boolean {
  return year >= 2000 && year <= 2025
}

/**
 * DEV-ONLY habitat-patch overlay data (Part A output; see corridor-method.md).
 *
 * The GeoJSON is PRECISE HABITAT GEOMETRY — the sensitive tier — so it is never
 * bundled or committed. It is fetched from the private /dev route only after
 * private-data access is enabled; no geometry is shipped in the static bundle.
 *
 * Returns a loading flag while the private GeoJSON is fetched and null data when
 * unavailable.
 */
export function useDevPatches(year: number): DevOverlayResult {
  const enabled = usePrivateDataAccess()
  const [result, setResult] = useState<DevOverlayResult>({ data: null, loading: false })

  useEffect(() => {
    let alive = true
    setResult({ data: null, loading: false })
    if (!enabled || !isDevOverlayYearAvailable(year)) return () => { alive = false }
    setResult({ data: null, loading: true })
    fetch(`/dev/habitat_patches_${year}.geojson`)
      .then((r) => (r.ok ? (r.json() as Promise<FeatureCollection>) : null))
      .then((json) => {
        if (alive) setResult({ data: json, loading: false })
      })
      .catch(() => {
        if (alive) setResult({ data: null, loading: false })
      })
    return () => {
      alive = false
    }
  }, [enabled, year])

  return result
}
