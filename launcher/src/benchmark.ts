import { graphicsPresets, matchesPreset, recommendedPreset } from './graphics-presets'
import { state } from './state'
import type { Hardware, LaunchOptions, Values } from './types'
import type { VramObserved } from './budget'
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
    `OS: ${clean(hw?.os)}`,
    `Display: ${hw?.displayWidth && hw?.displayHeight ? `${hw.displayWidth}x${hw.displayHeight}` : 'unknown'}`,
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
      shaders.skipped ? 'Health: skipped entries present; Safe Mode + log helps isolate.' : 'Health: no skipped entries reported.',
    )
  } else {
    lines.push('No shader preparation stats yet this session')
  }

  lines.push('', '[Session health]')
  lines.push(`Session seconds: ${snapshot.sessionSeconds == null ? 'unknown' : Math.round(snapshot.sessionSeconds)}`)
  if (observed && hw?.vramBytes) {
    const totalMb = hw.vramBytes / 2 ** 20
    lines.push(`VRAM headroom at peak: ${Math.max(0, 100 - 100 * observed.peakUsedMb / totalMb).toFixed(1)}% of ${Math.round(totalMb)} MiB`)
  }

  lines.push('', '[Stability verdict]')
  if (pacing) {
    lines.push(pacing.hitchWindowRatePercent > 5
      ? 'Frame pacing: frequent hitch windows (>5%); include this report with a crash/stutter report.'
      : 'Frame pacing: hitch windows within 5% of measured windows.')
    lines.push(pacing.stdDevMs > pacing.medianFrameMs * 0.5
      ? 'Frame-time spread: high variance vs median; check shader preparation finished before measuring.'
      : 'Frame-time spread: variance is not high vs median.')
  } else {
    lines.push('Frame pacing: no measurement yet.')
  }
  if (observed) {
    lines.push(observed.overTargetSamples > 0
      ? `VRAM pressure: ${observed.overTargetSamples} over-target sample(s), max level ${observed.maxPressureLevel}; a lower texture/draw preset may help stability.`
      : 'VRAM pressure: no over-target samples observed.')
  }
  lines.push('Crash rate: not collected automatically; note any crash in Manual benchmark notes below.')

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
    'Crash or visual problem:',
  )
  return lines.join('\n')
}

export function currentBenchmarkReport(): string {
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
  })
}
