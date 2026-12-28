//! Manage the core's two native search locations and VISE's independent loader.
//! Only rename files discovered in a fresh scan. Never load a mod into the launcher.

use std::{
    collections::{HashMap, HashSet},
    env, fs,
    io::{self, Read},
    path::{Component, Path, PathBuf},
};

use anyhow::{Context, Result, bail, ensure};
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::config::Config;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModList {
    pub folders: Vec<ModFolder>,
    pub mods: Vec<ModEntry>,
    pub vise: Option<Vise>,
    pub community: Vec<CommunityInstall>,
    pub no_mods: bool,
    pub warnings: Vec<String>,
    pub load_report: Option<LoadReport>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadReport { pub loaded: usize, pub failed: usize, pub no_mods: bool }

/// A catalog feature installed under mods/community/<feature>/ — hub apps
/// (.exe: Oden, MeerabHub, CarsVIMod, Handling) and the documented .rar
/// (modsdk fix) live here, not in the dll/asi scan.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommunityInstall {
    pub feature: String,
    pub path: PathBuf,
    pub kind: String, // "hub" (.exe) | "archive" (.rar)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModFolder {
    pub path: PathBuf,
    pub exists: bool,
    pub default: bool,
    pub from_env: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModEntry {
    pub name: String,
    pub path: PathBuf,
    pub folder: PathBuf,
    pub kind: String,
    pub enabled: bool,
    pub size: u64,
    pub conflict: bool,
    pub shadowed: bool,
    pub via_vice_hook: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Vise {
    pub dir: PathBuf,
    pub enabled: bool,
    pub can_toggle: bool,
    pub plugins_dir: PathBuf,
    pub scripts_dir: PathBuf,
    pub watch: bool,
    pub plugins: Vec<ViseItem>,
    pub scripts: Vec<ViseItem>,
}

#[derive(Debug, Serialize)]
pub struct ViseItem {
    pub name: String,
    pub enabled: bool,
    pub size: u64,
    pub conflict: bool,
    #[serde(skip)]
    path: PathBuf,
}

fn safe_name(name: &str) -> bool {
    let stem = name
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end()
        .to_ascii_uppercase();
    !name.is_empty()
        && !name.ends_with(['.', ' '])
        && !name.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|'])
        && !name.chars().any(char::is_control)
        && !matches!(
            stem.as_str(),
            "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
        )
        && !["COM", "LPT"].iter().any(|prefix| {
            stem.strip_prefix(prefix).is_some_and(|rest| {
                matches!(
                    rest,
                    "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                )
            })
        })
}

#[cfg(windows)]
fn is_reparse_point(attributes: u32) -> bool {
    attributes & 0x400 != 0 // FILE_ATTRIBUTE_REPARSE_POINT, including junctions
}

// symlink_metadata also sees dangling links, which must never count as free names.
fn metadata(path: &Path) -> Result<Option<fs::Metadata>> {
    let meta = match fs::symlink_metadata(path) {
        Ok(meta) => meta,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e).with_context(|| format!("Checking {}", path.display())),
    };
    #[cfg(windows)]
    let linked = {
        use std::os::windows::fs::MetadataExt;
        is_reparse_point(meta.file_attributes())
    };
    #[cfg(not(windows))]
    let linked = meta.is_symlink();
    ensure!(
        !linked,
        "Linked paths cannot be managed: {}",
        path.display()
    );
    Ok(Some(meta))
}

/// Check each ancestor before descending. Missing directories are allowed only for
/// the fixed default folder and safe relative VISE folders, which Open can create.
fn check_dir(dir: &Path) -> Result<bool> {
    ensure!(
        dir.is_absolute() && dir.parent().is_some(),
        "Choose a local folder, not a drive root"
    );
    #[cfg(windows)]
    ensure!(
        matches!(dir.components().next(), Some(Component::Prefix(p)) if matches!(p.kind(), std::path::Prefix::Disk(_))),
        "Choose a local drive path"
    );
    for part in dir.components() {
        match part {
            Component::Prefix(_) | Component::RootDir => (),
            Component::Normal(name) if name.to_str().is_some_and(safe_name) => (),
            _ => bail!("Unsafe folder path: {}", dir.display()),
        }
    }
    let ancestors: Vec<_> = dir.ancestors().collect();
    for path in ancestors.into_iter().rev() {
        let Some(meta) = metadata(path)? else {
            return Ok(false);
        };
        ensure!(meta.is_dir(), "{} is not a directory", path.display());
    }
    Ok(true)
}

fn runner(config: &Config) -> Result<&Path> {
    let exe = &config.paths.larp_exe;
    let dir = exe.parent().context("Choose the S.B.T core in Settings → Launcher → Folders first.")?;
    ensure!(
        check_dir(dir)?
            && exe
                .file_name()
                .and_then(|s| s.to_str())
                .is_some_and(safe_name)
            && exe
                .extension()
                .is_some_and(|s| s.eq_ignore_ascii_case("exe"))
            && metadata(exe)?.is_some_and(|m| m.is_file()),
        "Select an existing runner executable"
    );
    crate::config::validate_runner_target(exe)?;
    Ok(dir)
}

fn runtime_folder(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "d3d12"
            | "dlss"
            | "dlss-int8"
            | "fsr"
            | "mfg"
            | "streamline"
            | "xess"
            | "shader-replace"
            | "runtimes"
            | "runtime"
            | "system32"
            | "syswow64"
            | "winsxs"
    )
}

fn runtime_file(name: &str) -> bool {
    let name = name.to_ascii_lowercase();
    name.ends_with(".exe")
        || matches!(
            name.as_str(),
            "sdl3.dll"
                | "vise_core.dll"
                | "xinput1_4.dll"
                | "d3d12core.dll"
                | "mfgunlocker.dll"
                | "kernel32.dll"
                | "ntdll.dll"
                | "user32.dll"
        )
        || ["nvngx_dlss", "libxess", "sl.", "amd_fidelityfx_"]
            .iter()
            .any(|prefix| name.starts_with(prefix) && name.ends_with(".dll"))
}

/// The core loads every DLL in the selected folder. Apply the same checks to
/// inherited environment values, selections and saved paths immediately before launch.
pub fn validate_extra_dir(config: &Config, path: &Path) -> Result<PathBuf> {
    ensure!(check_dir(path)?, "Choose an existing mods folder");
    let resolved = path.canonicalize()?;
    let paths = &config.paths;
    let runner_dir = paths.larp_exe.parent().filter(|p| p.is_absolute());
    let is_default = runner_dir.is_some_and(|dir| {
        let default = dir.join("mods");
        check_dir(&default).is_ok_and(|exists| exists)
            && default.canonicalize().is_ok_and(|p| p == resolved)
    });
    let inside =
        |p: &Path| p.is_absolute() && p.canonicalize().is_ok_and(|p| resolved.starts_with(p));
    for var in [
        "SystemRoot",
        "WINDIR",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "ProgramW6432",
        "ProgramData",
    ] {
        if let Some(root) = env::var_os(var) {
            ensure!(
                !inside(Path::new(&root)),
                "Choose a user mods folder outside system directories"
            );
        }
    }
    let reserved = resolved
        .ancestors()
        .filter_map(Path::file_name)
        .filter_map(|p| p.to_str())
        .any(|s| {
            runtime_folder(s)
                || matches!(
                    s.to_ascii_lowercase().as_str(),
                    "windows" | "program files" | "program files (x86)" | "programdata"
                )
        });
    ensure!(
        !reserved
            && ![&paths.data_dir, &paths.cache_dir, &paths.shader_replace]
                .iter()
                .any(|p| inside(p))
            && !config.launch.mfg_unlocker.parent().is_some_and(inside),
        "Choose a dedicated mods folder outside runtime, data and system folders"
    );
    ensure!(
        (is_default || (!inside(&paths.game_dir) && !runner_dir.is_some_and(inside)))
            && !paths.game_dir.canonicalize().is_ok_and(|p| p == resolved),
        "Choose a separate mods folder outside the runner and game directories"
    );
    for entry in fs::read_dir(path)? {
        let entry = entry?;
        let name = entry
            .file_name()
            .into_string()
            .map_err(|_| anyhow::anyhow!("Invalid file name in mods folder"))?;
        let (base, _) = loaded_name(&name);
        ensure!(
            !runtime_file(base),
            "Choose a dedicated mods folder without runtime files or executables ({name})"
        );
        if native_kind(base).is_some() {
            ensure!(
                safe_name(base) && metadata(&entry.path())?.is_some_and(|m| m.is_file()),
                "Invalid mod file: {name}"
            );
        }
    }
    Ok(path.to_owned())
}

fn resolve_extra(config: &Config, inherited: Option<PathBuf>) -> Result<Option<PathBuf>> {
    let selected = &config.paths.mods_dir;
    let dir = if selected.as_os_str().is_empty() {
        inherited.filter(|p| !p.as_os_str().is_empty())
    } else {
        Some(selected.clone())
    };
    dir.map(|dir| validate_extra_dir(config, &dir)).transpose()
}

pub fn extra_dir(config: &Config) -> Result<Option<PathBuf>> {
    resolve_extra(config, env::var_os("LARP_MODS_DIR").map(PathBuf::from))
}

fn loaded_name(name: &str) -> (&str, bool) {
    match name.rsplit_once('.') {
        Some((base, suffix))
            if suffix.eq_ignore_ascii_case("off") || suffix.eq_ignore_ascii_case("disabled") =>
        {
            (base, false)
        }
        _ => (name, true),
    }
}

fn ext_is(name: &str, ext: &str) -> bool {
    Path::new(name)
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case(ext))
}

fn native_kind(name: &str) -> Option<&'static str> {
    ["dll", "asi"].into_iter().find(|k| ext_is(name, k))
}

/// VISE accepts a .disabled subdirectory as well as locally parked .off files.
/// A single logical name with multiple copies has no unambiguous toggle.
fn scan(dir: &Path, vise_ext: Option<&str>) -> Result<Vec<ViseItem>> {
    let mut items = Vec::new();
    let mut counts = HashMap::new();
    for parked in [false, true] {
        if parked && vise_ext.is_none() {
            break;
        }
        let folder = if parked {
            dir.join(".disabled")
        } else {
            dir.to_owned()
        };
        if !check_dir(&folder)? {
            continue;
        }
        for entry in fs::read_dir(&folder)? {
            let entry = entry?;
            let Ok(file) = entry.file_name().into_string() else {
                continue;
            };
            let (name, active) = loaded_name(&file);
            let supported = match vise_ext {
                Some(ext) => ext_is(name, ext),
                None => native_kind(name).is_some(),
            };
            if (parked && !active) || !supported || !safe_name(name) {
                continue;
            }
            let path = entry.path();
            let meta =
                metadata(&path)?.context("Mod disappeared during scan. Refresh the list.")?;
            if !meta.is_file() {
                continue;
            }
            *counts.entry(name.to_lowercase()).or_insert(0_usize) += 1;
            items.push(ViseItem {
                name: name.into(),
                enabled: active && !parked,
                path,
                size: meta.len(),
                conflict: false,
            });
        }
    }
    for item in &mut items {
        item.conflict = counts[&item.name.to_lowercase()] > 1;
    }
    items.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(items)
}

fn native_folders(
    config: &Config,
    extra: Result<Option<PathBuf>>,
    warnings: &mut Vec<String>,
) -> Vec<ModFolder> {
    let mut folders = Vec::new();
    match extra {
        Ok(Some(path)) => folders.push(ModFolder {
            path,
            exists: true,
            default: false,
            from_env: config.paths.mods_dir.as_os_str().is_empty(),
        }),
        Err(e) => warnings.push(format!("Extra mods folder: {e:#}")),
        Ok(None) => (),
    }
    if !config.paths.larp_exe.as_os_str().is_empty() {
        let default = runner(config).and_then(|dir| {
            let path = dir.join("mods");
            let exists = check_dir(&path)?;
            Ok(ModFolder {
                path,
                exists,
                default: true,
                from_env: false,
            })
        });
        match default {
            Ok(folder) => {
                if folder.exists
                    && let Some(extra) = folders.first_mut()
                    && extra
                        .path
                        .canonicalize()
                        .is_ok_and(|p| folder.path.canonicalize().as_ref().ok() == Some(&p))
                {
                    extra.default = true;
                } else {
                    folders.push(folder);
                }
            }
            Err(e) => warnings.push(format!("Default mods folder: {e:#}")),
        }
    }
    folders
}

fn native_mods(folders: &[ModFolder], warnings: &mut Vec<String>) -> Vec<ModEntry> {
    let mut mods = Vec::new();
    let mut seen = HashSet::new();
    for folder in folders {
        let items = match scan(&folder.path, None) {
            Ok(items) => items,
            Err(e) => {
                warnings.push(format!("{}: {e:#}", folder.path.display()));
                continue;
            }
        };
        // As in apps/larp/src/mods.rs, a shadowed host cannot claim ASIs here.
        let host = !seen.contains("vicehook.dll")
            && items
                .iter()
                .any(|item| item.enabled && item.name.eq_ignore_ascii_case("vicehook.dll"));
        for item in items {
            let kind = native_kind(&item.name).expect("native scan filters file extensions");
            let shadowed = item.enabled && !seen.insert(item.name.to_ascii_lowercase());
            mods.push(ModEntry {
                name: item.name,
                path: item.path,
                folder: folder.path.clone(),
                kind: kind.into(),
                enabled: item.enabled,
                size: item.size,
                conflict: item.conflict,
                shadowed,
                via_vice_hook: host && kind == "asi" && item.enabled && !shadowed,
            });
        }
    }
    mods
}

const PROXY: &str = "xinput1_4.dll";
const PROXY_OFF: &str = "xinput1_4.dll.off";
const PROXY_DISABLED: &str = "xinput1_4.dll.disabled";

fn read_optional(path: &Path, limit: u64) -> Result<Option<Vec<u8>>> {
    let Some(meta) = metadata(path)? else {
        return Ok(None);
    };
    ensure!(
        meta.is_file() && meta.len() <= limit,
        "Invalid or oversized {}",
        path.display()
    );
    let mut bytes = Vec::new();
    fs::File::open(path)?
        .take(limit + 1)
        .read_to_end(&mut bytes)?;
    ensure!(bytes.len() as u64 <= limit, "Oversized {}", path.display());
    Ok(Some(bytes))
}

fn verify_proxy(dir: &Path, path: &Path) -> Result<()> {
    // The Windows installer only tracks names, which outlive a replacement DLL.
    // Identify the actual adapter via its bootstrap export lookup and environment
    // flag (VISE adapters/xinput1_4/proxy.cpp), without executing it.
    let bytes = read_optional(path, 16 * 1024 * 1024)?.context("VISE proxy is missing")?;
    let bootstrap = b"vise_core_bootstrap\0";
    let flag: Vec<u8> = "VISE_XINPUT_NO_BOOTSTRAP\0"
        .encode_utf16()
        .flat_map(u16::to_le_bytes)
        .collect();
    ensure!(
        bytes.starts_with(b"MZ")
            && bytes.windows(bootstrap.len()).any(|s| s == bootstrap)
            && bytes.windows(flag.len()).any(|s| s == flag),
        "Cannot verify {} as the VISE proxy. It was left untouched.",
        path.display()
    );
    for (file, schema) in [
        (".vise-install-manifest.json", "vise.installer_manifest.v1"),
        (".vise-manage-manifest.json", "vise.manage-manifest.v1"),
        (".vise-stage-manifest.json", "vise.stage-manifest.v1"),
    ] {
        let Some(json) = read_optional(&dir.join(file), 4 * 1024 * 1024)? else {
            continue;
        };
        let manifest: serde_json::Value =
            serde_json::from_slice(&json).with_context(|| format!("Reading {file}"))?;
        ensure!(
            manifest["schema"] == schema,
            "Unexpected VISE manifest format in {file}"
        );
        if schema == "vise.installer_manifest.v1" {
            let tracked = manifest["installed_files"]
                .as_array()
                .context("Missing VISE installer file list")?;
            ensure!(
                tracked
                    .iter()
                    .any(|p| p.as_str().is_some_and(|p| p.eq_ignore_ascii_case(PROXY))),
                "The VISE installer does not claim this proxy"
            );
            continue;
        }
        let files = manifest["files"]
            .as_array()
            .context("Missing VISE file list")?;
        let expected = files
            .iter()
            .find(|entry| {
                entry["path"]
                    .as_str()
                    .is_some_and(|p| p.eq_ignore_ascii_case(PROXY))
            })
            .and_then(|entry| entry["sha256"].as_str())
            .context("Missing VISE proxy hash")?;
        ensure!(
            expected.eq_ignore_ascii_case(&format!("{:x}", Sha256::digest(&bytes))),
            "VISE proxy differs from {file}"
        );
    }
    Ok(())
}

fn proxy(dir: &Path) -> Result<PathBuf> {
    let mut found = None;
    for name in [PROXY, PROXY_OFF, PROXY_DISABLED] {
        let path = dir.join(name);
        if metadata(&path)?.is_some() {
            ensure!(
                found.is_none(),
                "Multiple xinput1_4 proxies are present. Resolve the conflict first."
            );
            found = Some(path);
        }
    }
    let path = found.context("VISE proxy is missing")?;
    verify_proxy(dir, &path)?;
    Ok(path)
}

fn vise_root(config: &Config) -> Result<Option<&Path>> {
    let dir = runner(config)?;
    Ok(metadata(&dir.join("vise_core.dll"))?
        .filter(|m| m.is_file())
        .map(|_| dir))
}

struct ViseConfig {
    plugins: PathBuf,
    scripts: PathBuf,
    watch: bool,
}

fn relative_dir(root: &Path, value: &str) -> Result<PathBuf> {
    ensure!(
        !value.starts_with(['/', '\\']),
        "Expected a relative VISE folder"
    );
    let mut path = root.to_owned();
    for part in value
        .split(['/', '\\'])
        .filter(|s| !s.is_empty() && *s != ".")
    {
        ensure!(
            safe_name(part) && !runtime_folder(part) && !part.eq_ignore_ascii_case(".disabled"),
            "Invalid VISE folder: {value}"
        );
        path.push(part);
    }
    ensure!(path != root, "VISE needs a subfolder");
    check_dir(&path)?;
    Ok(path)
}

// Mirror the relevant core_config.cpp keys, BOM, case and inline comment rules.
// An unsafe override must never silently redirect a toggle to the default folder.
fn vise_config(dir: &Path) -> Result<ViseConfig> {
    let bytes = read_optional(&dir.join("vise.ini"), 256 * 1024)?.unwrap_or_default();
    let ini = std::str::from_utf8(&bytes).context("vise.ini is not UTF-8")?;
    ensure!(!ini.contains('\0'), "Invalid NUL in vise.ini");
    let (mut plugins, mut scripts, mut watch) = ("plugins", "scripts", true);
    for raw in ini.trim_start_matches('\u{feff}').lines() {
        let line = raw
            .split([';', '#'])
            .next()
            .unwrap_or_default()
            .trim_ascii();
        if line.is_empty() || line.starts_with('[') {
            continue;
        }
        let (key, value) = line
            .split_once('=')
            .context("Expected key = value in vise.ini")?;
        let value = value.trim_ascii();
        match key.trim_ascii().to_ascii_lowercase().as_str() {
            "plugins_dir" => plugins = value,
            "scripts_dir" => scripts = value,
            "enable_luau_watch" => {
                watch = match value.to_ascii_lowercase().as_str() {
                    "true" | "1" => true,
                    "false" | "0" => false,
                    _ => bail!("Invalid enable_luau_watch in vise.ini"),
                }
            }
            _ => (),
        }
    }
    Ok(ViseConfig {
        plugins: relative_dir(dir, plugins)?,
        scripts: relative_dir(dir, scripts)?,
        watch,
    })
}

fn vise(config: &Config, warnings: &mut Vec<String>) -> Result<Option<Vise>> {
    let Some(dir) = vise_root(config)? else {
        return Ok(None);
    };
    let settings = vise_config(dir)?;
    let (enabled, can_toggle) = match proxy(dir) {
        Ok(path) => (path == dir.join(PROXY), true),
        Err(e) => {
            warnings.push(format!("VISE: {e:#}"));
            (false, false)
        }
    };
    let mut read = |folder: &Path, ext| match scan(folder, Some(ext)) {
        Ok(mut items) => {
            items.sort_by_key(|item| item.name.to_ascii_lowercase());
            items
        }
        Err(e) => {
            warnings.push(format!("{}: {e:#}", folder.display()));
            Vec::new()
        }
    };
    Ok(Some(Vise {
        dir: dir.to_owned(),
        enabled,
        can_toggle,
        watch: settings.watch,
        plugins: read(&settings.plugins, "asi"),
        scripts: read(&settings.scripts, "luau"),
        plugins_dir: settings.plugins,
        scripts_dir: settings.scripts,
    }))
}

pub fn list(config: &Config) -> ModList {
    let mut warnings = Vec::new();
    let folders = native_folders(config, extra_dir(config), &mut warnings);
    let mods = native_mods(&folders, &mut warnings);
    let vise = if runner(config).is_ok() {
        vise(config, &mut warnings).unwrap_or_else(|e| {
            warnings.push(format!("VISE: {e:#}"));
            None
        })
    } else {
        None
    };
    // Surface last launch's native mod load failures (core writes
    // mods-load-report.txt beside the executable).
    let mut load_report = None;
    if let Ok(root) = runner(config) {
        if let Ok(report) = fs::read_to_string(root.join("mods-load-report.txt")) {
            let (mut loaded, mut failed, mut no_mods) = (0, 0, false);
            for line in report.lines() {
                if line.starts_with("LOADED") { loaded += 1; }
                if line.starts_with("FAILED") { failed += 1; }
                if line.starts_with("NO_MODS") { no_mods = true; }
                if line.starts_with("FAILED") || line.starts_with("NO_MODS") {
                    warnings.push(format!("آخر تشغيل: مود لم يُحمَّل — {line}"));
                }
            }
            load_report = Some(LoadReport { loaded, failed, no_mods });
        }
    }
    // Old-location installs count as installed: community extractions in
    // the default AND extra mods folders, plus Handling's launcher exe
    // beside the native files (its main button opens that exe).
    let mut community = runner(config)
        .map(|root| community_installs(&root.join("mods").join("community")))
        .unwrap_or_default();
    if let Ok(Some(extra)) = extra_dir(config) {
        for install in community_installs(&extra.join("community")) {
            if !community.iter().any(|c| c.feature == install.feature) {
                community.push(install);
            }
        }
    }
    if let Ok(root) = runner(config) {
        let exe = root.join("mods").join("Handling.exe");
        if exe.is_file() && !community.iter().any(|c| c.feature == "moaath-handling") {
            community.push(CommunityInstall {
                feature: "moaath-handling".into(), path: exe, kind: "hub".into(),
            });
        }
    }
    ModList {
        folders,
        mods,
        vise,
        community,
        warnings,
        load_report,
        no_mods: env::var("LARP_NO_MODS").is_ok_and(|s| s.trim() == "1"),
    }
}

fn create_dir(dir: &Path) -> Result<()> {
    if check_dir(dir)? {
        return Ok(());
    }
    // A nested directory from vise.ini must not cause unbounded recursion.
    let ancestors: Vec<_> = dir.ancestors().collect();
    for path in ancestors.into_iter().rev() {
        if metadata(path)?.is_none() {
            fs::create_dir(path).with_context(|| format!("Creating {}", path.display()))?;
        }
    }
    ensure!(
        check_dir(dir)?,
        "Folder disappeared. Refresh and try again."
    );
    Ok(())
}

pub fn open_target(config: &Config, kind: &str) -> Result<PathBuf> {
    let dir = match kind {
        "default" => runner(config)?.join("mods"),
        "extra" => return extra_dir(config)?.context("No extra mods folder selected"),
        "plugins" | "scripts" => {
            let settings = vise_config(vise_root(config)?.context("VISE is not installed")?)?;
            if kind == "plugins" {
                settings.plugins
            } else {
                settings.scripts
            }
        }
        _ => bail!("Unknown mods folder"),
    };
    create_dir(&dir)?;
    Ok(dir)
}

// std::fs::rename can overwrite a destination created between the check and the
// move. Use the OS's no-replace operation even under the launcher's command lock.
#[cfg(windows)]
fn rename_new(from: &Path, to: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn MoveFileExW(from: *const u16, to: *const u16, flags: u32) -> i32;
    }
    let wide = |p: &Path| p.as_os_str().encode_wide().chain([0]).collect::<Vec<_>>();
    let (from, to) = (wide(from), wide(to));
    // SAFETY: both buffers are live and NUL-terminated. Zero flags disallow
    // replacement and cross-volume copies.
    if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), 0) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn rename_new(from: &Path, to: &Path) -> io::Result<()> {
    use std::{ffi::CString, os::unix::ffi::OsStrExt};
    unsafe extern "C" {
        fn renameat2(
            old_fd: i32,
            old: *const std::ffi::c_char,
            new_fd: i32,
            new: *const std::ffi::c_char,
            flags: u32,
        ) -> i32;
    }
    let from = CString::new(from.as_os_str().as_bytes())?;
    let to = CString::new(to.as_os_str().as_bytes())?;
    // SAFETY: live C strings, AT_FDCWD and RENAME_NOREPLACE.
    if unsafe { renameat2(-100, from.as_ptr(), -100, to.as_ptr(), 1) } != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(not(any(windows, target_os = "linux")))]
fn rename_new(_: &Path, _: &Path) -> io::Result<()> {
    Err(io::ErrorKind::Unsupported.into())
}

fn move_file(from: &Path, to: &Path) -> Result<()> {
    for path in [from, to] {
        ensure!(
            check_dir(path.parent().context("Missing parent folder")?)?,
            "Folder disappeared. Refresh and try again."
        );
    }
    ensure!(
        metadata(from)?.is_some_and(|m| m.is_file()),
        "File disappeared. Refresh and try again."
    );
    ensure!(metadata(to)?.is_none(), "{} already exists", to.display());
    rename_new(from, to).with_context(|| {
        format!(
            "Moving {} to {}. Close the game and refresh.",
            from.display(),
            to.display()
        )
    })
}

/// Import a user-chosen .dll/.asi into the default mods folder ("add your
/// own mod"). Never overwrites, never accepts runtime/system file names,
/// and copies via a temp name so a failed copy leaves no partial mod.
pub fn import_file(config: &Config, source: &Path) -> Result<PathBuf> {
    let name = source
        .file_name()
        .and_then(|n| n.to_str())
        .context("Choose a .dll or .asi mod file")?;
    ensure!(
        safe_name(name) && native_kind(name).is_some() && !runtime_file(name),
        "Choose a .dll or .asi mod file (not a runtime or system file)"
    );
    let meta = metadata(source)?.context("Mod file disappeared. Choose it again.")?;
    ensure!(meta.is_file(), "Choose a mod file, not a folder");
    ensure!(meta.len() <= 512 * 1024 * 1024, "Mod file is too large");
    let dir = open_target(config, "default")?;
    let target = dir.join(name);
    ensure!(
        metadata(&target)?.is_none()
            && metadata(&dir.join(format!("{name}.disabled")))?.is_none()
            && metadata(&dir.join(format!("{name}.off")))?.is_none(),
        "{name} already exists in the mods folder"
    );
    let temp = dir.join(format!(".{name}.importing"));
    ensure!(metadata(&temp)?.is_none(), "An import of {name} is already in progress");
    let copied = fs::copy(source, &temp)
        .with_context(|| format!("Copying {name} into the mods folder"))
        .and_then(|bytes| {
            ensure!(bytes == meta.len(), "Copy of {name} was incomplete");
            Ok(())
        });
    if let Err(e) = copied {
        let _ = fs::remove_file(&temp);
        return Err(e);
    }
    if let Err(e) = rename_new(&temp, &target) {
        let _ = fs::remove_file(&temp);
        return Err(e).context(format!("Installing {name} into the mods folder"));
    }
    Ok(target)
}

/// One-click catalog install from per-author packs (SBT-Mods-<author>.zip):
/// separate assets on S.B.T's own GitHub release (not in the installer; the
/// packs stay hosted on the fixed v0.1.23 release so in-launcher install
/// keeps working across launcher updates without re-attaching them to every
/// release), holding the
/// Sawalftech gallery mods with author credits in mods-pack.json. Ad
/// confirmed author permission 2026-12-24. Pack and per-archive SHA-256
/// are allowlisted here; Discord CDN links are never used. The pack is
/// cached beside the mods folder and reused after hash verification.
const MODS_PACK_BASE: &str =
    "https://github.com/L3M-75/sbt-low-end/releases/download/v0.1.23/";
struct CatalogInstall { pack: &'static str, pack_sha256: &'static str, archive: &'static str, sha256: &'static str }
fn catalog_install(feature: &str) -> Option<CatalogInstall> {
    // Mirrors mods-pack.json (author, gallery source, date, size, hash).
    let (pack, pack_sha256, archive, sha256) = match feature {
        "oden-arabic-menu" | "oden-fg" | "oden-map" | "oden-wrestling" =>
            ("SBT-Mods-Oden.zip", "69f61de06a7d404b55ceec4205e706ad094823ed6ac4ba7488e58aba24756b67", "oden-hub.zip", "515b54c4e5d4049fe269f506657ba0710e9aae2a19baae731f30001cd38d4725"),
        "moaath-handling" =>
            ("SBT-Mods-Moaath.zip", "4016a6c12a015c7e313e076a970860f248d16f14791e5bb334876607bdf07921", "moaath-handling.zip", "efb3a5a4a08fd39192516011742d8200a160546f983fc56639a82e8e99e4d238"),
        "moaath-speedometer" =>
            ("SBT-Mods-Moaath.zip", "4016a6c12a015c7e313e076a970860f248d16f14791e5bb334876607bdf07921", "moaath-speedometer.zip", "23073a1625ac439ae7ac0fb8327f6dd5ae5827655bbaf59079176d72126746ee"),
        "moaath-rpc" =>
            ("SBT-Mods-Moaath.zip", "4016a6c12a015c7e313e076a970860f248d16f14791e5bb334876607bdf07921", "moaath-vi_rpc.zip", "b15f4145fe3dae9b7ea8fa4afd144e80d28e55f137cc8326892cb45b86de4867"),
        "moaath-modsdk" =>
            ("SBT-Mods-Moaath.zip", "4016a6c12a015c7e313e076a970860f248d16f14791e5bb334876607bdf07921", "moaath-modsdk.rar", "333a762e2611c289062cb298bf21b261dd6c39cc0f7b52330fcf2f83119b309a"),
        "mohammed-merged" | "mohammed-cars" =>
            ("SBT-Mods-Mohammed.zip", "5e51df397b2f2efe284eb33703db2746b456eee26be9b7521ab997f20da44122", "mohammed-carsvimod-v1.1.1.zip", "bde3b2d3d7564185c57586ec91fad04861497cb61285551bed6cea67fa2b786c"),
        "meerab-hub" | "meerab-homestead" | "meerab-pandamart" | "meerab-cars" =>
            ("SBT-Mods-Ryu.zip", "938efa5c0e8dd0b5a8a6d739cf53818a6adf364b1dfe96a355fd00a42065a753", "ryu-meerabhub.zip", "97532d319566ffe5195c309e64677a98becdb68bd0114e39fb503904c8f26302"),
        _ => return None,
    };
    Some(CatalogInstall { pack, pack_sha256, archive, sha256 })
}

fn sha256_hex(bytes: &[u8]) -> String { format!("{:x}", Sha256::digest(bytes)) }

const CATALOG_FEATURES: &[&str] = &[
    "oden-arabic-menu", "oden-fg", "oden-map", "oden-wrestling",
    "moaath-handling", "moaath-speedometer", "moaath-rpc", "moaath-modsdk",
    "mohammed-merged", "mohammed-cars",
    "meerab-hub", "meerab-homestead", "meerab-pandamart", "meerab-cars",
];

fn find_in(dir: &Path, ext: &str, depth: usize) -> Option<PathBuf> {
    if depth > 4 { return None; }
    let mut dirs = Vec::new();
    for entry in fs::read_dir(dir).ok()?.flatten() {
        let path = entry.path();
        if path.is_file() && ext_is(&path.file_name()?.to_str()?, ext) { return Some(path); }
        if path.is_dir() { dirs.push(path); }
    }
    dirs.into_iter().find_map(|d| find_in(&d, ext, depth + 1))
}

/// Installed catalog features under mods/community/. Also recognizes hubs
/// extracted by older builds, so they show as installed instead of
/// re-offering install (which then failed: every file already existed).
fn community_installs(community: &Path) -> Vec<CommunityInstall> {
    CATALOG_FEATURES.iter().filter_map(|feature| {
        // Handling.exe is the handling mod's companion app, deployed beside
        // Handling.asi in mods/; it is not a hub, so the row must offer
        // install/repair until Handling.asi itself is in mods/.
        if *feature == "moaath-handling" { return None; }
        let dir = community.join(feature);
        if let Some(path) = find_in(&dir, "exe", 0) {
            Some(CommunityInstall { feature: feature.to_string(), path, kind: "hub".into() })
        } else {
            find_in(&dir, "rar", 0).map(|path| CommunityInstall {
                feature: feature.to_string(), path, kind: "archive".into(),
            })
        }
    }).collect()
}

/// Features sharing one hub app: installing any Oden/Meerab row extracts the
/// same .exe under that row's folder, so opening another row of the same
/// author must find it instead of claiming the mod is not installed.
fn hub_siblings(feature: &str) -> &'static [&'static str] {
    match feature {
        "oden-arabic-menu" | "oden-fg" | "oden-map" | "oden-wrestling" =>
            &["oden-arabic-menu", "oden-fg", "oden-map", "oden-wrestling"],
        "meerab-hub" | "meerab-homestead" | "meerab-pandamart" | "meerab-cars" =>
            &["meerab-hub", "meerab-homestead", "meerab-pandamart", "meerab-cars"],
        "mohammed-merged" | "mohammed-cars" => &["mohammed-merged", "mohammed-cars"],
        _ => &[],
    }
}

/// canonicalize() yields \\?\ verbatim paths on Windows; CreateProcess and
/// the shell reject or mishandle those for a plain .exe launch (the same
/// trap the updater hit with the installer), so strip the prefix first.
fn strip_verbatim(path: &Path) -> PathBuf {
    let text = path.to_string_lossy();
    if let Some(rest) = text.strip_prefix(r"\\?\UNC\") {
        PathBuf::from(format!(r"\\{rest}"))
    } else if let Some(rest) = text.strip_prefix(r"\\?\") {
        PathBuf::from(rest)
    } else {
        path.to_path_buf()
    }
}

/// Launch a hub .exe and report whether it is still running shortly after.
/// On Windows this goes through the shell (ShellExecuteExW, verb "open",
/// SW_SHOWNORMAL): the window comes to the foreground, an app whose
/// manifest requires administrator gets the normal UAC prompt instead of a
/// silent spawn failure, and a blocked/missing file returns a real error
/// code. Plain Command::new did none of that, so the button looked dead.
#[cfg(windows)]
fn spawn_hub(exe: &Path, dir: &Path) -> Result<Option<u32>> {
    use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0, WAIT_TIMEOUT};
    use windows::Win32::System::Threading::{GetExitCodeProcess, WaitForSingleObject};
    use windows::Win32::UI::Shell::{SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW};
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, w};

    let file = HSTRING::from(exe.as_os_str());
    let directory = HSTRING::from(dir.as_os_str());
    let mut info = SHELLEXECUTEINFOW {
        cbSize: size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        lpVerb: w!("open"),
        lpFile: windows::core::PCWSTR(file.as_ptr()),
        lpDirectory: windows::core::PCWSTR(directory.as_ptr()),
        nShow: SW_SHOWNORMAL.0,
        ..Default::default()
    };
    // SAFETY: a sized structure whose strings outlive the call.
    if let Err(error) = unsafe { ShellExecuteExW(&mut info) } {
        let code = (error.code().0 as u32) & 0xFFFF;
        anyhow::bail!(
            "Windows could not open the mod app (error {code}). It may be blocked by antivirus or need administrator rights. File: {}",
            exe.display());
    }
    if info.hProcess.is_invalid() {
        return Ok(None);
    }
    // SAFETY: the process handle this call returned; closed below.
    let exited = unsafe {
        match WaitForSingleObject(info.hProcess, 2500) {
            WAIT_OBJECT_0 => {
                let mut code = 0u32;
                match GetExitCodeProcess(info.hProcess, &mut code) {
                    Ok(()) => Some(code),
                    Err(_) => Some(0),
                }
            }
            WAIT_TIMEOUT => None,
            _ => None,
        }
    };
    // SAFETY: as above.
    let _ = unsafe { CloseHandle(info.hProcess) };
    Ok(exited)
}

#[cfg(not(windows))]
fn spawn_hub(exe: &Path, dir: &Path) -> Result<Option<u32>> {
    let mut child = std::process::Command::new(exe)
        .current_dir(dir)
        .spawn()
        .with_context(|| format!("Could not open the mod app: {}", exe.display()))?;
    std::thread::sleep(std::time::Duration::from_millis(2500));
    Ok(child.try_wait()?.map(|status| status.code().unwrap_or(0) as u32))
}

/// Open an installed catalog hub app (Oden / MeerabHub / …). Allowlisted by
/// feature id; only an .exe already extracted under mods/community/ runs.
pub fn launch_catalog_hub(config: &Config, feature: &str) -> Result<PathBuf> {
    ensure!(CATALOG_FEATURES.contains(&feature), "Unknown mod");
    let mods_dir = open_target(config, "default")?;
    // Handling's launcher sits beside Handling.asi in mods/, not community/.
    if feature == "moaath-handling" {
        let exe = strip_verbatim(&mods_dir.join("Handling.exe"));
        ensure!(metadata(&exe)?.is_some(),
            "This mod is not installed yet. Install it first, then open it.");
        if let Some(code) = spawn_hub(&exe, &mods_dir)? {
            anyhow::bail!(
                "The mod app closed immediately (exit code {code}). Check that antivirus did not block it, try running S.B.T as administrator, or reinstall it from the mods list. File: {}",
                exe.display());
        }
        return Ok(exe);
    }
    let community = mods_dir.join("community");
    let exe = std::iter::once(feature)
        .chain(hub_siblings(feature).iter().copied())
        .find_map(|id| find_in(&community.join(id), "exe", 0))
        .context("This mod is not installed yet. Install it first, then open it.")?;
    let exe = strip_verbatim(&exe);
    let size = metadata(&exe)?.map(|m| m.len()).unwrap_or(0);
    ensure!(size > 0, "Mod app file is empty, reinstall it: {}", exe.display());
    let dir = exe.parent().map(Path::to_path_buf).unwrap_or_else(|| community.clone());
    eprintln!("mods: launching hub {feature}: {}", exe.display());
    // A hub that dies instantly (missing dependency, blocked by Windows or
    // antivirus) used to look like the button did nothing. Surface it.
    if let Some(code) = spawn_hub(&exe, &dir)? {
        eprintln!("mods: hub {feature} exited immediately: code {code} ({})", exe.display());
        anyhow::bail!(
            "The mod app closed immediately (exit code {code}). Check that antivirus did not block it, try running S.B.T as administrator, or reinstall it from the mods list. File: {}",
            exe.display());
    }
    eprintln!("mods: hub {feature} is running: {}", exe.display());
    Ok(exe)
}

pub fn install_catalog(config: &Config, feature: &str) -> Result<PathBuf> {
    install_catalog_with_progress(config, feature, &|_stage: &str, _percent: Option<u8>| {})
}

/// Stage/percent callback so the launcher can show clear loading progress
/// while a mod pack downloads and installs (Ad report: install looked stuck).
pub fn install_catalog_with_progress(
    config: &Config,
    feature: &str,
    progress: &dyn Fn(&str, Option<u8>),
) -> Result<PathBuf> {
    let entry = catalog_install(feature)
        .context("Install source is being prepared for this mod")?;
    let dir = open_target(config, "default")?;
    let community = dir.join("community");
    create_dir(&community)?;
    let pack_path = community.join(entry.pack);
    let pack = match fs::read(&pack_path) {
        Ok(bytes) if sha256_hex(&bytes) == entry.pack_sha256 => bytes,
        _ => {
            let client = reqwest::blocking::Client::builder()
                .user_agent("S.B.T-Launcher").build()?;
            progress("downloading", Some(0));
            let mut response = client.get(format!("{MODS_PACK_BASE}{}", entry.pack)).send()
                .and_then(|r| r.error_for_status())
                .context("Could not download the mods pack from the S.B.T release. Check your connection and try again.")?;
            let total: Option<u64> = response.content_length();
            let mut bytes: Vec<u8> = Vec::new();
            let mut chunk: [u8; 65536] = [0; 65536];
            loop {
                let read: usize = response.read(&mut chunk)
                    .context("Downloading the mods pack failed")?;
                if read == 0 { break; }
                bytes.extend_from_slice(&chunk[..read]);
                ensure!(bytes.len() <= 512 * 1024 * 1024, "Mods pack is too large");
                if let Some(total_bytes) = total {
                    if total_bytes > 0 {
                        let percent: u8 = ((bytes.len() as u64 * 100) / total_bytes).min(100) as u8;
                        progress("downloading", Some(percent));
                    }
                }
            }
            ensure!(bytes.len() <= 512 * 1024 * 1024
                && sha256_hex(&bytes) == entry.pack_sha256,
                "Mods pack failed its integrity check and was not installed");
            progress("verifying", None);
            let temp = community.join(format!(".{}.installing", entry.pack));
            fs::write(&temp, &bytes)?;
            let _ = fs::remove_file(&pack_path);
            rename_new(&temp, &pack_path)?;
            bytes.to_vec()
        }
    };
    progress("installing", None);
    let mut pack_zip = zip::ZipArchive::new(io::Cursor::new(pack))
        .context("The mods pack could not be opened")?;
    let archive_bytes = {
        let mut file = pack_zip.by_name(entry.archive)
            .context("This mod is missing from the mods pack")?;
        let mut data = Vec::new();
        file.by_ref().take(512 * 1024 * 1024 + 1).read_to_end(&mut data)?;
        data
    };
    ensure!(sha256_hex(&archive_bytes) == entry.sha256,
        "Mod archive failed its integrity check and was not installed");
    // RAR (modsdk fix): no RAR extractor in the launcher; keep the verified
    // archive in community/ (the speedometer pack already carries modsdk.dll).
    if entry.archive.ends_with(".rar") {
        let target_dir = community.join(feature);
        create_dir(&target_dir)?;
        let target = target_dir.join(entry.archive);
        if metadata(&target)?.is_none() {
            fs::write(&target, &archive_bytes)?;
        }
        return Ok(target); // already saved = installed, not an error
    }
    let mut archive = zip::ZipArchive::new(io::Cursor::new(archive_bytes))
        .context("The mod archive could not be opened")?;
    let target_dir = community.join(feature);
    let mut installed = None;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        let Some(path) = file.enclosed_name() else { continue };
        if file.is_dir() { continue; }
        let Some(file_name) = path.file_name().and_then(|n| n.to_str()).map(str::to_owned)
            else { continue };
        let mut data = Vec::new();
        file.by_ref().take(512 * 1024 * 1024 + 1).read_to_end(&mut data)?;
        ensure!(data.len() <= 512 * 1024 * 1024, "Mod file in archive is too large");
        // Native mod files go to the mods folder, enabled; everything else
        // (hub apps, readmes, support files) keeps its structure under
        // mods/community/<feature>/ so nothing overwrites the runtime.
        // Only top-level native files are standalone mods. Nested dll/asi
        // files depend on sibling data (modsdk structure, CarsVIMod package,
        // Handling exe); flattening them into mods/ separated them from
        // their dependencies and crashed the game with "file not found".
        // Keep nested files with their structure under community/; the
        // speedometer's modsdk tree is mirrored into mods/ intact.
        let parts: Vec<String> = path.components()
            .filter_map(|c| c.as_os_str().to_str().map(str::to_owned)).collect();
        let target = if feature == "moaath-handling"
            && matches!(file_name.as_str(), "Handling.asi" | "Handling.exe" | "header.png") {
            // The .asi loads from mods/ and needs its companion exe beside it.
            dir.join(&file_name)
        } else if (feature == "mohammed-merged" || feature == "mohammed-cars")
            && parts.len() == 2 && parts[0] == "package" && file_name == "CarsVIMod.dll" {
            // CarsVIMod.dll loads from mods/ (its own installer does this).
            dir.join(&file_name)
        } else if (feature == "mohammed-merged" || feature == "mohammed-cars")
            && parts.len() >= 3 && parts[0] == "package" && parts[1] == "CarsVIMod" {
            // Its data tree lives in mods/CarsVIMod/, beside the dll.
            dir.join(parts[1..].iter().collect::<PathBuf>())
        } else if feature == "moaath-speedometer"
            && parts.len() >= 2 && parts[1] == "modsdk.dll" {
            dir.join("modsdk.dll")
        } else if feature == "moaath-speedometer"
            && parts.len() >= 3 && parts[1] == "modsdk" {
            dir.join(parts[1..].iter().collect::<PathBuf>())
        } else if parts.len() == 1 && native_kind(&file_name).is_some()
            && !runtime_file(&file_name) && safe_name(&file_name) {
            dir.join(&file_name)
        } else {
            target_dir.join(&path)
        };
        if metadata(&target)?.is_some()
            || metadata(&dir.join(format!("{file_name}.disabled")))?.is_some() {
            // Already installed (e.g. hub .exe from an earlier click):
            // keep it and report installed instead of erroring.
            if installed.is_none() || ext_is(&file_name, "exe") {
                installed = Some(target);
            }
            continue;
        }
        if let Some(parent) = target.parent() { create_dir(parent)?; }
        let temp = target.with_extension("installing");
        fs::write(&temp, &data).with_context(|| format!("Installing {file_name}"))?;
        if let Err(e) = rename_new(&temp, &target) {
            let _ = fs::remove_file(&temp);
            return Err(e).context(format!("Installing {file_name}"));
        }
        if installed.is_none() || ext_is(&file_name, "exe") {
            installed = Some(target);
        }
    }
    installed.context("The mod archive was empty. Try again, or report this mod.")
}


/// One-time clean-reinstall migration (v0.1.18, Ad report): mods installed
/// by old versions can sit in old locations and show «غير مثبتة». On first
/// launch after updating, SBT-managed catalog files are quarantined,
/// reinstalled from the verified packs into the current locations, and
/// verified with the same exact detection the UI uses. Only catalog files
/// are touched — user-added mods, saves, settings and game files are
/// never removed. Any failure restores the quarantine and leaves the
/// migration flag unset, so nothing is half-deleted silently.
const MIGRATION_FLAG: &str = "sbt-mods-migration-0.1.18.done";
const MIGRATION_LOG: &str = "sbt-mods-migration-0.1.18.log";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MigrationReport {
    pub ran: bool,
    pub removed: Vec<String>,
    pub reinstalled: Vec<String>,
}

fn migration_journal(config: &Config, line: &str) {
    let dir = &config.paths.data_dir;
    if dir.as_os_str().is_empty() { return; }
    let _ = create_dir(dir);
    if let Ok(mut file) = fs::OpenOptions::new().create(true).append(true)
        .open(dir.join(MIGRATION_LOG)) {
        use io::Write as _;
        let _ = writeln!(file, "{line}");
    }
}

fn managed_native_name(name: &str) -> Option<&'static str> {
    // Exact catalog filenames only (parked .disabled/.off copies included).
    let lower = name.to_ascii_lowercase();
    let base = lower.strip_suffix(".disabled")
        .or_else(|| lower.strip_suffix(".off")).unwrap_or(&lower);
    match base {
        "handling.asi" | "handling.exe" => Some("moaath-handling"),
        "moaathspeed.dll" | "modsdk.dll" => Some("moaath-speedometer"),
        "vi_rpc.asi" => Some("moaath-rpc"),
        "carsvimod.dll" => Some("mohammed-merged"),
        _ => None,
    }
}

/// Scan known old/current SBT-managed locations. Returns the exact paths
/// that may be removed and the catalog features to reinstall afterwards
/// (author main launcher/app plus side files that were present).
fn managed_scan(mods_dir: &Path, extra: Option<&Path>)
    -> (Vec<PathBuf>, Vec<&'static str>) {
    let mut removals: Vec<PathBuf> = Vec::new();
    let mut features: Vec<&'static str> = Vec::new();
    let mut note = |feature: &'static str| {
        if !features.contains(&feature) { features.push(feature); }
    };
    let scan_root = |root: &Path, removals: &mut Vec<PathBuf>, note: &mut dyn FnMut(&'static str)| {
        let mut handling = false;
        let mut speedo = false;
        let mut cars = false;
        if let Ok(entries) = fs::read_dir(root) {
            for entry in entries.flatten() {
                let path = entry.path();
                let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
                if path.is_file() {
                    if let Some(feature) = managed_native_name(name) {
                        match feature {
                            "moaath-handling" => handling = true,
                            "moaath-speedometer" => speedo = true,
                            "mohammed-merged" => cars = true,
                            _ => {}
                        }
                        note(feature);
                        removals.push(path);
                    }
                }
            }
        }
        // Companion trees belong to the catalog only beside their own file.
        for (dir_name, present, feature) in [
            ("CarsVIMod", cars, "mohammed-merged"),
            ("modsdk", speedo, "moaath-speedometer"),
        ] {
            let dir = root.join(dir_name);
            if present && dir.is_dir() {
                note(feature);
                removals.push(dir);
            }
        }
        if handling {
            let header = root.join("header.png");
            if header.is_file() { removals.push(header); }
        }
    };
    scan_root(mods_dir, &mut removals, &mut note);
    if let Some(extra) = extra {
        if extra != mods_dir { scan_root(extra, &mut removals, &mut note); }
    }
    // community/<feature>/ extractions and cached packs/archives.
    for root in std::iter::once(mods_dir).chain(extra.into_iter()) {
        let community = root.join("community");
        if !community.is_dir() { continue; }
        for &feature in CATALOG_FEATURES {
            let dir = community.join(feature);
            if dir.is_dir() && fs::read_dir(&dir).is_ok_and(|mut d| d.next().is_some()) {
                // Reinstall the author's main app; side files only when
                // their own folder was present.
                let main = match feature {
                    f if f.starts_with("oden-") => "oden-arabic-menu",
                    f if f.starts_with("meerab-") => "meerab-hub",
                    f if f.starts_with("mohammed-") => "mohammed-merged",
                    "moaath-speedometer" | "moaath-rpc" | "moaath-modsdk" => feature,
                    _ => "moaath-handling",
                };
                note(main);
                removals.push(dir);
            }
        }
        if let Ok(entries) = fs::read_dir(&community) {
            for entry in entries.flatten() {
                let path = entry.path();
                let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
                if path.is_file() && (name.starts_with("SBT-Mods-") && name.ends_with(".zip")
                    || name.ends_with(".installing")) {
                    removals.push(path);
                }
            }
        }
    }
    removals.sort();
    removals.dedup();
    (removals, features)
}

fn move_tree(from: &Path, to: &Path) -> Result<()> {
    if fs::rename(from, to).is_ok() { return Ok(()); }
    // Cross-volume fallback: copy, then remove the original.
    if from.is_dir() {
        create_dir(to)?;
        for entry in fs::read_dir(from)?.flatten() {
            move_tree(&entry.path(), &to.join(entry.file_name()))?;
        }
        fs::remove_dir(from).with_context(|| format!("Removing {}", from.display()))?;
    } else {
        fs::copy(from, to).with_context(|| format!("Copying {}", from.display()))?;
        fs::remove_file(from).with_context(|| format!("Removing {}", from.display()))?;
    }
    Ok(())
}

fn quarantine(removals: &[PathBuf], quarantine_dir: &Path)
    -> Result<Vec<(PathBuf, PathBuf)>> {
    create_dir(quarantine_dir)?;
    let mut moved: Vec<(PathBuf, PathBuf)> = Vec::new();
    for (index, path) in removals.iter().enumerate() {
        let name = path.file_name().map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "item".into());
        let target = quarantine_dir.join(format!("{index:03}-{name}"));
        if let Err(error) = move_tree(path, &target) {
            // Roll back what already moved; never half-delete silently.
            for (from, to) in moved.iter().rev() {
                let _ = move_tree(to, from);
            }
            return Err(error.context(format!(
                "تعذّر نقل ملف المود القديم {} — توقّف التنظيف وما انحذف شيء",
                path.display())));
        }
        moved.push((path.clone(), target));
    }
    Ok(moved)
}

fn restore_quarantine(moved: &[(PathBuf, PathBuf)]) {
    for (from, to) in moved.iter().rev() {
        if let Some(parent) = from.parent() { let _ = create_dir(parent); }
        let _ = move_tree(to, from);
    }
}

/// Exact installed check mirroring the UI: own native file in a mods
/// folder, or own hub app under community/<feature>/ (repair: archive).
fn feature_present(config: &Config, mods_dir: &Path, feature: &str) -> bool {
    let native_names: &[&str] = match feature {
        "moaath-handling" => &["Handling.asi", "Handling.exe"],
        "moaath-speedometer" => &["modsdk.dll", "MoaathSpeed.dll"],
        "moaath-rpc" => &["vi_rpc.asi"],
        "mohammed-merged" | "mohammed-cars" => &["CarsVIMod.dll"],
        _ => &[],
    };
    let roots: Vec<PathBuf> = std::iter::once(mods_dir.to_path_buf())
        .chain(extra_dir(config).ok().flatten()).collect();
    if roots.iter().any(|root| native_names.iter().any(|name|
        root.join(name).is_file()
            || root.join(format!("{name}.disabled")).is_file())) {
        return true;
    }
    roots.iter().any(|root| {
        let community = root.join("community");
        std::iter::once(feature).chain(hub_siblings(feature).iter().copied())
            .any(|id| {
                let dir = community.join(id);
                if feature == "moaath-modsdk" {
                    find_in(&dir, "rar", 0).is_some()
                } else {
                    find_in(&dir, "exe", 0).is_some()
                }
            })
    })
}

pub fn migrate_mods_clean_reinstall(config: &Config) -> Result<MigrationReport> {
    let data_dir = &config.paths.data_dir;
    ensure!(!data_dir.as_os_str().is_empty(), "Launcher data folder is unknown");
    let flag = data_dir.join(MIGRATION_FLAG);
    if flag.is_file() {
        return Ok(MigrationReport { ran: false, removed: vec![], reinstalled: vec![] });
    }
    let mods_dir = open_target(config, "default")?;
    let extra = extra_dir(config)?;
    let (removals, features) = managed_scan(&mods_dir, extra.as_deref());
    if removals.is_empty() {
        create_dir(data_dir)?;
        fs::write(&flag, "no managed mods found\n")?;
        migration_journal(config, "migration: nothing managed found, marked done");
        return Ok(MigrationReport { ran: true, removed: vec![], reinstalled: vec![] });
    }
    for path in &removals {
        migration_journal(config, &format!("migration: quarantine {}", path.display()));
    }
    let quarantine_dir = data_dir.join("mods-migration-quarantine");
    let moved = quarantine(&removals, &quarantine_dir)?;
    let removed: Vec<String> = removals.iter().map(|p| p.display().to_string()).collect();
    let reinstall = (|| -> Result<Vec<String>> {
        let mut done = Vec::new();
        for &feature in &features {
            install_catalog(config, feature).with_context(|| format!(
                "فشل إعادة تثبيت المود {feature} من الحزمة — رجّعنا ملفاتك القديمة مثل ما كانت"))?;
            ensure!(feature_present(config, &mods_dir, feature),
                "أعدنا تثبيت المود {feature} بس ما ظهر كمثبّت — رجّعنا ملفاتك القديمة");
            migration_journal(config, &format!("migration: reinstalled {feature}"));
            done.push(feature.to_string());
        }
        Ok(done)
    })();
    match reinstall {
        Ok(reinstalled) => {
            let _ = fs::remove_dir_all(&quarantine_dir);
            create_dir(data_dir)?;
            fs::write(&flag, format!("reinstalled: {}\n", reinstalled.join(", ")))?;
            migration_journal(config, "migration: complete, quarantine purged");
            Ok(MigrationReport { ran: true, removed, reinstalled })
        }
        Err(error) => {
            restore_quarantine(&moved);
            let _ = fs::remove_dir_all(&quarantine_dir);
            migration_journal(config, &format!("migration: failed, restored: {error:#}"));
            Err(error)
        }
    }
}

pub fn dismiss_mods_migration(config: &Config) -> Result<()> {
    let data_dir = &config.paths.data_dir;
    ensure!(!data_dir.as_os_str().is_empty(), "Launcher data folder is unknown");
    create_dir(data_dir)?;
    fs::write(data_dir.join(MIGRATION_FLAG), "dismissed by user\n")?;
    migration_journal(config, "migration: dismissed by user");
    Ok(())
}

/// Pre-launch guard: an enabled mod whose dependencies are missing crashes
/// the game with an unspecified "file not found". Verify known dependency
/// sets, auto-disable broken mods (rename to .disabled), and return clear
/// Arabic warnings naming the missing file. Never blocks launch.
pub fn guard_enabled_mods(config: &Config) -> Vec<String> {
    let mut warnings = Vec::new();
    let folders = native_folders(config, extra_dir(config), &mut Vec::new());
    for folder in &folders {
        let Ok(items) = scan(&folder.path, None) else { continue };
        let enabled: Vec<&ViseItem> = items.iter().filter(|i| i.enabled).collect();
        let has_modsdk = enabled.iter().any(|i| i.name.eq_ignore_ascii_case("modsdk.dll"));
        for item in enabled {
            let lower = item.name.to_ascii_lowercase();
            let mut missing: Option<String> = None;
            if item.size == 0 {
                missing = Some(format!("{} (ملف فارغ)", item.name));
            } else if lower == "moaathspeed.dll" || lower == "modsdk.dll" {
                for dep in ["modsdk.dll", "modsdk/imgui.dll", "modsdk/natives.tsv",
                            "modsdk/mods/moaath_speed/mod.toml",
                            "modsdk/mods/moaath_speed/MoaathSpeed.dll"] {
                    let present = if dep == "modsdk.dll" { has_modsdk }
                        else { folder.path.join(dep).is_file() };
                    if !present { missing = Some(dep.into()); break; }
                }
                // A flattened MoaathSpeed.dll in mods/ root is itself broken:
                // it belongs under modsdk/mods/moaath_speed/.
                if missing.is_none() && lower == "moaathspeed.dll" {
                    missing = Some("modsdk/mods/moaath_speed/mod.toml (تركيب غير مكتمل)".into());
                }
            } else if lower == "carsvimod.dll"
                && !folder.path.join("CarsVIMod").is_dir() {
                missing = Some("CarsVIMod/ (افتح برنامج CarsVIMod وثبّت المود منه)".into());
            } else if lower == "handling.asi"
                && !folder.path.join("Handling.exe").is_file() {
                missing = Some("Handling.exe".into());
            } else if lower == "imgui.dll" {
                missing = Some("modsdk/imgui.dll (imgui.dll لازم يكون داخل مجلد modsdk)".into());
            }
            if let Some(dep) = missing {
                let target = folder.path.join(format!("{}.disabled", item.name));
                if metadata(&target).ok().flatten().is_none()
                    && rename_new(&item.path, &target).is_ok() {
                    warnings.push(format!(
                        "تم إيقاف المود {} تلقائيًا قبل التشغيل: الملف الناقص {} — أعد تثبيته من قائمة المودات.",
                        item.name, dep));
                } else {
                    warnings.push(format!(
                        "المود {} ناقصه الملف {} وتعذّر إيقافه تلقائيًا — أوقفه من قائمة المودات قبل اللعب.",
                        item.name, dep));
                }
            }
        }
    }
    warnings
}

pub fn set_enabled(config: &Config, path: &Path, enabled: bool) -> Result<PathBuf> {
    let folders = native_folders(config, extra_dir(config), &mut Vec::new());
    let folder = folders
        .iter()
        .find(|f| Some(f.path.as_path()) == path.parent())
        .context("Not in a managed mods folder")?;
    let item = scan(&folder.path, None)?
        .into_iter()
        .find(|i| i.path == path)
        .context("Mod no longer listed. Refresh and try again.")?;
    ensure!(
        !item.conflict,
        "Multiple copies of this mod exist in the same folder"
    );
    ensure!(
        item.enabled != enabled,
        "Mod state changed. Refresh and try again."
    );
    let target = if enabled {
        folder.path.join(item.name)
    } else {
        folder.path.join(format!("{}.disabled", item.name))
    };
    move_file(&item.path, &target)?;
    Ok(target)
}

pub fn set_vise_enabled(config: &Config, enabled: bool) -> Result<()> {
    let dir = vise_root(config)?.context("VISE is not installed")?;
    let source = proxy(dir)?;
    let target = dir.join(if enabled { PROXY } else { PROXY_OFF });
    ensure!(
        (source == dir.join(PROXY)) != enabled,
        "VISE state changed. Refresh and try again."
    );
    move_file(&source, &target)
}

pub fn set_vise_item_enabled(config: &Config, kind: &str, name: &str, enabled: bool) -> Result<()> {
    let settings = vise_config(vise_root(config)?.context("VISE is not installed")?)?;
    let (folder, ext) = match kind {
        "plugin" => (settings.plugins, "asi"),
        "script" => (settings.scripts, "luau"),
        _ => bail!("Unknown VISE item kind"),
    };
    ensure!(
        safe_name(name) && ext_is(name, ext),
        "Invalid VISE {kind} name"
    );
    let item = scan(&folder, Some(ext))?
        .into_iter()
        .find(|i| i.name == name)
        .context("VISE item no longer listed. Refresh and try again.")?;
    ensure!(!item.conflict, "Multiple copies of this VISE item exist");
    ensure!(
        item.enabled != enabled,
        "VISE item state changed. Refresh and try again."
    );
    let target = if enabled {
        folder.join(name)
    } else {
        let disabled = folder.join(".disabled");
        create_dir(&disabled)?;
        disabled.join(name)
    };
    move_file(&item.path, &target)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixture {
        _temp: tempfile::TempDir,
        root: PathBuf,
        config: Config,
    }

    impl Fixture {
        fn new() -> Self {
            let temp = tempfile::tempdir().unwrap();
            let root = temp.path().join("runner");
            let mut config = Config::default();
            config.paths.larp_exe = root.join("vodka.exe");
            config.paths.mods_dir = temp.path().join("user mods");
            config.paths.game_dir = temp.path().join("game");
            for dir in [&root, &config.paths.mods_dir, &config.paths.game_dir] {
                fs::create_dir(dir).unwrap();
            }
            fs::write(&config.paths.larp_exe, []).unwrap();
            Self {
                _temp: temp,
                root,
                config,
            }
        }

        fn install_vise(&self) {
            fs::write(self.root.join("vise_core.dll"), []).unwrap();
            let mut proxy = b"MZ...vise_core_bootstrap\0".to_vec();
            proxy.extend(
                "VISE_XINPUT_NO_BOOTSTRAP\0"
                    .encode_utf16()
                    .flat_map(u16::to_le_bytes),
            );
            fs::write(self.root.join(PROXY), proxy).unwrap();
        }
    }


    #[test]
    fn migration_scan_finds_old_managed_files_and_keeps_user_mods() -> Result<()> {
        let f = Fixture::new();
        let mods = f.root.join("mods");
        fs::create_dir_all(mods.join("community/oden-arabic-menu"))?;
        fs::create_dir_all(mods.join("CarsVIMod"))?;
        fs::create_dir_all(mods.join("modsdk"))?;
        for file in ["Handling.asi", "Handling.exe", "CarsVIMod.dll",
                     "modsdk.dll", "vi_rpc.asi.disabled", "my-own-mod.dll",
                     "community/oden-arabic-menu/Oden.exe",
                     "community/SBT-Mods-Oden.zip"] {
            fs::write(mods.join(file), b"x")?;
        }
        let (removals, features) = managed_scan(&mods, None);
        assert!(features.contains(&"oden-arabic-menu"));
        assert!(features.contains(&"moaath-handling"));
        assert!(features.contains(&"moaath-speedometer"));
        assert!(features.contains(&"moaath-rpc"));
        assert!(features.contains(&"mohammed-merged"));
        assert!(!removals.iter().any(|p| p.ends_with("my-own-mod.dll")),
            "user-added mod must never be removed: {removals:?}");
        assert!(removals.iter().any(|p| p.ends_with("CarsVIMod")));
        assert!(removals.iter().any(|p| p.ends_with("modsdk")));
        Ok(())
    }

    #[test]
    fn migration_quarantine_restores_and_flag_prevents_rerun() -> Result<()> {
        let f = Fixture::new();
        let mut config = f.config.clone();
        config.paths.data_dir = f.root.join("data");
        fs::create_dir_all(&config.paths.data_dir)?;
        // Nothing managed: migration marks itself done and never re-runs.
        let first = migrate_mods_clean_reinstall(&config)?;
        assert!(first.ran && first.removed.is_empty());
        let second = migrate_mods_clean_reinstall(&config)?;
        assert!(!second.ran, "flag must prevent re-run");
        // Quarantine + restore round-trip preserves user files.
        let mods = f.root.join("mods");
        fs::create_dir_all(&mods)?;
        fs::write(mods.join("Handling.asi"), b"old")?;
        fs::write(mods.join("keep.dll"), b"mine")?;
        let (removals, _) = managed_scan(&mods, None);
        let moved = quarantine(&removals, &config.paths.data_dir.join("q"))?;
        assert!(!mods.join("Handling.asi").exists());
        assert!(mods.join("keep.dll").exists());
        restore_quarantine(&moved);
        assert_eq!(fs::read(mods.join("Handling.asi"))?, b"old");
        Ok(())
    }

    #[test]
    fn selecting_the_title_as_runner_cannot_create_its_mods_folder() -> Result<()> {
        let mut f = Fixture::new();
        let game = &f.config.paths.game_dir;
        f.config.paths.larp_exe = game.join(crate::config::GAME_EXE);
        fs::write(&f.config.paths.larp_exe, [])?;
        assert!(open_target(&f.config, "default").is_err());
        assert!(!game.join("mods").exists());
        f.config.paths.larp_exe = game.join("portable.exe");
        fs::write(&f.config.paths.larp_exe, [])?;
        assert_eq!(open_target(&f.config, "default")?, game.join("mods"));
        Ok(())
    }

    #[test]
    fn search_order_shadows_only_active_files_and_routes_asi_to_local_host() -> Result<()> {
        let f = Fixture::new();
        let c = &f.config;
        let extra = open_target(c, "extra")?;
        let default = open_target(c, "default")?;
        for file in [
            "first.ASI",
            "ViceHook.dll",
            "other.dll.disabled",
            "readme.txt",
        ] {
            fs::write(extra.join(file), b"test")?;
        }
        for file in ["FIRST.asi", "other.dll", "vicehook.DLL", "second.asi"] {
            fs::write(default.join(file), [])?;
        }
        let state = list(c);
        assert!(state.warnings.is_empty(), "{:?}", state.warnings);
        assert_eq!(state.folders[0].path, extra);
        assert_eq!(state.folders[1].path, default);
        assert_eq!(state.mods.len(), 7);
        let get = |name| state.mods.iter().find(|m| m.name == name).unwrap();
        assert!(get("first.ASI").via_vice_hook);
        assert!(get("FIRST.asi").shadowed);
        assert!(get("vicehook.DLL").shadowed);
        assert!(!get("second.asi").via_vice_hook);
        assert!(
            !state
                .mods
                .iter()
                .any(|m| m.name == "other.dll" && m.shadowed)
        );
        let json = serde_json::to_value(state)?;
        assert!(json["noMods"].is_boolean() && json["folders"][0]["fromEnv"].is_boolean());
        assert!(json["mods"][0]["viaViceHook"].is_boolean());
        Ok(())
    }

    #[test]
    fn environment_fallback_selection_precedence_and_default_deduplication() -> Result<()> {
        let mut f = Fixture::new();
        let c = &mut f.config;
        let default = open_target(c, "default")?;
        assert_eq!(
            resolve_extra(c, Some(f.root.clone()))?,
            Some(c.paths.mods_dir.clone())
        );
        c.paths.mods_dir.clear();
        assert_eq!(resolve_extra(c, None)?, None);
        assert!(resolve_extra(c, Some(f.root)).is_err());
        let dirs = native_folders(c, resolve_extra(c, Some(default)), &mut Vec::new());
        assert_eq!(dirs.len(), 1);
        assert!(dirs[0].from_env && dirs[0].default);
        Ok(())
    }

    #[test]
    fn extra_folder_revalidated_on_launch_and_toggle() -> Result<()> {
        let mut f = Fixture::new();
        let c = &mut f.config;
        let extra = c.paths.mods_dir.clone();
        let file = extra.join("user.dll");
        fs::write(&file, b"keep")?;
        assert_eq!(extra_dir(c)?, Some(extra.clone()));
        for marker in [
            "another.exe",
            "SDL3.dll",
            "nvngx_dlss.dll",
            "xinput1_4.dll.off",
        ] {
            let dir = extra.join(marker.replace('.', "_"));
            fs::create_dir(&dir)?;
            fs::write(dir.join(marker), [])?;
            assert!(validate_extra_dir(c, &dir).is_err());
        }
        c.paths.data_dir = extra.join("data");
        for dir in [
            f.root.clone(),
            c.paths.game_dir.clone(),
            c.paths.game_dir.join("bin"),
            f.root.join("plugins"),
            extra.join("D3D12"),
            extra.join("Windows").join("System32"),
            extra.join("streamline"),
            c.paths.data_dir.clone(),
        ] {
            fs::create_dir_all(&dir)?;
            assert!(validate_extra_dir(c, &dir).is_err(), "{}", dir.display());
        }
        for path in [
            extra.join("missing"),
            extra.join(".."),
            file.clone(),
            PathBuf::from("relative"),
        ] {
            assert!(validate_extra_dir(c, &path).is_err());
        }
        fs::write(extra.join("new.exe"), [])?;
        assert!(extra_dir(c).is_err());
        assert!(open_target(c, "extra").is_err());
        assert!(set_enabled(c, &file, false).is_err());
        assert!(!list(c).warnings.is_empty());
        assert_eq!(fs::read(file)?, b"keep");
        Ok(())
    }

    #[test]
    fn native_roundtrip_refuses_stale_paths_and_never_overwrites() -> Result<()> {
        let f = Fixture::new();
        let c = &f.config;
        let default = f.root.join("mods");
        assert!(!list(c).folders[1].exists && !default.exists());
        assert_eq!(open_target(c, "default")?, default);
        let live = default.join("Example.ASI");
        let parked = default.join("Example.ASI.disabled");
        fs::write(&live, b"one")?;
        assert!(set_enabled(c, &live, true).is_err());
        assert_eq!(set_enabled(c, &live, false)?, parked);
        assert!(set_enabled(c, &live, false).is_err());
        assert_eq!(set_enabled(c, &parked, true)?, live);
        fs::write(&parked, b"two")?;
        assert!(list(c).mods.iter().all(|m| m.conflict));
        assert!(set_enabled(c, &parked, true).is_err());
        assert!(set_enabled(c, &live, false).is_err());
        assert!(rename_new(&live, &parked).is_err());
        assert_eq!(fs::read(&live)?, b"one");
        assert_eq!(fs::read(&parked)?, b"two");
        fs::write(f.root.join("outside.dll"), b"outside")?;
        assert!(set_enabled(c, &default.join("../outside.dll"), false).is_err());
        assert!(set_enabled(c, &f.root.join("outside.dll"), false).is_err());
        assert!(open_target(c, "../").is_err());
        Ok(())
    }

    #[test]
    fn guard_disables_broken_mods_naming_missing_file() -> Result<()> {
        let f = Fixture::new();
        let c = &f.config;
        let default = open_target(c, "default")?;
        fs::write(default.join("MoaathSpeed.dll"), b"x")?;
        fs::write(default.join("CarsVIMod.dll"), b"x")?;
        fs::write(default.join("vi_rpc.asi"), b"x")?;
        fs::write(default.join("empty.dll"), b"")?;
        let warnings = guard_enabled_mods(c);
        assert_eq!(warnings.len(), 3, "{warnings:?}");
        assert!(warnings.iter().any(|w| w.contains("modsdk.dll")));
        assert!(warnings.iter().any(|w| w.contains("CarsVIMod/")));
        assert!(default.join("MoaathSpeed.dll.disabled").is_file());
        assert!(default.join("CarsVIMod.dll.disabled").is_file());
        assert!(default.join("vi_rpc.asi").is_file());
        Ok(())
    }

    #[test]
    fn vise_custom_directories_off_suffix_and_disabled_folder() -> Result<()> {
        let f = Fixture::new();
        f.install_vise();
        let c = &f.config;
        let ini = "\u{feff}[VISE]\r\nPLUGINS_DIR = user\\addons ; other\r\nscripts_dir=user/code # other\nenable_luau_watch=FALSE\n[luau]\nmax_scripts=20\n";
        fs::write(f.root.join("vise.ini"), ini)?;
        let plugins = open_target(c, "plugins")?;
        let scripts = open_target(c, "scripts")?;
        assert_eq!(plugins, f.root.join("user/addons"));
        assert_eq!(scripts, f.root.join("user/code"));
        fs::write(plugins.join("vise-mnk.asi.off"), b"plugin")?;
        fs::write(scripts.join("example.luau.off"), b"script")?;
        fs::create_dir(scripts.join("lib"))?;
        fs::write(scripts.join("lib/ignored.luau"), [])?;
        let state = list(c).vise.unwrap();
        assert!(!state.watch && state.can_toggle && state.enabled);
        assert_eq!(state.scripts.len(), 1);
        assert!(!state.plugins[0].enabled && !state.scripts[0].enabled);
        for (kind, dir, name) in [
            ("plugin", plugins, "vise-mnk.asi"),
            ("script", scripts, "example.luau"),
        ] {
            set_vise_item_enabled(c, kind, name, true)?;
            assert!(dir.join(name).is_file());
            assert!(set_vise_item_enabled(c, kind, name, true).is_err());
            set_vise_item_enabled(c, kind, name, false)?;
            assert!(dir.join(".disabled").join(name).is_file());
            set_vise_item_enabled(c, kind, name, true)?;
        }
        assert_eq!(fs::read_to_string(f.root.join("vise.ini"))?, ini);
        Ok(())
    }

    #[test]
    fn vise_refuses_collisions_unsafe_names_and_unsafe_ini() -> Result<()> {
        let f = Fixture::new();
        f.install_vise();
        let c = &f.config;
        let plugins = open_target(c, "plugins")?;
        fs::create_dir(plugins.join(".disabled"))?;
        fs::write(plugins.join("example.asi.off"), b"one")?;
        fs::write(plugins.join(".disabled/example.asi"), b"two")?;
        assert!(
            list(c)
                .vise
                .unwrap()
                .plugins
                .iter()
                .all(|item| item.conflict)
        );
        for name in [
            "example.asi",
            "..\\bad.asi",
            "../bad.asi",
            "C:bad.asi",
            "x:stream.asi",
            "CON.asi",
            "x.luau",
        ] {
            assert!(set_vise_item_enabled(c, "plugin", name, true).is_err());
        }
        for value in [
            "../escape",
            "folder\\..\\escape",
            "D:\\other",
            "\\\\server\\share",
            "data:stream",
            "D3D12",
            ".",
            "bad. ",
            "",
        ] {
            fs::write(f.root.join("vise.ini"), format!("plugins_dir={value}"))?;
            assert!(open_target(c, "plugins").is_err(), "accepted {value}");
            assert!(list(c).vise.is_none());
        }
        assert_eq!(fs::read(plugins.join("example.asi.off"))?, b"one");
        assert_eq!(fs::read(plugins.join(".disabled/example.asi"))?, b"two");
        Ok(())
    }

    #[test]
    fn vise_checks_proxy_itself_even_after_listing() -> Result<()> {
        let f = Fixture::new();
        f.install_vise();
        let c = &f.config;
        let live = f.root.join(PROXY);
        let parked = f.root.join(PROXY_OFF);
        let original = fs::read(&live)?;
        fs::write(
            f.root.join(".vise-install-manifest.json"),
            serde_json::to_vec(
                &serde_json::json!({"schema": "vise.installer_manifest.v1", "installed_files": [PROXY, "vise_core.dll"]}),
            )?,
        )?;
        set_vise_enabled(c, false)?;
        assert_eq!(fs::read(&parked)?, original);
        assert!(set_vise_enabled(c, false).is_err());
        set_vise_enabled(c, true)?;
        assert!(list(c).vise.unwrap().can_toggle);
        fs::write(&live, b"MZ foreign xinput1_4")?;
        assert!(set_vise_enabled(c, false).is_err());
        assert!(!list(c).vise.unwrap().can_toggle);
        assert_eq!(fs::read(&live)?, b"MZ foreign xinput1_4");
        fs::write(&live, &original)?;
        fs::write(&parked, b"other")?;
        assert!(set_vise_enabled(c, true).is_err());
        assert!(set_vise_enabled(c, false).is_err());
        assert_eq!(fs::read(&live)?, original);
        assert_eq!(fs::read(&parked)?, b"other");
        Ok(())
    }

    #[test]
    fn native_and_vise_parked_suffixes_are_recoverable() -> Result<()> {
        let f = Fixture::new();
        f.install_vise();
        let c = &f.config;
        let parked = c.paths.mods_dir.join("local.dll.OFF");
        fs::write(&parked, b"local")?;
        let live = set_enabled(c, &parked, true)?;
        assert_eq!(live, c.paths.mods_dir.join("local.dll"));
        assert_eq!(fs::read(live)?, b"local");
        let scripts = open_target(c, "scripts")?;
        fs::write(scripts.join("startup.luau.disabled"), b"script")?;
        set_vise_item_enabled(c, "script", "startup.luau", true)?;
        assert_eq!(fs::read(scripts.join("startup.luau"))?, b"script");
        rename_new(&f.root.join(PROXY), &f.root.join(PROXY_DISABLED))?;
        let state = list(c).vise.unwrap();
        assert!(state.watch && state.can_toggle && !state.enabled);
        set_vise_enabled(c, true)?;
        assert!(f.root.join(PROXY).is_file());
        Ok(())
    }

    #[test]
    fn proxy_manifest_must_match_the_current_file() -> Result<()> {
        let f = Fixture::new();
        f.install_vise();
        let live = f.root.join(PROXY);
        let digest = format!("{:x}", Sha256::digest(fs::read(&live)?));
        let manifest = serde_json::json!({"schema": "vise.manage-manifest.v1", "files": [{"path": PROXY, "sha256": digest}]});
        fs::write(
            f.root.join(".vise-manage-manifest.json"),
            serde_json::to_vec(&manifest)?,
        )?;
        assert!(list(&f.config).vise.unwrap().can_toggle);
        let mut bytes = fs::read(&live)?;
        bytes.push(1);
        fs::write(&live, bytes)?;
        assert!(set_vise_enabled(&f.config, false).is_err());
        assert!(live.exists());
        Ok(())
    }

    #[test]
    fn import_own_mod_copies_once_and_refuses_runtime_or_duplicates() -> Result<()> {
        let f = Fixture::new();
        let c = &f.config;
        let source = f.root.join("Speedometer.asi");
        fs::write(&source, b"mod")?;
        let target = import_file(c, &source)?;
        assert_eq!(fs::read(&target)?, b"mod");
        assert!(import_file(c, &source).is_err());
        for bad in ["notes.txt", "xinput1_4.dll", "tool.exe"] {
            let path = f.root.join(bad);
            fs::write(&path, b"x")?;
            assert!(import_file(c, &path).is_err(), "{bad}");
        }
        Ok(())
    }

    #[cfg(windows)]
    #[test]
    fn rejects_reparse_points_for_both_files_and_directories() {
        for attrs in [0x10, 0x20, 0x21, 0x12] {
            assert!(!is_reparse_point(attrs));
            assert!(is_reparse_point(attrs | 0x400));
        }
    }

    #[cfg(unix)]
    #[test]
    fn linked_folders_and_files_are_never_followed() -> Result<()> {
        use std::os::unix::fs::symlink;
        let f = Fixture::new();
        f.install_vise();
        let c = &f.config;
        let outside = &c.paths.game_dir;
        let file = outside.join("foreign.asi");
        fs::write(&file, b"keep")?;
        symlink(outside, f.root.join("mods"))?;
        assert!(open_target(c, "default").is_err());
        assert!(set_enabled(c, &f.root.join("mods/foreign.asi"), false).is_err());
        symlink(&file, c.paths.mods_dir.join("alias.asi"))?;
        assert!(extra_dir(c).is_err());
        let plugins = open_target(c, "plugins")?;
        symlink(outside, plugins.join(".disabled"))?;
        assert!(set_vise_item_enabled(c, "plugin", "foreign.asi", true).is_err());
        symlink(outside, f.root.join("linked"))?;
        fs::write(f.root.join("vise.ini"), "scripts_dir=linked/nested")?;
        assert!(open_target(c, "scripts").is_err());
        assert!(!outside.join("nested").exists());
        assert_eq!(fs::read(&file)?, b"keep");
        Ok(())
    }

    #[test]
    fn hub_launch_strips_verbatim_and_finds_sibling_installs() {
        assert_eq!(
            strip_verbatim(Path::new(r"\\?\C:\S.B.T\mods\community\meerab-hub\MeerabHub (2).exe")),
            PathBuf::from(r"C:\S.B.T\mods\community\meerab-hub\MeerabHub (2).exe"));
        assert_eq!(
            strip_verbatim(Path::new(r"\\?\UNC\server\share\Oden_GTA6_Hub.exe")),
            PathBuf::from(r"\\server\share\Oden_GTA6_Hub.exe"));
        assert_eq!(
            strip_verbatim(Path::new(r"C:\S.B.T\Oden_GTA6_Hub.exe")),
            PathBuf::from(r"C:\S.B.T\Oden_GTA6_Hub.exe"));
        assert!(hub_siblings("oden-map").contains(&"oden-arabic-menu"));
        assert!(hub_siblings("meerab-cars").contains(&"meerab-hub"));
        assert!(hub_siblings("moaath-rpc").is_empty());
    }
}
