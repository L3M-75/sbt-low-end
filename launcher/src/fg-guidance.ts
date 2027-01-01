// Suspect v3.3.0-inspired guidance (GPL-3.0, DKSus17/Suspect; idea only,
// no code copied): tell the player how many *real* frames frame generation
// is built from, warn when that base is too low for clean generated frames,
// and suggest the lighter DLSS model K as an A/B where model M/L is heavy.
// Guidance only: nothing here changes a setting, preset, or default.

export function fgMultiplier(frameGeneration: string | undefined): number {
  return frameGeneration === '2x' ? 2 : frameGeneration === '3x' ? 3 : frameGeneration === '4x' ? 4 : 1
}

export interface VsyncFgGuidance {
  multiplier: number
  /** Displayed-frame ceiling the cap/VSync divider leaves, if known. */
  displayedCeiling: number | null
  /** Real (rendered) frames per second under that ceiling. */
  realFrames: number | null
  /** True when the real base is under the clean-generation floor. */
  lowBase: boolean
}

/** Generated frames come out broken when built from fewer than ~20 real
 * frames per second (Suspect Native's F1 warning uses the same floor). */
export const FG_CLEAN_BASE_FLOOR = 20

export function vsyncFgGuidance(input: {
  frameGeneration?: string
  frameRate?: string
  vsync: boolean
  syncInterval?: string
}): VsyncFgGuidance | null {
  const multiplier = fgMultiplier(input.frameGeneration)
  if (multiplier <= 1) return null
  const cap = Number(input.frameRate)
  // A numeric frame cap is the only displayed ceiling the launcher knows
  // exactly; VSync without a cap depends on the display refresh rate,
  // which the launcher does not read, so it stays unknown rather than guessed.
  const displayedCeiling = Number.isFinite(cap) && cap > 0 ? cap : null
  const realFrames = displayedCeiling == null ? null : displayedCeiling / multiplier
  return {
    multiplier,
    displayedCeiling,
    realFrames,
    lowBase: realFrames != null && realFrames < FG_CLEAN_BASE_FLOOR,
  }
}

/** DLSS model K is lighter than M/L; on RTX 40 (Ada) Quality/Balanced,
 * Suspect defaults to K. S.B.T changes no default without on-device
 * measurement, so this only earns an A/B suggestion. */
export function dlssModelKAdvice(input: {
  arch?: string
  dlssPreset?: string
  upscalerMode?: string
}): boolean {
  if (input.arch !== 'ada') return false
  if (!['M', 'L'].includes(input.dlssPreset ?? '')) return false
  return ['quality', 'balanced', 'default'].includes((input.upscalerMode ?? 'default').toLowerCase())
}
