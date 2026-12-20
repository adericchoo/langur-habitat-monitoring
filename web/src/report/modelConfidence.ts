export const MODEL_CONFIDENCE_METHOD_NOTE =
  "Model confidence is the classifier's probability for the class it assigned. It is not validated accuracy, and it is not precision or recall."

export const MODEL_CONFIDENCE_EARLY_SOURCE_NOTE =
  '2000-2016 maps are based on 30 m Landsat data; 2017 onward uses a different source. Compare areas in hectares, and do not read changes across 2016/2017 as a trend.'

export const MODEL_CONFIDENCE_QUARRY_NOTE =
  'Quarry confidence is low in every year and should be read with caution.'

export const MODEL_CONFIDENCE_CLASS_IDS = [
  'plain_forest', 'karst_forest', 'quarry', 'agriculture', 'urban', 'other', 'forest',
] as const

export interface ModelConfidenceClass {
  id: typeof MODEL_CONFIDENCE_CLASS_IDS[number]
  label: string
  mean_conf: number
  median_conf: number
  pct_ge_80: number
  area_ha: number
}

export interface ModelConfidenceYear {
  year: number
  label: 'Selected year' | 'Earlier' | 'Later'
  classes: ModelConfidenceClass[] | null
}

export interface ModelConfidenceReport {
  years: ModelConfidenceYear[]
  earlySourceNote: boolean
}

function isConfidenceClass(value: unknown): value is ModelConfidenceClass {
  if (typeof value !== 'object' || value === null) return false
  const row = value as Record<string, unknown>
  return MODEL_CONFIDENCE_CLASS_IDS.includes(row.id as ModelConfidenceClass['id']) &&
    typeof row.label === 'string' &&
    ['mean_conf', 'median_conf', 'pct_ge_80'].every((key) =>
      typeof row[key] === 'number' && Number.isFinite(row[key]) && (row[key] as number) >= 0 && (row[key] as number) <= 100) &&
    typeof row.area_ha === 'number' && Number.isFinite(row.area_ha) && row.area_ha >= 0
}

export function buildModelConfidenceReport(years: number[], data: unknown): ModelConfidenceReport {
  const selectedYears = [...new Set(years.filter((year) => Number.isInteger(year)))].sort((a, b) => a - b)
  const sourceYears = typeof data === 'object' && data !== null && Array.isArray((data as { years?: unknown }).years)
    ? (data as { years: unknown[] }).years
    : []
  const pair = selectedYears.length === 2

  return {
    years: selectedYears.map((year, index) => {
      const yearRecord = sourceYears.find((entry) =>
        typeof entry === 'object' && entry !== null && (entry as { year?: unknown }).year === year)
      const rows = typeof yearRecord === 'object' && yearRecord !== null && Array.isArray((yearRecord as { classes?: unknown }).classes)
        ? (yearRecord as { classes: unknown[] }).classes
        : []
      const validRows = rows.filter(isConfidenceClass) as ModelConfidenceClass[]
      const classes = MODEL_CONFIDENCE_CLASS_IDS.every((id) => validRows.some((row) => row.id === id))
        ? MODEL_CONFIDENCE_CLASS_IDS.map((id) => validRows.find((row) => row.id === id)!)
        : null
      return {
        year,
        label: pair ? (index === 0 ? 'Earlier' : 'Later') : 'Selected year',
        classes,
      }
    }),
    earlySourceNote: selectedYears.some((year) => year < 2017),
  }
}
