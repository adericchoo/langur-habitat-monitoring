export const INTERNAL_TEST_METRICS_CAPTION =
  "These figures come from the model's own held-out test polygons. They are not an independent validation of the maps. Quarry's 100% should be read with caution, because quarry model confidence is low. Karst vs plain forest is the weakest split (80.6%). Figures are for the 2025 model and have not been checked for 2000-2016."

export interface InternalTestClassMetrics {
  id: 'forest' | 'quarry' | 'agriculture' | 'urban' | 'other' | 'plain_forest' | 'karst_forest'
  label: string
  recall: number
  precision_test: number
  precision_landscape?: number
}

export interface InternalTestMetrics {
  model_year: 2025
  stage1: {
    threshold: 'none'
    overall_test_accuracy: number
    classes: InternalTestClassMetrics[]
  }
  stage2: {
    accuracy: number
    correct: number
    total: number
    confusion_matrix: { labels: ['Plain forest', 'Karst forest']; rows: [[number, number], [number, number]] }
    classes: InternalTestClassMetrics[]
  }
}

export interface InternalTestMetricsReport {
  metrics: InternalTestMetrics | null
}

const finitePercent = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100

function isClassMetrics(value: unknown): value is InternalTestClassMetrics {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && typeof row.label === 'string' &&
    finitePercent(row.recall) && finitePercent(row.precision_test) &&
    (row.precision_landscape === undefined || finitePercent(row.precision_landscape))
}

export function buildInternalTestMetricsReport(data: unknown): InternalTestMetricsReport {
  if (!data || typeof data !== 'object') return { metrics: null }
  const root = data as Record<string, unknown>
  const stage1 = root.stage1 as Record<string, unknown> | undefined
  const stage2 = root.stage2 as Record<string, unknown> | undefined
  const stage1Classes = stage1?.classes
  const stage2Classes = stage2?.classes
  const matrix = stage2?.confusion_matrix as Record<string, unknown> | undefined
  const labels = matrix?.labels
  const rows = matrix?.rows
  const accuracy2 = stage2?.accuracy
  const correct = stage2?.correct
  const total = stage2?.total

  if (root.model_year !== 2025 || stage1?.threshold !== 'none' ||
    !finitePercent(stage1?.overall_test_accuracy) || !Array.isArray(stage1Classes) || !stage1Classes.every(isClassMetrics) ||
    !finitePercent(accuracy2) || typeof correct !== 'number' || !Number.isInteger(correct) ||
    typeof total !== 'number' || !Number.isInteger(total) || total <= 0 || correct < 0 || correct > total ||
    !Array.isArray(labels) || labels.length !== 2 || labels[0] !== 'Plain forest' || labels[1] !== 'Karst forest' ||
    !Array.isArray(rows) || rows.length !== 2 || !rows.every((row) => Array.isArray(row) && row.length === 2 && row.every(Number.isInteger)) ||
    !Array.isArray(stage2Classes) || !stage2Classes.every(isClassMetrics)) {
    return { metrics: null }
  }

  return { metrics: data as InternalTestMetrics }
}
