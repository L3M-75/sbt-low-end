//! Host-side panels blended over the completed back buffer, including frame
//! generation presents. While hidden, the present only reads one flag.
//! F9 and F10 share a drawing worker. The small notices fit around the
//! panels actually drawn on this frame.

pub mod advisor;
mod blend;
mod copy;
mod fit;
pub mod perf;
mod places;

pub use perf::settings_stats;
pub use places::{SettingsTransform, hide, settings_point, settings_point_is_current, settings_transform, show_settings};
pub(crate) use copy::record;
pub(crate) use places::{hide_alert, hide_corner, hide_top, menu_shown, show_notice, show_perf, show_progress, shown, top_shown};

use std::sync::OnceLock;
use std::sync::atomic::{AtomicU32, Ordering};

/// The version of the running `vodka.exe`, for the panels. Set once at start.
static VERSION: OnceLock<String> = OnceLock::new();

pub fn set_version(version: &str) {
    let _ = VERSION.set(version.to_owned());
}

pub fn version() -> &'static str {
    VERSION.get().map_or("", String::as_str)
}

static PANEL_PERCENT: AtomicU32 = AtomicU32::new(100);

/// Resize the F9 panel on its next drawing, within 75% to 200%.
pub fn ask_panel_scale(percent: u32) {
    PANEL_PERCENT.store(percent.clamp(75, 200), Ordering::Relaxed);
}

/// The requested F9 size before fitting the panel to the output.
pub fn panel_scale() -> u32 {
    PANEL_PERCENT.load(Ordering::Relaxed)
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
#[repr(u32)]
pub enum PanelPosition {
    #[default]
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

impl PanelPosition {
    pub fn from_index(index: u32) -> Self {
        match index {
            1 => Self::TopRight,
            2 => Self::BottomLeft,
            3 => Self::BottomRight,
            _ => Self::TopLeft,
        }
    }
}

static POSITION: AtomicU32 = AtomicU32::new(0);
static MENU_PERCENT: AtomicU32 = AtomicU32::new(100);
static OPACITY: AtomicU32 = AtomicU32::new(80);

pub fn ask_panel_position(position: PanelPosition) {
    POSITION.store(position as u32, Ordering::Relaxed);
}

pub fn panel_position() -> PanelPosition {
    PanelPosition::from_index(POSITION.load(Ordering::Relaxed))
}

pub fn ask_menu_scale(percent: u32) {
    MENU_PERCENT.store(percent.clamp(75, 115), Ordering::Relaxed);
}

pub fn menu_scale() -> u32 {
    MENU_PERCENT.load(Ordering::Relaxed)
}

pub fn ask_overlay_opacity(percent: u32) {
    OPACITY.store(percent.clamp(40, 100), Ordering::Relaxed);
}

pub fn overlay_opacity() -> u32 {
    OPACITY.load(Ordering::Relaxed)
}

/// In-game mod card (F1 arabization, F3 cars, F4 handling): shows the
/// feature group and how each is controlled. Native mods load before the
/// title starts, so enabling/disabling stays the launcher's master switch
/// (next launch); this card is the safe in-game menu equivalent and never
/// loads or unloads code mid-game. Pressing the same key hides it.
static MOD_CARD: AtomicU32 = AtomicU32::new(0);
pub fn mod_card(key: u32) {
    use larp_overlay::Notice;
    if MOD_CARD.swap(key, Ordering::Relaxed) == key {
        MOD_CARD.store(0, Ordering::Relaxed);
        hide_top();
        return;
    }
    let (headline, detail) = match key {
        1 => ("Arabization (F1)",
              "Arabization, homes, store, street cars. Install inside the arabization app from the launcher mods list; enable/disable in the launcher, applies next launch."),
        3 => ("Cars (F3)",
              "Press F12 in game for the cars menu. Enable/disable in the launcher mods list, applies next launch."),
        _ => ("Handling & speedometer (F4)",
              "Handling and speedometer (F12 cycles speedometer styles) plus activity status. Enable/disable in the launcher mods list, applies next launch."),
    };
    show_progress(Notice::Progress {
        headline: headline.into(),
        detail: Some(detail.into()),
        done: None,
        warning: None,
    });
}

/// SBT main mod board (F12): full in-game interface listing every SBT mod
/// feature with its state. Up/Down selects, Enter activates: native-menu
/// features (cars/handling/speedometer) get a Home pulse so their own menu
/// opens/closes now; other features toggle their mod file (.disabled
/// suffix, the launcher's own convention) persisted for the next launch,
/// because native mods load before the title starts and cannot be
/// loaded/unloaded mid-game. That limitation is stated on the board.
pub struct SbtFeature {
    pub name: &'static str,
    pub how: &'static str,
    /// Lowercase filename fragments identifying the installed mod file.
    pub match_fragments: &'static [&'static str],
    /// Enter pulses Home to open/close the feature's own menu now.
    pub native_menu: bool,
}
pub const SBT_FEATURES: [SbtFeature; 8] = [
    SbtFeature { name: "الأونلاين", how: "وضع الأونلاين.", match_fragments: &["online"], native_menu: false },
    SbtFeature { name: "التعريب", how: "لغة اللعبة بالعربي، يثبّت من برنامج التعريب في المشغّل.", match_fragments: &["meerab", "oden"], native_menu: false },
    SbtFeature { name: "السيارات", how: "قائمة السيارات واستدعاؤها.", match_fragments: &["carsvimod"], native_menu: true },
    SbtFeature { name: "الوزنية", how: "قائمة تعديل الوزنية.", match_fragments: &["handling"], native_menu: true },
    SbtFeature { name: "عدّاد السرعة", how: "يبدّل أشكال عدّاد السرعة.", match_fragments: &["moaathspeed", "speedometer"], native_menu: true },
    SbtFeature { name: "الخريطة", how: "الخريطة التفاعلية.", match_fragments: &["oden-map", "interactive-map"], native_menu: false },
    SbtFeature { name: "المصارعة", how: "مود المصارعة.", match_fragments: &["wrestling"], native_menu: false },
    SbtFeature { name: "البيوت", how: "البيوت والمتجر وسيارات الشوارع، تثبّت من برنامج التعريب في المشغّل.", match_fragments: &["homestead"], native_menu: false },
];
static BOARD_OPEN: AtomicU32 = AtomicU32::new(0);
static BOARD_SEL: AtomicU32 = AtomicU32::new(0);

pub fn sbt_board_open() -> bool { BOARD_OPEN.load(Ordering::Relaxed) != 0 }

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum FeatureState { Enabled, Disabled, Missing }

/// Same folders the loader reads, in the same order: LARP_MODS_DIR
/// first, then mods beside the executable. Scanning only one made
/// enabled mods look missing (or vice versa).
fn mods_dirs() -> Vec<std::path::PathBuf> {
    let mut dirs = Vec::new();
    if let Some(dir) = std::env::var_os("LARP_MODS_DIR").filter(|v| !v.is_empty()) {
        dirs.push(dir.into());
    }
    if let Some(dir) = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.join("mods"))) {
        if !dirs.contains(&dir) { dirs.push(dir); }
    }
    dirs
}

/// The feature's installed mod file and whether it is enabled (no
/// `.disabled` suffix), mirroring the launcher's convention.
fn feature_file(feature: &SbtFeature) -> Option<(std::path::PathBuf, bool)> {
    let mut disabled = None;
    for entry in mods_dirs().iter().filter_map(|d| std::fs::read_dir(d).ok()).flatten().flatten() {
        let path = entry.path();
        let name = path.file_name()?.to_string_lossy().to_lowercase();
        let base = name.strip_suffix(".disabled").unwrap_or(&name);
        if !(base.ends_with(".dll") || base.ends_with(".asi")) { continue; }
        if !feature.match_fragments.iter().any(|f| base.contains(f)) { continue; }
        if name.ends_with(".disabled") {
            disabled = Some((path, false));
        } else {
            return Some((path, true));
        }
    }
    disabled
}

fn feature_state(feature: &SbtFeature) -> FeatureState {
    match feature_file(feature) {
        Some((_, true)) => FeatureState::Enabled,
        Some((_, false)) => FeatureState::Disabled,
        None => FeatureState::Missing,
    }
}

fn board_render(detail: Option<String>) {
    use larp_overlay::Notice;
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let items = SBT_FEATURES.iter().map(|f| {
        let state = match feature_state(f) {
            FeatureState::Enabled => " [مفعّلة]",
            FeatureState::Disabled => " [موقوفة]",
            FeatureState::Missing => " [غير مثبّتة]",
        };
        format!("{}{state}", f.name)
    }).collect();
    show_progress(Notice::Board {
        headline: "مود SBT — F12".into(),
        items,
        selected: sel,
        detail,
        footer: "الأسهم فوق/تحت للتنقل، Enter للتشغيل/التبديل، F12 للإغلاق. المودات تُحمَّل قبل بدء اللعبة، فالتفعيل/الإيقاف يطبق التشغيل الجاي.".into(),
    });
}

/// Toggle the board; returns true when it is now open.
pub fn sbt_board_toggle() -> bool {
    if BOARD_OPEN.swap(1, Ordering::Relaxed) == 1 {
        BOARD_OPEN.store(0, Ordering::Relaxed);
        hide_top();
        false
    } else {
        MOD_CARD.store(0, Ordering::Relaxed);
        board_render(None);
        true
    }
}

pub fn sbt_board_move(delta: i32) {
    if !sbt_board_open() { return; }
    let n = SBT_FEATURES.len() as i32;
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as i32 + delta).rem_euclid(n);
    BOARD_SEL.store(sel as u32, Ordering::Relaxed);
    board_render(None);
}

/// Enter: activate the selected feature. Returns true when the caller
/// should pulse Home so a native mod menu opens/closes now.
pub fn sbt_board_select() -> bool {
    if !sbt_board_open() { return false; }
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let feature = &SBT_FEATURES[sel];
    let (status, pulse) = match feature_file(feature) {
        None => (format!("{}: غير مثبّتة بعد. ثبّتها من قائمة مود SBT في المشغّل أولًا، ثم شغّل اللعبة.", feature.name), false),
        Some((_, true)) if feature.native_menu => {
            // Close the board first so the native menu is visible.
            BOARD_OPEN.store(0, Ordering::Relaxed);
            hide_top();
            return true;
        }
        Some((path, enabled)) => {
            let target = if enabled {
                path.with_file_name(format!("{}.disabled", path.file_name().unwrap_or_default().to_string_lossy()))
            } else {
                path.with_file_name(path.file_name().unwrap_or_default().to_string_lossy().trim_end_matches(".disabled"))
            };
            match std::fs::rename(&path, &target) {
                Ok(()) if enabled => (format!("{}: أوقفتها. يطبق الإيقاف التشغيل الجاي لأن المودات تُحمَّل قبل بدء اللعبة.", feature.name), false),
                Ok(()) => (format!("{}: فعّلتها. يطبق التفعيل التشغيل الجاي لأن المودات تُحمَّل قبل بدء اللعبة. {}", feature.name, feature.how), false),
                Err(_) => (format!("{}: ما قدرت أبدّل حالتها الآن. بدّلها من قائمة مود SBT في المشغّل.", feature.name), false),
            }
        }
    };
    board_render(Some(status));
    pulse
}

#[cfg(test)]
mod board_tests {
    use super::*;
    #[test]
    fn board_lists_all_features_and_toggles() {
        assert_eq!(SBT_FEATURES.len(), 8);
        for name in ["الأونلاين", "التعريب", "السيارات", "الوزنية", "عدّاد السرعة", "الخريطة", "المصارعة", "البيوت"] {
            assert!(SBT_FEATURES.iter().any(|f| f.name == name), "{name}");
        }
        BOARD_OPEN.store(0, Ordering::Relaxed);
        assert!(sbt_board_toggle() && sbt_board_open());
        sbt_board_move(1);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 1);
        sbt_board_move(-2);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 7);
        let _ = sbt_board_select();
        assert!(!sbt_board_toggle() && !sbt_board_open());
    }
}
