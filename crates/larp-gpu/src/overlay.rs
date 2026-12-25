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

/// In-game mod card (F1 Meerab, F3 Mohammed, F4 мoaaтн): shows the
/// author's mods and how each is controlled. Native mods load before the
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
        1 => ("Ryū — MeerabHub (F1)",
              "Arabization, Homestead, pandamart, street cars. Install inside the MeerabHub app from the launcher mods list; enable/disable in the launcher, applies next launch."),
        3 => ("Mohammed — CarsVIMod (F3)",
              "Press Home in game for the CarsVIMod menu. Enable/disable in the launcher mods list, applies next launch."),
        _ => ("мoaaтн mods (F4)",
              "Handling menu and speedometer (Home cycles speedometer styles) plus vi_rpc. Enable/disable in the launcher mods list, applies next launch."),
    };
    show_progress(Notice::Progress {
        headline: headline.into(),
        detail: Some(detail.into()),
        done: None,
        warning: None,
    });
}
