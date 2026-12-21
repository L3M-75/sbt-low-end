//! One-time rename migration for installations made before the S.B.T
//! executable names existed. The transitional release still ships the legacy
//! file names so the pre-rename updater accepts it; on first launch the
//! launcher copies itself to `SBT-Launcher.exe`, renames the core to
//! `sbt.exe`, and restarts under the new name. Every step is best-effort:
//! any failure leaves the legacy installation fully working.

use std::path::Path;

#[cfg(windows)]
use std::{fs, path::PathBuf};

use crate::config::{CORE_EXE, LAUNCHER_EXE, LEGACY_CORE_EXE, LEGACY_LAUNCHER_EXE};

fn is_legacy_launcher(path: &Path) -> bool {
    path.file_name()
        .is_some_and(|name| name.eq_ignore_ascii_case(LEGACY_LAUNCHER_EXE))
}

/// Only migrate a real installation, never a stray copy of the file.
#[cfg(windows)]
fn installed(dir: &Path) -> bool {
    dir.join(CORE_EXE).is_file()
        || dir.join(LEGACY_CORE_EXE).is_file()
        || dir.join("launcher-config.json").is_file()
        || dir.join("vodka-portable.txt").is_file()
        || dir.join("sbt-portable.txt").is_file()
}

#[cfg(windows)]
fn copy_replace(source: &Path, dest: &Path) -> bool {
    if dest.is_file()
        && fs::metadata(source).map(|m| m.len()).ok()
            == fs::metadata(dest).map(|m| m.len()).ok()
    {
        return true;
    }
    let Some(dir) = dest.parent() else {
        return false;
    };
    let Ok(mut staging) = tempfile::NamedTempFile::new_in(dir) else {
        return false;
    };
    let Ok(mut input) = fs::File::open(source) else {
        return false;
    };
    if std::io::copy(&mut input, &mut staging).is_err()
        || staging.as_file().sync_all().is_err()
    {
        return false;
    }
    if staging.persist(dest).is_ok() {
        return true;
    }
    // The destination may be a running older copy; leave it and let the
    // caller spawn it only when it already matches, otherwise stay legacy.
    false
}

/// Returns true when the renamed launcher was spawned and this process
/// should exit without opening a window.
pub fn migrate_legacy_launcher() -> bool {
    #[cfg(windows)]
    {
        if cfg!(debug_assertions) {
            return false;
        }
        let Ok(exe) = std::env::current_exe() else {
            return false;
        };
        if !is_legacy_launcher(&exe) {
            return false;
        }
        let Some(dir) = exe.parent().map(Path::to_owned) else {
            return false;
        };
        if !installed(&dir) {
            return false;
        }
        let target: PathBuf = dir.join(LAUNCHER_EXE);
        if !copy_replace(&exe, &target) {
            return false;
        }
        // Rename the paired core beside the launcher. A running game can
        // block this; the renamed launcher retries cleanup on each start
        // and the saved path migrates once sbt.exe exists.
        let legacy_core = dir.join(LEGACY_CORE_EXE);
        let core = dir.join(CORE_EXE);
        if legacy_core.is_file() && !core.is_file() {
            if fs::rename(&legacy_core, &core).is_err() {
                let _ = copy_replace(&legacy_core, &core);
            }
        }
        let legacy_marker = dir.join("vodka-portable.txt");
        if legacy_marker.is_file() && !dir.join("sbt-portable.txt").exists() {
            let _ = fs::copy(&legacy_marker, dir.join("sbt-portable.txt"));
        }
        if dir.join("launcher-config.json").is_file() {
            let _ = fs::remove_file(&legacy_marker);
        }
        let args: Vec<_> = std::env::args_os().skip(1).collect();
        crate::process::command(&target)
            .args(&args)
            .env("SBT_MIGRATED_FROM_LEGACY_NAME", "1")
            .spawn()
            .is_ok()
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// After the renamed launcher owns the session: point the standard
/// shortcuts and the uninstall entry at the new name. Custom shortcuts
/// that target anything else are left untouched.
pub fn finish_migration(app: &tauri::AppHandle) {
    #[cfg(windows)]
    {
        use tauri::Manager;
        let Ok(exe) = std::env::current_exe() else {
            return;
        };
        if !exe
            .file_name()
            .is_some_and(|name| name.eq_ignore_ascii_case(LAUNCHER_EXE))
        {
            return;
        }
        let Some(dir) = exe.parent() else {
            return;
        };
        let legacy = dir.join(LEGACY_LAUNCHER_EXE);
        let mut folders = Vec::new();
        if let Ok(desktop) = app.path().desktop_dir() {
            folders.push(desktop);
        }
        if let Ok(data) = app.path().data_dir() {
            folders.push(
                data.join("Microsoft")
                    .join("Windows")
                    .join("Start Menu")
                    .join("Programs"),
            );
            folders.push(
                data.join("Microsoft")
                    .join("Windows")
                    .join("Start Menu")
                    .join("Programs")
                    .join("S.B.T"),
            );
        }
        for folder in folders {
            for name in [
                crate::platform::shortcut::NAME,
                crate::platform::shortcut::ALTERNATE.unwrap_or(""),
            ] {
                if !name.is_empty() {
                    let _ =
                        crate::platform::shortcut::retarget(&folder.join(name), &legacy, &exe);
                }
            }
        }
        update_display_icon(&legacy, &exe);
    }
    #[cfg(not(windows))]
    {
        let _ = app;
    }
}

#[cfg(windows)]
fn update_display_icon(legacy: &Path, exe: &Path) {
    use windows::Win32::System::Registry::{
        HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_SZ, RegGetValueW, RegSetKeyValueW,
    };
    use windows::core::HSTRING;

    const KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\S.B.T";
    let key = HSTRING::from(KEY);
    let name = HSTRING::from("DisplayIcon");
    let mut size = 0u32;
    // SAFETY: both names are NUL-terminated; no data buffer on the size query.
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            &key,
            &name,
            RRF_RT_REG_SZ,
            None,
            None,
            Some(&mut size),
        )
    };
    if status.is_err() || size == 0 {
        return;
    }
    let mut data = vec![0u16; (size as usize).div_ceil(2) + 1];
    size = u32::try_from(std::mem::size_of_val(data.as_slice())).unwrap_or(0);
    // SAFETY: size is the writable byte capacity of the UTF-16 buffer.
    if unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            &key,
            &name,
            RRF_RT_REG_SZ,
            None,
            Some(data.as_mut_ptr().cast()),
            Some(&mut size),
        )
    }
    .is_err()
    {
        return;
    }
    data.truncate(size as usize / 2);
    let Ok(current) = String::from_utf16(&data) else {
        return;
    };
    let current = current.trim_end_matches('\0');
    if !current
        .to_ascii_lowercase()
        .contains(&legacy.to_string_lossy().to_ascii_lowercase())
    {
        return;
    }
    let value = format!("{},0", exe.display());
    let encoded: Vec<u16> = value.encode_utf16().chain([0]).collect();
    let bytes = u32::try_from(std::mem::size_of_val(encoded.as_slice())).unwrap_or(0);
    // SAFETY: names and REG_SZ data are NUL-terminated; size includes it.
    let _ = unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            &key,
            &name,
            REG_SZ.0,
            Some(encoded.as_ptr().cast()),
            bytes,
        )
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_legacy_launcher_name_migrates() {
        assert!(is_legacy_launcher(Path::new(r"D:\S.B.T\vodka-launcher.exe")));
        assert!(is_legacy_launcher(Path::new(r"D:\S.B.T\VODKA-LAUNCHER.EXE")));
        assert!(!is_legacy_launcher(Path::new(r"D:\S.B.T\SBT-Launcher.exe")));
        assert!(!is_legacy_launcher(Path::new(r"D:\S.B.T\sbt.exe")));
    }
}
