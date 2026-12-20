import { useEffect, useState } from 'react'
import type { FeatureCollection } from 'geojson'
import { usePrivateDataAccess } from '../auth/PrivateDataAccess'
import { isDevOverlayYearAvailable, type DevOverlayResult } from './useDevPatches'

/**
 * DEV-ONLY habitat-corridor overlay data (Part B output; see corridor-method.md).
 *
 * The GeoJSON is PRECISE HABITAT GEOMETRY — the sensitive tier — so it is never
 * bundled or committed. It is fetched from the private /dev route only after
 * private-data access is enabled; no geometry is shipped in the static bundle.
 *
 * Twin of useDevPatches: same gating and sensitivity contract. Features are
 * LineStrings carrying `status` (intact|partial|lost), so they paint with the
 * same status-keyed corridor style as the sample layer.
 *
 * Returns a loading flag while the private GeoJSON is fetched and null data when
 * unavailable.
 */
export function useDevCorridors(year: number): DevOverlayResult {
  const enabled = usePrivateDataAccess()
  const [result, setResult] = useState<DevOverlayResult>({ data: null, loading: false })

  useEffect(() => {
    let alive = true
    setResult({ data: null, loading: false })
    if (!enabled || !isDevOverlayYearAvailable(year)) return () => { alive = false }
    setResult({ data: null, loading: true })
    fetch(`/dev/habitat_corridors_${year}.geojson`)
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
