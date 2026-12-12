// Step 03 — Habitat risk VIEW types.
//
// The panel now receives calculated hotspot priority by site and year pair.
// This is a triage proxy, not a site-wide risk probability.

import type { RiskLevel } from './contract'

/** Risk class. Same three values the map paint + RiskBadge key on. */
export type RiskBand = RiskLevel

/** One of the four TVEG risk dimensions the composite is built from. */
export interface RiskDimension {
  key: 'threat' | 'value' | 'exposure' | 'governance'
  /** Uppercase display label, e.g. "THREAT ACTIVITY". */
  label: string
  /** Provisional weight (0–1); the four sum to 1. Shown as a "w 0.30" tag. */
  weight: number
  /** 0–1 screening read for THIS dimension on this site — the per-dimension
   *  signal the composite is built from, and what the panel's sort ranks on. */
  score: number
  /** One screening-grade sentence for this dimension. */
  sentence: string
}

/** Confidence in the screening read — kept SEPARATE from the risk score. A
 *  high-score / low-confidence site is flagged "verify first", never demoted. */
export interface ConfidenceInfo {
  /** 0–1 confidence score. */
  score: number
  label?: 'High' | 'Moderate' | 'Low'
  /** When true, show a "verify first" tag; does NOT lower the risk score. */
  verifyFirst: boolean
  /** Real-run extras: how many of the scorer's indicators had data, and
   *  which ones did not (plain labels). */
  present?: number
  total?: number
  missing?: string[]
}

/** A site with its composite risk + the four dimensions that compose it. */
export interface RiskSite {
  id: string
  name: string
  /** True only for legacy sample cards; calculated site summaries set false. */
  sample: boolean
  /** 0–1 display scale; calculated priority is divided by 100. */
  score: number
  band: RiskBand
  confidence?: ConfidenceInfo
  period?: { start: number; end: number }
  patchCount?: number
  source?: string
  limitations?: string
  /** Initial pinned flag; the live pinned state comes from the shared pin store. */
  pinned: boolean
  /** The four TVEG dimensions, in display order (threat → value → exposure → governance). */
  dimensions: RiskDimension[]
  /** Real-run extras (absent on sample data): the scorer's 0–100 priority of the
   *  site's most urgent area, its triage action, the scorer's top contributors,
   *  and the site's area count. */
  priority?: number
  action?: 'act' | 'survey_gap' | 'watch' | 'log'
  why?: string
  patches?: number
}

/** Load states the panel can render. Real async states arrive with the B4
 *  loader; until then the hook returns `ready` with sample data (and `empty`
 *  when a region filter matches nothing). */
export type RiskLoadState = 'loading' | 'empty' | 'stale' | 'error' | 'ready'
