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

/// SBT main mod board (F12): one in-game board listing every SBT mod
/// feature. Up/Down selects, Enter shows how the selected feature is
/// controlled, F12 closes. Native mods load before the title starts, so
/// enable/disable stays the launcher master switch (next launch); the
/// board never loads/unloads code mid-game. F12 still mirrors to Home so
/// native mod menus (cars/handling/speedometer) open as before.
pub const SBT_FEATURES: [(&str, &str); 8] = [
    ("Online", "Online mode. Enable/disable in the launcher SBT mod list, applies next launch."),
    ("Arabic", "Arabic language. Install inside the arabization app from the launcher; enable/disable in the launcher, applies next launch."),
    ("Cars / spawn", "Cars menu opens with F12 (native menu). Enable/disable in the launcher, applies next launch."),
    ("Handling", "Handling menu opens with F12 (native menu). Enable/disable in the launcher, applies next launch."),
    ("Speedometer", "F12 cycles speedometer styles. Enable/disable in the launcher, applies next launch."),
    ("Map", "Interactive map. Enable/disable in the launcher SBT mod list, applies next launch."),
    ("Wrestling", "Wrestling. Enable/disable in the launcher SBT mod list, applies next launch."),
    ("Houses", "Houses, store and street cars. Install inside the arabization app from the launcher; enable/disable in the launcher, applies next launch."),
];
static BOARD_OPEN: AtomicU32 = AtomicU32::new(0);
static BOARD_SEL: AtomicU32 = AtomicU32::new(0);

pub fn sbt_board_open() -> bool { BOARD_OPEN.load(Ordering::Relaxed) != 0 }

fn board_render(detail: Option<String>) {
    use larp_overlay::Notice;
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let mut list = String::new();
    for (i, (name, _)) in SBT_FEATURES.iter().enumerate() {
        list.push_str(if i == sel { "> " } else { "  " });
        list.push_str(name);
        list.push_str("   ");
    }
    let detail = detail.unwrap_or_else(|| format!("{list}\nUp/Down select, Enter details, F12 close. Enable/disable in launcher, applies next launch."));
    show_progress(Notice::Progress {
        headline: "SBT Mod (F12)".into(),
        detail: Some(detail),
        done: None,
        warning: None,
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

pub fn sbt_board_select() {
    if !sbt_board_open() { return; }
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let (name, how) = SBT_FEATURES[sel];
    board_render(Some(format!("{name}: {how}\nUp/Down select, F12 close.")));
}

#[cfg(test)]
mod board_tests {
    use super::*;
    #[test]
    fn board_lists_all_features_and_toggles() {
        assert_eq!(SBT_FEATURES.len(), 8);
        for name in ["Online", "Arabic", "Cars / spawn", "Handling", "Speedometer", "Map", "Wrestling", "Houses"] {
            assert!(SBT_FEATURES.iter().any(|(n, _)| *n == name), "{name}");
        }
        BOARD_OPEN.store(0, Ordering::Relaxed);
        assert!(sbt_board_toggle() && sbt_board_open());
        sbt_board_move(1);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 1);
        sbt_board_move(-2);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 7);
        sbt_board_select();
        assert!(!sbt_board_toggle() && !sbt_board_open());
    }
}
