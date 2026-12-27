import type { FrameWindowSample, LiveTelemetry } from './types'

// The interval distribution spans the full reporting window. The FPS line
// immediately after it covers only the most recent one-second sample.
const MAX_WINDOWS = 600

export function updateFrameMetrics(stats: LiveTelemetry, text: string): boolean {
  // Fast gate (spec §3): most play log lines are not present reports, so
  // skip the regex unless the literal marker is present. Same semantics:
  // the pattern cannot match without that literal text.
  const report = text.includes('times between presents')
    ? text.match(/\btimes between presents over (\d+) frames:.*\btotal interval (\d+) us\b/)
    : null
  if (report) {
    const frames = Number(report[1])
    const us = Number(report[2])
    if (!Number.isSafeInteger(frames) || !Number.isSafeInteger(us) || frames <= 0 || us <= 0) return false
    stats.fps = frames * 1e6 / us
    stats.frameMs = us / (frames * 1000)
    stats.hasIntervalTotal = true
    const median = text.match(/\bmedian\s+(\d+(?:\.\d+)?)/)
    const longest = text.match(/\blongest\s+(\d+(?:\.\d+)?)/)
    const sample: FrameWindowSample = {
      frames,
      frameMs: stats.frameMs,
      medianMs: median ? Number(median[1]) : null,
      longestMs: longest ? Number(longest[1]) : null,
    }
    // In-place ring: no fresh 600-entry array copy per sample (spec §3).
    const windows = stats.frameWindows ?? (stats.frameWindows = [])
    windows.push(sample)
    if (windows.length > MAX_WINDOWS) windows.splice(0, windows.length - MAX_WINDOWS)
    return true
  }

  // Older runtimes only have the paired FPS and frame-time line. Avoid
  // mixing that sample with a full window or with unrelated FPS mentions.
  if (stats.hasIntervalTotal) return false
  const sample = text.match(/\b(\d+(?:\.\d+)?)\s*fps,?\s+(\d+(?:\.\d+)?)\s*ms\/frame\b/i)
  if (!sample) return false
  const fps = Number(sample[1])
  const ms = Number(sample[2])
  if (!Number.isFinite(fps) || !Number.isFinite(ms)) return false
  stats.fps = fps
  stats.frameMs = ms
  return true
}

export interface FramePacingSummary {
  windows: number
  frames: number
  avgFps: number
  medianFrameMs: number
  p99FrameMs: number
  p999FrameMs: number
  /** Window-based estimate: 1000 / p99 window frame time. Not per-frame. */
  low1FpsEstimate: number
  /** Window-based estimate: 1000 / p99.9 window frame time. Not per-frame. */
  low01FpsEstimate: number
  varianceMs2: number
  stdDevMs: number
  hitchWindows: number
  hitchWindowRatePercent: number
  longestMs: number | null
  p90FrameMs: number
  p95FrameMs: number
  minWindowFrameMs: number
  maxWindowFrameMs: number
  /** stdDev / mean frame time; lower is steadier (spec §7). */
  coefficientOfVariation: number
  /** % of windows whose frame time is within 1.5x the median. */
  consistentWindowRatePercent: number
  /** Total measured present time across windows, seconds. */
  measuredSeconds: number
  severeHitchWindows: number
  severeHitchRatePercent: number
  fpsRangeEstimate: [number, number]
  /** 1000 / median window frame time. */
  medianFps: number
  /** % of windows averaging below 30 / 60 FPS (spec §7 targets). */
  below30FpsWindowRatePercent: number
  below60FpsWindowRatePercent: number
  /** Hitch windows per measured minute; 0 when nothing measured. */
  hitchWindowsPerMinute: number
  /** Severe hitch windows (>100 ms) per measured minute. */
  severeHitchWindowsPerMinute: number
  /**
   * Whether the sample is long enough to judge a preset (spec §12):
   * too-short under 60 s measured or 30 windows, good at 300 s+ and
   * 100+ windows, usable in between.
   */
  measurementQuality: 'too-short' | 'usable' | 'good'
}

function percentile(sorted: number[], q: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
  return sorted[index]
}

/** Frame-pacing measurement from present-interval windows (spec §7/§12). */
export function summarizeFramePacing(windows: FrameWindowSample[] | undefined): FramePacingSummary | null {
  const valid = (windows ?? []).filter(w => w.frames > 0 && Number.isFinite(w.frameMs) && w.frameMs > 0)
  if (!valid.length) return null
  const frames = valid.reduce((sum, w) => sum + w.frames, 0)
  const totalMs = valid.reduce((sum, w) => sum + w.frameMs * w.frames, 0)
  const sorted = valid.map(w => w.frameMs).sort((a, b) => a - b)
  const mean = totalMs / frames
  const variance = valid.reduce((sum, w) => sum + w.frames * (w.frameMs - mean) ** 2, 0) / frames
  const p99 = percentile(sorted, 0.99)
  const p999 = percentile(sorted, 0.999)
  const median = percentile(sorted, 0.5)
  const hitchWindows = valid.filter(w => (w.longestMs ?? 0) > 50).length
  const severeHitchWindows = valid.filter(w => (w.longestMs ?? 0) > 100).length
  const longest = valid.map(w => w.longestMs).filter((v): v is number => v != null && Number.isFinite(v))
  return {
    windows: valid.length,
    frames,
    avgFps: frames * 1000 / totalMs,
    medianFrameMs: median,
    p99FrameMs: p99,
    p999FrameMs: p999,
    low1FpsEstimate: 1000 / p99,
    low01FpsEstimate: 1000 / p999,
    varianceMs2: variance,
    stdDevMs: Math.sqrt(variance),
    hitchWindows,
    hitchWindowRatePercent: 100 * hitchWindows / valid.length,
    longestMs: longest.length ? Math.max(...longest) : null,
    p90FrameMs: percentile(sorted, 0.9),
    p95FrameMs: percentile(sorted, 0.95),
    minWindowFrameMs: sorted[0],
    maxWindowFrameMs: sorted[sorted.length - 1],
    coefficientOfVariation: mean > 0 ? Math.sqrt(variance) / mean : 0,
    consistentWindowRatePercent: 100 * valid.filter(w => w.frameMs <= median * 1.5).length / valid.length,
    measuredSeconds: totalMs / 1000,
    severeHitchWindows,
    severeHitchRatePercent: 100 * severeHitchWindows / valid.length,
    fpsRangeEstimate: [1000 / sorted[sorted.length - 1], 1000 / sorted[0]],
    medianFps: 1000 / median,
    below30FpsWindowRatePercent: 100 * valid.filter(w => w.frameMs > 1000 / 30).length / valid.length,
    below60FpsWindowRatePercent: 100 * valid.filter(w => w.frameMs > 1000 / 60).length / valid.length,
    hitchWindowsPerMinute: totalMs > 0 ? hitchWindows * 60000 / totalMs : 0,
    severeHitchWindowsPerMinute: totalMs > 0 ? severeHitchWindows * 60000 / totalMs : 0,
    measurementQuality: totalMs < 60000 || valid.length < 30
      ? 'too-short'
      : totalMs >= 300000 && valid.length >= 100 ? 'good' : 'usable',
  }
}
