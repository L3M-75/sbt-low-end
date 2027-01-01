// English copy and relative costs are presentation metadata. Values, ranges,
// hardware gates and defaults always come from the native definitions.
export interface SettingCopy {
  label: string
  description?: string
  impact?: Partial<Record<'GPU' | 'VRAM' | 'CPU' | 'Latency', number>>
  tag?: string
}

export const settingCopy: Record<string, SettingCopy> = {
  console: {
    label: 'Console quality',
    description: 'The console version the game’s graphics start from. Series X adds detail over Series S.',
    impact: { GPU: 2, VRAM: 3 },
  },
  upscaler: {
    label: 'Upscaling',
    description:
      'Renders below your display resolution and rebuilds a sharp image from it. Auto picks the best method for your GPU. TAAU is the game’s own upscaler.',
    impact: { GPU: 2 },
  },
  upscaler_mode: {
    label: 'Upscaling mode',
    description:
      'Lower modes render fewer pixels for higher frame rates. DLAA renders at full resolution for the sharpest image.',
    impact: { GPU: 3, VRAM: 1 },
  },
  upscaler_sharpening: {
    label: 'Sharpness',
    description: 'Raise for crisper detail. Too high adds bright halos around edges.',
  },
  ray_reconstruction: {
    label: 'Ray Reconstruction',
    description:
      'Replaces the game’s denoisers with an AI model, giving cleaner and more stable ray-traced reflections and shadows.',
    impact: { GPU: 2, VRAM: 2 },
    tag: 'Beta',
  },
  frame_generation: {
    label: 'Frame generation',
    description:
      'Inserts generated frames between rendered ones for smoother motion. It adds some input latency, so turn it on only when the game already runs at 40 FPS or more.',
    impact: { GPU: 1, VRAM: 2, Latency: 2 },
  },
  frame_generator: {
    label: 'Frame generation type',
    description:
      'Which technology generates the frames. DLSS needs an RTX GPU. FSR and XeSS run on most GPUs.',
  },
  useMfgUnlocker: {
    label: 'Unlock frame generation',
    description:
      'Enables DLSS Frame Generation on RTX 20 and 30 series, and 3× and 4× on RTX 40 series. RTX 50 series doesn’t need it. On RTX 20 and 30 series it loads with the game, so you can turn on DLSS Frame Generation in F10 without a restart. If openNR (DLSS 5) is on, it loads only when DLSS Frame Generation is already selected. Otherwise, switching to DLSS Frame Generation needs a restart.',
  },
  reflex: {
    label: 'NVIDIA Reflex',
    description:
      'Reduces input latency by keeping the CPU from queuing frames ahead of the GPU. Boost also holds GPU clocks high, at the cost of more power.',
    impact: { Latency: 3 },
  },
  frame_warp: {
    label: 'Reflex Frame Warp',
    description:
      'Shifts each frame to your latest mouse movement just before it reaches the screen, so the camera responds faster. The edges of the screen may stretch.',
    impact: { Latency: 3 },
    tag: 'Beta',
  },
  texture_detail: {
    label: 'Texture quality',
    description: 'Lower this if you run out of VRAM. Each step halves texture resolution.',
    impact: { VRAM: 3 },
  },
  draw_scale: {
    label: 'Draw distance',
    description:
      'How far away the game draws detailed objects. Lowering it raises the frame rate, most in the city.',
    impact: { CPU: 3, GPU: 2 },
  },
  crowd_density: {
    label: 'Pedestrian density',
    description: 'Fewer pedestrians reduce CPU load in busy areas.',
    impact: { CPU: 2 },
  },
  traffic_density: {
    label: 'Traffic density',
    description: 'Fewer vehicles reduce CPU load in busy areas.',
    impact: { CPU: 2 },
  },
  motion_blur: { label: 'Motion blur', description: 'Blurs fast camera movement. Turn off for the clearest image and a small frame-rate gain.', impact: { GPU: 1 } },
  depth_of_field: {
    label: 'Depth of field',
    description: 'Blurs whatever is outside the camera’s focus, mostly in cutscenes.',
    impact: { GPU: 1 },
  },
  vignette: { label: 'Vignette', description: 'Darkens the corners of the screen.' },
  aim_vignette: {
    label: 'Aim and speed vignette',
    description: 'Darkens the corners while you aim or drive fast.',
  },
  dark_edges: {
    label: 'Dark screen edges',
    description: 'Darkens the borders of the image. If the edges look blocky with this off, turn it back on.',
  },
  heat_haze: { label: 'Heat haze', description: 'Shimmer above hot roads and engines.', impact: { GPU: 1 } },
  neural_rendering: {
    label: 'Neural Rendering',
    description: 'AI-enhanced lighting for RTX GPUs. Uses a lot of performance and VRAM.',
    impact: { GPU: 3, VRAM: 3 },
    tag: 'DLSS 5',
  },
  neural_rendering_scale: {
    label: 'Neural Rendering resolution',
    description: 'Lower values raise the frame rate, with softer lighting detail.',
  },
  display_mode: { label: 'Display mode', description: 'Alt+Enter switches between them in game.' },
  resolution: { label: 'Resolution', description: 'Output resolution. Lower values raise the frame rate and save VRAM. Auto follows the console profile.', impact: { GPU: 3, VRAM: 2 } },
  ultrawide: {
    label: 'Ultrawide',
    description: 'Fills 21:9 and wider displays instead of adding black bars.',
  },
  vsync: {
    label: 'VSync',
    description: 'Matches frames to the display’s refresh rate to prevent tearing. Adds input latency.',
    impact: { Latency: 2 },
  },
  frame_rate: {
    label: 'Frame rate limit',
    description: 'A steady lower limit feels smoother than an unstable higher frame rate. 120 adds CPU load.',
    impact: { CPU: 2 },
  },
  gamma: { label: 'Gamma', description: 'Adjusts mid-tone brightness in SDR. Higher values look darker.' },
  hdr: { label: 'HDR', description: 'Turn on HDR in Windows display settings first.' },
  hdr_peak_brightness: {
    label: 'Peak brightness',
    description: 'Set to your display’s maximum brightness. Too high clips highlights to white.',
  },
  hdr_paper_white: { label: 'HUD brightness', description: 'Brightness of the HUD, menus and subtitles.' },
  hdr_black_level: {
    label: 'Black level',
    description: 'Lower for deeper blacks. Raise if dark areas lose detail.',
  },
  hdr_brightness: { label: 'Picture brightness', description: 'Overall picture brightness in HDR.' },
  perfOverlay: { label: 'Performance overlay', description: 'Shows FPS and frame time in game. Press F9 to cycle the compact overlay, the full overlay and Off.' },
  panel_scale: { label: 'Performance overlay size', description: 'Scales the F9 performance overlay.' },
  perf_alerts: { label: 'Performance alerts', description: 'Warns when memory or shader compilation slows the game. F11 dismisses or toggles the advisor.' },
  hidePipelineBanner: {
    label: 'Shader progress bar',
    description: 'Shows progress while the game compiles shaders in the background.',
  },
  nativeAim: {
    label: 'Raw mouse aim',
    description: 'Aims with direct mouse input, without controller-style acceleration.',
  },
  aimSensitivity: { label: 'Aim sensitivity', description: 'Mouse aim speed when raw mouse aim is on. The [ and ] keys adjust it in game.' },
  sensitivity: {
    label: 'Weapon wheel sensitivity',
    description: 'Camera speed in menus and the weapon wheel, and when raw mouse aim is off.',
  },
  invertY: { label: 'Invert Y axis', description: 'Reverses vertical mouse movement.' },
  menuMouse: { label: 'Mouse cursor in menus', description: 'Click menus and drag the map with the mouse. In game, F6 locks or unlocks the mouse cursor; the mouse starts captured for aiming.' },
  wheelWeaponSwitch: { label: 'Scroll wheel switches weapons', description: 'Scroll wheel cycles weapons on foot and in the weapon wheel.' },
  keybinds: { label: 'Key bindings', description: 'Change the keyboard and mouse bindings for gameplay actions.' },
  prompts: { label: 'Button icons', description: 'Which button icons the game shows.' },
  nativeActions: { label: 'Extra PC keys', description: 'Adds dedicated PC keys for actions a controller shares on one button, such as headlights and diving.' },
  autoPadLayout: {
    label: 'Match controller layout',
    description: 'Keeps keyboard keys in step with the controller layout chosen in game.',
  },
  keyboardDriving: {
    label: 'Keyboard vehicle controls',
    description: 'PC-style controls for driving and flying. F5 toggles them in game.',
  },
  vehicleAutoCenter: {
    label: 'Vehicle camera auto-center',
    description:
      'Recenters the vehicle camera after you stop moving the mouse. Console uses the original timing. F8 toggles it in game.',
  },
  sprintMode: {
    label: 'Sprint input',
    description:
      'How the Sprint key is sent to the game. Match your in-game controller layout.',
  },
  dsInput: {
    label: 'PlayStation controller input',
    description: 'Auto works for most controllers. Choose SDL if yours isn’t detected.',
  },
  dsTriggers: {
    label: 'Adaptive triggers',
    description: 'DualSense trigger resistance. Strong matches the PS5 version.',
  },
  dsHaptics: {
    label: 'Haptic feedback',
    description: 'Detailed DualSense vibration. Requires a USB connection.',
  },
  dsLightbar: { label: 'Light bar', description: 'Game changes the color with what happens on screen.' },
  left_stick_sensitivity: {
    label: 'Left stick sensitivity',
    description: 'Below 100% also lowers the top movement speed.',
  },
  left_stick_curve: {
    label: 'Left stick response',
    description: 'Quadratic gives finer control near the center of the stick.',
  },
  right_stick_sensitivity: {
    label: 'Right stick sensitivity',
    description: 'Below 100% also lowers the top turn speed.',
  },
  right_stick_curve: {
    label: 'Right stick response',
    description: 'Quadratic gives finer control near the center of the stick.',
  },
  gameLanguage: { label: 'Game language', description: 'Language used inside the game. This is separate from the launcher language.' },
  skipIntro: { label: 'Skip intro videos', description: 'Skips the intro videos when the game starts.' },
  first_person: {
    label: 'First-person view',
    description: 'Plays on foot and in vehicles from first person. F7 switches views in game.',
  },
  first_person_fov: { label: 'First-person field of view', description: 'Wider or narrower camera view in first person.' },
  weatherFix: {
    label: 'Dynamic weather fix',
    description: 'Turn on if the weather stops changing.',
    tag: 'Beta',
  },
  rain_fix: {
    label: 'Rain fix override (F10)',
    description: 'The in-game F10 override is active. Reset it to use Rain fix above.',
  },
  rainFix: {
    label: 'Rain fix',
    description:
      'Restores missing rain in free roam. Mission weather is not changed. The F10 menu can change this in game.',
    tag: 'Beta',
  },
  ultimateEdition: { label: 'Ultimate Edition', description: 'Turn on if you own it.' },
  viceCityPack: { label: 'Vice City Pack', description: 'Turn on if you own it.' },
  language: { label: 'Language', description: 'Launcher language. English is the default; Arabic switches the whole interface to right-to-left.' },
  uiScale: { label: 'Interface size', description: 'Size of the launcher interface text and controls.' },
  theme: { label: 'Theme', description: 'Color theme of the launcher. The S.B.T green theme is the default.' },
  autoMinimize: { label: 'While playing', description: 'The launcher comes back when you quit the game.' },
  rememberWindowState: { label: 'Remember window size', description: 'Reopens the launcher at the same window size and maximized state.' },
  desktopShortcut: {
    label: 'Desktop shortcut',
    description: 'Starts the game directly, without opening the launcher.',
  },
  version: { label: 'Version', description: 'Check GitHub Releases for a newer S.B.T, read what is new, then choose Download & install, Later, or Skip this version. You can also install an earlier version.' },
  gameDir: { label: 'Game', description: 'Choose the folder where your game already is. S.B.T only saves this path; your game files stay where they are and are never copied or bundled.' },
  larpExe: { label: 'S.B.T core', description: 'Path to the S.B.T core from your installation.' },
  dataDir: { label: 'Saves and settings', description: 'Where S.B.T keeps your saves and settings.ini.' },
  cacheDir: { label: 'Shader cache', description: 'Compiled shaders. Keep it on a fast SSD.' },
  bindings: {
    label: 'Key bindings file',
    description: 'Optional. Leave empty to use the bindings set in Controls.',
  },
  dlssPreset: {
    label: 'DLSS preset',
    description: 'Selects the DLSS AI model. Each preset trades sharpness against stability differently.',
  },
  dlssInt8: {
    label: 'DLSS INT8 acceleration',
    description:
      'Runs DLSS faster on RTX 20 and 30 series, and enables DLSS Frame Generation there without the unlocker. Performance gains more speed, with a small loss in image quality.',
    impact: { GPU: 2 },
  },
  upscaler_sharpener: {
    label: 'Sharpening filter',
    description: 'RCAS looks most natural. CAS brings out fine detail. NIS sharpens edges hardest.',
  },
  frame_warp_reach: {
    label: 'Frame Warp reach',
    description: 'The most the camera can shift in one frame. Above 1.9° the screen edges can blur.',
  },
  scaling_mode: { label: 'Render scale', description: 'Render resolution when upscaling is TAAU.' },
  taa: { label: 'Temporal anti-aliasing', description: 'Smooths jagged edges by blending several frames.' },
  motion_blur_scale: { label: 'Motion blur strength' },
  asyncCompute: {
    label: 'Async compute',
    description:
      'Runs some GPU work in parallel for a higher frame rate. Turn off if the graphics driver crashes.',
    impact: { GPU: 2 },
  },
  subrenderWorkers: {
    label: 'Rendering threads',
    description: 'How many CPU threads prepare frames for the GPU.',
    impact: { CPU: 3 },
  },
  prepareMode: {
    label: 'Shader preparation',
    description:
      'How many shaders S.B.T compiles before the game starts. Full prevents the most stutter. Fast starts sooner but stutters more.',
  },
  lazyPipelines: {
    label: 'Compile shaders on demand',
    description: 'Starts faster, but each new area stutters the first time you see it.',
  },
  gpuCrashDiagnostics: {
    label: 'GPU crash diagnostics',
    description: 'Records extra detail for crash reports. Slightly lowers the frame rate.',
  },
  expCbvScratchReuse: {
    label: 'Experimental: CBV scratch reuse',
    description: 'Test alone on the same route and compare ms per native frame and tails. Off by default; it worsened streaming tails when measured before.',
  },
  expAsyncClose: {
    label: 'Experimental: async command-list close',
    description: 'Test alone on the same route and compare ms per native frame and tails. Off by default; it worsened streaming tails when measured before.',
  },
  expCopySlabBins: {
    label: 'Experimental: copy slab bins',
    description: 'Test alone on the same route and compare ms per native frame, tails and VRAM. Off by default; it lowered VRAM but worsened streaming tails when measured before.',
  },
  expStreamPriority: {
    label: 'Experimental: streaming translator priority',
    description: 'Test alone on the same driving route: does the road/texture completion keep up at speed, and do ms per native frame and tails hold? Off by default.',
  },
  expCopyHeadroom: {
    label: 'Copy placement headroom',
    description: 'Off by default (v0.1.35 crash fix) for stability; turn on only if the report shows zero shared-memory spill.',
  },
  expCompatLayer: {
    label: 'Experimental: complete compatibility layer',
    description: 'One master switch for the v0.1.37 experimental compatibility bundle and Engine B second engine (direct upload/memory path, isolated engine-b cache/settings/saves; may crash on some drivers). Off = stable engine. On = same-route A/B; compare ms per native frame, 1% low, streaming completion, zero VRAM spill and crashes, then keep it only if it wins. Risky ENG-0004 switches are not bundled.',
  },
  cardBudget: { label: 'VRAM limit', description: 'How much VRAM the game may use.' },
  streamBudget: {
    label: 'Texture streaming budget',
    description: 'Limits memory for streamed textures. Auto gives the best quality.',
  },
  keptMipsMb: { label: 'Texture cache', description: 'Extra VRAM reserved for textures.' },
  mipBias: {
    label: 'Texture LOD bias',
    description: 'Negative values sharpen distant textures. Too low causes shimmering.',
  },
  dstorageCacheGb: {
    label: 'DirectStorage cache size',
    description: 'Disk space for decompressed game data, which speeds up loading.',
  },
  allowTearing: {
    label: 'Allow tearing',
    description:
      'With VSync off, shows frames as soon as they’re ready for the lowest latency. Needed for G-SYNC and FreeSync.',
  },
  sync_interval: {
    label: 'Sync interval',
    description: 'With VSync on, 2 shows a new frame every second refresh. This only sets the frame rate when the limit is off.',
  },
  directional_shadow_quality: { label: 'Sun shadows', description: 'Quality of shadows cast by the sun.' },
  global_illumination_quality: { label: 'Global illumination', description: 'Quality of indirect light bouncing around the scene.' },
  water_quality: { label: 'Water', description: 'Quality of water surfaces and waves.' },
  reflection_quality: { label: 'Reflections', description: 'Quality of reflections on shiny surfaces.' },
  mirror_quality: { label: 'Mirrors', description: 'Quality of mirrors and vehicle mirrors.' },
  particle_quality: { label: 'Particles', description: 'Quality and amount of particles like smoke and sparks.' },
  tree_quality: { label: 'Trees', description: 'Quality and detail of trees.' },
  grass_lod: { label: 'Grass distance', description: 'How far away grass stays detailed.' },
  lod_scale: { label: 'Object distance', description: 'How far away objects stay detailed. Lower saves performance.' },
  tex_lod_scale_global: { label: 'Texture distance', description: 'How far away textures stay sharp.' },
  texture_quality: { label: 'Engine texture quality', description: 'Engine-side texture quality level.' },
  local_shadow_quality: { label: 'Local light shadows', description: 'Quality of shadows from lamps and other local lights.' },
  volumetrics_quality: { label: 'Fog and light shafts', description: 'Quality of fog and light shafts.' },
  experimental: {
    label: 'Engine overrides',
    description: 'Console engine settings never tested on PC. They can cause rendering errors.',
  },
  mfgUnlocker: { label: 'Frame generation unlocker DLL', description: 'Leave blank to use the built-in frame generation unlocker file.' },
  shaderReplace: { label: 'Shader replacements folder', description: 'Leave blank to use the bundled shader-replace folder.' },
  palette: { label: 'Palette Studio', description: 'Fine-tune every launcher color, or copy the theme as CSS tokens.' },
  autoRuntimes: { label: 'Install runtimes automatically', description: 'Downloads the components your GPU and settings need, such as DLSS or FSR frame generation, before you play.' },
  motion_blur_limit: { label: 'Motion blur limit', description: 'Caps how strong motion blur can get.' },
  dsTriggerStrength: { label: 'Trigger Strength', description: 'How strongly the DualSense triggers resist your fingers.' },
  driverProfile: {
    label: 'NVIDIA driver profile',
    description:
      'Writes the recommended shader settings to the NVIDIA driver. Windows asks for administrator approval.',
  },
}
