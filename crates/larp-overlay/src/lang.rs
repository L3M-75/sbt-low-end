//! The overlays' language: Arabic from the first run, English one switch
//! away. The choice itself is the owner's to load and save (settings.ini
//! and the launcher's language, in `larp-hle`); this is only the state the
//! drawing reads, shared by F9, F10 and the notices so they switch together.

use std::cell::Cell;
use std::sync::atomic::{AtomicU8, Ordering};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lang {
    Arabic,
    English,
}

impl Lang {
    /// The language before any saved choice or launcher hint: Arabic.
    pub const DEFAULT: Lang = Lang::Arabic;

    /// `"ar"` or `"en"`, as saved in settings.ini and passed by the launcher.
    pub fn code(self) -> &'static str {
        match self {
            Lang::Arabic => "ar",
            Lang::English => "en",
        }
    }

    pub fn from_code(code: &str) -> Option<Lang> {
        match code.trim().to_ascii_lowercase().as_str() {
            "ar" | "arabic" => Some(Lang::Arabic),
            "en" | "english" => Some(Lang::English),
            _ => None,
        }
    }

    pub fn other(self) -> Lang {
        match self {
            Lang::Arabic => Lang::English,
            Lang::English => Lang::Arabic,
        }
    }

    pub fn is_arabic(self) -> bool {
        self == Lang::Arabic
    }
}

static CURRENT: AtomicU8 = AtomicU8::new(0); // 0 Arabic, 1 English.

thread_local! {
    /// A per-thread override for tests and previews, so a test that pins a
    /// language cannot race the panels another test draws. The overlay's
    /// own unit tests start in English (the layout they were written
    /// against) and opt into Arabic where they check it.
    static OVERRIDE: Cell<Option<Lang>> = const {
        Cell::new(if cfg!(test) { Some(Lang::English) } else { None })
    };
}

/// The language the panels draw in now.
pub fn lang() -> Lang {
    OVERRIDE
        .with(|cell| cell.get())
        .unwrap_or_else(|| match CURRENT.load(Ordering::Relaxed) {
            1 => Lang::English,
            _ => Lang::Arabic,
        })
}

pub fn is_arabic() -> bool {
    lang().is_arabic()
}

/// Switch every panel to `lang`. Saving the choice is the caller's part.
pub fn set_lang(lang: Lang) {
    CURRENT.store(u8::from(lang == Lang::English), Ordering::Relaxed);
    OVERRIDE.with(|cell| cell.set(None));
}

/// Pin this thread to a language (tests, previews); `None` follows the
/// shared choice again.
pub fn set_thread_lang(lang: Option<Lang>) {
    OVERRIDE.with(|cell| cell.set(lang));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arabic_is_the_default_and_codes_round_trip() {
        assert_eq!(Lang::DEFAULT, Lang::Arabic);
        for lang in [Lang::Arabic, Lang::English] {
            assert_eq!(Lang::from_code(lang.code()), Some(lang));
            assert_eq!(lang.other().other(), lang);
        }
        assert_eq!(Lang::from_code(" ar "), Some(Lang::Arabic));
        assert_eq!(Lang::from_code("fr"), None);
        // The unit tests pin English; the shared default stays Arabic.
        set_thread_lang(None);
        assert_eq!(lang(), Lang::Arabic);
        set_thread_lang(Some(Lang::English));
    }
}
