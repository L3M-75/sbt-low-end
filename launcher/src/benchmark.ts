import { graphicsPresets, matchesPreset, recommendedPreset } from './graphics-presets'
import { state } from './state'
import type { Hardware, LaunchOptions, Values } from './types'
import type { VramObserved } from './budget'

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
  })
}
