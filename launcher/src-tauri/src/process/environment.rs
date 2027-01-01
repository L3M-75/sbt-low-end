use super::*;

pub(super) const RAW_MOUSE_THREAD: &str = "LARP_MOUSE_RAW_THREAD";

/// The ray tracing mode every launch passes as `LARP_RT`, whatever the stored
/// `launch.rt` says (the config loader normalizes it to this too). PC Setup
/// reads it to describe the mode the game actually runs with.
pub(crate) const LAUNCH_RT: &str = "hardware";

// A manual uninstall can leave the backup and INI beside the restored
// loader. Only read contents when the two nonempty files are the same size.
pub(super) fn different_loaders(game_dir: &Path) -> std::io::Result<bool> {
    let original = game_dir.join("amd_fidelityfx_loader_xbox_original.dll");
    let active = game_dir.join("amd_fidelityfx_loader_xbox.dll");
    let (a, b) = (original.metadata()?, active.metadata()?);
    if !a.is_file() || !b.is_file() || a.len() == 0 || b.len() == 0 {
        return Ok(false);
    }
    if a.len() != b.len() {
        return Ok(true);
    }
    let (mut original, mut active) = (File::open(original)?, File::open(active)?);
    let (mut left, mut right) = ([0; 8192], [0; 8192]);
    let mut remaining = a.len();
    while remaining > 0 {
        let n = remaining.min(left.len() as u64) as usize;
        original.read_exact(&mut left[..n])?;
        active.read_exact(&mut right[..n])?;
        if left[..n] != right[..n] {
            return Ok(true);
        }
        remaining -= n as u64;
    }
    Ok(false)
}

/// TrueKeys needs WM_INPUT on the game window (#250). Its INI can survive an
/// uninstall, and the original loader may have been renamed before the replacement
/// was installed. Require all three files before changing the Play child.
pub(super) fn apply_truekeys_compat(
    child: &mut Command,
    kind: Kind,
    game_dir: &Path,
    user_value: Option<&std::ffi::OsStr>,
) -> bool {
    if kind != Kind::Play || user_value.is_some() || game_dir.as_os_str().is_empty() {
        return false;
    }
    if !game_dir.join("truekeys.ini").is_file() || !different_loaders(game_dir).unwrap_or(false) {
        return false;
    }
    child.env(RAW_MOUSE_THREAD, "0");
    true
}

/// The F9/F10 overlays' language hint from the launcher's language. Arabic
/// in the launcher (or an Arabic system with `auto`) starts the overlays in
/// Arabic; anything else leaves the variable unset, so the overlays keep
/// their saved choice or their Arabic first-run default. The launcher's
/// own English default is not an explicit choice, so it is never forced
/// over the overlays.
pub(super) fn overlay_language_env(language: &str) -> Option<&'static str> {
    let arabic = language == "ar"
        || (language == "auto"
            && config::system_language().is_some_and(|system| {
                system
                    .split(['-', '_'])
                    .next()
                    .is_some_and(|code| code.eq_ignore_ascii_case("ar"))
            }));
    arabic.then_some("ar")
}

pub(super) fn overlay_theme_env(theme: &config::Theme) -> String {
    let mut parts = Vec::with_capacity(1 + theme.colors.len());
    parts.push(theme.preset.clone());
    for (key, value) in &theme.colors {
        parts.push(format!("{key}={value}"));
    }
    parts.join(";")
}

/// The `LARP_*` variables `prepare_command` sets (or leaves unset on purpose) from the
/// launcher's settings. The settings page's own launch keys (`SETTINGS` entries with an `env`,
/// such as `LARP_RESOLUTION`) are managed too, through [`is_managed_larp_env`].
#[cfg(windows)]
pub(super) const MANAGED_LARP_ENV_KEYS: &[&str] = &[
    "LARP_LOG",
    "LARP_GAME_DIR",
    "LARP_CACHE_DIR",
    "LARP_SHADER_REPLACE",
    "LARP_DATA_DIR",
    "LARP_DLSS_PATH",
    "LARP_FSR_PATH",
    "LARP_XESS_PATH",
    "LARP_STREAMLINE_DIR",
    "LARP_MNK_BINDINGS",
    "LARP_OVERLAY_THEME",
    "LARP_OVERLAY_LANGUAGE",
    "LARP_XESS_FG",
    "LARP_MFG_UNLOCKER",
    "LARP_DLSS_PRESET",
    "LARP_DLSS_INT8",
    "LARP_DLSS_INT8_DIR",
    "LARP_DLSS_INT8_FG",
    "LARP_OWNED",
    "LARP_RT",
    "LARP_SUBRENDER_WORKERS",
    "LARP_LAZY_PIPELINES",
    "LARP_PERF_OVERLAY",
    "LARP_HIDE_PIPELINE_BANNER",
    "LARP_GAME_LANGUAGE",
    "LARP_ULTRAWIDE",
    "LARP_MODS_DIR",
    "LARP_NO_TEARING",
    "LARP_VSYNC",
    "LARP_ASYNC_COMPUTE",
    "LARP_WEATHER_FIX",
    "LARP_RAIN_FIX",
    "LARP_DS_TRIGGERS",
    "LARP_DS_HAPTICS",
    "LARP_DS_TRIGGER_STRENGTH",
    "LARP_DS_LIGHTBAR",
    "LARP_MIP_BIAS",
    "LARP_KEPT_MIPS_MB",
    "LARP_DSTORAGE_CACHE_GB",
    "LARP_CBV_SCRATCH_REUSE",
    "LARP_ASYNC_CLOSE",
    "LARP_COPY_SLAB_BINS",
    "LARP_THIN_PRIORITY",
    "LARP_COPY_ADMIT_RESERVE_MB",
    "LARP_BG_ECORES",
    "LARP_AUDIO_ASYNC",
    "LARP_AUDIO_MMCSS",
    "LARP_BARRIER_MERGE",
    "LARP_COALESCE_SENDS",
    "LARP_COALESCE_LIST_BARRIERS",
    "LARP_COALESCE_MIXED_BARRIERS",
    "LARP_HEAP_COALESCE",
    "LARP_COPY_SLAB_REUSE",
    "LARP_DSTORAGE_STARVATION_GUARD",
    "LARP_DSTORAGE_PRIORITY",
    "LARP_DRIVER_CACHE_WARM",
    "LARP_SUBMIT_AHEAD",
    "LARP_COMPILER_GUARD",
    "LARP_OPT_VIEW_MIRROR",
    "LARP_OPT_RELEASE_HELD",
    "LARP_TEXTURE_AT_CACHE",
    "LARP_ENGINE",
    "LARP_OBJECT_DIRECT",
    "LARP_HEAP_DIRECT",
    "LARP_FED_DIRECT",
];

/// v0.1.37 experimental complete compatibility layer bundle: curated
/// existing layer switches applied together only when the player turns the
/// master switch on. Most are already default-on in the engine and are set
/// explicitly so an inherited kill-switch cannot silently disable part of
/// the layer; the real deltas are audio MMCSS, DirectStorage priority
/// matching translators, forced driver-cache warm, and submit-ahead.
/// The ENG-0004 switches (CBV scratch reuse, async close, copy slab bins,
/// streaming priority, copy headroom) are deliberately NOT bundled: owner
/// A/B showed them together worse, so they stay individual opt-ins.
/// AMER-inspired additions (MorizBrasco/amer v7.0.3, GPL-3.0; ideas only,
/// no code copied): descriptor view-mirror and release-held fast paths and
/// the bounded texture-lookup cache cut recording CPU, and a 256 MiB
/// kept-mip ceiling leaves long-session VRAM headroom (an explicit player
/// kept-mips setting still wins, it is applied after the bundle).
/// Second engine ("Engine B", owner-directed after AMER/Suspect dual-engine
/// comparison): the same S.B.T binary on its alternate direct
/// upload/memory engine path -- buffer objects, fed heap and fed slabs
/// written in place in CPU-mapped card memory instead of queued copy-queue
/// uploads. It is not AMER Native or Suspect Native/Darner code. Engine B
/// runs with isolated cache/data directories (see build_for_adapter), so
/// its shader cache, settings and saves never mix with the stable engine;
/// turning the master switch off returns to the stable engine instantly.
/// Direct mapped-card-memory writes may crash on some drivers; that risk
/// is the point of the experimental A/B and crash reports record the
/// engine via LARP_ENGINE.
pub(super) const COMPAT_LAYER_ENV: &[(&str, &str)] = &[
    ("LARP_BG_ECORES", "1"),
    ("LARP_AUDIO_ASYNC", "1"),
    ("LARP_AUDIO_MMCSS", "1"),
    ("LARP_BARRIER_MERGE", "1"),
    ("LARP_COALESCE_SENDS", "1"),
    ("LARP_COALESCE_LIST_BARRIERS", "1"),
    ("LARP_COALESCE_MIXED_BARRIERS", "1"),
    ("LARP_HEAP_COALESCE", "1"),
    ("LARP_COPY_SLAB_REUSE", "1"),
    ("LARP_DSTORAGE_STARVATION_GUARD", "1"),
    ("LARP_DSTORAGE_PRIORITY", "match"),
    ("LARP_DRIVER_CACHE_WARM", "1"),
    ("LARP_SUBMIT_AHEAD", "1"),
    ("LARP_COMPILER_GUARD", "1"),
    ("LARP_OPT_VIEW_MIRROR", "1"),
    ("LARP_OPT_RELEASE_HELD", "1"),
    ("LARP_TEXTURE_AT_CACHE", "1"),
    ("LARP_KEPT_MIPS_MB", "256"),
    ("LARP_ENGINE", "engine-b"),
    ("LARP_OBJECT_DIRECT", "1"),
    ("LARP_HEAP_DIRECT", "1"),
    ("LARP_FED_DIRECT", "1"),
];

/// A `LARP_*` variable (its name in upper case) the launcher owns: cleared before each launch
/// so a value from an earlier run or the launcher's own environment cannot leak into this one.
/// Any other `LARP_*` variable is a user's diagnostic or tuning override and passes through.
#[cfg(windows)]
pub(crate) fn is_managed_larp_env(upper_name: &str) -> bool {
    MANAGED_LARP_ENV_KEYS.contains(&upper_name)
        || SETTINGS
            .iter()
            .filter_map(|def| def.env)
            .any(|key| key.eq_ignore_ascii_case(upper_name))
}

pub(super) const NATIVE_MODS_OVERRIDE: &str = "LARP_NO_MODS";

#[cfg(all(windows, test))]
pub(super) fn prepare_command(config: &Config, root: &Path, kind: Kind) -> Result<Command> {
    prepare_command_for_adapter(config, root, kind, std::env::var_os("LARP_WARP").as_deref())
}
#[cfg(all(windows, test))]
pub(super) fn prepare_command_for_adapter(
    config: &Config,
    root: &Path,
    kind: Kind,
    warp: Option<&std::ffi::OsStr>,
) -> Result<Command> {
    prepare_command_for_gpu(config, root, kind, warp, || Some("ampere".into()))
}

#[cfg(all(windows, test))]
pub(super) fn prepare_command_for_gpu(
    config: &Config,
    root: &Path,
    kind: Kind,
    warp: Option<&std::ffi::OsStr>,
    nvidia_arch: fn() -> Option<String>,
) -> Result<Command> {
    build_for_adapter(
        &LaunchContext,
        config,
        root,
        kind,
        true,
        LaunchAdapter {
            warp,
            display: None,
            nvidia_arch,
        },
    )
}

#[cfg(target_os = "linux")]
pub(crate) fn dry_check(mut config: Config) -> Result<String> {
    config.validate()?;
    let ctx = LaunchContext::new(&mut config, Kind::Play)?;
    configure_for_vendor(&mut config, Kind::Play, crate::hardware::detect().vendor_id)?;
    let root = config.paths.larp_exe.parent().unwrap();
    let child = build(
        &ctx,
        &config,
        root,
        Kind::Play,
        ctx.inherited("LARP_WARP"),
        false,
        None,
    )?;
    ctx.preflight(&child, true)
}

pub(super) fn build(
    ctx: &LaunchContext,
    config: &Config,
    root: &Path,
    kind: Kind,
    warp: Option<&std::ffi::OsStr>,
    write: bool,
    display: Option<(u32, u32)>,
) -> Result<Command> {
    build_for_adapter(
        ctx,
        config,
        root,
        kind,
        write,
        LaunchAdapter {
            warp,
            display,
            nvidia_arch: || {
                let hw = crate::hardware::detect();
                (hw.vendor_id == Some(0x10de)).then_some(hw.arch)
            },
        },
    )
}

struct LaunchAdapter<'a> {
    warp: Option<&'a std::ffi::OsStr>,
    display: Option<(u32, u32)>,
    nvidia_arch: fn() -> Option<String>,
}

fn build_for_adapter(
    ctx: &LaunchContext,
    config: &Config,
    root: &Path,
    kind: Kind,
    write: bool,
    adapter: LaunchAdapter<'_>,
) -> Result<Command> {
    let LaunchAdapter {
        warp,
        display,
        nvidia_arch,
    } = adapter;
    let paths = &config.paths;
    config::validate_runner_target(&paths.larp_exe)?;
    if let Some(reason) = crate::cpu::incompatibility(&paths.larp_exe) {
        anyhow::bail!(reason);
    }
    let mut child = ctx.child(config, root, kind);
    child
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    child.env("LARP_LOG", "info").env("NO_COLOR", "1");
    if let Some(language) = overlay_language_env(&config.language) {
        child.env("LARP_OVERLAY_LANGUAGE", language);
    }
    if kind == Kind::Profile {
        return Ok(child);
    }

    #[cfg(windows)]
    config::validate_path("gameDir", &paths.game_dir)?;
    config::validate_path("cacheDir", &paths.cache_dir)?;
    config::validate_path("shaderReplace", &paths.shader_replace)?;

    // Engine B (experimental bundle on) is isolated like AMER/Suspect's
    // second engine: its own cache and data (settings/saves) directories,
    // so a crashy experimental run cannot poison the stable engine's
    // shader cache or saves. Off = the stable directories, unchanged.
    let engine_b = config.launch.exp_compat_layer;
    let cache_dir = if engine_b {
        paths.cache_dir.join("engine-b")
    } else {
        paths.cache_dir.clone()
    };
    let data_dir = if engine_b && paths.data_dir.is_absolute() {
        paths.data_dir.join("engine-b")
    } else {
        paths.data_dir.clone()
    };
    if engine_b && write {
        fs::create_dir_all(&cache_dir).with_context(|| {
            format!("Creating the Engine B cache directory: {}", cache_dir.display())
        })?;
        if data_dir.is_absolute() {
            fs::create_dir_all(&data_dir).with_context(|| {
                format!("Creating the Engine B data directory: {}", data_dir.display())
            })?;
        }
    }
    // Both run and prepare-shaders open this subdirectory. A valid cache
    // root can still contain a file or an inaccessible folder named shaders.
    let shaders = config::writable_dir(&cache_dir.join("shaders"))?;
    if write {
        fs::create_dir_all(&shaders).with_context(|| {
            format!("Creating the shader cache directory: {}", shaders.display())
        })?;
    }
    child
        .env("LARP_GAME_DIR", &paths.game_dir)
        .env("LARP_CACHE_DIR", &cache_dir);
    let shader_replace = crate::pcsetup::resolve_shader_replace_dir(config, root);
    let Some(dir) = shader_replace else {
        #[cfg(target_os = "linux")]
        anyhow::bail!(
            "Missing shader-replace folder. Extract the complete Linux archive or fix Settings → Advanced → Overrides → Shader replacements folder."
        );
        #[cfg(windows)]
        anyhow::bail!(
            "Missing 'shader-replace' folder next to sbt.exe ({}). Reinstall S.B.T or restore the complete shader-replace folder.",
            root.join("shader-replace").display()
        );
    };
    child.env("LARP_SHADER_REPLACE", dir);
    let launch = &config.launch;
    if kind == Kind::Shaders {
        // Match the screen effects selected during play without requiring a writable profile.
        if data_dir.is_absolute() {
            child.env("LARP_DATA_DIR", &data_dir);
        }
        // shader_cache::pipeline_host bypasses the offline hardware host for WARP.
        // Keep software validation independent of gameplay's plugin settings.
        if (!crate::platform::WRAPPED && launch.prepare_mode != "balanced")
            || warp.is_some_and(|v| v == "1")
        {
            return Ok(child);
        }
    } else {
        // A moved game folder can leave a stale, automatically saved path (#311).
        // Only a missing file should fall back. Keep reporting invalid or inaccessible paths.
        let saved_bindings = !paths.bindings.as_os_str().is_empty()
            && paths
                .bindings
                .try_exists()
                .context("Checking the key bindings file (Settings → Launcher → Folders → Key bindings file)")?;
        if saved_bindings {
            config::validate_path("bindings", &paths.bindings)
                .context("Key bindings file (Settings → Launcher → Folders → Key bindings file)")?;
        }
        let data = config::data_dir(&data_dir)?;
        child.env("LARP_DATA_DIR", data);
        let bindings_file = if saved_bindings {
            Some(paths.bindings.clone())
        } else if ctx.inherited("LARP_MNK_BINDINGS").is_some() {
            None
        } else if !write {
            Some(crate::bindings::resolve_path(
                Path::new(""),
                &paths.game_dir,
                &paths.data_dir,
                root,
            ))
        } else {
            // A stale saved path falls back just like an unset one (#311).
            crate::bindings::write_resolved(
                Path::new(""),
                &paths.game_dir,
                &paths.data_dir,
                root,
                None,
                |file| {
                    if !file.is_file()
                        && let Err(err) = crate::bindings::create_defaults(file)
                    {
                        // A simultaneous editor save may have created it first.
                        if !file.is_file() {
                            return Err(err);
                        }
                    }
                    Ok(file.to_owned())
                },
            )
            .ok()
        };
        if let Some(bindings) = bindings_file {
            child.env("LARP_MNK_BINDINGS", bindings);
        }
        child.env("LARP_OVERLAY_THEME", overlay_theme_env(&config.theme));
    }

    // Balanced looks up Play's warm manifest before checking previously drawn shaders.
    // It hashes these environment values, including explicit defaults like LARP_RT.
    // The offline host skips presentation plugins and the title's mod loader.
    let dlss_dir = resolve_runtime_dir(root, &paths.game_dir, "dlss", "nvngx_dlss.dll")
        .unwrap_or_else(|| root.join("dlss"));
    let fsr_dir = resolve_runtime_dir(
        root,
        &paths.game_dir,
        "fsr",
        "amd_fidelityfx_loader_dx12.dll",
    )
    .unwrap_or_else(|| root.join("fsr"));
    let xess_dir = resolve_runtime_dir(root, &paths.game_dir, "xess", "libxess.dll")
        .or_else(|| resolve_runtime_dir(root, &paths.game_dir, "xess", "libxess_fg.dll"))
        .unwrap_or_else(|| root.join("xess"));
    let streamline_dir =
        resolve_runtime_dir(root, &paths.game_dir, "streamline", "sl.interposer.dll");
    child
        .env(
            "LARP_DLSS_PATH",
            ctx.inherited("LARP_DLSS_PATH")
                .unwrap_or(dlss_dir.as_os_str()),
        )
        .env(
            "LARP_FSR_PATH",
            ctx.inherited("LARP_FSR_PATH")
                .unwrap_or(fsr_dir.as_os_str()),
        )
        .env(
            "LARP_XESS_PATH",
            ctx.inherited("LARP_XESS_PATH")
                .unwrap_or(xess_dir.as_os_str()),
        );
    let streamline_dir = ctx
        .inherited("LARP_STREAMLINE_DIR")
        .or_else(|| streamline_dir.as_deref().map(Path::as_os_str));
    if let Some(dir) = streamline_dir {
        child.env("LARP_STREAMLINE_DIR", dir);
    }
    let saved_settings = if data_dir.is_absolute() {
        settings::load(&data_dir).unwrap_or_default()
    } else {
        Values::new()
    };
    let choice = FrameGenChoice::resolve(|key| ctx.inherited(key), &saved_settings);
    if kind == Kind::Play
        && let Some(rate) = choice.xess
    {
        child.env("LARP_XESS_FG", rate.to_string());
    }
    let runtime = dlss_fg_runtime(launch, streamline_dir.is_some(), choice, nvidia_arch);
    let mfg = match resolve_mfg_unlocker(root, &paths.game_dir, launch, runtime) {
        Ok(path) => path,
        // A stale optional DLL path must not block offline preparation, or
        // Play when DLSS frame generation is only kept ready for F10.
        Err(error) if kind == Kind::Play && choice.starts_dlss() => return Err(error),
        Err(_) => None,
    };
    if let Some(ref path) = mfg {
        child.env("LARP_MFG_UNLOCKER", path);
        if write && kind == Kind::Play {
            mark_mfg_menu_seen(root);
        }
    } else if runtime == DlssFg::Int8 {
        child.env("LARP_DLSS_INT8_FG", "1");
    }
    // With Auto and Ultrawide the game fills the display at its own size and
    // applies uw-options.ini. A requested size would replace both.
    let output = if launch.resolution != DEFAULT {
        Some(launch.resolution.as_str())
    } else if crate::hardware::ultrawide_display(launch.ultrawide, display).is_some() {
        None
    } else {
        let size = crate::hardware::default_resolution(&launch.console, display);
        (size != crate::hardware::default_resolution(&launch.console, None)).then_some(size)
    };
    if let Some(output) = output {
        let resolution = SETTINGS.iter().find(|def| def.key == "resolution").unwrap();
        child.env(resolution.env.unwrap(), output);
    }
    // The INT8 proxy and Unlocker both hook NGX. Never load them together,
    // including when the user selected INT8 upscaling with Ada 3x/4x.
    if launch.dlss_int8 != "off" && mfg.is_none() {
        let dir = resolve_runtime_dir(root, &paths.game_dir, "dlss-int8", "dlssg_sm86.dll")
            .unwrap_or_else(|| root.join("dlss-int8"));
        child
            .env("LARP_DLSS_INT8", &launch.dlss_int8)
            .env("LARP_DLSS_INT8_DIR", dir);
    }
    child
        .env("LARP_RT", LAUNCH_RT)
        .env("LARP_ULTRAWIDE", if launch.ultrawide { "1" } else { "0" });
    // Optional mods never block shader preparation or Play. A missing
    // custom folder is reported in Mods and can be cleared there.
    if kind == Kind::Play || !crate::platform::WRAPPED {
        if launch.disable_native_mods {
            child.env(NATIVE_MODS_OVERRIDE, "1");
        } else if let Ok(Some(dir)) = crate::mods::extra_dir(config) {
            child.env("LARP_MODS_DIR", dir);
        }
    }
    if let Some(bias) = launch.mip_bias {
        child.env("LARP_MIP_BIAS", bias.to_string());
    }
    // GPU crash diagnostics: the engine's device-removed data (DRED) switch,
    // set only when on. Not managed: a `LARP_D3D12_DRED` a user set by hand
    // is a diagnostic override and still reaches the game with this off.
    if launch.gpu_crash_diagnostics {
        child.env("LARP_D3D12_DRED", "1");
        // Same diagnostic opt-in also collects the CPU/GPU/wait split the
        // benchmark report parses (card queue time, layer calls, waits).
        // Off by default: the capture itself costs frame time, so normal
        // play and performance measurement stay capture-free.
        child.env("LARP_CARD_TIMES", "1");
    }
    // ENG-0004 experimental switches: opt-in only, set only when the player
    // enabled that single A/B option. Never default-on: each worsened
    // streaming p99 when measured (lessons.md ENG-0004).
    if launch.exp_cbv_scratch_reuse {
        child.env("LARP_CBV_SCRATCH_REUSE", "1");
    }
    if launch.exp_async_close {
        child.env("LARP_ASYNC_CLOSE", "1");
    }
    if launch.exp_copy_slab_bins {
        child.env("LARP_COPY_SLAB_BINS", "1");
    }
    // v0.1.34 streaming-completion A/B switches (owner evidence: delayed
    // texture/road completion at driving speed, flat native FPS). Existing
    // engine flags, opt-in only, one at a time; never preset-enabled.
    if launch.exp_stream_priority {
        // Translator threads at ABOVE_NORMAL within the streaming cap
        // (thin.rs PriorityMode::AboveNormal) instead of demand-only boost.
        child.env("LARP_THIN_PRIORITY", "above");
    }
    if launch.exp_compat_layer {
        for (key, value) in COMPAT_LAYER_ENV {
            child.env(key, value);
        }
    }
    if launch.exp_copy_headroom {
        // v0.1.35 crash fix: v0.1.34 shipped this default-on at 256 MiB,
        // leaving too little VRAM beside copy placement on weak cards
        // (spill/crash risk). Now opt-in and clamped to a safer 512 MiB
        // reserve; existing saved-on configs get the safer value too.
        child.env("LARP_COPY_ADMIT_RESERVE_MB", "512");
    }
    // Auto inherits both overrides, including a disabled HID reader. Native
    // wins over SDL in the runtime, so reset that preference when requesting
    // SDL. Auto mode still allows HID fallback if SDL cannot open the pad.
    // `LARP_SDL` (`0` keeps SDL3.dll unloaded, for triage of a pad crash) is
    // set by hand and never set or cleared here, as with `LARP_SDL_PATH`:
    // managing it would clear it before every launch.
    match launch.ds_input {
        PlayStationInput::Auto => {}
        PlayStationInput::Native => {
            child
                .env("LARP_DUALSENSE", "native")
                .env("LARP_DS_SDL", "0");
        }
        PlayStationInput::Sdl => {
            child.env("LARP_DUALSENSE", "auto").env("LARP_DS_SDL", "1");
        }
    }
    if !crate::platform::WRAPPED && kind == Kind::Shaders {
        return Ok(child);
    }

    if launch.dlss_preset != DEFAULT {
        child.env("LARP_DLSS_PRESET", &launch.dlss_preset);
    }
    let owned = [
        (launch.ultimate_edition, "9PN4LLBR8RCH"),
        (launch.vice_city_pack, "9PLVSSH8849X"),
    ]
    .into_iter()
    .filter_map(|(owned, id)| owned.then_some(id))
    .collect::<Vec<_>>();
    if !owned.is_empty() {
        child.env("LARP_OWNED", owned.join(","));
    }

    if launch.subrender_workers == 0 {
        child.env_remove("LARP_SUBRENDER_WORKERS");
    } else {
        child.env("LARP_SUBRENDER_WORKERS", launch.subrender_workers.to_string());
    }
    child
        .env(
            "LARP_LAZY_PIPELINES",
            if launch.lazy_pipelines { "1" } else { "0" },
        )
        .env(
            "LARP_PERF_OVERLAY",
            if launch.perf_overlay { "1" } else { "0" },
        );
    if launch.hide_pipeline_banner {
        child.env("LARP_HIDE_PIPELINE_BANNER", "1");
    }
    if !launch.game_language.is_empty() && launch.game_language != "auto" {
        child.env("LARP_GAME_LANGUAGE", &launch.game_language);
    }
    if !launch.allow_tearing {
        child.env("LARP_NO_TEARING", "1");
    }
    if launch.vsync {
        child.env("LARP_VSYNC", "1");
    }
    if !launch.async_compute {
        child.env("LARP_ASYNC_COMPUTE", "0");
    }
    if launch.weather_fix {
        child.env("LARP_WEATHER_FIX", "1");
    }
    if kind == Kind::Play && launch.rain_fix {
        child.env("LARP_RAIN_FIX", "1");
    } else {
        child.env_remove("LARP_RAIN_FIX");
    }
    // DualSense: left unset when on, so they turn on only while a PlayStation
    // pad is connected (`1` would force the PS5 rumble curve on Xbox pads too).
    if !launch.ds_triggers {
        child.env("LARP_DS_TRIGGERS", "0");
    }
    if !launch.ds_haptics {
        child.env("LARP_DS_HAPTICS", "0");
    }
    if matches!(
        launch.ds_trigger_strength.as_str(),
        "strong" | "medium" | "weak" | "off"
    ) {
        child.env("LARP_DS_TRIGGER_STRENGTH", &launch.ds_trigger_strength);
    }
    if launch.ds_lightbar != "dynamic" && !launch.ds_lightbar.is_empty() {
        child.env("LARP_DS_LIGHTBAR", &launch.ds_lightbar);
    }
    if let Some(mb) = launch.kept_mips_mb {
        child.env("LARP_KEPT_MIPS_MB", mb.to_string());
    }
    if let Some(cap) = launch.dstorage_cache_gb {
        child.env("LARP_DSTORAGE_CACHE_GB", cap.to_string());
    }

    if kind == Kind::Shaders {
        return Ok(child);
    }
    ctx.play(&mut child, config);
    child.args(["--console", &launch.console]);
    for (flag, value) in [
        ("--stream-budget", launch.stream_budget),
        ("--card-budget", launch.card_budget),
    ] {
        if let Some(value) = value {
            child.arg(flag).arg(value.to_string());
        }
    }
    child.arg("--");
    if launch.skip_intro {
        child.arg("-skipToIIS");
    }
    Ok(child)
}

#[cfg(all(windows, test))]
mod sdl_switch_tests {
    use super::*;

    /// `LARP_SDL=0` rules SDL out of a pad crash from the user's own
    /// environment: no input mode sets or removes it, and the launcher does
    /// not clear it as one of its own.
    #[test]
    fn larp_sdl_triage_switch_passes_through_every_input_mode() {
        const KEY: &str = "LARP_SDL";
        assert!(!is_managed_larp_env(KEY), "{KEY} must reach the game when set by hand");
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("launcher");
        let game = temp.path().join("game");
        fs::create_dir_all(&game).unwrap();
        fs::write(game.join(GAME_EXE), b"exe").unwrap();
        let mut config = Config {
            paths: config::Paths {
                game_dir: game,
                larp_exe: root.join("vodka.exe"),
                data_dir: temp.path().join("data"),
                cache_dir: temp.path().join("cache"),
                ..Default::default()
            },
            ..Default::default()
        };
        for mode in [PlayStationInput::Auto, PlayStationInput::Native, PlayStationInput::Sdl] {
            config.launch.ds_input = mode;
            for kind in [Kind::Play, Kind::Shaders] {
                let child = prepare_command(&config, &root, kind).unwrap();
                assert!(
                    !child.get_envs().any(|(key, _)| key.eq_ignore_ascii_case(KEY)),
                    "{KEY} named by the launch in {mode:?} for {kind:?}"
                );
            }
        }
    }
}
