import type { FrameSplitSample, FrameWindowSample, LiveTelemetry } from './types'

// The interval distribution spans the full reporting window. The FPS line
// immediately after it covers only the most recent one-second sample.
const MAX_WINDOWS = 600

const SPLIT_MARKER = '(LARP_CARD_TIMES)'

function splitSample(stats: LiveTelemetry): FrameSplitSample {
  return stats.frameSplit ?? (stats.frameSplit = {
    graphicsQueueMs: null, computeQueueMs: null, layerCallsMs: null,
    eventWaitMs: null, sleepMs: null, frames: null,
  })
}

/**
 * CPU/GPU/wait split from the engine's diagnostic capture lines (spec §7).
 * Only lines the capture actually emitted are parsed; absent lines leave
 * nulls so the report can say "not collected" instead of inventing a split.
 * Literal-marker gated like the present parser: normal play lines skip it.
 */
export function updateFrameSplit(stats: LiveTelemetry, text: string): boolean {
  if (!text.includes(SPLIT_MARKER)) return false
  const num = (re: RegExp) => {
    const m = text.match(re)
    const v = m ? Number(m[1]) : NaN
    return Number.isFinite(v) && v >= 0 ? v : null
  }
  let changed = false
  if (text.includes("the card's time by what ran")) {
    const s = splitSample(stats)
    s.graphicsQueueMs = num(/graphics queue ([\d.]+) ms/)
    s.computeQueueMs = num(/compute queue ([\d.]+) ms/)
    s.frames = num(/per frame over ([\d.]+) frames/)
    changed = s.graphicsQueueMs != null || s.computeQueueMs != null
  } else if (text.includes("the title's frame in the layer")) {
    const s = splitSample(stats)
    // Calls are "name ms (calls a frame, longest ms)" joined by "; ".
    const calls = text.split('its calls as ms inside (calls a frame, the longest in ms): ')[1]
    if (calls) {
      let total = 0
      let seen = 0
      for (const part of calls.split('; of the waits')[0].split('; ')) {
        const m = part.match(/ ([\d.]+) \([\d.]+, [\d.]+\)$/)
        if (m) { total += Number(m[1]); seen++ }
      }
      if (seen) { s.layerCallsMs = Math.round(total * 1000) / 1000; changed = true }
    }
    const wait = num(/of the waits for a frame event [\d.]+ a frame slept, ([\d.]+) ms/)
    if (wait != null) { s.eventWaitMs = wait; changed = true }
  } else if (text.includes("the title's own Sleep calls")) {
    const s = splitSample(stats)
    const sleep = num(/the heaviest of \d+ places, ([\d.]+) ms in all of them/)
    if (sleep != null) { s.sleepMs = sleep; changed = true }
  }
  return changed
}

export function updateFrameMetrics(stats: LiveTelemetry, text: string): boolean {
  updateFrameSplit(stats, text)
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
    // Same fast gate as above (spec §3): each pattern needs its literal
    // marker, so skip the regex when the marker is absent.
    const median = text.includes('median') ? text.match(/\bmedian\s+(\d+(?:\.\d+)?)/) : null
    const longest = text.includes('longest') ? text.match(/\blongest\s+(\d+(?:\.\d+)?)/) : null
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
  /** Longest run of consecutive hitch windows (>50 ms longest frame). */
  longestHitchRun: number
  /**
   * Second-half vs first-half median window frame time, % (spec §12
   * repeatability/drift). Null under 20 windows: too few to split.
   */
  medianDriftPercent: number | null
  /**
   * % of measured present time spent inside hitch windows (>50 ms longest
   * frame). A few long hitch windows can eat more play time than their
   * window count suggests (spec §7).
   */
  hitchTimeSharePercent: number
  /** Mean window frame time (total present time / frames), ms (spec §7). */
  meanFrameMs: number
  /** p25/p75 window frame time and their spread (IQR), ms (spec §7/§12). */
  p25FrameMs: number
  p75FrameMs: number
  iqrMs: number
  /** % of measured time inside severe hitch windows (>100 ms) (spec §7). */
  severeHitchTimeSharePercent: number
  /** Longest run of consecutive severe hitch windows (spec §7). */
  longestSevereHitchRun: number
  /** Longest run of consecutive windows with no hitch (spec §7/§13). */
  longestCalmRun: number
  /**
   * % of windows that carried a longest-frame value. Hitch statistics can
   * only see those windows, so low coverage means hitches are undercounted
   * (spec §12 measurement completeness).
   */
  longestCoveragePercent: number
  /**
   * Second-half vs first-half p99 window frame time, % (spec §12 tail
   * drift). Null under 20 windows, like median drift.
   */
  tailDriftPercent: number | null
  /** p10 window frame time, ms: the fast end of the spread (spec §7). */
  p10FrameMs: number
  /** % of windows within 1.25x the median: tight consistency (spec §7). */
  tightConsistentWindowRatePercent: number
  /** Median / p90 of per-window longest frame, ms; null without data. */
  medianLongestMs: number | null
  p90LongestMs: number | null
  /** Longest hitch-free stretch in measured seconds, not just windows. */
  longestCalmSeconds: number
  /** Mean measured seconds per window: measurement granularity (spec §12). */
  avgWindowSeconds: number
  /** (mean - median) / std dev; positive means a heavy slow tail. */
  frameTimeSkewness: number
  /** % of windows averaging below 45 FPS (spec §7 target between 30/60). */
  below45FpsWindowRatePercent: number
  /** p5 window frame time, ms: the fastest windows (spec §7). */
  p5FrameMs: number
  /** Frames per window: mean/min/max (spec §12 granularity). */
  avgFramesPerWindow: number
  minFramesPerWindow: number
  maxFramesPerWindow: number
  /** % of windows carrying a per-window median value (spec §12). */
  medianCoveragePercent: number
  /** Median / p90 of per-window median frame time, ms; null without data. */
  medianOfMediansMs: number | null
  p90MedianMs: number | null
  /**
   * Frame-weighted mean of (window mean - window median) / window median, %:
   * how far each window's average sits above its own typical frame, i.e.
   * the slow tail inside windows (spec §7). Null without median data.
   */
  meanMedianGapPercent: number | null
  /** % of measured time in windows with no hitch (spec §7). */
  calmTimeSharePercent: number
  /** % of windows with no hitch among windows with longest data. */
  hitchFreeWindowRatePercent: number
  /** p99 of per-window longest frame, ms; null without data. */
  p99LongestMs: number | null
  /** % of windows averaging below 90 FPS (spec §7 high-refresh target). */
  below90FpsWindowRatePercent: number
  /** p95 / median and p99 / median window frame time (spec §7 tail ratios). */
  p95MedianRatio: number
  p99MedianRatio: number
  /** IQR as % of the median: robust spread relative to the typical frame. */
  iqrMedianPercent: number
  /** % of windows within 1.1x the median: very tight consistency (spec §7). */
  veryTightConsistentWindowRatePercent: number
  /** % of windows slower than 2x the median: outlier windows (spec §7). */
  outlierWindowRatePercent: number
  /** % of windows averaging below 120 FPS (spec §7 high-refresh target). */
  below120FpsWindowRatePercent: number
  /** p75 / p95 of per-window longest frame, ms; null without data. */
  p75LongestMs: number | null
  p95LongestMs: number | null
  /** p99 of per-window median frame time, ms; null without data. */
  p99MedianMs: number | null
  /**
   * Median longest frame / median window frame time: the typical worst
   * frame relative to the typical window (spec §7). Null without data.
   */
  medianLongestRatio: number | null
  /** % of measured frames inside hitch / severe hitch windows (spec §7). */
  hitchFrameSharePercent: number
  severeHitchFrameSharePercent: number
  /**
   * Second-half vs first-half p90 window frame time, % (spec §12 drift
   * between the median and the p99 tail). Null under 20 windows.
   */
  p90DriftPercent: number | null
  /** Slowest / fastest window frame time ratio (spec §7 range ratio). */
  maxMinFrameRatio: number
  /** Median absolute deviation of window frame time, ms (spec §7 robust spread). */
  medianAbsoluteDeviationMs: number
  /** MAD as % of the median window frame time. */
  madMedianPercent: number
  /** Frame-weighted mean after dropping the fastest/slowest 5% of windows. */
  trimmedMeanFrameMs: number
  /** (mean - trimmed mean) / trimmed mean, %: how much extremes lift the mean. */
  trimmedMeanGapPercent: number
  /** p90/p10 and p75/p25 window frame-time ratios (spec §7 spread ratios). */
  p90p10Ratio: number
  p75p25Ratio: number
  /** % of windows within +/-10% of the median (two-sided tight pacing). */
  withinTenPercentMedianRatePercent: number
  /** % of windows faster than half the median: fast outliers (spec §7). */
  fastOutlierWindowRatePercent: number
  /** % of measured time in windows averaging below 30 / 60 FPS (spec §7). */
  below30TimeSharePercent: number
  below60TimeSharePercent: number
  /** Hitch windows per 1000 measured frames (spec §7 density). */
  hitchWindowsPer1000Frames: number
  /** Mean per-window longest / median frame time, ms; null without data. */
  meanLongestMs: number | null
  meanMedianMs: number | null
  /** p99 longest frame / median window frame time; null without data. */
  p99LongestRatio: number | null
  /**
   * Second-half vs first-half frame-weighted mean and p95 window frame
   * time, % (spec §12 drift). Null under 20 windows.
   */
  meanDriftPercent: number | null
  p95DriftPercent: number | null
}

function percentile(sorted: number[], q: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
  return sorted[index]
}

/** Frame-pacing measurement from present-interval windows (spec §7/§12). */
export function summarizeFramePacing(windows: FrameWindowSample[] | undefined): FramePacingSummary | null {
  // Single aggregation pass (spec §3): the report copy path and the live
  // summary must not walk the 600-window ring once per statistic.
  const valid: FrameWindowSample[] = []
  const sorted: number[] = []
  let frames = 0
  let totalMs = 0
  let hitchWindows = 0
  let severeHitchWindows = 0
  let longestMs: number | null = null
  let hitchRun = 0
  let longestHitchRun = 0
  let hitchMs = 0
  let severeHitchMs = 0
  let severeRun = 0
  let longestSevereHitchRun = 0
  let calmRun = 0
  let longestCalmRun = 0
  let calmMs = 0
  let longestCalmMs = 0
  let longestKnown = 0
  let calmTotalMs = 0
  let minFrames = Infinity
  let maxFrames = 0
  let medianKnown = 0
  let gapWeighted = 0
  let gapFrames = 0
  let hitchFrames = 0
  let severeHitchFrames = 0
  let longestSum = 0
  let medianSum = 0
  const medianValues: number[] = []
  const longestValues: number[] = []
  for (const w of windows ?? []) {
    if (!(w.frames > 0 && Number.isFinite(w.frameMs) && w.frameMs > 0)) continue
    valid.push(w)
    sorted.push(w.frameMs)
    frames += w.frames
    if (w.frames < minFrames) minFrames = w.frames
    if (w.frames > maxFrames) maxFrames = w.frames
    totalMs += w.frameMs * w.frames
    if (w.medianMs != null && Number.isFinite(w.medianMs) && w.medianMs > 0) {
      medianKnown++
      medianSum += w.medianMs
      medianValues.push(w.medianMs)
      gapWeighted += w.frames * (w.frameMs - w.medianMs) / w.medianMs
      gapFrames += w.frames
    }
    const longest = w.longestMs
    if (longest != null && Number.isFinite(longest)) {
      longestKnown++
      longestSum += longest
      longestValues.push(longest)
      if (longestMs == null || longest > longestMs) longestMs = longest
      if (longest > 100) {
        severeHitchWindows++
        severeHitchFrames += w.frames
        severeHitchMs += w.frameMs * w.frames
        severeRun++
        if (severeRun > longestSevereHitchRun) longestSevereHitchRun = severeRun
      } else severeRun = 0
      if (longest > 50) {
        hitchWindows++
        hitchFrames += w.frames
        hitchMs += w.frameMs * w.frames
        hitchRun++
        if (hitchRun > longestHitchRun) longestHitchRun = hitchRun
        calmRun = 0
      } else {
        hitchRun = 0
        calmRun++
        calmTotalMs += w.frameMs * w.frames
        calmMs += w.frameMs * w.frames
        if (calmRun > longestCalmRun) longestCalmRun = calmRun
        if (calmMs > longestCalmMs) longestCalmMs = calmMs
      }
    } else {
      hitchRun = 0
      severeRun = 0
      calmRun = 0
    }
    if (!(longest != null && Number.isFinite(longest) && longest <= 50)) calmMs = 0
  }
  if (!valid.length) return null
  sorted.sort((a, b) => a - b)
  const mean = totalMs / frames
  let varianceSum = 0
  let consistent = 0
  let tightConsistent = 0
  let below30 = 0
  let below45 = 0
  let below60 = 0
  let below90 = 0
  let below120 = 0
  let veryTightConsistent = 0
  let outlierWindows = 0
  let withinTenPercent = 0
  let fastOutliers = 0
  let below30Ms = 0
  let below60Ms = 0
  const median = percentile(sorted, 0.5)
  for (const w of valid) {
    varianceSum += w.frames * (w.frameMs - mean) ** 2
    if (w.frameMs <= median * 1.5) consistent++
    if (w.frameMs <= median * 1.25) tightConsistent++
    if (w.frameMs <= median * 1.1) veryTightConsistent++
    if (w.frameMs > median * 2) outlierWindows++
    if (w.frameMs >= median * 0.9 && w.frameMs <= median * 1.1) withinTenPercent++
    if (w.frameMs < median * 0.5) fastOutliers++
    if (w.frameMs > 1000 / 30) below30Ms += w.frameMs * w.frames
    if (w.frameMs > 1000 / 60) below60Ms += w.frameMs * w.frames
    if (w.frameMs > 1000 / 30) below30++
    if (w.frameMs > 1000 / 45) below45++
    if (w.frameMs > 1000 / 60) below60++
    if (w.frameMs > 1000 / 90) below90++
    if (w.frameMs > 1000 / 120) below120++
  }
  const variance = varianceSum / frames
  const p99 = percentile(sorted, 0.99)
  const p999 = percentile(sorted, 0.999)
  // Drift: median of each half in arrival order, so a session that slows
  // down (heat, cache, heavier scene) is visible instead of averaged away.
  let medianDriftPercent: number | null = null
  let tailDriftPercent: number | null = null
  let p90DriftPercent: number | null = null
  let meanDriftPercent: number | null = null
  let p95DriftPercent: number | null = null
  if (valid.length >= 20) {
    const half = Math.floor(valid.length / 2)
    const firstHalf = valid.slice(0, half).map(w => w.frameMs).sort((a, b) => a - b)
    const secondHalf = valid.slice(half).map(w => w.frameMs).sort((a, b) => a - b)
    const firstMedian = percentile(firstHalf, 0.5)
    const secondMedian = percentile(secondHalf, 0.5)
    if (firstMedian > 0) medianDriftPercent = 100 * (secondMedian - firstMedian) / firstMedian
    const firstTail = percentile(firstHalf, 0.99)
    const secondTail = percentile(secondHalf, 0.99)
    if (firstTail > 0) tailDriftPercent = 100 * (secondTail - firstTail) / firstTail
    const firstP90 = percentile(firstHalf, 0.9)
    const secondP90 = percentile(secondHalf, 0.9)
    if (firstP90 > 0) p90DriftPercent = 100 * (secondP90 - firstP90) / firstP90
    const halfMean = (part: FrameWindowSample[]) => {
      let partFrames = 0
      let partMs = 0
      for (const w of part) { partFrames += w.frames; partMs += w.frameMs * w.frames }
      return partFrames > 0 ? partMs / partFrames : 0
    }
    const firstMean = halfMean(valid.slice(0, half))
    const secondMean = halfMean(valid.slice(half))
    if (firstMean > 0) meanDriftPercent = 100 * (secondMean - firstMean) / firstMean
    const firstP95 = percentile(firstHalf, 0.95)
    const secondP95 = percentile(secondHalf, 0.95)
    if (firstP95 > 0) p95DriftPercent = 100 * (secondP95 - firstP95) / firstP95
  }
  // Robust spread and trimmed mean (spec §7/§12): MAD ignores the tail the
  // std dev chases; the trimmed mean shows what the extremes do to the mean.
  const deviations = sorted.map(v => Math.abs(v - median)).sort((a, b) => a - b)
  const mad = percentile(deviations, 0.5)
  const trim = Math.floor(valid.length * 0.05)
  const trimmedPart = [...valid].sort((a, b) => a.frameMs - b.frameMs)
    .slice(trim, valid.length - trim || undefined)
  let trimmedFrames = 0
  let trimmedMs = 0
  for (const w of trimmedPart) { trimmedFrames += w.frames; trimmedMs += w.frameMs * w.frames }
  const trimmedMean = trimmedFrames > 0 ? trimmedMs / trimmedFrames : mean
  const p25 = percentile(sorted, 0.25)
  const p75 = percentile(sorted, 0.75)
  longestValues.sort((a, b) => a - b)
  medianValues.sort((a, b) => a - b)
  const stdDev = Math.sqrt(variance)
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
    longestMs,
    p90FrameMs: percentile(sorted, 0.9),
    p95FrameMs: percentile(sorted, 0.95),
    minWindowFrameMs: sorted[0],
    maxWindowFrameMs: sorted[sorted.length - 1],
    coefficientOfVariation: mean > 0 ? Math.sqrt(variance) / mean : 0,
    consistentWindowRatePercent: 100 * consistent / valid.length,
    measuredSeconds: totalMs / 1000,
    severeHitchWindows,
    severeHitchRatePercent: 100 * severeHitchWindows / valid.length,
    fpsRangeEstimate: [1000 / sorted[sorted.length - 1], 1000 / sorted[0]],
    medianFps: 1000 / median,
    below30FpsWindowRatePercent: 100 * below30 / valid.length,
    below60FpsWindowRatePercent: 100 * below60 / valid.length,
    hitchWindowsPerMinute: totalMs > 0 ? hitchWindows * 60000 / totalMs : 0,
    severeHitchWindowsPerMinute: totalMs > 0 ? severeHitchWindows * 60000 / totalMs : 0,
    measurementQuality: totalMs < 60000 || valid.length < 30
      ? 'too-short'
      : totalMs >= 300000 && valid.length >= 100 ? 'good' : 'usable',
    longestHitchRun,
    medianDriftPercent,
    hitchTimeSharePercent: totalMs > 0 ? 100 * hitchMs / totalMs : 0,
    meanFrameMs: mean,
    p25FrameMs: p25,
    p75FrameMs: p75,
    iqrMs: p75 - p25,
    severeHitchTimeSharePercent: totalMs > 0 ? 100 * severeHitchMs / totalMs : 0,
    longestSevereHitchRun,
    longestCalmRun,
    longestCoveragePercent: 100 * longestKnown / valid.length,
    tailDriftPercent,
    p10FrameMs: percentile(sorted, 0.1),
    tightConsistentWindowRatePercent: 100 * tightConsistent / valid.length,
    medianLongestMs: longestValues.length ? percentile(longestValues, 0.5) : null,
    p90LongestMs: longestValues.length ? percentile(longestValues, 0.9) : null,
    longestCalmSeconds: longestCalmMs / 1000,
    avgWindowSeconds: totalMs / 1000 / valid.length,
    frameTimeSkewness: stdDev > 0 ? (mean - median) / stdDev : 0,
    below45FpsWindowRatePercent: 100 * below45 / valid.length,
    p5FrameMs: percentile(sorted, 0.05),
    avgFramesPerWindow: frames / valid.length,
    minFramesPerWindow: minFrames,
    maxFramesPerWindow: maxFrames,
    medianCoveragePercent: 100 * medianKnown / valid.length,
    medianOfMediansMs: medianValues.length ? percentile(medianValues, 0.5) : null,
    p90MedianMs: medianValues.length ? percentile(medianValues, 0.9) : null,
    meanMedianGapPercent: gapFrames > 0 ? 100 * gapWeighted / gapFrames : null,
    calmTimeSharePercent: totalMs > 0 ? 100 * calmTotalMs / totalMs : 0,
    hitchFreeWindowRatePercent: longestKnown > 0
      ? 100 * (longestKnown - hitchWindows) / longestKnown : 0,
    p99LongestMs: longestValues.length ? percentile(longestValues, 0.99) : null,
    below90FpsWindowRatePercent: 100 * below90 / valid.length,
    p95MedianRatio: median > 0 ? percentile(sorted, 0.95) / median : 0,
    p99MedianRatio: median > 0 ? p99 / median : 0,
    iqrMedianPercent: median > 0 ? 100 * (p75 - p25) / median : 0,
    veryTightConsistentWindowRatePercent: 100 * veryTightConsistent / valid.length,
    outlierWindowRatePercent: 100 * outlierWindows / valid.length,
    below120FpsWindowRatePercent: 100 * below120 / valid.length,
    p75LongestMs: longestValues.length ? percentile(longestValues, 0.75) : null,
    p95LongestMs: longestValues.length ? percentile(longestValues, 0.95) : null,
    p99MedianMs: medianValues.length ? percentile(medianValues, 0.99) : null,
    medianLongestRatio: longestValues.length && median > 0
      ? percentile(longestValues, 0.5) / median : null,
    hitchFrameSharePercent: frames > 0 ? 100 * hitchFrames / frames : 0,
    severeHitchFrameSharePercent: frames > 0 ? 100 * severeHitchFrames / frames : 0,
    p90DriftPercent,
    maxMinFrameRatio: sorted[0] > 0 ? sorted[sorted.length - 1] / sorted[0] : 0,
    medianAbsoluteDeviationMs: mad,
    madMedianPercent: median > 0 ? 100 * mad / median : 0,
    trimmedMeanFrameMs: trimmedMean,
    trimmedMeanGapPercent: trimmedMean > 0 ? 100 * (mean - trimmedMean) / trimmedMean : 0,
    p90p10Ratio: percentile(sorted, 0.1) > 0
      ? percentile(sorted, 0.9) / percentile(sorted, 0.1) : 0,
    p75p25Ratio: p25 > 0 ? p75 / p25 : 0,
    withinTenPercentMedianRatePercent: 100 * withinTenPercent / valid.length,
    fastOutlierWindowRatePercent: 100 * fastOutliers / valid.length,
    below30TimeSharePercent: totalMs > 0 ? 100 * below30Ms / totalMs : 0,
    below60TimeSharePercent: totalMs > 0 ? 100 * below60Ms / totalMs : 0,
    hitchWindowsPer1000Frames: frames > 0 ? hitchWindows * 1000 / frames : 0,
    meanLongestMs: longestKnown > 0 ? longestSum / longestKnown : null,
    meanMedianMs: medianKnown > 0 ? medianSum / medianKnown : null,
    p99LongestRatio: longestValues.length && median > 0
      ? percentile(longestValues, 0.99) / median : null,
    meanDriftPercent,
    p95DriftPercent,
  }
}
