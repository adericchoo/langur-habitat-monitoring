import { useEffect, useState } from 'react'

export type RasterAvailability = 'idle' | 'checking' | 'available' | 'missing'

/** HEAD-probe a year-specific COG before mounting it in MapLibre. This keeps an
 * absent private R2 object from becoming a raster-source decode error. */
export function useRasterAvailability(year: number, enabled: boolean): RasterAvailability {
  const [state, setState] = useState<{ year: number; status: RasterAvailability }>({ year, status: 'idle' })

  useEffect(() => {
    if (!enabled) {
      setState({ year, status: 'idle' })
      return
    }
    const controller = new AbortController()
    setState({ year, status: 'checking' })
    fetch(`/rasters/landcover_${year}.tif`, { method: 'HEAD', signal: controller.signal })
      .then((response) => {
        const type = response.headers.get('content-type') ?? ''
        setState({ year, status: response.ok && !type.includes('text/html') ? 'available' : 'missing' })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ year, status: 'missing' })
      })
    return () => controller.abort()
  }, [enabled, year])

  return state.year === year ? state.status : 'checking'
}
