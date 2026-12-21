//! Arabic shaping and visual ordering, by hand.
//!
//! The overlay draws glyphs left to right with no layout engine, so Arabic
//! text is converted here first: letters take their presentation forms
//! (initial, medial, final, isolated, with the lam-alef ligatures), then a
//! simplified bidirectional pass puts the runs in visual order. Latin words
//! and numbers stay left-to-right inside an Arabic line, brackets mirror,
//! and a line with no Arabic in it comes back untouched.
//!
//! This is deliberately not the full Unicode bidi algorithm: one paragraph
//! direction (the first strong character), neutrals take the surrounding or
//! paragraph direction, and numbers are one left-to-right run. That covers
//! the panels' labels, sentences and figures.

use std::borrow::Cow;

/// Whether `c` is drawn with the Arabic face.
pub fn is_arabic(c: char) -> bool {
    matches!(c, '\u{600}'..='\u{6ff}' | '\u{fb50}'..='\u{fdff}' | '\u{fe70}'..='\u{feff}')
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Class {
    Right,
    Left,
    Neutral,
}

fn class(text: &[char], i: usize) -> Class {
    let c = text[i];
    match c {
        // Arabic letters, punctuation and presentation forms.
        '\u{600}'..='\u{6ff}' | '\u{fb50}'..='\u{fdff}' | '\u{fe70}'..='\u{feff}' => {
            // Arabic-Indic digits read left to right, like European ones.
            if matches!(c, '\u{660}'..='\u{669}' | '\u{6f0}'..='\u{6f9}') {
                Class::Left
            } else {
                Class::Right
            }
        }
        c if c.is_alphanumeric() => Class::Left,
        // A percent sign or a decimal point belongs to its number.
        '%' | '.' | ','
            if text
                .get(i.wrapping_sub(1))
                .is_some_and(|p| p.is_ascii_digit())
                || text.get(i + 1).is_some_and(|n| n.is_ascii_digit()) =>
        {
            Class::Left
        }
        _ => Class::Neutral,
    }
}

/// Presentation forms of an Arabic letter: isolated, final, initial, medial.
/// Letters that never join forward repeat the isolated/final pair.
fn forms(c: char) -> Option<[u32; 4]> {
    Some(match c as u32 {
        0x0621 => [0xFE80, 0xFE80, 0xFE80, 0xFE80],
        0x0622 => [0xFE81, 0xFE82, 0xFE81, 0xFE82],
        0x0623 => [0xFE83, 0xFE84, 0xFE83, 0xFE84],
        0x0624 => [0xFE85, 0xFE86, 0xFE85, 0xFE86],
        0x0625 => [0xFE87, 0xFE88, 0xFE87, 0xFE88],
        0x0626 => [0xFE89, 0xFE8A, 0xFE8B, 0xFE8C],
        0x0627 => [0xFE8D, 0xFE8E, 0xFE8D, 0xFE8E],
        0x0628 => [0xFE8F, 0xFE90, 0xFE91, 0xFE92],
        0x0629 => [0xFE93, 0xFE94, 0xFE93, 0xFE94],
        0x062A => [0xFE95, 0xFE96, 0xFE97, 0xFE98],
        0x062B => [0xFE99, 0xFE9A, 0xFE9B, 0xFE9C],
        0x062C => [0xFE9D, 0xFE9E, 0xFE9F, 0xFEA0],
        0x062D => [0xFEA1, 0xFEA2, 0xFEA3, 0xFEA4],
        0x062E => [0xFEA5, 0xFEA6, 0xFEA7, 0xFEA8],
        0x062F => [0xFEA9, 0xFEAA, 0xFEA9, 0xFEAA],
        0x0630 => [0xFEAB, 0xFEAC, 0xFEAB, 0xFEAC],
        0x0631 => [0xFEAD, 0xFEAE, 0xFEAD, 0xFEAE],
        0x0632 => [0xFEAF, 0xFEB0, 0xFEAF, 0xFEB0],
        0x0633 => [0xFEB1, 0xFEB2, 0xFEB3, 0xFEB4],
        0x0634 => [0xFEB5, 0xFEB6, 0xFEB7, 0xFEB8],
        0x0635 => [0xFEB9, 0xFEBA, 0xFEBB, 0xFEBC],
        0x0636 => [0xFEBD, 0xFEBE, 0xFEBF, 0xFEC0],
        0x0637 => [0xFEC1, 0xFEC2, 0xFEC3, 0xFEC4],
        0x0638 => [0xFEC5, 0xFEC6, 0xFEC7, 0xFEC8],
        0x0639 => [0xFEC9, 0xFECA, 0xFECB, 0xFECC],
        0x063A => [0xFECD, 0xFECE, 0xFECF, 0xFED0],
        0x0641 => [0xFED1, 0xFED2, 0xFED3, 0xFED4],
        0x0642 => [0xFED5, 0xFED6, 0xFED7, 0xFED8],
        0x0643 => [0xFED9, 0xFEDA, 0xFEDB, 0xFEDC],
        0x0644 => [0xFEDD, 0xFEDE, 0xFEDF, 0xFEE0],
        0x0645 => [0xFEE1, 0xFEE2, 0xFEE3, 0xFEE4],
        0x0646 => [0xFEE5, 0xFEE6, 0xFEE7, 0xFEE8],
        0x0647 => [0xFEE9, 0xFEEA, 0xFEEB, 0xFEEC],
        0x0648 => [0xFEED, 0xFEEE, 0xFEED, 0xFEEE],
        0x0649 => [0xFEEF, 0xFEF0, 0xFBE8, 0xFBE9],
        0x064A => [0xFEF1, 0xFEF2, 0xFEF3, 0xFEF4],
        0x0671 => [0xFB50, 0xFB51, 0xFB50, 0xFB51],
        0x0677 => [0xFBDD, 0xFBDD, 0xFBDD, 0xFBDD],
        0x0679 => [0xFB66, 0xFB67, 0xFB68, 0xFB69],
        0x067A => [0xFB5E, 0xFB5F, 0xFB60, 0xFB61],
        0x067B => [0xFB52, 0xFB53, 0xFB54, 0xFB55],
        0x067E => [0xFB56, 0xFB57, 0xFB58, 0xFB59],
        0x067F => [0xFB62, 0xFB63, 0xFB64, 0xFB65],
        0x0680 => [0xFB5A, 0xFB5B, 0xFB5C, 0xFB5D],
        0x0683 => [0xFB76, 0xFB77, 0xFB78, 0xFB79],
        0x0684 => [0xFB72, 0xFB73, 0xFB74, 0xFB75],
        0x0686 => [0xFB7A, 0xFB7B, 0xFB7C, 0xFB7D],
        0x0687 => [0xFB7E, 0xFB7F, 0xFB80, 0xFB81],
        0x0688 => [0xFB88, 0xFB89, 0xFB88, 0xFB89],
        0x068C => [0xFB84, 0xFB85, 0xFB84, 0xFB85],
        0x068D => [0xFB82, 0xFB83, 0xFB82, 0xFB83],
        0x068E => [0xFB86, 0xFB87, 0xFB86, 0xFB87],
        0x0691 => [0xFB8C, 0xFB8D, 0xFB8C, 0xFB8D],
        0x0698 => [0xFB8A, 0xFB8B, 0xFB8A, 0xFB8B],
        0x06A4 => [0xFB6A, 0xFB6B, 0xFB6C, 0xFB6D],
        0x06A6 => [0xFB6E, 0xFB6F, 0xFB70, 0xFB71],
        0x06A9 => [0xFB8E, 0xFB8F, 0xFB90, 0xFB91],
        0x06AD => [0xFBD3, 0xFBD4, 0xFBD5, 0xFBD6],
        0x06AF => [0xFB92, 0xFB93, 0xFB94, 0xFB95],
        0x06B1 => [0xFB9A, 0xFB9B, 0xFB9C, 0xFB9D],
        0x06B3 => [0xFB96, 0xFB97, 0xFB98, 0xFB99],
        0x06BA => [0xFB9E, 0xFB9F, 0xFB9E, 0xFB9F],
        0x06BB => [0xFBA0, 0xFBA1, 0xFBA2, 0xFBA3],
        0x06BE => [0xFBAA, 0xFBAB, 0xFBAC, 0xFBAD],
        0x06C0 => [0xFBA4, 0xFBA5, 0xFBA4, 0xFBA5],
        0x06C1 => [0xFBA6, 0xFBA7, 0xFBA8, 0xFBA9],
        0x06C5 => [0xFBE0, 0xFBE1, 0xFBE0, 0xFBE1],
        0x06C6 => [0xFBD9, 0xFBDA, 0xFBD9, 0xFBDA],
        0x06C7 => [0xFBD7, 0xFBD8, 0xFBD7, 0xFBD8],
        0x06C8 => [0xFBDB, 0xFBDC, 0xFBDB, 0xFBDC],
        0x06C9 => [0xFBE2, 0xFBE3, 0xFBE2, 0xFBE3],
        0x06CB => [0xFBDE, 0xFBDF, 0xFBDE, 0xFBDF],
        0x06CC => [0xFBFC, 0xFBFD, 0xFBFE, 0xFBFF],
        0x06D0 => [0xFBE4, 0xFBE5, 0xFBE6, 0xFBE7],
        0x06D2 => [0xFBAE, 0xFBAF, 0xFBAE, 0xFBAF],
        0x06D3 => [0xFBB0, 0xFBB1, 0xFBB0, 0xFBB1],
        _ => return None,
    })
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Join {
    /// Joins to both neighbours (beh, seen, lam, ...).
    Dual,
    /// Joins to the letter before it only (alef, dal, reh, waw, ...).
    Right,
    /// Never joins (hamza, punctuation, marks handled apart).
    None,
}

fn join(c: char) -> Join {
    if c == '\u{640}' {
        return Join::Dual; // Tatweel.
    }
    let Some([isolated, fin, initial, medial]) = forms(c) else {
        return Join::None;
    };
    if initial != isolated || medial != fin {
        Join::Dual
    } else if fin != isolated {
        Join::Right
    } else {
        Join::None
    }
}

/// Combining marks: transparent to joining, kept with their letter.
fn is_mark(c: char) -> bool {
    matches!(c, '\u{610}'..='\u{61a}' | '\u{64b}'..='\u{65f}' | '\u{670}' | '\u{6d6}'..='\u{6ed}')
}

const ZWJ: char = '\u{200d}';
const ZWNJ: char = '\u{200c}';

/// The lam-alef ligature for the alef after a lam, isolated and final.
fn lam_alef(alef: char) -> Option<(char, char)> {
    Some(match alef {
        'ا' => ('\u{fefb}', '\u{fefc}'),
        'أ' => ('\u{fef7}', '\u{fef8}'),
        'إ' => ('\u{fef9}', '\u{fefa}'),
        'آ' => ('\u{fef5}', '\u{fef6}'),
        _ => return None,
    })
}

/// One Arabic run, shaped and reversed into visual order. The run is in
/// logical order and holds only right-to-left characters and the neutrals
/// that resolved to them.
fn shape_run(run: &[char], out: &mut String) {
    // Clusters in logical order: a shaped letter and its marks. A cluster
    // also remembers whether the next cluster joins back to it, which the
    // shaping of that next cluster already used.
    let mut clusters: Vec<String> = Vec::with_capacity(run.len());
    let mut i = 0;
    // Whether the previous letter joins forward to this one.
    let mut joins_back = false;
    while i < run.len() {
        let c = run[i];
        if is_mark(c) {
            // A mark with no letter before it stands alone.
            match clusters.last_mut() {
                Some(cluster) => cluster.push(c),
                None => clusters.push(c.to_string()),
            }
            i += 1;
            continue;
        }
        if c == ZWNJ {
            joins_back = false;
            i += 1;
            continue;
        }
        if c == ZWJ {
            // Asks the neighbours to join; the next letter decides.
            joins_back = true;
            i += 1;
            continue;
        }
        // Lam-alef: one ligature, which itself never joins forward.
        if c == 'ل' && run.get(i + 1).is_some_and(|&next| lam_alef(next).is_some()) {
            let (isolated, fin) = lam_alef(run[i + 1]).unwrap();
            clusters.push(if joins_back { fin } else { isolated }.to_string());
            joins_back = false;
            i += 2;
            continue;
        }
        let shaped = match forms(c) {
            Some(forms) => {
                let joins_forward = join(c) == Join::Dual
                    && run[i + 1..]
                        .iter()
                        .find(|&&next| !is_mark(next))
                        .is_some_and(|&next| next == ZWJ || join(next) != Join::None);
                let form = match (joins_back, joins_forward) {
                    (false, false) => forms[0],
                    (true, false) => forms[1],
                    (false, true) => forms[2],
                    (true, true) => forms[3],
                };
                char::from_u32(form).unwrap_or(c)
            }
            None => mirror(c),
        };
        clusters.push(shaped.to_string());
        joins_back = join(c) == Join::Dual;
        i += 1;
    }
    for cluster in clusters.iter().rev() {
        out.push_str(cluster);
    }
}

/// Brackets point the other way in a right-to-left run.
fn mirror(c: char) -> char {
    match c {
        '(' => ')',
        ')' => '(',
        '[' => ']',
        ']' => '[',
        '{' => '}',
        '}' => '{',
        '<' => '>',
        '>' => '<',
        _ => c,
    }
}

/// `text` in visual order, Arabic shaped. Text without Arabic is returned
/// as it is, so English panels draw exactly what they drew before.
pub fn visual(text: &str) -> Cow<'_, str> {
    if !text.chars().any(is_arabic) {
        return Cow::Borrowed(text);
    }
    let chars: Vec<char> = text.chars().collect();
    let classes: Vec<Class> = (0..chars.len()).map(|i| class(&chars, i)).collect();
    let base = classes
        .iter()
        .copied()
        .find(|&c| c != Class::Neutral)
        .unwrap_or(Class::Left);
    // Neutrals between two runs of one direction take it; the rest take the
    // paragraph direction.
    let mut resolved = classes.clone();
    let mut i = 0;
    while i < chars.len() {
        if classes[i] != Class::Neutral {
            i += 1;
            continue;
        }
        let start = i;
        while i < chars.len() && classes[i] == Class::Neutral {
            i += 1;
        }
        let before = (start > 0).then(|| classes[start - 1]);
        let after = classes.get(i).copied();
        let take = match (before, after) {
            (Some(a), Some(b)) if a == b => a,
            _ => base,
        };
        resolved[start..i].fill(take);
    }
    // Runs in logical order, then reversed for a right-to-left paragraph.
    let mut runs: Vec<(Class, usize, usize)> = Vec::new();
    let mut start = 0;
    for i in 1..=chars.len() {
        if i == chars.len() || resolved[i] != resolved[start] {
            runs.push((resolved[start], start, i));
            start = i;
        }
    }
    if base == Class::Right {
        runs.reverse();
    }
    let mut out = String::with_capacity(text.len());
    for (kind, from, to) in runs {
        match kind {
            Class::Right => shape_run(&chars[from..to], &mut out),
            _ => out.extend(&chars[from..to]),
        }
    }
    Cow::Owned(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shaped(text: &str) -> String {
        visual(text).into_owned()
    }

    #[test]
    fn english_and_numbers_pass_through() {
        for text in ["", "Graphics", "1280×720", "97% busy", "S.B.T 0.1.2", "← →"] {
            assert_eq!(visual(text), text);
        }
    }

    #[test]
    fn letters_join_in_visual_order() {
        // سلام: seen initial, lam-alef final ligature, meem isolated;
        // visual order is meem, ligature, seen.
        assert_eq!(shaped("سلام"), "\u{fee1}\u{fefc}\u{feb3}");
        // العربية: alef isolated, lam initial, ain medial, reh final, beh
        // initial, yeh medial, teh marbuta final, drawn right to left.
        assert_eq!(
            shaped("العربية"),
            "\u{fe94}\u{fef4}\u{fe91}\u{feae}\u{fecc}\u{fedf}\u{fe8d}"
        );
        // A word of right-joining letters only: دار. Nothing joins forward,
        // so each letter stands isolated.
        assert_eq!(shaped("دار"), "\u{fead}\u{fe8d}\u{fea9}");
        // Hamza never joins.
        assert_eq!(shaped("سماء"), "\u{fe80}\u{fe8e}\u{fee4}\u{feb3}");
    }

    #[test]
    fn lam_alef_ligatures() {
        assert_eq!(shaped("لا"), "\u{fefb}");
        assert_eq!(shaped("لأ"), "\u{fef7}");
        assert_eq!(shaped("لإ"), "\u{fef9}");
        assert_eq!(shaped("لآ"), "\u{fef5}");
        // After a joining letter the ligature takes its final form, and the
        // letter after it starts unjoined: بلاد.
        assert_eq!(shaped("بلاد"), "\u{fea9}\u{fefc}\u{fe91}");
        // الإعدادات: alef, lam-alef-hamza ligature, then the rest.
        let settings = shaped("الإعدادات");
        assert!(settings.contains('\u{fef9}'), "{settings:?}");
        assert!(!settings.contains('ل') && !settings.contains('إ'));
    }

    #[test]
    fn latin_and_numbers_stay_left_to_right() {
        // "DLSS at 40 FPS or more", in Arabic: the Latin runs keep their
        // order and land left of the Arabic that follows them logically.
        let line = shaped("شغّل DLSS عند 40 FPS أو أكثر");
        let dlss = line.find("DLSS").unwrap();
        let fps = line.find("40 FPS").unwrap();
        assert!(fps < dlss, "{line:?}");
        // The first Arabic word is rightmost.
        assert!(line.ends_with('\u{feb4}') || line.chars().last().unwrap() > '\u{fb50}');
        assert_eq!(shaped("بنسبة 97%"), {
            let mut want = String::from("97% ");
            want.push_str(&shaped("بنسبة"));
            want
        });
        // A resolution range reads right to left around the Arabic word.
        let range = shaped("من 1280×720 إلى 1920×1080");
        assert!(
            range.find("1920×1080").unwrap() < range.find("1280×720").unwrap(),
            "{range:?}"
        );
        // Brackets mirror around a Latin name.
        let bracket = shaped("رفع الدقة (DLSS) الآن");
        assert!(bracket.contains("(DLSS)"), "{bracket:?}");
        assert!(bracket.find("(DLSS)").unwrap() > bracket.find('\u{fe8d}').unwrap_or(0));
    }

    #[test]
    fn language_button_reads_both_ways() {
        // English first, so the paragraph is left to right and the Arabic
        // word shapes inside its own run.
        assert_eq!(
            shaped("English | العربية"),
            format!("English | {}", shaped("العربية"))
        );
    }

    #[test]
    fn marks_and_joiners() {
        // A shadda stays with its letter; ZWNJ breaks the join.
        let marked = shaped("شغّل");
        assert!(marked.contains('\u{651}'), "{marked:?}");
        let broken = shaped("ب\u{200c}ب");
        assert_eq!(broken, "\u{fe8f}\u{fe8f}");
        let joined = shaped("ب\u{200d}ب");
        assert_eq!(joined, "\u{fe90}\u{fe91}");
    }
}
