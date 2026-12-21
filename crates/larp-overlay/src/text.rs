//! Archivo, the launcher's typeface, and Noto Sans Arabic beside it:
//! measuring, wrapping and drawing in English and Arabic.
//!
//! Strings arrive in English and are translated here (see [`crate::i18n`])
//! when the panels' language is Arabic, then shaped and put in visual
//! order (see [`crate::arabic`]). Arabic glyphs come from the embedded
//! Noto Sans Arabic subset; everything else stays Archivo. The embedded
//! Archivo subset is Latin only (see `assets/make-fonts.py`).

use crate::canvas::Canvas;
use crate::geometry::Point;
use crate::theme::Rgb;
use ab_glyph::{Font, FontRef, GlyphId, point};
use std::cell::RefCell;
use std::collections::{HashMap, VecDeque};
use std::sync::LazyLock;

/// The instances of Archivo the overlays use (weight, width).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Face {
    /// 500, 100%: running text.
    Regular,
    /// 600, 100%: values.
    SemiBold,
    /// 700, 100%: group titles.
    Bold,
    /// 800, 108%: headings.
    Heading,
    /// Italic 800, 112%: tabs and units.
    ItalicBold,
    /// Italic 900, 118%: the mark and the large figures.
    ItalicBlack,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TextStyle {
    pub face: Face,
    /// The em size, in design units.
    pub size: f32,
}

impl TextStyle {
    pub const fn new(face: Face, size: f32) -> Self {
        Self { face, size }
    }
}

// Verified against every instance by make-fonts.py.
const EM: f32 = 1000.0;
const CAP_HEIGHT: f32 = 686.0;
/// Noto Sans Arabic's body is small beside Archivo's capitals at one em
/// size, so Arabic glyphs draw a little larger to read at the same size.
const ARABIC_SCALE: f32 = 1.18;

impl Face {
    fn font(self, arabic: bool) -> &'static FontRef<'static> {
        static FONTS: LazyLock<[FontRef<'static>; 6]> = LazyLock::new(|| {
            let files: [&[u8]; 6] = [
                include_bytes!("../assets/Regular.ttf"),
                include_bytes!("../assets/SemiBold.ttf"),
                include_bytes!("../assets/Bold.ttf"),
                include_bytes!("../assets/Heading.ttf"),
                include_bytes!("../assets/ItalicBold.ttf"),
                include_bytes!("../assets/ItalicBlack.ttf"),
            ];
            files.map(|bytes| FontRef::try_from_slice(bytes).expect("embedded overlay font"))
        });
        static ARABIC: LazyLock<[FontRef<'static>; 2]> = LazyLock::new(|| {
            let files: [&[u8]; 2] = [
                include_bytes!("../assets/ArabicRegular.ttf"),
                include_bytes!("../assets/ArabicBold.ttf"),
            ];
            files.map(|bytes| FontRef::try_from_slice(bytes).expect("embedded Arabic font"))
        });
        if arabic {
            // Running text stays regular; everything heavier takes the bold.
            &ARABIC[usize::from(self != Face::Regular)]
        } else {
            &FONTS[self as usize]
        }
    }
}

enum Mark {
    Glyph(GlyphId, bool),
    Arrow { left: bool },
}

// Accumulate advances in font units. Rounding to output pixels only happens
// at paint time, so changing the output scale cannot change a line break.
#[derive(Clone, Copy)]
struct Pen {
    face: Face,
    unit: f32,
    tracking: f32,
    previous: Option<(GlyphId, bool)>,
    advance: f32,
}

impl Pen {
    fn new(style: TextStyle) -> Self {
        Self {
            face: style.face,
            unit: style.size.max(0.0) / EM,
            tracking: if style.face == Face::ItalicBlack {
                -0.01 * EM
            } else {
                0.0
            },
            previous: None,
            advance: 0.0,
        }
    }

    fn width(&self) -> f32 {
        self.advance * self.unit
    }

    /// One character of visual-order text.
    fn push(&mut self, c: char) -> (Mark, f32) {
        if matches!(c, '←' | '→') {
            let x = self.width();
            self.previous = None;
            self.advance += EM;
            return (Mark::Arrow { left: c == '←' }, x);
        }
        let arabic = crate::arabic::is_arabic(c);
        let font = self.face.font(arabic);
        let mut id = font.glyph_id(c);
        if id.0 == 0 {
            // The Arabic subset has no fallback mark of its own.
            let latin = self.face.font(false);
            id = latin.glyph_id('?');
            if let Some((previous, was_arabic)) = self.previous.replace((id, false))
                && !was_arabic
            {
                self.advance += latin.kern_unscaled(previous, id) + self.tracking;
            }
            let x = self.width();
            self.advance += latin.h_advance_unscaled(id);
            return (Mark::Glyph(id, false), x);
        }
        if let Some((previous, was_arabic)) = self.previous.replace((id, arabic))
            && was_arabic == arabic
        {
            // Tracking would pull joined Arabic letters apart.
            let tracking = if arabic { 0.0 } else { self.tracking };
            self.advance += font.kern_unscaled(previous, id) + tracking;
        }
        let x = self.width();
        self.advance += font.h_advance_unscaled(id) * if arabic { ARABIC_SCALE } else { 1.0 };
        (Mark::Glyph(id, arabic), x)
    }
}

/// The width `text` takes, in design units, in the panels' language.
/// Digits are all equally wide, so a changing figure does not move what
/// stands beside it.
pub fn measure(text: &str, style: TextStyle) -> f32 {
    measure_raw(&crate::i18n::tr(text), style)
}

/// The width of text already in the panels' language.
fn measure_raw(text: &str, style: TextStyle) -> f32 {
    let mut pen = Pen::new(style);
    for c in crate::arabic::visual(text).chars() {
        pen.push(c);
    }
    pen.width()
}

/// `text` in lines no wider than `width`, broken at spaces, in the panels'
/// language and in logical order. At most `most` lines; the last ends in
/// an ellipsis when text is left over.
pub fn wrap(text: &str, style: TextStyle, width: f32, most: usize) -> Vec<String> {
    let text = crate::i18n::tr(text);
    let mut lines = Vec::new();
    let mut rest = text.trim();
    while !rest.is_empty() && lines.len() < most && width > 0.0 {
        if lines.len() + 1 == most {
            let line = fit(rest, style, width);
            if !line.is_empty() {
                lines.push(line);
            }
            break;
        }

        let mut end = rest.len();
        let mut space = None;
        for (i, c) in rest.char_indices() {
            if c.is_whitespace() {
                space = Some(i);
            }
            // Shaped widths, so Arabic joins measure as they draw.
            if measure_raw(&rest[..i + c.len_utf8()], style) > width {
                // A single long word can span lines. Never split a UTF-8 character.
                end = space.unwrap_or(i);
                break;
            }
        }
        if end == 0 {
            if measure_raw("…", style) <= width {
                lines.push("…".to_owned());
            }
            break;
        }
        lines.push(rest[..end].trim_end().to_owned());
        rest = rest[end..].trim_start();
    }
    lines
}

/// `text`, in the panels' language, cut with an ellipsis to fit `width`.
pub fn fit(text: &str, style: TextStyle, width: f32) -> String {
    let text = crate::i18n::tr(text);
    if measure_raw(&text, style) <= width {
        return text.into_owned();
    }
    let mut cut = None;
    for (i, _) in text.char_indices() {
        if measure_raw(&format!("{}…", &text[..i]), style) > width {
            break;
        }
        cut = Some(i);
    }
    cut.map(|end| format!("{}…", text[..end].trim_end()))
        .unwrap_or_default()
}

/// The baseline that centres capitals and digits of `style` on `middle`.
pub fn baseline(middle: f32, style: TextStyle) -> f32 {
    middle + style.size * (CAP_HEIGHT / EM * 0.5)
}

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
struct Key {
    face: Face,
    arabic: bool,
    size_bits: u32,
    glyph: GlyphId,
    quarter: u8,
}

#[derive(Default)]
struct Mask {
    left: i32,
    top: i32,
    width: usize,
    coverage: Vec<u8>,
}

impl Mask {
    fn rasterize(key: Key) -> Self {
        let font = key.face.font(key.arabic);
        // ab_glyph's scale is ascent minus descent, not the em size.
        let scale = f32::from_bits(key.size_bits) * font.height_unscaled() / EM;
        let glyph = key
            .glyph
            .with_scale_and_position(scale, point(f32::from(key.quarter) * 0.25, 0.0));
        let Some(outline) = font.outline_glyph(glyph) else {
            return Self::default(); // Spaces.
        };
        let bounds = outline.px_bounds();
        let width = bounds.width() as usize;
        let mut coverage = vec![0; width * bounds.height() as usize];
        outline.draw(|x, y, alpha| {
            coverage[y as usize * width + x as usize] = (alpha * 255.0).round() as u8;
        });
        Self {
            left: bounds.min.x as i32,
            top: bounds.min.y as i32,
            width,
            coverage,
        }
    }

    fn paint(&self, canvas: &mut Canvas, x: i32, y: i32, colour: Rgb) {
        if self.width == 0 {
            return;
        }
        if canvas.translucent() {
            for (dy, row) in self.coverage.chunks_exact(self.width).enumerate() {
                let row_y = y.saturating_add(self.top + dy as i32);
                for (dx, &alpha) in row.iter().enumerate() {
                    if alpha != 0 {
                        canvas.back_glyph(x + self.left + dx as i32, row_y, alpha);
                    }
                }
            }
        }
        for (dy, row) in self.coverage.chunks_exact(self.width).enumerate() {
            let row_y = y.saturating_add(self.top + dy as i32);
            for (dx, &alpha) in row.iter().enumerate() {
                if alpha != 0 {
                    canvas.blend(
                        x + self.left + dx as i32,
                        row_y,
                        colour,
                        f32::from(alpha) / 255.0,
                    );
                }
            }
        }
    }
}

// The drawing worker reuses masks across panels and colours. Bound both
// memory at high resolutions and the number of tiny masks after resizes.
#[derive(Default)]
struct Cache {
    masks: HashMap<Key, Mask>,
    order: VecDeque<Key>,
    bytes: usize,
}

impl Cache {
    fn paint(&mut self, key: Key, canvas: &mut Canvas, x: i32, y: i32, colour: Rgb) {
        if let Some(mask) = self.masks.get(&key) {
            mask.paint(canvas, x, y, colour);
            return;
        }
        let mask = Mask::rasterize(key);
        mask.paint(canvas, x, y, colour);
        while self.order.len() >= 4096 || self.bytes + mask.coverage.len() > 4 * 1024 * 1024 {
            let Some(old) = self.order.pop_front() else {
                return;
            };
            self.bytes -= self.masks.remove(&old).unwrap().coverage.len();
        }
        self.bytes += mask.coverage.len();
        self.order.push_back(key);
        self.masks.insert(key, mask);
    }
}

thread_local! {
    static CACHE: RefCell<Cache> = RefCell::default();
}

// Archivo Latin has ↑ and ↓ only. Match their shaft and flared tip.
fn arrow(canvas: &mut Canvas, at: Point, size: f32, left: bool, colour: Rgb) {
    let shape = [
        (0.04, -0.04),
        (0.77, -0.04),
        (0.71, -0.18),
        (0.76, -0.18),
        (0.96, 0.0),
        (0.76, 0.18),
        (0.71, 0.18),
        (0.77, 0.04),
        (0.04, 0.04),
    ];
    let points = shape.map(|(x, y)| {
        let x = if left { 1.0 - x } else { x };
        // The run already landed mirrored; keep the arrow pointing its way.
        canvas.mirror_point(Point::new(
            at.x + x * size,
            at.y + (y - CAP_HEIGHT / EM * 0.5) * size,
        ))
    });
    canvas.polygon(&points, colour);
}

/// Draws `text` with its baseline's left end at `at`; its width. On a
/// mirrored (Arabic) canvas the whole run lands mirrored, glyphs in their
/// visual order, so callers keep laying out left to right.
pub(crate) fn draw(
    canvas: &mut Canvas,
    at: Point,
    text: &str,
    style: TextStyle,
    colour: Rgb,
) -> f32 {
    let scale = canvas.scale();
    let pixels = style.size * scale;
    // Reject invalid sizes before allocating raster buffers.
    if !(pixels > 0.0 && pixels <= 1024.0 && at.x.is_finite() && at.y.is_finite()) {
        return measure(text, style);
    }
    let text = crate::i18n::tr(text);
    let visual = crate::arabic::visual(&text);
    let mut pen = Pen::new(style);
    let marks: Vec<(Mark, f32)> = visual.chars().map(|c| pen.push(c)).collect();
    let width = pen.width();
    let x0 = match canvas.mirror_width() {
        Some(panel) => panel - at.x - width,
        None => at.x,
    };
    // Arabic sits lower on the baseline than Archivo capitals; lift a line
    // that has Arabic in it a little so it centres on its row.
    let lift = if text.chars().any(crate::arabic::is_arabic) {
        style.size * 0.06
    } else {
        0.0
    };
    let y = ((at.y - lift) * scale).round() as i32;
    CACHE.with_borrow_mut(|cache| {
        for (mark, offset) in marks {
            let x = x0 + offset;
            match mark {
                Mark::Glyph(glyph, arabic) => {
                    let quarters = (x * scale * 4.0).round() as i32;
                    let size = if arabic {
                        pixels * ARABIC_SCALE
                    } else {
                        pixels
                    };
                    let key = Key {
                        face: style.face,
                        arabic,
                        size_bits: size.to_bits(),
                        glyph,
                        quarter: quarters.rem_euclid(4) as u8,
                    };
                    cache.paint(key, canvas, quarters.div_euclid(4), y, colour);
                }
                Mark::Arrow { left } => {
                    arrow(canvas, Point::new(x, at.y - lift), style.size, left, colour)
                }
            }
        }
    });
    width
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Size;
    use Face::*;

    const FACES: [Face; 6] = [Regular, SemiBold, Bold, Heading, ItalicBold, ItalicBlack];
    const BODY: TextStyle = TextStyle::new(Regular, 14.5);
    const WHITE: Rgb = Rgb([255; 3]);

    #[test]
    fn numbers_stay_put_and_letters_kern() {
        for face in FACES {
            let style = TextStyle::new(face, 15.5);
            for digit in 0..=9 {
                assert_eq!(
                    measure(&format!("1{digit}.7 ms"), style),
                    measure("10.7 ms", style)
                );
            }
            assert!(measure("To", style) < measure("T", style) + measure("o", style));
            for c in "×°…’“”–↑↓".chars() {
                assert_ne!(face.font(false).glyph_id(c).0, 0);
            }
        }
    }

    #[test]
    fn draw_keeps_design_advances_at_every_scale() {
        let sample = "AV 61 FPS ↑↓←→ 1280×720 65° café…";
        for scale in [0.82, 1.0, 1.375, 3.0] {
            let mut canvas = Canvas::new(Size::new(320.0, 64.0), scale, Rgb::default());
            for face in FACES {
                for size in [0.25, 13.5, 50.0, 128.0] {
                    let style = TextStyle::new(face, size);
                    let at = Point::new(-0.25, baseline(24.0, style));
                    assert_eq!(
                        canvas.text(at, sample, style, WHITE),
                        measure(sample, style)
                    );
                }
            }
        }
    }

    #[test]
    fn capitals_and_digits_centre_on_the_requested_row() {
        for face in FACES {
            let style = TextStyle::new(face, 32.0);
            let mut canvas = Canvas::new(Size::new(80.0, 48.0), 1.0, Rgb::default());
            canvas.text(Point::new(5.0, baseline(24.0, style)), "H0", style, WHITE);
            let picture = canvas.finish(0.0);
            let mut ink = picture
                .pixels
                .chunks_exact(80)
                .enumerate()
                .filter(|(_, row)| row.iter().any(|p| p[0] > 127));
            let top = ink.next().unwrap().0;
            let bottom = ink.next_back().unwrap().0 + 1;
            assert!((top + bottom).abs_diff(48) <= 2);
        }
    }

    #[test]
    fn wrap_and_fit_respect_both_limits() {
        let width = measure("GPU in use", BODY);
        assert_eq!(
            wrap("GPU in use now", BODY, width, 2),
            ["GPU in use", "now"]
        );
        let lines = wrap("GPU in use with frame generation enabled", BODY, width, 2);
        assert_eq!(lines.len(), 2);
        assert!(lines[1].ends_with('…'));
        assert!(lines.iter().all(|line| measure(line, BODY) <= width));
        let word = "résolution×résolution";
        let lines = wrap(word, BODY, width, 10);
        assert_eq!(lines.concat(), word);
        assert!(lines.iter().all(|line| measure(line, BODY) <= width));
        assert_eq!(fit("café now", BODY, measure("café…", BODY)), "café…");
        assert_eq!(fit(word, BODY, measure("…", BODY)), "…");
        assert_eq!(fit("GPU", BODY, 0.5), "");
        assert!(wrap("GPU", BODY, width, 0).is_empty());
    }

    #[test]
    fn empty_text_and_visible_fallbacks() {
        assert_eq!(measure("", BODY), 0.0);
        assert!(fit("", BODY, 20.0).is_empty());
        assert!(wrap("", BODY, 20.0, 1).is_empty());
        let render = |text| {
            let mut canvas = Canvas::new(Size::new(30.0, 30.0), 1.0, Rgb::default());
            canvas.text(Point::new(5.0, 20.0), text, BODY, WHITE);
            canvas.finish(0.0).pixels
        };
        assert_eq!(render("🐈"), render("?"));
        assert_ne!(render("🐈"), render(""));
        assert_ne!(render("←"), render("→"));
        assert_ne!(render("→"), render("?"));
    }
}
