//! A local, opt-in report. Never send logs, paths or settings in the issue URL.
mod redact;
#[cfg(test)]
mod tests;

use crate::{
    Config, Launcher, Reply, budget, hardware,
    process::{self, Kind, Line, crash::Crash},
    runtimes, settings, updater,
};
use redact::Redactor;
use serde::Serialize;
use std::{collections::VecDeque, fmt::Write, path::Path};
use tauri::{State, async_runtime};

// The bug-report URL is built by `release_config::issue_url` from the
// configured S.B.T repository only, and opened through `open_link`
// ("report-issue"). It carries fixed template text only; the diagnostics
// report itself is copied locally for the user to review and paste.

const MAX_LINES: usize = 100;
const MAX_LINE_BYTES: usize = 4096;
const SOURCE_BYTES: usize = 12 * 1024;
const REPORT_BYTES: usize = 48 * 1024;
const UNKNOWN: &str = "unknown";

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Category {
    Launcher,
    Game,
    Shaders,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Level {
    Info,
    Warn,
    Error,
}

// Keep stdout/stderr for older clients. Category identifies the product source.
#[derive(Clone, Serialize)]
pub(crate) struct LogEvent<'a> {
    #[serde(flatten)]
    line: &'a Line,
    category: Category,
    level: Level,
}

impl<'a> LogEvent<'a> {
    pub(crate) fn new(line: &'a Line, kind: Kind, failed: bool) -> Self {
        let text = line.text.trim_start();
        let trace = text
            .split_once(' ')
            .filter(|(stamp, _)| {
                stamp.ends_with('Z') && stamp.starts_with(|c: char| c.is_ascii_digit())
            })
            .map_or(text, |(_, rest)| rest.trim_start());
        let mut fields = trace.split_whitespace();
        let first = fields.next().unwrap_or("").trim_matches(['[', ']', ':']);
        let target = fields.next().unwrap_or("");
        let category = if line.source == "launcher" || kind == Kind::Profile {
            Category::Launcher
        } else if kind == Kind::Shaders
            || matches!(
                first,
                "PROGRESS" | "programs" | "containers" | "DXIL" | "replaced"
            )
            || target.starts_with("larp_shader")
            || target.starts_with("larp_gpu::shader")
            || target.starts_with("larp_gpu::pipeline")
        {
            Category::Shaders
        } else {
            Category::Game
        };
        // Tracing sends informational messages to stderr as well.
        let level = if failed
            || first.eq_ignore_ascii_case("error")
            || first.eq_ignore_ascii_case("fatal")
            || text.contains("panicked at ")
            || text.starts_with("Reading process output:")
            || text.starts_with("LLVM ERROR:")
            || text.starts_with("larp: unhandled exception ")
            || text.starts_with("larp: host GPU failure:")
            || text.starts_with("larp: windows commit limit reached")
            || text.starts_with("larp: unimplemented import ")
        {
            Level::Error
        } else if first.eq_ignore_ascii_case("warn")
            || first.eq_ignore_ascii_case("warning")
            || text.starts_with("larp: first-chance exception ")
            || (line.source == "launcher"
                && (text.starts_with("Skipped ") || text.contains(" is missing.")))
        {
            Level::Warn
        } else {
            Level::Info
        };
        Self {
            line,
            category,
            level,
        }
    }
}

// launcher.log combines sessions and loses the operation kind. Retain bounded
// tails at the event producer so a busy source cannot evict another's errors.
#[derive(Clone, Default)]
pub(crate) struct History {
    lines: [VecDeque<String>; 3],
    crash: Option<Crash>,
}

impl History {
    pub(crate) fn last_crash(&self) -> Option<&Crash> {
        self.crash.as_ref()
    }

    pub(crate) fn record(&mut self, events: &[LogEvent<'_>], crash: Option<&Crash>) {
        if let Some(crash) = crash {
            self.crash = Some(crash.clone());
        }
        for event in events {
            let lines = &mut self.lines[event.category as usize];
            if lines.len() == MAX_LINES {
                lines.pop_front();
            }
            let line = event.line;
            let text = if line.text.len() > MAX_LINE_BYTES {
                "[oversized line omitted]"
            } else {
                &line.text
            };
            lines.push_back(format!("[{}] {text}", line.source));
        }
    }

    fn append_logs(&self, report: &mut String, scrub: &Redactor, count: usize) {
        for (name, lines) in ["Launcher", "Game", "Shaders"].into_iter().zip(&self.lines) {
            let _ = writeln!(report, "\n{name} (current session)");
            let mut remaining = SOURCE_BYTES;
            let mut tail = Vec::new();
            for text in lines.iter().rev().take(count.min(MAX_LINES)) {
                let line = scrub.line(text);
                if line.len() + 1 > remaining {
                    break;
                }
                remaining -= line.len() + 1;
                tail.push(line);
            }
            for line in tail.iter().rev() {
                let _ = writeln!(report, "{line}");
            }
        }
    }
}

#[tauri::command]
pub(crate) async fn build_diagnostics(
    state: State<'_, Launcher>,
    config: Config,
    lines_per_source: Option<usize>,
) -> Reply<String> {
    let base = state.base.clone();
    let history = state.runner.history.lock().unwrap().clone();
    async_runtime::spawn_blocking(move || {
        report(
            &config,
            &base,
            &history,
            lines_per_source.unwrap_or(40),
            &hardware::for_diagnostics(),
        )
    })
    .await
    .map_err(|_| "Could not build diagnostics.".to_owned())
}

// Game-folder proxy mods load beside the title executable, outside the mods
// folders, so disableNativeMods does not cover them (owner v0.1.36 startup
// crash stack ran through one). Detection only: bounded directory listing,
// names only, nothing executed or followed.
const MAX_PROXY_MODS: usize = 16;
const MAX_PROXY_SCAN: usize = 4096;

pub(crate) fn detect_proxy_mods_in(game_dir: &Path) -> Option<Vec<String>> {
    if game_dir.as_os_str().is_empty() || !game_dir.is_dir() {
        return None;
    }
    let mut found: Vec<String> = Vec::new();
    let mut push = |name: String, found: &mut Vec<String>| {
        let name = name.replace(['\r', '\n'], " ");
        if !found.contains(&name) && found.len() < MAX_PROXY_MODS {
            found.push(name);
        }
    };
    if let Ok(entries) = std::fs::read_dir(game_dir) {
        for entry in entries.take(MAX_PROXY_SCAN).flatten() {
            let is_file = entry.file_type().map(|t| t.is_file()).unwrap_or(false);
            let name = entry.file_name().to_string_lossy().into_owned();
            if is_file && name.eq_ignore_ascii_case("gta6-arabic.dll") {
                push(name, &mut found);
            }
        }
    }
    // Arabic/ subfolder: any .dll inside counts as a proxy-mod candidate.
    if let Ok(entries) = std::fs::read_dir(game_dir.join("Arabic")) {
        for entry in entries.take(MAX_PROXY_SCAN).flatten() {
            let is_file = entry.file_type().map(|t| t.is_file()).unwrap_or(false);
            let name = entry.file_name().to_string_lossy().into_owned();
            if is_file && name.to_ascii_lowercase().ends_with(".dll") {
                push(format!("Arabic/{name}"), &mut found);
            }
        }
    }
    found.sort();
    Some(found)
}

#[tauri::command]
pub(crate) fn detect_proxy_mods(config: Config) -> Vec<String> {
    detect_proxy_mods_in(&config.paths.game_dir).unwrap_or_default()
}

fn proxy_mods_line(game_dir: &Path) -> String {
    match detect_proxy_mods_in(game_dir) {
        None => "Game-folder proxy mods: unknown (game folder not set or not found)".to_owned(),
        Some(names) if names.is_empty() => "Game-folder proxy mods: none detected".to_owned(),
        Some(names) => format!(
            "Game-folder proxy mods: {} (native-mods-off does not disable these)",
            names.join(", ")
        ),
    }
}

fn runtime_version<'a>(build: Option<&str>, launcher_build: &str, version: &'a str) -> &'a str {
    // Only a paired release stamp identifies the runtime's release version.
    if build == Some(launcher_build) && launcher_build != "dev" {
        version
    } else {
        UNKNOWN
    }
}

pub(crate) fn startup_gpu_lines(hw: &hardware::Hardware) -> Vec<String> {
    gpu_lines(hw, None)
}

fn gpu_lines(hw: &hardware::Hardware, scrub: Option<&Redactor>) -> Vec<String> {
    let stamp =
        |label: &str, name: &str, arch: &str, vram: Option<usize>, version: Option<&str>| {
            let name = scrub.map_or_else(|| name.replace(['\r', '\n'], " "), |s| s.line(name));
            let memory = vram.map_or_else(|| UNKNOWN.to_owned(), |v| (v >> 20).to_string());
            let driver = version.unwrap_or(UNKNOWN);
            let sep = if scrub.is_some() { "\n" } else { " | " };
            format!(
                "{label}: {name}{sep}Arch: {arch}{sep}VRAM (MiB): {memory}{sep}Driver: {driver}"
            )
        };
    let mut lines = vec![stamp(
        "GPU",
        hw.gpu.as_deref().unwrap_or(UNKNOWN),
        &hw.arch,
        hw.vram_bytes,
        hw.driver_version.as_deref().or(hw.driver.as_deref()),
    )];
    for card in &hw.additional_adapters {
        lines.push(stamp(
            "Additional GPU",
            &card.gpu,
            &hardware::architecture(Some(&card.gpu)),
            Some(card.vram_bytes),
            card.driver_version.as_deref(),
        ));
    }
    lines
}

fn report(
    config: &Config,
    base: &Path,
    history: &History,
    count: usize,
    hw: &hardware::Hardware,
) -> String {
    let scrub = Redactor::new(&config.paths, base);
    let exe = &config.paths.larp_exe;
    let root = process::runtime_dir(exe).ok();
    let build = root.as_ref().and_then(|_| updater::installed_build_id(exe));
    let launcher_build = env!("VODKA_BUILD_ID");
    let version = updater::CURRENT_VERSION;
    let runtime = runtime_version(build.as_deref(), launcher_build, version);
    let mut text = format!(
        "S.B.T diagnostics\nLauncher {version} (build {launcher_build})\nRuntime {runtime} (build {})\n\
         OS: {}\n{}\nLogical cores: {}\n",
        build.as_deref().unwrap_or(UNKNOWN),
        scrub.line(&hw.os),
        gpu_lines(hw, Some(&scrub)).join("\n"),
        hw.logical_cores,
    );
    // Never serialize Config or free-form paths. Launch choice strings must
    // pass the same allow-lists as Play. settings::load returns known choices.
    let data = &config.paths.data_dir;
    let saved = data
        .is_absolute()
        .then(|| settings::load(data).ok())
        .flatten();
    if config.validate().is_ok() {
        let opt = &config.launch;
        let fit = budget::evaluate_config_fit(
            hw,
            config,
            saved.as_ref().unwrap_or(&settings::Values::new()),
        );
        if fit.verdict != "fits" {
            let mut active = Vec::new();
            for segment in &fit.segments {
                let key = segment.id;
                let value = match key {
                    "console" => Some(&opt.console),
                    "resolution" => Some(&opt.resolution),
                    _ => saved.as_ref().and_then(|s| s.get(key)),
                };
                #[cfg(target_os = "linux")]
                let value = config.linux.pins.get(key).or(value);
                active.push(match value.map_or("default", String::as_str) {
                    "on" => key.to_owned(),
                    value => format!("{key}={value}"),
                });
            }
            if fit.flagged_controls.contains(&"dlssPreset") {
                active.push(format!("dlss_preset={}", opt.dlss_preset));
            }
            if fit.flagged_controls.contains(&"dlssInt8") {
                active.push(format!("dlss_int8={}", opt.dlss_int8));
            }
            let memory = format!(
                "est. {:.1} / {:.1} GB usable on {:.1} GB",
                fit.estimated_gb, fit.budget_gb, fit.total_vram_gb
            );
            let _ = writeln!(
                text,
                "Config fit: {} ({memory} {}; active: {})",
                fit.verdict,
                fit.arch,
                active.join(", ")
            );
        }
        let launch = serde_json::json!({
            "configFit": fit,
            "console": opt.console, "resolution": opt.resolution, "rt": opt.rt,
            "dlssPreset": opt.dlss_preset, "dlssInt8": opt.dlss_int8,
            "useMfgUnlocker": opt.use_mfg_unlocker, "asyncCompute": opt.async_compute,
            "disableNativeMods": opt.disable_native_mods, "prepareMode": opt.prepare_mode,
            "vsync": opt.vsync, "allowTearing": opt.allow_tearing, "ultrawide": opt.ultrawide,
            "mipBias": opt.mip_bias, "streamBudget": opt.stream_budget, "cardBudget": opt.card_budget,
            "keptMipsMb": opt.kept_mips_mb, "subrenderWorkers": opt.subrender_workers,
            "expCbvScratchReuse": opt.exp_cbv_scratch_reuse, "expAsyncClose": opt.exp_async_close,
            "expCopySlabBins": opt.exp_copy_slab_bins, "expStreamPriority": opt.exp_stream_priority,
            "expCopyHeadroom": opt.exp_copy_headroom, "expCompatLayer": opt.exp_compat_layer,
            "engine": if opt.exp_compat_layer { "engine-b" } else { "stable" },
            "lazyPipelines": opt.lazy_pipelines,
            "gpuCrashDiagnostics": opt.gpu_crash_diagnostics,
        });
        let _ = writeln!(text, "Current launch settings: {launch}");
    } else {
        text.push_str("Current launch settings: unavailable\n");
    }
    let saved = saved.and_then(|values| serde_json::to_string(&values).ok());
    let _ = writeln!(
        text,
        "Saved game overrides: {}",
        saved.as_deref().unwrap_or(UNKNOWN)
    );
    let _ = writeln!(text, "{}", proxy_mods_line(&config.paths.game_dir));
    text.push_str("Runtime verification:\n");
    if let Some(root) = root {
        for status in runtimes::list(Some(&root)) {
            let _ = writeln!(text, "{}", status.verification());
        }
    } else {
        text.push_str("unavailable\n");
    }
    let crash = history
        .last_crash()
        .and_then(|c| serde_json::to_string(c).ok());
    let _ = writeln!(
        text,
        "Last Play failure (current session): {}",
        crash.map(|c| scrub.line(&c)).as_deref().unwrap_or("none")
    );
    history.append_logs(&mut text, &scrub, count);
    text.truncate(text.floor_char_boundary(REPORT_BYTES));
    text
}
