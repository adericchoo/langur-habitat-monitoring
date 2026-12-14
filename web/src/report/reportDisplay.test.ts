import { describe, expect, it } from 'vitest'
import {
  cleanReportText,
  formatReportValue,
  formatPolicyCondition,
  priorityBand,
  readableSourceName,
  reportDetailWithoutRepeatedScope,
  reportGlanceDescription,
  reportGlanceValue,
  reportSectionHeading,
  uniqueSectionCaveats,
} from './reportDisplay'

describe('report display formatting', () => {
  it('rounds hectare values and adds thousands separators without changing other units', () => {
    expect(formatReportValue('49439.5', 'ha')).toBe('49,440 ha')
    expect(formatReportValue('2458.3', 'ha')).toBe('2,458 ha')
    expect(formatReportValue('12.5', '%')).toBe('12.5 %')
    expect(formatReportValue('60.1', '/100')).toBe('60.1 /100')
  })

  it('pluralizes suspected patch counts and replaces internal context jargon for display', () => {
    expect(cleanReportText('1 suspected patches; 51 suspected patch; private record context')).toBe(
      '1 suspected patch; 51 suspected patches; local context',
    )
  })

  it('uses readable source names for generated data keys', () => {
    expect(readableSourceName('forest_loss_2017_2025')).toBe('Forest loss 2017 to 2025')
    expect(readableSourceName('fragmentation_metrics_2025')).toBe('Fragmentation metrics 2025')
  })

  it('formats the at-a-glance risk value and removes repeated site names', () => {
    expect(reportGlanceValue('64.3', '/100', 'habitat-risk')).toBe('64.3 /100 · P1')
    expect(reportGlanceDescription('Tam Diep · top hotspot priority · Tam Diep', 'Tam Diep', 'habitat-risk'))
      .toBe('Tam Diep · top hotspot priority')
  })

  it('removes a repeated card scope and a Pinned prefix from display headings', () => {
    expect(reportDetailWithoutRepeatedScope('Forest · All regions (overall)', 'All regions (overall)')).toBe('Forest')
    expect(reportDetailWithoutRepeatedScope('All regions (overall)', 'All regions (overall)')).toBeUndefined()
    expect(reportSectionHeading('Pinned · Habitat loss')).toBe('Habitat loss')
  })

  it('uses the requested Policy condition display wording without changing stored values', () => {
    expect(formatPolicyCondition('Assumed', 'Quarry licence status')).toBe('Assumed: quarry licence status.')
    expect(formatPolicyCondition('Unknown', 'The quarry holds a licence, so a deposit and a remediation plan exist.'))
      .toBe('Unknown: whether the quarry holds a licence, a deposit and a remediation plan.')
    expect(formatPolicyCondition('Unknown', 'The deposit is large enough to pay for restoring karst forest.'))
      .toBe('Unknown: whether the deposit is large enough to pay for restoring karst forest.')
  })

  it('uses readable public labels instead of internal filenames and field names', () => {
    const internalNames = ['build_hotspots.py', 'priority_config.yaml', 'habitat_lost', 'loss_rate', 'forest_gain', 'num_patches']
    const publicLabels = internalNames.map(readableSourceName).join(' ')
    expect(publicLabels).not.toMatch(/\.py|\.yaml|habitat_lost|loss_rate|forest_gain|num_patches/)
    expect(publicLabels).toContain('Habitat risk priority summary')
    expect(publicLabels.match(/Screening data and calculation source/g)).toHaveLength(internalNames.length - 1)
  })

  it('deduplicates section caveats', () => {
    expect(uniqueSectionCaveats(['habitat-loss', 'habitat-loss', 'fragmentation'])).toHaveLength(2)
  })

  it('assigns priority bands at cutoffs and for representative scores', () => {
    expect(priorityBand(59.9)).toBe('P2')
    expect(priorityBand(60)).toBe('P1')
    expect(priorityBand(39.9)).toBe('P3')
    expect(priorityBand(40)).toBe('P2')
    expect(priorityBand(64.3)).toBe('P1')
    expect(priorityBand(47.8)).toBe('P2')
    expect(priorityBand(26.8)).toBe('P3')
  })
})
