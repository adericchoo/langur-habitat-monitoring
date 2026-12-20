export const CROSS_SOURCE_COMPARE_NOTICE = '2000–2016 maps use 30 m Landsat-derived land cover, resampled to the app grid. 2017–2025 maps use a different 10 m source. Differences between the two may reflect the change of source and classification, not only real change on the ground. Treat these figures as indicative, not as validated change estimates.'

export function isCrossSourceComparePeriod(start: number, end: number): boolean {
  return start <= 2016 && end >= 2017
}
