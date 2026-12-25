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
pub(crate) use places::{board_shown, hide_alert, hide_board, hide_corner, hide_top, menu_shown, show_board, show_notice, show_perf, show_progress, shown, top_shown};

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

/// SBT main mod menu (F12): a complete integrated menu reusing the F10
/// settings panel (tabs, rows, switches, info pane, hints). Categories are
/// tabs; each feature row shows its switch and state, the info pane its
/// شرح/حالة. Left/Right تشغيل/إيقاف (persisted .disabled suffix, applies
/// next launch because native mods load before the title starts), Enter
/// opens the feature's own native menu now where it has one.
pub struct SbtFeature {
    pub name: &'static str,
    pub how: &'static str,
    pub category: usize,
    /// Lowercase filename fragments identifying the installed mod file.
    pub match_fragments: &'static [&'static str],
    /// Enter pulses Home to open/close the feature's own menu now.
    pub native_menu: bool,
}
pub const SBT_CATEGORIES: [&str; 6] = ["الكل", "الأونلاين", "التعريب", "السيارات", "الوزنية والعداد", "البيوت والمتجر"];
/// Launch mode chosen in the الأونلاين section / launcher, persisted beside
/// the executable as `sbt-online-mode.txt` ("story" | "online"). The online
/// feature itself still loads before the title starts, so the choice applies
/// on the next launch; no server list is bundled because the inspected
/// online program is closed and exposes no documented server interface.
fn online_mode() -> &'static str {
    std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.join("sbt-online-mode.txt")))
        .and_then(|f| std::fs::read_to_string(f).ok())
        .map(|t| if t.trim() == "online" { "online" } else { "story" }).unwrap_or("story")
}
fn set_online_mode(mode: &str) {
    if let Some(f) = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.join("sbt-online-mode.txt"))) {
        let _ = std::fs::write(f, mode);
    }
}
pub const SBT_FEATURES: [SbtFeature; 17] = [
    SbtFeature { name: "Story Mode", how: "ابدأ القصة. اختيارك ينحفظ ويطبق التشغيل الجاي.", category: 1, match_fragments: &[], native_menu: false },
    SbtFeature { name: "Online", how: "ابدأ الأونلاين بالسيرفر المختار من المشغّل. فعّل ميزة الأونلاين تحت، واختيارك ينحفظ ويطبق التشغيل الجاي.", category: 1, match_fragments: &[], native_menu: false },
    SbtFeature { name: "الأونلاين", how: "وضع الأونلاين حتى 30 لاعب. اختر السيرفر من قسم الأونلاين في المشغّل، وفعّلها من هنا، ويطبق التشغيل الجاي.", category: 1, match_fragments: &["online"], native_menu: false },
    SbtFeature { name: "التعريب والقائمة", how: "لغة اللعبة بالعربي مع قائمة المود. يثبّت من برنامج التعريب في المشغّل، والتفعيل/الإيقاف يطبق التشغيل الجاي.", category: 2, match_fragments: &["meerab", "oden"], native_menu: false },
    SbtFeature { name: "الخريطة", how: "الخريطة التفاعلية داخل اللعبة. فعّلها من هنا ويطبق التشغيل الجاي.", category: 2, match_fragments: &["oden-map", "interactive-map"], native_menu: false },
    SbtFeature { name: "المصارعة", how: "مود المصارعة. فعّله من هنا ويطبق التشغيل الجاي.", category: 2, match_fragments: &["wrestling"], native_menu: false },
    SbtFeature { name: "توليد الإطارات", how: "توليد إطارات إضافية لرفع السلاسة، وقد يأثر على الأداء. فعّله من هنا ويطبق التشغيل الجاي.", category: 2, match_fragments: &["framegen", "oden-fg"], native_menu: false },
    SbtFeature { name: "السيارات", how: "قائمة السيارات: استدعاء وتخصيص السيارات. Enter يفتح قائمة المود الآن داخل اللعبة.", category: 3, match_fragments: &["carsvimod"], native_menu: true },
    SbtFeature { name: "تخصيص السيارات", how: "ألوان وقطع وتضبيط السيارات من قائمة السيارات. Enter يفتحها الآن داخل اللعبة.", category: 3, match_fragments: &["carsvimod"], native_menu: true },
    SbtFeature { name: "سيارات الشوارع", how: "سيارات شوارع إضافية. تثبّت من برنامج التعريب في المشغّل، والتفعيل/الإيقاف يطبق التشغيل الجاي.", category: 3, match_fragments: &["meerab-cars", "streetcars"], native_menu: false },
    SbtFeature { name: "الوزنية", how: "قائمة تعديل الوزنية والتعليق. Enter يفتح قائمة المود الآن داخل اللعبة.", category: 4, match_fragments: &["handling"], native_menu: true },
    SbtFeature { name: "عدّاد السرعة", how: "عدّاد سرعة بثلاثة أشكال. Enter يبدّل الشكل أو يوقفه الآن داخل اللعبة.", category: 4, match_fragments: &["moaathspeed", "speedometer"], native_menu: true },
    SbtFeature { name: "حالة النشاط", how: "حالة نشاطك أثناء اللعب. فعّلها من هنا ويطبق التشغيل الجاي.", category: 4, match_fragments: &["vi_rpc"], native_menu: false },
    SbtFeature { name: "الإصلاح", how: "إصلاح مكتبة المودات. يثبّت أو يُصلح من المشغّل.", category: 4, match_fragments: &["modsdk"], native_menu: false },
    SbtFeature { name: "البيوت", how: "شراء وتزيين البيوت، أثاث وحيوانات وكراجات. تثبّت من برنامج التعريب في المشغّل، والتفعيل/الإيقاف يطبق التشغيل الجاي.", category: 5, match_fragments: &["homestead"], native_menu: false },
    SbtFeature { name: "المتجر", how: "المتجر داخل اللعبة. يثبّت من برنامج التعريب في المشغّل، والتفعيل/الإيقاف يطبق التشغيل الجاي.", category: 5, match_fragments: &["pandamart"], native_menu: false },
    SbtFeature { name: "التعريب — لغة اللعبة", how: "اختر عربي أو English من المشغّل. التفعيل/الإيقاف يطبق التشغيل الجاي.", category: 2, match_fragments: &["meerabhub"], native_menu: false },
];
static BOARD_OPEN: AtomicU32 = AtomicU32::new(0);
static BOARD_TAB: AtomicU32 = AtomicU32::new(0);
/// Index into SBT_FEATURES of the selected feature.
static BOARD_SEL: AtomicU32 = AtomicU32::new(0);
static BOARD_STATUS: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

pub fn sbt_board_open() -> bool {
    BOARD_OPEN.load(Ordering::Relaxed) != 0 && board_shown()
}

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

fn state_text(state: FeatureState) -> &'static str {
    match state {
        FeatureState::Enabled => "مفعّلة",
        FeatureState::Disabled => "موقوفة",
        FeatureState::Missing => "غير مثبّتة",
    }
}

/// Feature indices visible on a tab (0 = الكل).
fn tab_features(tab: usize) -> Vec<usize> {
    SBT_FEATURES.iter().enumerate()
        .filter(|(_, f)| tab == 0 || f.category == tab)
        .map(|(i, _)| i).collect()
}

fn board_render() {
    use larp_overlay::settings::{Control, Info, Row, Setting, Status, Tag};
    use larp_overlay::{KeyHint, SettingsView};
    let tab = (BOARD_TAB.load(Ordering::Relaxed) as usize) % SBT_CATEGORIES.len();
    let visible = tab_features(tab);
    let sel_feature = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let mut rows = vec![Row::Heading {
        title: "مود SBT — كل المودات من مكان واحد".into(),
        note: Some("المودات تُحمَّل قبل بدء اللعبة، فالتشغيل/الإيقاف يطبق التشغيل الجاي. Enter يفتح قائمة المود نفسه الآن.".into()),
        major: true,
    }];
    let mut selected = 1;
    for &i in &visible {
        let f = &SBT_FEATURES[i];
        let state = feature_state(f);
        if i == sel_feature { selected = rows.len(); }
        let mode_row = f.match_fragments.is_empty();
        let chosen = mode_row && ((f.name == "Online") == (online_mode() == "online"));
        rows.push(Row::Setting(Setting {
            label: f.name.into(),
            control: if mode_row { Control::Switch(chosen) } else { match state {
                FeatureState::Missing => Control::Fixed("غير مثبّتة".into()),
                _ => Control::Switch(state == FeatureState::Enabled),
            } },
            changed: false,
            tag: Some(Tag::from(if mode_row { if chosen { "مختار" } else { "غير مختار" } } else { state_text(state) })),
        }));
    }
    let feature = &SBT_FEATURES[sel_feature];
    let state = feature_state(feature);
    let hint = |keys: &[&str], action: &str| KeyHint {
        keys: keys.iter().map(|k| (*k).into()).collect(), action: action.into(),
    };
    show_board(SettingsView {
        version: format!("SBT {}", version()),
        tabs: SBT_CATEGORIES.iter().map(|c| (*c).into()).collect(),
        tab,
        limiter: None,
        fps: None,
        vram: None,
        rows,
        selected,
        scroll: 0.0,
        info: Info {
            title: feature.name.into(),
            notice: (state == FeatureState::Missing && !feature.match_fragments.is_empty())
                .then(|| "غير مثبّتة بعد. ثبّتها من قائمة مود SBT في المشغّل أولًا.".into()),
            about: feature.how.into(),
            facts: vec![
                ("الحالة".into(), if feature.match_fragments.is_empty() {
                    if (feature.name == "Online") == (online_mode() == "online") { "مختار" } else { "غير مختار" }
                } else { state_text(state) }.into()),
                ("فتح قائمة المود".into(), if feature.native_menu { "Enter الآن".into() } else { "من المشغّل".into() }),
                ("تشغيل/إيقاف".into(), "الأسهم يمين/يسار، يطبق التشغيل الجاي".into()),
            ],
            reset: false,
        },
        status: BOARD_STATUS.lock().unwrap_or_else(|e| e.into_inner()).clone()
            .map(|text| Status { text, problem: false }),
        hints: vec![
            hint(&["↑", "↓"], "اختيار"),
            hint(&["←", "→"], "تشغيل/إيقاف"),
            hint(&["Enter"], "فتح قائمة المود"),
            hint(&["Tab"], "القسم"),
            hint(&["F12"], "إغلاق"),
        ],
        hover: None,
    });
}

fn set_status(text: String) {
    *BOARD_STATUS.lock().unwrap_or_else(|e| e.into_inner()) = Some(text);
}

/// Toggle the menu; returns true when it is now open.
pub fn sbt_board_toggle() -> bool {
    if sbt_board_open() {
        BOARD_OPEN.store(0, Ordering::Relaxed);
        hide_board();
        false
    } else {
        BOARD_OPEN.store(1, Ordering::Relaxed);
        MOD_CARD.store(0, Ordering::Relaxed);
        board_render();
        true
    }
}

pub fn sbt_board_close() {
    BOARD_OPEN.store(0, Ordering::Relaxed);
    hide_board();
}

/// Tab: next category, selection to its first feature.
pub fn sbt_board_tab() {
    if !sbt_board_open() { return; }
    let tab = (BOARD_TAB.load(Ordering::Relaxed) as usize + 1) % SBT_CATEGORIES.len();
    BOARD_TAB.store(tab as u32, Ordering::Relaxed);
    if let Some(&first) = tab_features(tab).first() {
        BOARD_SEL.store(first as u32, Ordering::Relaxed);
    }
    board_render();
}

pub fn sbt_board_move(delta: i32) {
    if !sbt_board_open() { return; }
    let tab = (BOARD_TAB.load(Ordering::Relaxed) as usize) % SBT_CATEGORIES.len();
    let visible = tab_features(tab);
    if visible.is_empty() { return; }
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let at = visible.iter().position(|&i| i == sel).unwrap_or(0) as i32;
    let next = visible[(at + delta).rem_euclid(visible.len() as i32) as usize];
    BOARD_SEL.store(next as u32, Ordering::Relaxed);
    board_render();
}

/// تشغيل/إيقاف the selected feature (persisted, next launch).
pub fn sbt_board_toggle_feature() {
    if !sbt_board_open() { return; }
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let feature = &SBT_FEATURES[sel];
    if feature.match_fragments.is_empty() {
        set_online_mode(if feature.name == "Online" { "online" } else { "story" });
        set_status(format!("{}: اخترته، وينحفظ ويطبق التشغيل الجاي.", feature.name));
        board_render();
        return;
    }
    match feature_file(feature) {
        None => set_status(format!("{}: غير مثبّتة بعد. ثبّتها من قائمة مود SBT في المشغّل أولًا.", feature.name)),
        Some((path, enabled)) => {
            let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
            let target = if enabled {
                path.with_file_name(format!("{name}.disabled"))
            } else {
                path.with_file_name(name.trim_end_matches(".disabled"))
            };
            match std::fs::rename(&path, &target) {
                Ok(()) => set_status(format!(
                    "{}: {} — يطبق التشغيل الجاي لأن المودات تُحمَّل قبل بدء اللعبة.",
                    feature.name, if enabled { "أوقفتها" } else { "فعّلتها" })),
                Err(_) => set_status(format!("{}: ما قدرت أبدّل حالتها الآن. بدّلها من المشغّل.", feature.name)),
            }
        }
    }
    board_render();
}

/// Enter: open the selected feature's own menu now. Returns true when
/// the caller should pulse Home so a native mod menu opens/closes.
pub fn sbt_board_select() -> bool {
    if !sbt_board_open() { return false; }
    let sel = (BOARD_SEL.load(Ordering::Relaxed) as usize) % SBT_FEATURES.len();
    let feature = &SBT_FEATURES[sel];
    if feature.match_fragments.is_empty() {
        set_online_mode(if feature.name == "Online" { "online" } else { "story" });
        set_status(format!("{}: اخترته، وينحفظ ويطبق التشغيل الجاي.", feature.name));
        board_render();
        return false;
    }
    match feature_file(feature) {
        Some((_, true)) if feature.native_menu => {
            // Close the menu first so the native menu is visible.
            sbt_board_close();
            true
        }
        Some((_, true)) => {
            set_status(format!("{} مفعّلة. قائمتها من المشغّل، والتشغيل/الإيقاف بالأسهم يمين/يسار.", feature.name));
            board_render();
            false
        }
        Some((_, false)) => {
            set_status(format!("{} موقوفة. فعّلها بالأسهم يمين/يسار ثم شغّل اللعبة من جديد.", feature.name));
            board_render();
            false
        }
        None => {
            set_status(format!("{}: غير مثبّتة بعد. ثبّتها من قائمة مود SBT في المشغّل أولًا.", feature.name));
            board_render();
            false
        }
    }
}

#[cfg(test)]
mod board_tests {
    use super::*;
    #[test]
    fn board_lists_all_features_and_toggles() {
        assert_eq!(SBT_FEATURES.len(), 17);
        for name in ["Story Mode", "Online", "الأونلاين", "التعريب والقائمة", "السيارات", "الوزنية", "عدّاد السرعة", "الخريطة", "المصارعة", "البيوت", "المتجر", "توليد الإطارات"] {
            assert!(SBT_FEATURES.iter().any(|f| f.name == name), "{name}");
        }
        BOARD_OPEN.store(0, Ordering::Relaxed);
        BOARD_TAB.store(0, Ordering::Relaxed);
        BOARD_SEL.store(0, Ordering::Relaxed);
        assert!(sbt_board_toggle() && sbt_board_open());
        sbt_board_move(1);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 1);
        sbt_board_move(-2);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 16);
        sbt_board_tab(); // الأونلاين: first feature is Story Mode
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 0);
        sbt_board_move(1);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 1);
        sbt_board_move(1);
        assert_eq!(BOARD_SEL.load(Ordering::Relaxed), 2);
        let _ = sbt_board_select();
        sbt_board_toggle_feature();
        assert!(!sbt_board_toggle() && !sbt_board_open());
        // Every feature is in exactly one non-الكل category.
        for f in &SBT_FEATURES { assert!((1..SBT_CATEGORIES.len()).contains(&f.category)); }
        assert_eq!(tab_features(0).len(), 17);
    }
}
