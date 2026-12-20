import { useEffect, useState } from 'react'

export type QuarryBasis = 'inside-plus-3km' | 'inside-only'

export interface QuarryScopeRecord {
  year: number
  regionId: string
  area: string
  insideHa: number
  nearbyHa: number
  insidePlusNearbyHa: number
}

export interface QuarryScopeTotal {
  year: number
  wholeMapHa: number
  insideAllRegionsHa: number
  nearbyAllRegionsHa: number
  elsewhereHa: number
  partitionDifferencePixels: number
}

export interface QuarryScopeData {
  method: string
  crs: string
  pixelSizeM: number
  pixelAreaHa: number
  regionIds: string[]
  records: QuarryScopeRecord[]
  totals: QuarryScopeTotal[]
  rasterCodes: Record<string, string>
}

export interface QuarryScopeSelection {
  valueHa: number
  elsewhereHa?: number
  wholeMap: boolean
}

export function selectQuarryScope(
  data: QuarryScopeData,
  year: number,
  regionId: string | null,
  isOverall: boolean,
  basis: QuarryBasis,
): QuarryScopeSelection | undefined {
  const total = data.totals.find((row) => row.year === year)
  if (!total) return undefined

  if (!regionId || isOverall) {
    return { valueHa: total.wholeMapHa, elsewhereHa: total.elsewhereHa, wholeMap: true }
  }

  const row = data.records.find((item) => item.year === year && item.regionId === regionId)
  if (!row) return { valueHa: total.wholeMapHa, elsewhereHa: total.elsewhereHa, wholeMap: true }
  return {
    valueHa: basis === 'inside-only' ? row.insideHa : row.insidePlusNearbyHa,
    elsewhereHa: undefined,
    wholeMap: false,
  }
}

export function quarryBasisTitle(basis: QuarryBasis): string {
  return basis === 'inside-only'
    ? 'Quarry: inside region only'
    : 'Quarry: inside region + 3 km nearby (nearest-region assignment)'
}

export function quarryBasisDisplay(basis: QuarryBasis): string {
  return basis === 'inside-only'
    ? 'Inside region only'
    : 'Inside region + 3 km nearby (nearest-region assignment)'
}

export function quarryScopePixelAlpha(
  code: number,
  selectedRegionId: string | null,
  basis: QuarryBasis,
  regionIds: readonly string[],
): number {
  if (!Number.isFinite(code) || code <= 0) return 0
  const inside = code >= 1 && code <= regionIds.length
  const nearby = code >= 11 && code < 11 + regionIds.length
  const regionIndex = inside ? code - 1 : nearby ? code - 11 : -1
  const selectedIndex = selectedRegionId ? regionIds.indexOf(selectedRegionId) : -1
  const matchesRegion = selectedIndex < 0 || regionIndex === selectedIndex
  if (basis === 'inside-only') return inside && matchesRegion ? 220 : 35
  if (selectedIndex < 0) return 220
  return (inside || nearby) && matchesRegion ? 220 : 38
}

export const QUARRY_METHOD_NOTE =
  'Nearby = outside every region but within 3 km, assigned to the nearest region. Beyond 3 km = Elsewhere.'
export function useQuarryScopeData(): QuarryScopeData | null {
  const [data, setData] = useState<QuarryScopeData | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/data/quarry_scope.json')
      .then((response) => response.ok ? response.json() as Promise<QuarryScopeData> : null)
      .then((result) => { if (alive && result) setData(result) })
      .catch(() => { /* Keep the data unavailable rather than mislabeling inside-only values. */ })
    return () => { alive = false }
  }, [])
  return data
}
