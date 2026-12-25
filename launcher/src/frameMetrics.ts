import type { FrameWindowSample, LiveTelemetry } from './types'

// The interval distribution spans the full reporting window. The FPS line
// immediately after it covers only the most recent one-second sample.
const MAX_WINDOWS = 600

export function updateFrameMetrics(stats: LiveTelemetry, text: string): boolean {
  const report = text.match(/\btimes between presents over (\d+) frames:.*\btotal interval (\d+) us\b/)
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
    stats.frameWindows = [...(stats.frameWindows ?? []), sample].slice(-MAX_WINDOWS)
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
  const hitchWindows = valid.filter(w => (w.longestMs ?? 0) > 50).length
  const longest = valid.map(w => w.longestMs).filter((v): v is number => v != null && Number.isFinite(v))
  return {
    windows: valid.length,
    frames,
    avgFps: frames * 1000 / totalMs,
    medianFrameMs: percentile(sorted, 0.5),
    p99FrameMs: p99,
    p999FrameMs: p999,
    low1FpsEstimate: 1000 / p99,
    low01FpsEstimate: 1000 / p999,
    varianceMs2: variance,
    stdDevMs: Math.sqrt(variance),
    hitchWindows,
    hitchWindowRatePercent: 100 * hitchWindows / valid.length,
    longestMs: longest.length ? Math.max(...longest) : null,
  }
}
