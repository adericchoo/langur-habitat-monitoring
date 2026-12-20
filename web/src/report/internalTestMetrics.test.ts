import { describe, expect, it } from 'vitest'
import { buildInternalTestMetricsReport } from './internalTestMetrics'

const fixture = {
  schema_version: 1,
  model_year: 2025,
  stage1: {
    threshold: 'none', overall_test_accuracy: 99.3,
    classes: [
      { id: 'forest', label: 'Forest', recall: 100, precision_test: 99.3, precision_landscape: 99.7 },
      { id: 'quarry', label: 'Quarry', recall: 100, precision_test: 100, precision_landscape: 100 },
      { id: 'agriculture', label: 'Agriculture', recall: 99.5, precision_test: 97.3, precision_landscape: 99.7 },
      { id: 'urban', label: 'Urban', recall: 99, precision_test: 100, precision_landscape: 100 },
      { id: 'other', label: 'Other', recall: 98, precision_test: 100, precision_landscape: 100 },
    ],
  },
  stage2: {
    accuracy: 80.6, correct: 133, total: 165,
    confusion_matrix: { labels: ['Plain forest', 'Karst forest'], rows: [[26, 24], [8, 107]] },
    classes: [
      { id: 'plain_forest', label: 'Plain forest', recall: 52, precision_test: 76.5 },
      { id: 'karst_forest', label: 'Karst forest', recall: 93, precision_test: 81.7 },
    ],
  },
}

describe('internal test metrics', () => {
  it('accepts the static 2025 model evaluation payload', () => {
    expect(buildInternalTestMetricsReport(fixture).metrics?.stage2.confusion_matrix.rows).toEqual([[26, 24], [8, 107]])
  })

  it('returns missing state for unavailable or invalid data', () => {
    expect(buildInternalTestMetricsReport(undefined)).toEqual({ metrics: null })
    expect(buildInternalTestMetricsReport({ ...fixture, model_year: 2024 })).toEqual({ metrics: null })
  })
})
