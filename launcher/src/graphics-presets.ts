import { t } from './i18n'
import { flushSettingWrites, forkDefaultProfile, saveConfig } from './persistence'
import { dlssFgStackState, isNvidiaGpu, settingValue } from './render'
import { vendor } from './runtimePlan'
import { state } from './state'
import type { LaunchOptions, Values } from './types'
import { views } from './views'

export type GraphicsPreset = {
  launch: Partial<LaunchOptions>
  settings: Values
}

// S.B.T low-end presets. Every value below is an existing launch option or
// settings.ini key; nothing here invents a new key. Hints document the exact
// console profile, output resolution, texture, draw, density, frame cap and
// frame-generation choice so the trade-off is visible before applying.
const profiles = [
  // Parity presets (seen in the owner's video): these change
  // only upscaling mode, textures, draw/density and smart frame generation,
  // exactly like the reference. They do not change console profile, resolution,
  // frame cap, effects or Reflex.
  { id: 'max-fps', label: 'Max FPS', mode: 'performance', texture: '1 level down', draw: '50%', density: '40%',
    frameGen: true, vodkaParity: true,
    hint: 'Highest FPS for 8 GB GPUs. Softer image.' },
  { id: 'performance', label: 'Performance', mode: 'balanced', texture: 'full', draw: '70%', density: '50%',
    frameGen: true, vodkaParity: true,
    hint: 'Smooth FPS with clean visuals.' },
  { id: 'potato', label: 'Potato', console: 'series-s', resolution: '1280x720',
    mode: 'performance', texture: '2 levels down', draw: '40%', density: '20%',
    frameRate: '30', frameGen: false, effectsOff: true, perfOverlay: true, vsync: true,
    hint: 'Weakest supported cards: Series S · 1280×720 · Performance upscaling · quarter textures · 40% draw · 20% density · 30 FPS cap · frame generation off.' },
  { id: 'ultra-low', label: 'Ultra Low', console: 'series-s', resolution: '1280x720',
    mode: 'performance', texture: '2 levels down', draw: '50%', density: '40%',
    frameRate: '30', frameGen: false, effectsOff: true, perfOverlay: true, vsync: true,
    hint: 'Series S · 1280×720 · Performance upscaling · quarter textures · 50% draw · 40% density · 30 FPS cap · frame generation off.' },
  { id: 'safe-2060', label: 'Safe 2060', console: 'series-s', resolution: '1920x1080',
    mode: 'performance', texture: '1 level down', draw: '50%', density: '50%',
    frameRate: '60', frameGen: true, effectsOff: true, perfOverlay: true, vsync: true,
    hint: 'Series S · 1920×1080 · Performance upscaling · half textures · 50% draw · 50% density · 60 FPS cap · smart 2× frame generation (FSR fallback, DLSS when ready; adds VRAM/latency, best with a stable base frame rate).' },
  { id: 'balanced-2060-super', label: 'Balanced 2060 Super', console: 'series-s', resolution: '1920x1080',
    mode: 'performance', texture: '1 level down', draw: '50%', density: '30%',
    frameRate: '60', frameGen: true, effectsOff: true, perfOverlay: true, vsync: true,
    hint: 'Series S · 1920×1080 · Performance upscaling · half textures · 50% draw · 30% density · 60 FPS cap with VSync · smart 2× frame generation (FSR fallback, DLSS when ready; adds VRAM/latency, best with a stable base frame rate).' },
  { id: 'native-60-experimental', label: 'Native 60 (experimental)', console: 'series-s', resolution: '1920x1080',
    mode: 'balanced', texture: '1 level down', draw: '50%', density: '30%',
    frameRate: '60', frameGen: true, effectsOff: true, perfOverlay: true, vsync: true,
    hint: 'Experimental, not a promise: Series S · 1920×1080 · Balanced upscaling · half textures · 50% draw · 30% density · 60 FPS cap · smart 2× frame generation. Owner A/B (2026-12-30) showed the deeper cuts (Ultra Performance, quarter textures, 40% draw, 20% density) gave the same native FPS with slower texture completion at driving speed, so that quality is restored here instead of traded for nothing; streaming completion is now the target. It also resets heavy detail overrides and manual memory budgets to Auto so nothing heavy is inherited silently, and turns ultrawide output off so 1920x1080 is the real output (owner video still showed 2560x1440 output inherited), and minimizes the launcher while playing. Measure the same route with frame generation off for native FPS; undo in Settings if image or pacing is worse.' },
  { id: 'balanced-3060', label: 'Balanced 3060', console: 'series-s', resolution: '1920x1080',
    mode: 'quality', texture: 'full', draw: '80%', density: '75%',
    frameRate: '60', frameGen: true, effectsOff: false, perfOverlay: false, vsync: false,
    hint: 'Series S · 1920×1080 · Quality upscaling · full textures · 80% draw · 75% density · 60 FPS cap · 2× frame generation.' },
  { id: 'balanced', label: 'Balanced', console: 'series-x', resolution: 'default',
    mode: 'quality', texture: 'full', draw: '80%', density: '75%',
    frameRate: '60', frameGen: true, effectsOff: false, perfOverlay: false, vsync: false,
    hint: 'Series X · Auto resolution · Quality upscaling · full textures · 80% draw · 75% density · 60 FPS cap · 2× frame generation.' },
  { id: 'quality', label: 'Quality', console: 'series-x', resolution: 'default',
    mode: 'ultra quality', texture: 'full', draw: '100%', density: '100%',
    frameRate: 'default', frameGen: true, effectsOff: false, perfOverlay: false, vsync: false,
    hint: 'Series X · Auto resolution · Ultra Quality upscaling · full textures · 100% draw and density · no frame cap · 2× frame generation.' },
]

// Adapted from recompdev/tequila v0.3.0 (49973e7, GPL-3.0) and LMB v0.6.3.
// Only the console selector owns these detail overrides.
const proDetail: Values = {
  bvh_quality: 'ultra',
  rt_directional_shadows: 'low',
  rt_lod_light_shadows: 'on',
  rt_dynamic_shadows: 'on',
  global_illumination_quality: 'high',
  reflection_quality: 'high',
  mirror_quality: 'high',
  directional_shadow_quality: 'high',
  local_shadow_quality: 'high',
  shadow_soft_shadows: 'high',
  directional_screen_space_shadow_quality: '2',
  lighting_quality: 'high',
  particle_quality: 'high',
  subsurface_scatter_quality: 'high',
  tessellation: 'high',
  texture_quality: 'high',
  volumetrics_quality: 'medium',
  water_quality: 'high',
  async_compute_enabled: 'on',
  damage_models_enabled: 'on',
  decal_quality: 'high',
  decoration_resolution_shift: '0',
  deepsurface_quality: 'high',
  fur_display_quality: 'high',
  hair_gpu_memory_budget: 'high',
  hair_simulation_quality: 'high',
  texture_streaming_quality: 'medium',
  ped_max_texture_quality: 'high',
  ped_prop_max_texture_quality: 'high',
  pom_quality: 'high',
  shadow_alpha_shadow_quality: 'high',
  shadow_alpha_tinted_shadows: 'on',
  shadow_grass_shadows: 'high',
  shadow_long_shadows: 'on',
  shadow_particle_shadows: 'on',
  tree_tessellation_enabled: 'off',
  vehicle_max_texture_quality: 'ultra',
  vehicle_hd_count: '2',
  volumetrics_lighting_quality: 'medium',
  volumetrics_raymarch_resolution_unclamped: 'on',
  water_lighting_quality: 'high',
  water_simulation_quality: 'high',
  water_surface_wave_sim_quality: 'high',
  weapon_max_texture_quality: 'medium',
  map_msaa: 'on',
  vrs_enabled: 'on',
  timecycle_quality: 'medium',
}

export function activeConsoleProfile() {
  if (state.config.launch.console !== 'series-x') return 'series-s'
  // Pro is stored as Series X plus overrides, with no separate profile ID.
  // A majority distinguishes a customized Pro from isolated Series X tweaks.
  const entries = Object.entries(proDetail)
  const matches = entries.filter(([key, value]) => settingValue(key) === value)
  return matches.length > entries.length / 2 ? 'ps5-pro' : 'series-x'
}

export function consoleProfileEdit(id: string): GraphicsPreset {
  const pro = id === 'ps5-pro'
  if (!pro && activeConsoleProfile() !== 'ps5-pro') {
    return { launch: { console: id }, settings: {} }
  }
  const nvidia = isNvidiaGpu()
  const dlss = nvidia && ['default', 'dlss'].includes(settingValue('upscaler'))
  const settings: Values = {
    ...proDetail,
    ray_reconstruction: nvidia ? 'on' : 'default',
    reflex: nvidia ? 'boost' : 'default',
  }
  if (!pro) {
    for (const [key, value] of Object.entries(settings)) {
      if (settingValue(key) !== value) delete settings[key]
      else settings[key] = key === 'reflex' && dlss ? 'on' : 'default'
    }
  }
  return { launch: { console: pro ? 'series-x' : id }, settings }
}

export function presetOverrides() {
  const pins = state.config.linux?.pins
  return (['upscaler', 'upscaler_mode', 'frame_generation', 'frame_rate'] as const).filter(key => pins?.[key])
}

export function smartFrameGeneration(enabled = true): GraphicsPreset {
  // Keep the unlocker choice: RTX 20/30 load it at launch to switch DLSS on in F10.
  if (!enabled) return { launch: {}, settings: { frame_generation: 'default' } }
  const multiplier = state.config.linux?.pins.frame_generation ?? '2x'
  const { provider, streamlineReady, mfgReady } = dlssFgStackState(multiplier, 'dlss')
  // Never trade away the player's neural rendering preference in an automatic preset.
  const unlock = provider === 'unlocker' && streamlineReady && mfgReady && settingValue('neural_rendering') !== 'on'
  const dlss = streamlineReady && (provider === 'native' || provider === 'int8' || unlock)
  return {
    launch: { useMfgUnlocker: unlock },
    settings: { frame_generator: dlss ? 'dlss' : 'fsr', frame_generation: '2x' },
  }
}

export function graphicsPresets() {
  const nvidia = isNvidiaGpu()
  const pins = presetOverrides()
  return profiles.map(profile => {
    // DLSS only on NVIDIA; FSR on AMD and every other vendor. XeSS stays a
    // manual choice in Graphics, it is never forced by a preset.
    const upscaler = nvidia ? 'dlss' : 'fsr'
    const fg = profile.frameGen
      ? smartFrameGeneration()
      : { launch: { useMfgUnlocker: false }, settings: { frame_generator: upscaler, frame_generation: 'off' } }
    const parity = 'vodkaParity' in profile && profile.vodkaParity
    const settings: Values = {
      ...fg.settings,
      upscaler, upscaler_mode: profile.mode,
      texture_detail: profile.texture,
      draw_scale: profile.draw, lod_scale: 'default',
      crowd_density: profile.density, traffic_density: profile.density,
    }
    if (!parity) {
      settings.frame_rate = profile.frameRate!
      settings.reflex = nvidia ? (profile.id === 'quality' ? 'boost' : 'on') : 'default'
      settings.motion_blur = profile.effectsOff ? 'off' : 'default'
      settings.depth_of_field = profile.effectsOff ? 'off' : 'default'
      settings.vignette = profile.effectsOff ? 'off' : 'default'
      settings.aim_vignette = profile.effectsOff ? 'off' : 'default'
      settings.heat_haze = profile.effectsOff ? 'off' : 'default'
    }
    // Heavy AI features stay off in every preset except Quality, where the
    // player's own Ray Reconstruction / Neural Rendering / Frame Warp choice
    // is left untouched instead of being forced on.
    if (!parity && profile.id !== 'quality') {
      settings.ray_reconstruction = 'off'
      settings.neural_rendering = 'off'
      settings.frame_warp = 'off'
    }
    if (profile.id === 'native-60-experimental') {
      // Deepened held batch: an experimental light preset must not silently
      // inherit heavy detail overrides (partial Pro-style tweaks survive the
      // majority-match console reset) or manual memory budgets that can
      // starve streaming / force shared-memory spill. Resetting to the
      // Series S defaults and Auto budgets is disclosed in the hint and
      // fully undoable (presetUndo captures every owned key).
      for (const key of Object.keys(proDetail)) settings[key] = 'default'
    }
    for (const key of pins) delete settings[key]
    const launch: Partial<LaunchOptions> = parity
      ? { ...fg.launch }
      : {
          ...fg.launch,
          console: profile.console,
          resolution: profile.resolution,
          prepareMode: 'full',
          lazyPipelines: false,
          asyncCompute: true,
        }
    if (profile.id === 'native-60-experimental') {
      // Auto memory budgets (no invented fixed caps), default DLSS model
      // preset (heavy M/L models cost frame time on RTX 20/30), diagnostics
      // off for scored runs, and a minimized launcher so background-app
      // headroom is not spent on the launcher itself. All undoable.
      launch.streamBudget = null
      launch.cardBudget = null
      launch.keptMipsMb = null
      launch.mipBias = null
      launch.dlssPreset = 'default'
      launch.gpuCrashDiagnostics = false
      launch.autoMinimize = true
      // Owner v0.1.32 video: output stayed 2560x1440 (internal 720p) with
      // VRAM over budget + shared spill and busiest CPU thread at 100%.
      // An inherited ultrawide flag can keep display-size output alive, so
      // the experimental preset owns it explicitly (disclosed, undoable).
      launch.ultrawide = false
    }
    if (!parity && profile.perfOverlay) launch.perfOverlay = true
    if (!parity) {
      // Deterministic pacing: a preset must not inherit tearing/VSync from
      // whatever the player had before, or frame times feel unstable.
      launch.vsync = profile.vsync
      launch.allowTearing = false
    }
    return { ...profile, launch, settings }
  })
}

function gpuName(): string {
  return (state.hardware?.gpu ?? '').toLowerCase()
}

function vramGb(): number {
  const bytes = state.hardware?.vramBytes
  return bytes && bytes > 0 ? bytes / 2 ** 30 : 0
}

/** Honest per-GPU warnings shown beside the presets. English source strings. */
export function gpuWarnings(): string[] {
  if (state.hardwarePending || !state.hardware) return []
  const name = gpuName()
  const vram = vramGb()
  const warnings: string[] = []
  if (/2060/.test(name) && !/2060\s*super/.test(name) && vram > 0 && vram <= 6.5) {
    warnings.push('RTX 2060 6 GB: VRAM headroom is very limited. Safe 2060 enables 2x frame generation, which costs extra VRAM; turn it off in Graphics/F10 if you see VRAM pressure or stutter.')
  }
  const [outW, outH] = (state.config.launch.resolution ?? '').split('x').map(Number)
  if (/2060/.test(name) && outW * outH > 1920 * 1080) {
    warnings.push('Output above 1920x1080 on an RTX 2060-class card is heavy: measured VRAM over budget with shared-memory spill and low native frame rate. Balanced 2060 Super (1920x1080) is the recommended starting point; keep higher output only if your benchmark report shows VRAM within budget.')
  }
  if (/3060/.test(name) && vram > 0 && vram <= 8.5) {
    warnings.push('RTX 3060 8 GB: this variant has less VRAM than the 12 GB model, so Balanced 3060 is not recommended.')
  }
  const maker = vendor(state.hardware)
  if (/gtx|geforce (9|10)\d\d/.test(name)) {
    warnings.push('GTX cards have no supported compatibility path in this build. Potato cannot fix that; an RTX 20-series or newer card is needed.')
  }
  if (/rx\s*5[0-9]{3}|radeon vii|vega/.test(name)) {
    warnings.push('RDNA 1 and older AMD cards have no supported compatibility path in this build. Potato cannot fix that; an RX 6000-series (RDNA 2) or newer card is needed.')
  }
  if (maker === 'amd') {
    warnings.push('AMD support is experimental in this build. Start with the recommended preset and include a benchmark report if it crashes.')
  } else if (maker === 'intel') {
    warnings.push('Intel GPUs are unsupported and untested in this build. Ultra Low cannot fix a missing compatibility path.')
  } else if (maker === 'unknown') {
    warnings.push('This GPU was not recognized and is unsupported until tested. Ultra Low cannot fix a missing compatibility path.')
  }
  return warnings
}

/**
 * The preset S.B.T recommends for the detected GPU, or undefined while the
 * hardware is still being detected. This is a starting point, not a promise
 * of any frame rate.
 */
export function recommendedPreset() {
  if (state.hardwarePending || !state.hardware) return undefined
  const presets = graphicsPresets()
  const pick = (id: string) => presets.find(item => item.id === id)
  const name = gpuName()
  const vram = vramGb()
  const maker = vendor(state.hardware)
  if (maker === 'intel' || maker === 'unknown') return pick('potato')
  if (maker === 'amd') {
    // AMD is experimental: never recommend Quality/Series X automatically.
    if (vram > 0 && vram <= 8.5) return pick('potato')
    if (vram > 12.5) return pick('balanced-3060')
    return pick('balanced-2060-super')
  }
  // Cap opened to 60 with smart frame generation in v0.1.29 at the owner's
  // request so native frames are no longer limited to 30 by the preset;
  // owner A/B measurement decides whether this stays the recommendation.
  if (/2060\s*super/.test(name)) return pick('balanced-2060-super')
  if (/2060/.test(name)) return pick(vram > 6.5 ? 'balanced-2060-super' : 'safe-2060')
  if (/3060/.test(name)) return pick(vram > 0 && vram <= 8.5 ? 'balanced-2060-super' : 'balanced-3060')
  if (/3050|1660|1650|1060|1070|1080/.test(name)) return pick(vram >= 7.5 ? 'safe-2060' : 'potato')
  if (/4060/.test(name)) return pick('balanced-3060')
  if (/4070|4080|4090|5070|5080|5090|3080|3090/.test(name)) return pick(vram >= 11.5 ? 'quality' : 'balanced')
  if (vram > 0 && vram <= 6.5) return pick('potato')
  if (vram > 0 && vram <= 8.5) return pick('safe-2060')
  if (vram > 12.5) return pick('quality')
  return pick('balanced')
}

// Frame generation is independently adjustable and runtime availability can
// change, so it does not decide the match. The console profile and output
// resolution a preset sets do.
export function matchesPreset({ launch, settings }: GraphicsPreset): boolean {
  if (state.hardwarePending) return false
  if (launch.console && state.config.launch.console !== launch.console) return false
  if (launch.resolution && state.config.launch.resolution !== launch.resolution) return false
  if (launch.ultrawide !== undefined && state.config.launch.ultrawide !== launch.ultrawide) return false
  return Object.entries(settings).every(([key, value]) =>
    key === 'frame_generation' || key === 'frame_generator' || settingValue(key) === value)
}

export function needsMoreVram(id: string): boolean {
  const bytes = state.hardware?.vramBytes
  return id === 'ps5-pro' && bytes != null && bytes > 0 && bytes < 11.5 * 2 ** 30
}

export function applyPreset({ launch, settings }: GraphicsPreset, label?: string): void {
  if (Object.keys(launch).length) {
    Object.assign(state.config.launch, launch)
    void saveConfig(Object.keys(settings).length ? undefined : label).catch(() => undefined) // saveConfig reports the error.
  }
  void applyPresetSettings(settings, label)
}

export function applyPresetSettings(settings: Values, label?: string): Promise<void> {
  if (!Object.keys(settings).length) return Promise.resolve()
  for (const [key, value] of Object.entries(settings)) {
    state.pendingSettingWrites[key] = value
    if (value === 'default') delete state.values[key]
    else state.values[key] = value
  }
  return flushSettingWrites(label)
}

let historyEntry: { profile: string; dataDir: string; id?: string; undo?: GraphicsPreset } | undefined

export function clearPresetHistory(): void {
  historyEntry = undefined
}

export function presetHistory(currentId?: string) {
  if (currentId && state.settingsLoaded) {
    const { activeProfile: profile, paths: { dataDir } } = state.config
    if (historyEntry?.profile !== profile || historyEntry?.dataDir !== dataDir) {
      historyEntry = { profile, dataDir, id: currentId }
    } else historyEntry.id = currentId
  }
  if (historyEntry?.profile === state.config.activeProfile && historyEntry?.dataDir === state.config.paths.dataDir) {
    return historyEntry
  }
}

// Capture only keys owned by that action, including missing INI overrides.
export function presetUndo(edit: GraphicsPreset): GraphicsPreset {
  const launch = state.config.launch
  return {
    launch: Object.fromEntries(Object.keys(edit.launch).map(key => [key, launch[key as keyof LaunchOptions]])),
    settings: Object.fromEntries(Object.keys(edit.settings).map(key => [key, settingValue(key, 'saved')])),
  }
}

export function applyWithUndo(edit: GraphicsPreset, label: string, tier?: string): void {
  if (state.hardwarePending || !state.settingsLoaded || state.editingProfile) return
  const undo = presetUndo(edit)
  const id = tier ?? presetHistory()?.id ?? graphicsPresets().find(matchesPreset)?.id
  if (state.config.activeProfile === 'Default') forkDefaultProfile()
  historyEntry = { profile: state.config.activeProfile, dataDir: state.config.paths.dataDir, id, undo }
  applyPreset(edit, label)
  views.refreshSettingsViewPreservingFocus()
}

export function applyConsoleProfile(id: string): void {
  if (!['series-s', 'series-x', 'ps5-pro'].includes(id)) return
  applyWithUndo(consoleProfileEdit(id), t('Console profile'))
}

/**
 * A preset also owns the console profile, so applying one from PS5 Pro first
 * clears the Pro detail overrides exactly like the console selector does.
 * Undo therefore restores the console, resolution and every owned key.
 */
export function presetEdit(id: string): GraphicsPreset | undefined {
  const preset = graphicsPresets().find(item => item.id === id)
  if (!preset) return undefined
  if (!preset.launch.console) return { launch: { ...preset.launch }, settings: { ...preset.settings } }
  const consoleEdit = consoleProfileEdit(preset.launch.console)
  return {
    launch: { ...consoleEdit.launch, ...preset.launch },
    settings: { ...consoleEdit.settings, ...preset.settings },
  }
}

export function applyGraphicsPreset(id: string): void {
  const preset = graphicsPresets().find(item => item.id === id)
  const edit = presetEdit(id)
  if (preset && edit) applyWithUndo(edit, t(preset.label), id)
}

/** Safe Mode: Ultra Low, full preparation, and every known black-screen /
 * crash variable switched off (frame generation unlocker, INT8, native
 * mods, async compute, performance overlay) with GPU crash diagnostics on,
 * so a black screen or sudden exit can be isolated in one launch. */
export function safeModeEdit(): GraphicsPreset {
  const edit = presetEdit('ultra-low')!
  return {
    launch: {
      ...edit.launch,
      perfOverlay: false,
      prepareMode: 'full',
      lazyPipelines: false,
      asyncCompute: false,
      vsync: true,
      allowTearing: false,
      useMfgUnlocker: false,
      dlssInt8: 'off',
      disableNativeMods: true,
      gpuCrashDiagnostics: true,
    },
    settings: { ...edit.settings, frame_generation: 'off', frame_generator: 'off' },
  }
}

/** Name of the backup profile created by the last Safe Mode apply. */
export const safeModeState = { backupProfile: '' }

export function undoGraphicsPreset(): void {
  const entry = presetHistory()
  if (!entry?.undo || state.editingProfile) return
  for (const key of presetOverrides()) delete entry.undo.settings[key]
  applyPreset(entry.undo, t('Undo'))
  entry.undo = undefined
  views.refreshSettingsViewPreservingFocus()
}

export function experimentalOverrides(): string[] {
  // A Pro profile can have extra overrides. Keep its curated detail intact.
  const pro = activeConsoleProfile() === 'ps5-pro'
  return [...state.definitions.values()]
    .filter(({ advanced, key }) => advanced && settingValue(key) !== 'default' && !(pro && settingValue(key) === proDetail[key]))
    .map(def => def.key)
}

export function resetExperimental(): void {
  const settings = Object.fromEntries(experimentalOverrides().map(key => [key, 'default']))
  applyPreset({ launch: {}, settings }, t('Reset'))
  views.refreshSettingsViewPreservingFocus()
}
