import { useEffect, useState } from 'react'
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'

export interface LostHabitatProperties {
  driver: 'quarry' | 'agriculture'
  scope: 'inside-boundary' | 'outside-boundary'
  regionId?: string
  linkedRegionId?: string | null
  areaHa: number
}

export type LostHabitatCollection = FeatureCollection<Polygon | MultiPolygon, LostHabitatProperties>
export type LostHabitatLoadState = 'idle' | 'loading' | 'ready' | 'missing'

/** Compare-years highlight palette and line treatment, shared by map and legend. */
export const LOST_HABITAT_STYLE = {
  quarry: { outline: '#2563EB', inside: '#2563EB', outside: '#BFDBFE' },
  agriculture: { outline: '#7E22CE', inside: '#7E22CE', outside: '#E9D5FF' },
  insideOpacity: 0.4,
  outsideOpacity: 0.28,
  outlineWidth: 2,
  outsideDash: [2, 1.5] as number[],
  casingColor: '#F8FAFC',
  casingWidth: 5,
} as const

const DATA_URL = '/dev/lost_habitat_drivers_2017_2025.geojson'
let cachedRequest: Promise<LostHabitatCollection> | null = null

function loadLostHabitatData(): Promise<LostHabitatCollection> {
  if (!cachedRequest) {
    const request = fetch(DATA_URL).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json() as Promise<LostHabitatCollection>
    })
    cachedRequest = request.catch((error: unknown) => {
      cachedRequest = null
      throw error
    })
  }
  return cachedRequest
}

/** Fetch only when enabled. The successful request is shared across map remounts. */
export function useLostHabitatData(enabled: boolean): {
  data: LostHabitatCollection | null
  status: LostHabitatLoadState
} {
  const [data, setData] = useState<LostHabitatCollection | null>(null)
  const [status, setStatus] = useState<LostHabitatLoadState>('idle')

  useEffect(() => {
    if (!enabled) return
    let alive = true
    setStatus('loading')
    loadLostHabitatData()
      .then((value) => {
        if (alive) {
          setData(value)
          setStatus('ready')
        }
      })
      .catch(() => {
        if (alive) setStatus('missing')
      })
    return () => { alive = false }
  }, [enabled])

  return { data, status }
}

export function lostHabitatScopeText(
  properties: LostHabitatProperties,
  regionName?: string,
): string {
  if (properties.scope === 'inside-boundary') {
    return `Inside ${regionName ?? 'the region'}'s current boundary.`
  }
  if (properties.linkedRegionId) {
    return `Outside current boundary. The baseline-patch link suggests it may be connected to ${regionName ?? properties.linkedRegionId}'s former forest.`
  }
  return 'Outside current boundary. Not clearly connected to a protected-area forest.'
}

export const LOST_HABITAT_CLASSIFICATION_CAVEAT =
  'This appears to be a mapped class transition and may reflect map classification differences.'
