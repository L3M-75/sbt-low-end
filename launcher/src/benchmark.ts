import { graphicsPresets, matchesPreset, recommendedPreset } from './graphics-presets'
import { state } from './state'
import type { FrameSplitSample, Hardware, LaunchOptions, Values } from './types'
import type { VramObserved } from './budget'
import { FG_CLEAN_BASE_FLOOR } from './fg-guidance'
import { summarizeFramePacing, type FramePacingSummary } from './frameMetrics'
import type { ShaderStats } from './shaderStats'

export interface BenchmarkSnapshot {
  version: string
  hardware?: Hardware
  launch: LaunchOptions
  values: Values
  preset?: string
  recommendedPreset?: string
  fps?: number | null
  frameMs?: number | null
  vramObserved?: VramObserved
  generatedAt?: string
  framePacing?: FramePacingSummary | null
  shaderStats?: ShaderStats
  sessionSeconds?: number | null
  frameSplit?: FrameSplitSample
  /** Game-folder proxy mod names only (e.g. gta6-arabic.dll, Arabic/helper.dll). */
  proxyMods?: string[]
}

const SETTING_KEYS = [
  'frame_rate', 'upscaler', 'upscaler_mode', 'texture_detail', 'draw_scale',
  'crowd_density', 'traffic_density', 'frame_generation', 'frame_generator',
  'reflex', 'ray_reconstruction', 'neural_rendering', 'frame_warp',
  'motion_blur', 'depth_of_field', 'vignette', 'aim_vignette', 'dark_edges', 'heat_haze',
] as const

function clean(value: unknown): string {
  return String(value ?? 'unknown').replace(/[\r\n]+/g, ' ').trim() || 'unknown'
}

function gib(bytes?: number | null): string {
  return bytes && bytes > 0 ? `${(bytes / 2 ** 30).toFixed(2)} GiB` : 'unknown'
}

function numberOrUnknown(value?: number | null, digits = 1): string {
  return value == null || !Number.isFinite(value) ? 'unknown' : value.toFixed(digits)
}

export function buildBenchmarkReport(snapshot: BenchmarkSnapshot): string {
  const hw = snapshot.hardware
  const launch = snapshot.launch
  const lines = [
    'S.B.T benchmark report',
    `Generated: ${snapshot.generatedAt ?? new Date().toISOString()}`,
    `S.B.T version: ${clean(snapshot.version)}`,
    'Privacy: generated locally; no game folder, personal path, save, or game file is included.',
    '',
    '[Hardware]',
    `GPU: ${clean(hw?.gpu)}`,
    `VRAM: ${gib(hw?.vramBytes)}`,
    `GPU architecture: ${clean(hw?.arch)}`,
    `Driver: ${clean(hw?.driverVersion)}`,
    `Logical CPU threads: ${hw?.logicalCores ?? 'unknown'}`,
    `System RAM: ${gib(hw?.ramBytes)}`,
    `OS: ${clean(hw?.os)}`,
    `Display: ${hw?.displayWidth && hw?.displayHeight ? `${hw.displayWidth}x${hw.displayHeight}` : 'unknown'}`,
    ...(hw?.additionalAdapters?.length
      ? hw.additionalAdapters.map(a => `Additional adapter: ${clean(a.gpu)} (${gib(a.vramBytes)}, driver ${clean(a.driverVersion)})`)
      : ['Additional adapters: none reported']),
    '',
    '[Hardware support]',
    // Spec §15: clear unsupported/below-floor reporting, measurement only.
    hw?.vramBytes ? (hw.vramBytes >= 7.5 * 2 ** 30
      ? 'VRAM floor: in the 8 GiB supported class (cards in this class report slightly under 8 GiB; that alone is not below-floor).'
      : 'VRAM floor: below the 8 GiB supported floor; Ultra Low / Safe presets and a benchmark report are recommended.')
      : 'VRAM floor: unknown (GPU not detected yet).',
    hw?.ramBytes ? (hw.ramBytes >= 16 * 2 ** 30
      ? 'System RAM: 16 GiB or more.'
      : 'System RAM: below 16 GiB; shader preparation and streaming compete for memory, keep other apps closed.')
      : 'System RAM: unknown.',
    // AMER v7.0.3 guidance (MorizBrasco/amer): NVIDIA 621.x drivers have
    // known crashes in this layer family; 616.92 / 617.42 are the
    // recommended known-good drivers. Warning only, nothing is changed.
    (() => {
      const match = String(hw?.driverVersion ?? '').match(/\b(621\.\d+)\b/)
      return match
        ? `Driver warning: NVIDIA ${match[1]} has known crashes with this compatibility layer family (AMER guidance); 616.92 or 617.42 are the recommended known-good drivers.`
        : 'Driver warning: none (no known-bad NVIDIA 621.x driver detected).'
    })(),
    // Owner v0.1.36 startup crash (2027-01-01): 0xC0000005 on Play with
    // NVIDIA 621.47 + MFG Unlocker on, stack through a game-folder proxy
    // mod. Warning only; the one-change-at-a-time test order decides.
    (() => {
      const badDriver = /\b621\.\d+\b/.test(String(hw?.driverVersion ?? ''))
      const proxyMods = (snapshot.proxyMods ?? []).map(clean).filter(name => name !== 'unknown')
      if (badDriver && launch.useMfgUnlocker && proxyMods.length) {
        return `Startup crash risk: NVIDIA 621.x driver + Unlock frame generation + game-folder proxy mod(s) ${proxyMods.join(', ')} are all present (full owner v0.1.36 Play crash combination). Test one change at a time, in this order: (A) Unlock frame generation off, (B) proxy mod temporarily renamed, (C) driver 617.42/616.92, (D) ultrawide off.`
      }
      return badDriver && launch.useMfgUnlocker
        ? 'Startup crash risk: NVIDIA 621.x driver + Unlock frame generation are both on (owner v0.1.36 Play crash combination). Test one change at a time: Unlock frame generation off first, then driver 617.42/616.92 if it still crashes.'
        : 'Startup crash risk: 621.x + Unlock frame generation combination not detected.'
    })(),
    (() => {
      const proxyMods = (snapshot.proxyMods ?? []).map(clean).filter(name => name !== 'unknown')
      return proxyMods.length
        ? `Game-folder proxy mods detected: ${proxyMods.join(', ')}. Native-mods-off does not disable them; they load from the game folder, outside the mods folders.`
        : 'Game-folder proxy mods detected: none reported.'
    })(),
    launch.disableNativeMods
      ? 'Native mods off note: this only disables .dll/.asi mods in the mods folders; game-folder proxy mods (for example an Arabic/localization proxy) still load and are not covered by this switch.'
      : 'Native mods off note: native mods are enabled.',
    hw?.logicalCores ? (hw.logicalCores >= 4
      ? 'CPU threads: 4 or more logical threads.'
      : 'CPU threads: below 4 logical threads; expect CPU-bound frame pacing.')
      : 'CPU threads: unknown.',
    '',
    '[Preset]',
    `Active preset: ${clean(snapshot.preset ?? 'Custom')}`,
    `Recommended preset: ${clean(snapshot.recommendedPreset)}`,
    '',
    '[Launch options]',
    `console=${clean(launch.console)}`,
    `resolution=${clean(launch.resolution)}`,
    `prepareMode=${clean(launch.prepareMode)}`,
    `lazyPipelines=${launch.lazyPipelines}`,
    `asyncCompute=${launch.asyncCompute}`,
    `allowTearing=${launch.allowTearing}`,
    `vsync=${launch.vsync}`,
    `subrenderWorkers=${launch.subrenderWorkers}`,
    `streamBudget=${launch.streamBudget ?? 'auto'}`,
    `cardBudget=${launch.cardBudget ?? 'auto'}`,
    `keptMipsMb=${launch.keptMipsMb ?? 'auto'}`,
    `useMfgUnlocker=${launch.useMfgUnlocker}`,
    '',
    '[Graphics settings]',
    ...SETTING_KEYS.map(key => `${key}=${clean(snapshot.values[key] ?? 'default')}`),
    '',
    '[Latest local measurement]',
    `FPS: ${numberOrUnknown(snapshot.fps)}`,
    `Frame time: ${numberOrUnknown(snapshot.frameMs, 2)} ms`,
  ]

  const observed = snapshot.vramObserved
  if (observed) {
    lines.push(
      `VRAM peak observed: ${observed.peakUsedMb} MiB`,
      `VRAM median observed: ${observed.medianUsedMb} MiB`,
      `VRAM median budget: ${observed.medianBudgetMb} MiB`,
      `VRAM samples: ${observed.totalSamples}`,
      `VRAM over-target samples: ${observed.overTargetSamples}`,
      `VRAM max pressure level: ${observed.maxPressureLevel}`,
    )
  } else {
    lines.push('VRAM observed: unknown (play first, then copy this report again)')
  }

  const pacing = snapshot.framePacing
  lines.push('', '[Frame pacing measurement]')
  if (pacing) {
    lines.push(
      `Windows measured: ${pacing.windows} (${pacing.frames} frames)`,
      `Average FPS (window-weighted): ${pacing.avgFps.toFixed(1)}`,
      `Median window frame time: ${pacing.medianFrameMs.toFixed(2)} ms`,
      `p99 window frame time: ${pacing.p99FrameMs.toFixed(2)} ms`,
      `p99.9 window frame time: ${pacing.p999FrameMs.toFixed(2)} ms`,
      `1% low FPS estimate (window-based, not per-frame): ${pacing.low1FpsEstimate.toFixed(1)}`,
      `0.1% low FPS estimate (window-based, not per-frame): ${pacing.low01FpsEstimate.toFixed(1)}`,
      `Frame-time variance: ${pacing.varianceMs2.toFixed(2)} ms^2 (std dev ${pacing.stdDevMs.toFixed(2)} ms)`,
      `Hitch windows (longest frame > 50 ms): ${pacing.hitchWindows} (${pacing.hitchWindowRatePercent.toFixed(1)}% of windows)`,
      `Longest frame seen: ${pacing.longestMs == null ? 'unknown' : pacing.longestMs.toFixed(1) + ' ms'}`,
      `p90/p95 window frame time: ${pacing.p90FrameMs.toFixed(2)} / ${pacing.p95FrameMs.toFixed(2)} ms`,
      `Window frame time range: ${pacing.minWindowFrameMs.toFixed(2)}-${pacing.maxWindowFrameMs.toFixed(2)} ms`,
      `Frame-time coefficient of variation: ${pacing.coefficientOfVariation.toFixed(3)} (lower is steadier)`,
      `Consistent windows (within 1.5x median): ${pacing.consistentWindowRatePercent.toFixed(1)}%`,
      `Measured present time: ${pacing.measuredSeconds.toFixed(1)} s`,
      `Severe hitch windows (longest frame > 100 ms): ${pacing.severeHitchWindows} (${pacing.severeHitchRatePercent.toFixed(1)}% of windows)`,
      `Window FPS range estimate: ${pacing.fpsRangeEstimate[0].toFixed(1)}-${pacing.fpsRangeEstimate[1].toFixed(1)} FPS`,
      `Median window FPS: ${pacing.medianFps.toFixed(1)}`,
      `Windows below 30 FPS: ${pacing.below30FpsWindowRatePercent.toFixed(1)}%, below 60 FPS: ${pacing.below60FpsWindowRatePercent.toFixed(1)}%`,
      `Hitch windows per measured minute: ${pacing.hitchWindowsPerMinute.toFixed(2)}`,
      `Severe hitch windows per measured minute: ${pacing.severeHitchWindowsPerMinute.toFixed(2)}`,
      // Spec §7: clustered hitches feel worse than the same count spread out.
      `Longest run of consecutive hitch windows: ${pacing.longestHitchRun}`,
      `Measured time inside hitch windows: ${pacing.hitchTimeSharePercent.toFixed(1)}%`,
      // Spec §7/§12: mean vs median exposes tail skew the average hides;
      // IQR is the robust spread; severe share/run and the calm streak say
      // how bad the worst windows are and how long play stayed smooth.
      `Mean window frame time: ${pacing.meanFrameMs.toFixed(2)} ms (median ${pacing.medianFrameMs.toFixed(2)} ms)`,
      `p25/p75 window frame time: ${pacing.p25FrameMs.toFixed(2)} / ${pacing.p75FrameMs.toFixed(2)} ms (IQR ${pacing.iqrMs.toFixed(2)} ms)`,
      `Measured time inside severe hitch windows: ${pacing.severeHitchTimeSharePercent.toFixed(1)}%`,
      `Longest run of consecutive severe hitch windows: ${pacing.longestSevereHitchRun}`,
      `Longest hitch-free run: ${pacing.longestCalmRun} windows`,
      // Spec §7/§12: fast-end spread, tight consistency, typical worst
      // frame, calm time in seconds, granularity, tail skew, 45 FPS target.
      `p10 window frame time: ${pacing.p10FrameMs.toFixed(2)} ms`,
      `Tight consistent windows (within 1.25x median): ${pacing.tightConsistentWindowRatePercent.toFixed(1)}%`,
      `Median / p90 longest frame per window: ${pacing.medianLongestMs == null ? 'unknown' : pacing.medianLongestMs.toFixed(1) + ' ms'} / ${pacing.p90LongestMs == null ? 'unknown' : pacing.p90LongestMs.toFixed(1) + ' ms'}`,
      `Longest hitch-free stretch: ${pacing.longestCalmSeconds.toFixed(1)} s`,
      `Average window length: ${pacing.avgWindowSeconds.toFixed(2)} s`,
      `Frame-time skewness: ${pacing.frameTimeSkewness.toFixed(3)} (positive = heavy slow tail)`,
      `Windows below 45 FPS: ${pacing.below45FpsWindowRatePercent.toFixed(1)}%`,
      // Spec §7/§12: per-window median (typical frame inside each window),
      // mean-vs-own-median gap (slow tail inside windows), calm share.
      `p5 window frame time: ${pacing.p5FrameMs.toFixed(2)} ms`,
      `Frames per window: avg ${pacing.avgFramesPerWindow.toFixed(0)}, min ${pacing.minFramesPerWindow}, max ${pacing.maxFramesPerWindow}`,
      `Median / p90 per-window median frame time: ${pacing.medianOfMediansMs == null ? 'unknown' : pacing.medianOfMediansMs.toFixed(2) + ' ms'} / ${pacing.p90MedianMs == null ? 'unknown' : pacing.p90MedianMs.toFixed(2) + ' ms'}`,
      pacing.meanMedianGapPercent == null
        ? 'Mean-vs-median gap inside windows: unknown (no per-window median data)'
        : `Mean-vs-median gap inside windows: ${pacing.meanMedianGapPercent >= 0 ? '+' : ''}${pacing.meanMedianGapPercent.toFixed(1)}% (window average above its own typical frame)`,
      `Median coverage: ${pacing.medianCoveragePercent.toFixed(1)}% of windows`,
      `Measured time without hitches: ${pacing.calmTimeSharePercent.toFixed(1)}% (${pacing.hitchFreeWindowRatePercent.toFixed(1)}% of windows with longest-frame data were hitch-free)`,
      `p99 longest frame per window: ${pacing.p99LongestMs == null ? 'unknown' : pacing.p99LongestMs.toFixed(1) + ' ms'}`,
      `Windows below 90 FPS: ${pacing.below90FpsWindowRatePercent.toFixed(1)}%`,
      // Spec §7/§12: tail ratios vs the median, outlier windows, frame
      // shares inside hitch windows, and p90 drift between halves.
      `Tail ratios: p95/median ${pacing.p95MedianRatio.toFixed(2)}x, p99/median ${pacing.p99MedianRatio.toFixed(2)}x (IQR ${pacing.iqrMedianPercent.toFixed(1)}% of median)`,
      `Very tight consistent windows (within 1.1x median): ${pacing.veryTightConsistentWindowRatePercent.toFixed(1)}%`,
      `Outlier windows (slower than 2x median): ${pacing.outlierWindowRatePercent.toFixed(1)}%`,
      `Window frame-time range ratio (slowest/fastest): ${pacing.maxMinFrameRatio.toFixed(2)}x`,
      `p75 / p95 longest frame per window: ${pacing.p75LongestMs == null ? 'unknown' : pacing.p75LongestMs.toFixed(1) + ' ms'} / ${pacing.p95LongestMs == null ? 'unknown' : pacing.p95LongestMs.toFixed(1) + ' ms'}`,
      `p99 per-window median frame time: ${pacing.p99MedianMs == null ? 'unknown' : pacing.p99MedianMs.toFixed(2) + ' ms'}`,
      pacing.medianLongestRatio == null
        ? 'Typical worst-frame ratio: unknown (no longest-frame data)'
        : `Typical worst-frame ratio: ${pacing.medianLongestRatio.toFixed(2)}x (median longest frame vs median window)`,
      `Measured frames inside hitch windows: ${pacing.hitchFrameSharePercent.toFixed(1)}% (severe: ${pacing.severeHitchFrameSharePercent.toFixed(1)}%)`,
      `Windows below 120 FPS: ${pacing.below120FpsWindowRatePercent.toFixed(1)}%`,
      pacing.p90DriftPercent == null
        ? 'p90 frame-time drift (2nd half vs 1st): unknown (under 20 windows)'
        : `p90 frame-time drift (2nd half vs 1st): ${pacing.p90DriftPercent >= 0 ? '+' : ''}${pacing.p90DriftPercent.toFixed(1)}%`,
      // Spec §7/§12: robust spread (MAD), trimmed mean vs mean, spread
      // ratios, two-sided tight pacing, time share below FPS targets.
      `Median absolute deviation: ${pacing.medianAbsoluteDeviationMs.toFixed(2)} ms (${pacing.madMedianPercent.toFixed(1)}% of median)`,
      `Trimmed mean window frame time (fastest/slowest 5% of windows dropped): ${pacing.trimmedMeanFrameMs.toFixed(2)} ms (mean is ${pacing.trimmedMeanGapPercent >= 0 ? '+' : ''}${pacing.trimmedMeanGapPercent.toFixed(1)}% vs trimmed)`,
      `Spread ratios: p90/p10 ${pacing.p90p10Ratio.toFixed(2)}x, p75/p25 ${pacing.p75p25Ratio.toFixed(2)}x`,
      `Windows within +/-10% of median: ${pacing.withinTenPercentMedianRatePercent.toFixed(1)}% (fast outliers under half the median: ${pacing.fastOutlierWindowRatePercent.toFixed(1)}%)`,
      `Measured time below 60 FPS windows: ${pacing.below60TimeSharePercent.toFixed(1)}% (below 30 FPS windows: ${pacing.below30TimeSharePercent.toFixed(1)}%)`,
      `Hitch windows per 1000 frames: ${pacing.hitchWindowsPer1000Frames.toFixed(2)}`,
      `Mean longest / mean median frame per window: ${pacing.meanLongestMs == null ? 'unknown' : pacing.meanLongestMs.toFixed(1) + ' ms'} / ${pacing.meanMedianMs == null ? 'unknown' : pacing.meanMedianMs.toFixed(2) + ' ms'}`,
      pacing.p99LongestRatio == null
        ? 'Worst-frame tail ratio: unknown (no longest-frame data)'
        : `Worst-frame tail ratio: ${pacing.p99LongestRatio.toFixed(2)}x (p99 longest frame vs median window)`,
      pacing.meanDriftPercent == null
        ? 'Mean frame-time drift (2nd half vs 1st): unknown (under 20 windows)'
        : `Mean frame-time drift (2nd half vs 1st): ${pacing.meanDriftPercent >= 0 ? '+' : ''}${pacing.meanDriftPercent.toFixed(1)}%`,
      pacing.p95DriftPercent == null
        ? 'p95 frame-time drift (2nd half vs 1st): unknown (under 20 windows)'
        : `p95 frame-time drift (2nd half vs 1st): ${pacing.p95DriftPercent >= 0 ? '+' : ''}${pacing.p95DriftPercent.toFixed(1)}%`,
      // Spec §12: hitch stats only see windows with a longest-frame value.
      `Longest-frame coverage: ${pacing.longestCoveragePercent.toFixed(1)}% of windows`,
      // Spec §12: drift between session halves (heat/cache/scene), not an average.
      pacing.medianDriftPercent == null
        ? 'Median frame-time drift (2nd half vs 1st): unknown (under 20 windows)'
        : `Median frame-time drift (2nd half vs 1st): ${pacing.medianDriftPercent >= 0 ? '+' : ''}${pacing.medianDriftPercent.toFixed(1)}%`,
      pacing.tailDriftPercent == null
        ? 'p99 frame-time drift (2nd half vs 1st): unknown (under 20 windows)'
        : `p99 frame-time drift (2nd half vs 1st): ${pacing.tailDriftPercent >= 0 ? '+' : ''}${pacing.tailDriftPercent.toFixed(1)}%`,
      // Spec §12: say whether the sample can judge a preset at all.
      pacing.measurementQuality === 'good'
        ? 'Measurement quality: good (5+ measured minutes, 100+ windows); safe to compare presets on the same route.'
        : pacing.measurementQuality === 'usable'
          ? 'Measurement quality: usable; repeat the same route for 5+ minutes before changing a preset based on this.'
          : 'Measurement quality: too short to judge a preset (under 60 measured seconds or 30 windows); play longer on one route, then copy this report again.',
    )
  } else {
    lines.push('No present-interval windows yet (play first, then copy this report again)')
  }

  const shaders = snapshot.shaderStats
  lines.push('', '[Shader cache integrity]')
  if (shaders && shaders.total != null) {
    const hitRatio = shaders.cached != null && shaders.total > 0
      ? `${(100 * shaders.cached / shaders.total).toFixed(1)}%` : 'unknown'
    lines.push(
      `Processed: ${shaders.done ?? 'unknown'} / ${shaders.total}`,
      `Cached: ${shaders.cached ?? 'unknown'} (hit ratio ${hitRatio})`,
      `Newly translated: ${shaders.newlyTranslated ?? 'unknown'}`,
      `Pipelines: ${shaders.pipelines ?? 'unknown'}`,
      `Skipped: ${shaders.skipped ?? 'unknown'}`,
      `Completion: ${shaders.done != null && shaders.total > 0 ? (100 * shaders.done / shaders.total).toFixed(1) + '%' : 'unknown'}${shaders.done != null ? ` (${Math.max(0, shaders.total - shaders.done)} remaining)` : ''}`,
      shaders.skipped ? 'Health: skipped entries present; Safe Mode + log helps isolate.' : 'Health: no skipped entries reported.',
      // Spec §10: cache verdict from measured hit/skipped rates only.
      shaders.cached != null && shaders.total > 0
        ? (100 * shaders.cached / shaders.total >= 90
          ? 'Cache verdict: warm cache (hit ratio 90% or more); startup should be at its fastest.'
          : 'Cache verdict: cache still warming (hit ratio below 90%); repeat after a full preparation before judging startup time.')
        : 'Cache verdict: hit ratio unknown.',
      shaders.skipped != null && shaders.total > 0
        ? `Skipped rate: ${(100 * shaders.skipped / shaders.total).toFixed(2)}% of entries.`
        : 'Skipped rate: unknown.',
      // Spec §10/§12: how much of the cache still had to be translated, and
      // how many pipelines each processed entry produced.
      shaders.newlyTranslated != null && shaders.total > 0
        ? `Newly translated rate: ${(100 * shaders.newlyTranslated / shaders.total).toFixed(1)}% of entries.`
        : 'Newly translated rate: unknown.',
      shaders.pipelines != null && shaders.done != null && shaders.done > 0
        ? `Pipeline yield: ${(shaders.pipelines / shaders.done).toFixed(2)} pipelines per processed entry.`
        : 'Pipeline yield: unknown.',
    )
  } else {
    lines.push('No shader preparation stats yet this session')
  }

  lines.push('', '[Session health]')
  lines.push(`Session seconds: ${snapshot.sessionSeconds == null ? 'unknown' : Math.round(snapshot.sessionSeconds)}`)
  // Spec §12: how much of the session the pacing sample actually covers.
  if (pacing && snapshot.sessionSeconds != null && snapshot.sessionSeconds > 0) {
    lines.push(`Measured coverage: ${(100 * pacing.measuredSeconds / snapshot.sessionSeconds).toFixed(1)}% of session seconds were measured present time.`)
  }
  // Spec §5/§8: observed VRAM against the budget the runtime reported.
  if (observed && observed.medianBudgetMb > 0) {
    lines.push(`VRAM budget use: median ${(100 * observed.medianUsedMb / observed.medianBudgetMb).toFixed(1)}% of median budget, peak ${(100 * observed.peakUsedMb / observed.medianBudgetMb).toFixed(1)}% of median budget.`)
  }
  if (observed && hw?.vramBytes) {
    const totalMb = hw.vramBytes / 2 ** 20
    lines.push(`VRAM headroom at peak: ${Math.max(0, 100 - 100 * observed.peakUsedMb / totalMb).toFixed(1)}% of ${Math.round(totalMb)} MiB`)
    lines.push(`VRAM peak load: ${(100 * observed.peakUsedMb / totalMb).toFixed(1)}% of card, median load: ${(100 * observed.medianUsedMb / totalMb).toFixed(1)}% of card`)
    lines.push(observed.peakUsedMb > 0.92 * totalMb
      ? 'Resource verdict: VRAM peak above 92% of the card; lower texture/draw settings first for stability.'
      : 'Resource verdict: VRAM peak within 92% of the card.')
  }

  lines.push('', '[Stability verdict]')
  if (pacing) {
    lines.push(pacing.hitchWindowRatePercent > 5
      ? 'Frame pacing: frequent hitch windows (>5%); include this report with a crash/stutter report.'
      : 'Frame pacing: hitch windows within 5% of measured windows.')
    lines.push(pacing.coefficientOfVariation > 0.5
      ? 'Frame-time steadiness: coefficient of variation above 0.5; repeat on a warm cache before judging a preset.'
      : 'Frame-time steadiness: coefficient of variation within 0.5.')
    lines.push(pacing.consistentWindowRatePercent < 90
      ? 'Window consistency: under 90% of windows within 1.5x median; note scene/route in Manual notes.'
      : 'Window consistency: at least 90% of windows within 1.5x median.')
    lines.push(pacing.longestHitchRun >= 3
      ? 'Hitch clustering: 3+ hitch windows in a row; note what was happening (loading/streaming) in Manual notes.'
      : 'Hitch clustering: no run of 3+ consecutive hitch windows.')
    lines.push(pacing.hitchTimeSharePercent > 10
      ? 'Hitch time share: over 10% of measured time was inside hitch windows; note loading/streaming moments in Manual notes.'
      : 'Hitch time share: within 10% of measured time.')
    if (pacing.medianDriftPercent != null) {
      lines.push(pacing.medianDriftPercent > 10
        ? 'Session drift: second half over 10% slower than the first; repeat on a warm cache and watch temperatures before judging a preset.'
        : 'Session drift: second half within 10% of the first half.')
    }
    lines.push(pacing.severeHitchTimeSharePercent > 5
      ? 'Severe hitch time share: over 5% of measured time was inside severe hitch windows (>100 ms); note loading/streaming moments in Manual notes.'
      : 'Severe hitch time share: within 5% of measured time.')
    if (pacing.tailDriftPercent != null) {
      lines.push(pacing.tailDriftPercent > 10
        ? 'Tail drift: second-half p99 over 10% slower than the first; the worst windows are degrading even if the median holds.'
        : 'Tail drift: second-half p99 within 10% of the first half.')
    }
    lines.push(pacing.frameTimeSkewness > 0.5
      ? 'Tail skew: frame-time skewness above 0.5; a slow tail is dragging the mean well past the median.'
      : 'Tail skew: frame-time skewness within 0.5.')
    lines.push(pacing.tightConsistentWindowRatePercent < 80
      ? 'Tight consistency: under 80% of windows within 1.25x median; pacing is uneven even where it is not hitching.'
      : 'Tight consistency: at least 80% of windows within 1.25x median.')
    if (pacing.meanMedianGapPercent != null) {
      lines.push(pacing.meanMedianGapPercent > 15
        ? 'Inside-window tail: window averages sit over 15% above their own typical frame; slow frames inside windows are dragging the average.'
        : 'Inside-window tail: window averages within 15% of their own typical frame.')
    }
    lines.push(pacing.calmTimeSharePercent < 90
      ? 'Calm time: under 90% of measured time was hitch-free; note loading/streaming moments in Manual notes.'
      : 'Calm time: at least 90% of measured time was hitch-free.')
    lines.push(pacing.p99MedianRatio > 2
      ? 'Tail ratio: p99 window frame time over 2x the median; the slow tail is far from the typical window.'
      : 'Tail ratio: p99 window frame time within 2x the median.')
    lines.push(pacing.outlierWindowRatePercent > 5
      ? 'Outlier windows: over 5% of windows slower than 2x the median; note loading/streaming moments in Manual notes.'
      : 'Outlier windows: within 5% of windows slower than 2x the median.')
    if (pacing.p90DriftPercent != null) {
      lines.push(pacing.p90DriftPercent > 10
        ? 'p90 drift: second-half p90 over 10% slower than the first; pacing degrades across the session even below the p99 tail.'
        : 'p90 drift: second-half p90 within 10% of the first half.')
    }
    lines.push(pacing.madMedianPercent > 25
      ? 'Robust spread: median absolute deviation over 25% of the median; typical windows vary widely, not just the tail.'
      : 'Robust spread: median absolute deviation within 25% of the median.')
    lines.push(pacing.below60TimeSharePercent > 10
      ? 'Time below 60 FPS: over 10% of measured time was in windows averaging below 60 FPS; note scene/route in Manual notes.'
      : 'Time below 60 FPS: within 10% of measured time.')
    lines.push(pacing.trimmedMeanGapPercent > 10
      ? 'Extreme windows: the mean sits over 10% above the trimmed mean; a few extreme windows lift the average.'
      : 'Extreme windows: the mean is within 10% of the trimmed mean.')
    if (pacing.p95DriftPercent != null) {
      lines.push(pacing.p95DriftPercent > 10
        ? 'p95 drift: second-half p95 over 10% slower than the first; the upper tail degrades across the session.'
        : 'p95 drift: second-half p95 within 10% of the first half.')
    }
    lines.push(pacing.longestCoveragePercent < 100
      ? `Measurement completeness: longest-frame data on ${pacing.longestCoveragePercent.toFixed(1)}% of windows; hitch counts are a lower bound.`
      : 'Measurement completeness: longest-frame data on every measured window.')
    lines.push(pacing.stdDevMs > pacing.medianFrameMs * 0.5
      ? 'Frame-time spread: high variance vs median; check shader preparation finished before measuring.'
      : 'Frame-time spread: variance is not high vs median.')
  } else {
    lines.push('Frame pacing: no measurement yet.')
  }
  if (observed) {
    lines.push(observed.overTargetSamples > 0
      ? `VRAM pressure: ${observed.overTargetSamples} over-target sample(s) (${observed.totalSamples ? (100 * observed.overTargetSamples / observed.totalSamples).toFixed(1) : 'unknown'}% of samples), max level ${observed.maxPressureLevel}; a lower texture/draw preset may help stability.`
      : 'VRAM pressure: no over-target samples observed.')
  }
  lines.push('Crash rate: not collected automatically; note any crash in Manual benchmark notes below.')

  // Translation health, memory, and FPS-ladder verdicts (v0.1.29): surface
  // only measured/selected state. CPU/GPU/wait split is not collected by the
  // launcher yet, so say so instead of inventing a split.
  lines.push('', '[Translation health and memory]')
  const fg = clean(snapshot.values.frame_generation ?? 'default')
  const fgProvider = clean(snapshot.values.frame_generator ?? 'default')
  const cap = clean(snapshot.values.frame_rate ?? 'default')
  lines.push(`Frame cap selected: ${cap === 'default' ? 'Auto' : cap + ' FPS'} (native/rendered frames cannot exceed this cap)`)
  lines.push(`Frame generation selected: ${fg} via ${fgProvider}${fg === 'off' ? '' : ' (generated frames are not native/rendered frames)'}`)
  if (shaders && shaders.total != null && shaders.cached != null && shaders.total > 0) {
    const hit = 100 * shaders.cached / shaders.total
    lines.push(hit >= 90
      ? `Translation verdict: warm cache reused (${hit.toFixed(1)}% cached); re-translation is unlikely to be the hitch source.`
      : `Translation verdict: cold/warming cache (${hit.toFixed(1)}% cached, ${shaders.newlyTranslated ?? 'unknown'} newly translated); first-run translation can hitch, repeat on a warm cache before judging.`)
  } else {
    lines.push('Translation verdict: unknown (no shader preparation stats this session).')
  }
  const split = snapshot.frameSplit
  const gpuMs = split && (split.graphicsQueueMs != null || split.computeQueueMs != null)
    ? (split.graphicsQueueMs ?? 0) + (split.computeQueueMs ?? 0) : null
  if (split && (gpuMs != null || split.layerCallsMs != null || split.eventWaitMs != null)) {
    const f = (v: number | null) => v == null ? 'unknown' : v.toFixed(2) + ' ms/frame'
    lines.push(`CPU/GPU/wait split (diagnostic capture${split.frames ? `, ${Math.round(split.frames)} frames` : ''}): GPU queues ${f(gpuMs)} (graphics ${f(split.graphicsQueueMs)}, compute ${f(split.computeQueueMs)}), title calls in the layer ${f(split.layerCallsMs)}, frame-event wait ${f(split.eventWaitMs)}, title Sleep loops ${f(split.sleepMs)}.`)
    const frameMs = pacing?.medianFrameMs ?? snapshot.frameMs ?? null
    if (gpuMs != null && frameMs) {
      lines.push(gpuMs >= frameMs * 0.85
        ? 'Bound verdict: GPU-bound in this capture (queue time fills the frame); internal resolution/upscaler tier is the first lever, disclosed as a softness trade-off.'
        : split.layerCallsMs != null && split.layerCallsMs >= frameMs * 0.4
          ? 'Bound verdict: CPU/layer-bound in this capture (title calls in the layer are a large share of the frame); translation/submission cuts are the first lever, not quality cuts.'
          : (split.eventWaitMs ?? 0) + (split.sleepMs ?? 0) >= frameMs * 0.4
            ? 'Bound verdict: wait-bound in this capture (frame-event/Sleep waits are a large share); pacing/cap behaviour is the first suspect.'
            : 'Bound verdict: mixed in this capture; no single side fills the frame, compare the same route with frame generation off before changing a preset.')
    }
  } else {
    lines.push('CPU/GPU/wait frame-time split: not collected in this run; do not infer CPU- vs GPU-bound from this report alone.')
  }
  lines.push('Diagnostic capture: enable GPU crash diagnostics in Settings for one run to collect the CPU/GPU/wait split (it slightly lowers FPS, so measure performance with it off), run the same scene/route with frame generation off, then FSR 2x, then DLSS 2x if ready, and copy this report after each run.')
  if (observed && hw?.vramBytes) {
    const totalMb = hw.vramBytes / 2 ** 20
    lines.push(`Memory verdict: VRAM peak ${observed.peakUsedMb} MiB of ${Math.round(totalMb)} MiB (${(100 * observed.peakUsedMb / totalMb).toFixed(1)}%), median ${observed.medianUsedMb} MiB, median budget ${observed.medianBudgetMb} MiB.`)
    lines.push(observed.peakUsedMb > 0.92 * totalMb
      ? 'Memory pressure: VRAM peak above 92% of the card; residency/streaming waste is the first suspect before any quality cut.'
      : 'Memory pressure: VRAM peak within 92% of the card.')
  } else {
    lines.push('Memory verdict: VRAM use unknown (play first, then copy this report again).')
  }
  lines.push(hw?.ramBytes
    ? hw.ramUsedBytes
      ? `System RAM: ${gib(hw.ramUsedBytes)} used of ${gib(hw.ramBytes)} installed (${(100 * hw.ramUsedBytes / hw.ramBytes).toFixed(0)}% used, ${(hw.ramBytes - hw.ramUsedBytes) / 2 ** 30 >= 0 ? gib(hw.ramBytes - hw.ramUsedBytes) : 'unknown'} available) when hardware was detected; copy this report after playing for the in-game picture.`
      : `System RAM installed: ${gib(hw.ramBytes)} (RAM used unknown this run).`
    : 'System RAM installed: unknown.')
  // v0.1.31, from owner video evidence: VRAM over the reported budget with
  // shared-memory spill, low free system RAM, and output above the
  // recommended preset resolution are stated plainly with disclosed rungs.
  if (observed && observed.medianBudgetMb > 0 && observed.peakUsedMb > observed.medianBudgetMb) {
    lines.push(`VRAM over-budget verdict: peak ${observed.peakUsedMb} MiB is above the reported median budget ${observed.medianBudgetMb} MiB; expect shared-memory spill and stutter tails until peak is within budget (goal: zero spill). Trim to fit in Settings now offers output 1920x1080 before deeper texture/frame-generation cuts, undoable.`)
  }
  if (hw?.ramBytes && hw.ramUsedBytes && hw.ramBytes - hw.ramUsedBytes < 2 * 2 ** 30) {
    lines.push(`System RAM pressure verdict: under 2 GiB was available when hardware was detected (${gib(hw.ramBytes - hw.ramUsedBytes)} free); close background apps before measuring, streaming and shader preparation compete for RAM.`)
  }
  const [outW, outH] = clean(launch.resolution).split('x').map(Number)
  if (outW * outH > 1920 * 1080) {
    lines.push(`Output resolution verdict: ${outW}x${outH} output is above 1920x1080; on 8 GiB-class cards this alone can push VRAM over budget and lower native frame rate. Disclosed rung: compare the same route at 1920x1080 output (softer on a higher-resolution display) before any texture cut.`)
  }
  if (pacing && (pacing.low1FpsEstimate < 24 || (pacing.longestMs ?? 0) > 100)) {
    lines.push(`Tail verdict: 1% low estimate ${pacing.low1FpsEstimate.toFixed(1)} FPS, 0.1% low estimate ${pacing.low01FpsEstimate.toFixed(1)} FPS, longest frame ${pacing.longestMs == null ? 'unknown' : pacing.longestMs.toFixed(1) + ' ms'}; tails this deep usually track VRAM spill, streaming, or cold cache before average frame rate.`)
  }
  if (pacing) {
    const stable30 = pacing.medianFps >= 30 && pacing.low1FpsEstimate >= 24 && pacing.hitchWindowRatePercent <= 5
    lines.push(stable30
      ? `Stable-30 verdict: held (median ${pacing.medianFps.toFixed(1)} FPS, 1% low estimate ${pacing.low1FpsEstimate.toFixed(1)}, hitch windows ${pacing.hitchWindowRatePercent.toFixed(1)}%).`
      : `Stable-30 verdict: not held yet (median ${pacing.medianFps.toFixed(1)} FPS, 1% low estimate ${pacing.low1FpsEstimate.toFixed(1)}, hitch windows ${pacing.hitchWindowRatePercent.toFixed(1)}%).`)
    const mult = fg === '2x' ? 2 : fg === '3x' ? 3 : fg === '4x' ? 4 : 1
    if (mult > 1) {
      lines.push(`Rendered-vs-generated: displayed median ${pacing.medianFps.toFixed(1)} FPS with ${fg} frame generation implies roughly ${(pacing.medianFps / mult).toFixed(1)} native/rendered FPS (estimate; verify with frame generation off).`)
    } else {
      lines.push(`Rendered-vs-generated: frame generation off, so median ${pacing.medianFps.toFixed(1)} FPS is native/rendered.`)
    }
    if (mult > 1 && pacing.medianFps / mult < FG_CLEAN_BASE_FLOOR) {
      lines.push(`Frame-generation base verdict: generated frames are built from roughly ${(pacing.medianFps / mult).toFixed(1)} real frames per second, under the ${FG_CLEAN_BASE_FLOOR} floor where they come out broken (edges/thin objects blur or flicker). Raise the real base first (cap, draw/density, upscaler rung) or lower the multiplier; more generated frames cannot fix a low base.`)
    }
    if (mult > 1 && launch.vsync) {
      lines.push(`VSync + frame generation: displayed frames are capped by the screen refresh (and frame cap ${clean(snapshot.values.frame_rate ?? 'default')}), so real frames are roughly the displayed rate divided by ${mult}. If that leaves under ${FG_CLEAN_BASE_FLOOR} real frames, turn VSync off or raise the cap before judging frame generation.`)
    }
    lines.push(pacing.medianFps >= 60
      ? '60 FPS readiness: median displayed frame rate at or above 60 in this run.'
      : '60 FPS readiness: median displayed frame rate below 60 in this run; check cap, base frame rate, and frame generation state above.')
    if (!stable30) {
      const nativeEst = pacing.medianFps / mult
      lines.push('Next ladder rung (suggestion only, nothing applied; preset changes can be undone in Settings): first confirm warm cache and VRAM pressure above.')
      if (nativeEst < 30) lines.push(`Native base estimate ${nativeEst.toFixed(1)} FPS is under 30: owner evidence shows cutting internal resolution alone may not raise native FPS when geometry/shader/residency cost dominates, so try the disclosed draw/density rung first (draw 40%, crowd/traffic density 20%; trade-off: fewer distant objects and people/vehicles), re-measure the same route with frame generation off, and only then Ultra Performance upscaling (disclosed trade-off: softer image).`)
      else lines.push(`Native base estimate ${nativeEst.toFixed(1)} FPS holds 30 but not stable-30 pacing: check hitch/cache verdicts above before lowering any quality setting.`)
      if (observed && hw?.vramBytes && observed.peakUsedMb > 0.92 * (hw.vramBytes / 2 ** 20)) {
        lines.push('Memory rung: VRAM peak is over 92% of the card; turning frame generation off frees roughly 0.3 GiB (disclosed trade-off: displayed frame rate halves) before any texture/draw cut.')
      }
    }
  } else {
    lines.push('Stable-30 verdict: unknown (no frame pacing measurement yet).')
  }

  // v0.1.32 frame-cost accounting: the goal is halving work per frame,
  // not halving utilization %. Uncapped, utilization stays near 100% even
  // as FPS rises; a win shows as higher FPS at the same %, or the same FPS
  // at lower % (headroom for background apps).
  lines.push('', '[Frame cost]')
  if (pacing) {
    const mult = fg === '2x' ? 2 : fg === '3x' ? 3 : fg === '4x' ? 4 : 1
    const nativeMs = pacing.medianFrameMs * mult
    const nativeFps = 1000 / nativeMs
    lines.push(`Native frame cost: ${nativeMs.toFixed(2)} ms per rendered frame (median, ~${nativeFps.toFixed(1)} native FPS${mult > 1 ? ', displayed median divided by ' + fg + ' generation' : ''}).`)
    lines.push(`Cost factor to 60 native: ${(nativeMs / (1000 / 60)).toFixed(2)}x less work per frame needed (60 native = 16.67 ms/frame); to 30 native: ${(nativeMs / (1000 / 30)).toFixed(2)}x.`)
    lines.push(`Halving arithmetic (not a claim): halving total work per frame would give ~${(nativeMs / 2).toFixed(2)} ms/frame, about ${(nativeFps * 2).toFixed(0)} native FPS if every component halved and nothing else became the limit.`)
    lines.push('Utilization reading: CPU/GPU % staying high while FPS rises is a win, not a failure; lower % at the same FPS is headroom. Judge cuts by ms per native frame and 1%/0.1% tails on the same route, not by utilization % alone.')
    if (split && gpuMs != null) lines.push(`GPU queue cost share: ${gpuMs.toFixed(2)} of ${nativeMs.toFixed(2)} ms per native frame (${(100 * gpuMs / nativeMs).toFixed(0)}%).`)
    if (split && split.layerCallsMs != null) lines.push(`CPU layer cost share: ${split.layerCallsMs.toFixed(2)} of ${nativeMs.toFixed(2)} ms per native frame (${(100 * split.layerCallsMs / nativeMs).toFixed(0)}%).`)
  } else {
    lines.push('Native frame cost: unknown (no frame pacing measurement yet).')
  }
  if (observed && hw?.vramBytes) {
    const totalMb = Math.round(hw.vramBytes / 2 ** 20)
    lines.push(`VRAM numbers explained: card total ${totalMb} MiB; runtime median budget ${observed.medianBudgetMb} MiB (the share the title may use before shared-memory spill); observed peak ${observed.peakUsedMb} MiB. The launcher fit meter shows an estimate range against its budget, the in-game overlay shows used against the runtime budget, so the two denominators differ and neither is the card total.`)
  }

  // v0.1.33 experimental batch (held for owner A/B): state exactly which
  // experimental switches were on, prove warm cache, and judge spill by
  // peak vs runtime budget. One switch at a time, same route.
  lines.push('', '[Experimental A/B]')
  const expOn = [
    launch.expCbvScratchReuse ? 'CBV scratch reuse' : null,
    launch.expAsyncClose ? 'async command-list close' : null,
    launch.expCopySlabBins ? 'copy slab bins' : null,
    launch.expStreamPriority ? 'streaming translator priority' : null,
    launch.expCopyHeadroom ? 'copy placement headroom (opt-in, 512 MiB reserve)' : null,
  ].filter(Boolean)
  lines.push(launch.expCompatLayer
    ? 'Compatibility layer bundle: ON (v0.1.37 experimental master switch, Engine B second engine: direct upload/memory path, isolated engine-b cache/saves). Compare against the same route with it OFF (stable engine); keep only if ms/native-frame and 1% low improve, streaming completes at speed, zero-spill holds and there is no crash. Report any crash with this report; turn it off in Settings > Advanced > Performance to return to the stable engine instantly.'
    : 'Compatibility layer bundle: OFF (stable engine). Turn on Experimental: complete compatibility layer in Settings > Advanced > Performance for the v0.1.37 Engine B A/B run.')
  lines.push(expOn.length
    ? `Experimental engine switches ON: ${expOn.join(', ')}.${expOn.length > 1 ? ' More than one is on, so this run cannot attribute any change; retest one at a time.' : ' Compare against the same route with it off.'}`
    : 'Experimental engine switches: all off (baseline). Enable only one at a time in Settings > Advanced > Performance for an A/B run.')
  if (shaders && shaders.total != null && shaders.cached != null && shaders.total > 0) {
    const hit = 100 * shaders.cached / shaders.total
    lines.push(hit >= 90
      ? `Warm-cache proof: ${shaders.cached}/${shaders.total} shaders cached (${hit.toFixed(1)}%), ${shaders.newlyTranslated ?? 'unknown'} newly translated; warm reuse proven for this run.`
      : `Warm-cache proof: NOT proven (${shaders.cached}/${shaders.total} cached, ${hit.toFixed(1)}%, ${shaders.newlyTranslated ?? 'unknown'} newly translated); do not judge a preset or switch from this run, repeat after full preparation.`)
  } else {
    lines.push('Warm-cache proof: unknown (no shader preparation stats this session).')
  }
  if (observed && observed.medianBudgetMb > 0) {
    lines.push(observed.peakUsedMb <= observed.medianBudgetMb
      ? `Zero-spill verdict: held (peak ${observed.peakUsedMb} MiB within median budget ${observed.medianBudgetMb} MiB).`
      : `Zero-spill verdict: not held (peak ${observed.peakUsedMb} MiB above median budget ${observed.medianBudgetMb} MiB by ${observed.peakUsedMb - observed.medianBudgetMb} MiB); shared-memory spill is expected until peak fits the budget.`)
  } else {
    lines.push('Zero-spill verdict: unknown (no VRAM budget observation yet).')
  }
  // Deepened held batch: name inherited frame-cost suspects explicitly so a
  // flat FPS result is attributable instead of mysterious. Manual memory
  // budgets can starve streaming or force spill; heavy detail overrides
  // surviving a preset keep geometry/shader cost high; low free RAM is the
  // background-app robustness signal.
  const manualBudgets = [
    launch.streamBudget != null ? `streamBudget=${launch.streamBudget}` : null,
    launch.cardBudget != null ? `cardBudget=${launch.cardBudget}` : null,
    launch.keptMipsMb != null ? `keptMipsMb=${launch.keptMipsMb}` : null,
    launch.mipBias != null ? `mipBias=${launch.mipBias}` : null,
  ].filter(Boolean)
  lines.push(manualBudgets.length
    ? `Manual memory budget verdict: ${manualBudgets.join(', ')} set by hand; a fixed budget can starve streaming or force shared-memory spill. The experimental Native 60 preset resets these to Auto (undoable); compare the same route before keeping a manual value.`
    : 'Manual memory budget verdict: all Auto; no fixed budget is starving streaming or forcing spill.')
  const heavyKeys = ['bvh_quality', 'global_illumination_quality', 'reflection_quality', 'directional_shadow_quality', 'local_shadow_quality', 'lighting_quality', 'particle_quality', 'tessellation', 'volumetrics_quality', 'water_quality', 'vehicle_max_texture_quality', 'texture_streaming_quality']
  const heavyOn = heavyKeys.filter(key => snapshot.values[key] && snapshot.values[key] !== 'default')
  lines.push(heavyOn.length
    ? `Heavy detail override verdict: ${heavyOn.length} detail override(s) still set (${heavyOn.join(', ')}); these keep geometry/shader/residency cost high even under a light preset. The experimental Native 60 preset resets them to Series S defaults (undoable).`
    : 'Heavy detail override verdict: none set; detail cost is at console-profile defaults.')
  if (hw?.ramBytes && hw.ramUsedBytes) {
    const freeGib = (hw.ramBytes - hw.ramUsedBytes) / 2 ** 30
    lines.push(freeGib >= 4
      ? `Background headroom verdict: ${freeGib.toFixed(2)} GiB RAM was free at detection; normal background apps should not ruin pacing, judge any remaining tails by VRAM spill/cache above.`
      : `Background headroom verdict: only ${freeGib.toFixed(2)} GiB RAM was free at detection; streaming and shader preparation compete with background apps, so tails may track RAM pressure before GPU cost.`)
  } else {
    lines.push('Background headroom verdict: unknown (free RAM not measured this run).')
  }
  lines.push(launch.ultrawide
    ? 'Ultrawide output verdict: ultrawide is ON; it can keep display-size output (e.g. 2560x1440) alive and push VRAM over budget with shared-memory spill even when internal resolution is low. The experimental Native 60 preset turns it off so 1920x1080 is the real output (undoable).'
    : 'Ultrawide output verdict: off; the configured output resolution is the real output.')
  lines.push('Single-thread verdict: record busiest-thread % in the manual notes below; if it sits at ~100% while total CPU is lower, one translation thread is the ceiling and background apps compete with it directly — tails (1%/0.1% lows, longest frame) are the judge, not average FPS.')
  lines.push('Streaming completion verdict: judge this run at driving speed, not standing still — note in Manual notes whether roads, cars and textures completed before arrival or only caught up when slowing/stopping. Owner v0.1.33 evidence: preset quality cuts and each ENG-0004 switch alone left native FPS ~18-23 driving with delayed completion, so completion speed plus zero spill is the v0.1.34 target, not another quality cut. All three ENG-0004 switches together were WORSE on the owner card (more hitching, drawing delay, artifacts, unloaded road barriers); keep them off and never bundle them.')
  lines.push('A/B protocol: same route, warm cache, frame generation off for native ms/frame, then FSR 2x; change only one thing per run (preset, or one experimental switch) and copy this report each time.')
  lines.push('', '[60 native plan — RTX 2060-class, measured, no claim]')
  lines.push('Reality check: 60 native needs 16.67 ms/frame. Owner v0.1.33 driving evidence was ~18-23 native FPS (~43-55 ms/frame), so ~2.6-3.3x less work per frame is needed; no single toggle credibly does that. Frame generation 2x from a stable 30 native is the realistic 60-displayed path until native cost halves twice.')
  lines.push('Safe ladder, one rung per same-route A/B run, keep only rungs that cut ms/native-frame without spill or worse tails: (1) zero spill first — peak VRAM within budget, ultrawide off, 1920x1080 real output, Auto budgets; spill alone can cap FPS. (2) Warm shader cache >=90% before judging. (3) Internal resolution/upscaler rung (Balanced -> Performance -> Ultra Performance) only if GPU queue share dominates. (4) Draw/density rung (50/30 -> 40/20) only if CPU layer share or busiest thread dominates. (5) Texture rung (half -> quarter) only if VRAM peak is the limit. (6) One experimental switch at a time, never bundled; copy headroom only with zero spill.')
  lines.push('Owner v0.1.34 video evidence: 17-21 FPS standing/settings-open at 2560x1440 output / 1280x720 internal, ~48-60 ms/frame, 1% low ~9-11. Internal resolution is already low, so pixel shading alone does not explain it; do not claim GPU or CPU bound without GPU/CPU/busiest-thread usage in the report. First A/B: real 1920x1080 output (ultrawide off) vs 2560x1440 same scene, experimental switches all off, then read GPU queue vs CPU layer shares and zero-spill verdict to choose the next rung.')
  lines.push('Stop rule: if a rung does not cut ms/native-frame on the same route, revert it — quality traded for no measured gain is not kept. Report each run with this section so the next rung is chosen from GPU/CPU/spill shares, not guesses.')
  lines.push('Measurement protocol (owner test sequence): Run 0 baseline — recommended preset, experimental switches all off, frame generation OFF, prepare shaders fully, warm cache >=90% (see Warm-cache proof; below 90% the run does not count), same scene/route, 3+ minutes after warm-up, copy this report. Gate 1 leak/spill zero — zero-spill verdict must hold (peak within budget); if not, fix spill first (1080p real output, ultrawide off, Auto budgets) and re-baseline, because spill/leak alone caps FPS and poisons every later comparison. Gate 2 output A/B — same scene at real 1920x1080 vs 2560x1440, nothing else changed; keep 1080p only if ms/native-frame drops. Then one rung at a time chosen by shares: GPU queue share dominant -> upscaler/internal-resolution rung; CPU layer share or busiest thread dominant -> draw/density rung; VRAM peak/spill dominant -> texture/budget rung. After each rung, same route, frame generation off, copy the report; keep the rung only if ms/native-frame and 1% low improve with spill still zero, otherwise revert it before trying the next. Finish with frame generation 2x (FSR on RTX 20) only once the real base is stable at/above 20, ideally 30, and report displayed vs native separately.')

  lines.push(
    '',
    '[Manual benchmark notes]',
    'Scene/route:',
    'Warm-up minutes:',
    'Measurement minutes:',
    'Median FPS:',
    '1% low FPS:',
    '0.1% low FPS:',
    'Frame-time variance / p99 frame time:',
    'Long-frame / hitch count:',
    'Startup shader-load seconds (warm, 2nd launch):',
    'Startup shader-load seconds (first launch after update):',
    'CPU usage % / GPU usage % / busiest thread %:',
    'RAM used GiB / VRAM used GiB:',
    'Loading time seconds (Play to responsive menu):',
    'Crash or visual problem:',
  )
  return lines.join('\n')
}

export function currentBenchmarkReport(proxyMods?: string[]): string {
  const current = graphicsPresets().find(matchesPreset)
  const recommended = recommendedPreset()
  return buildBenchmarkReport({
    version: state.boot?.appVersion ?? 'unknown',
    hardware: state.hardware,
    launch: state.config.launch,
    values: state.values,
    preset: current?.label,
    recommendedPreset: recommended?.label,
    fps: state.telemetry.fps,
    frameMs: state.telemetry.frameMs,
    vramObserved: state.vramObserved,
    framePacing: summarizeFramePacing(state.telemetry.frameWindows),
    shaderStats: state.shaderStats,
    sessionSeconds: state.telemetry.startedAt ? (Date.now() - state.telemetry.startedAt) / 1000 : null,
    frameSplit: state.telemetry.frameSplit,
    proxyMods,
  })
}
