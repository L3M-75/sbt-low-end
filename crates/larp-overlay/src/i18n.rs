//! The panels' Arabic words.
//!
//! Producers fill the views in English; when the language is Arabic the
//! text layer translates each string here as it measures and draws it, so
//! layout, wrapping and hit testing all see the Arabic. Exact strings are
//! the catalog, controls and panel copy; composed strings (figures, names,
//! status lines) go through the patterns below. A string with Arabic in it
//! already, and anything untranslated, passes through unchanged: names like
//! DLSS, FPS and VRAM stay as they are in Arabic gaming usage.

use std::borrow::Cow;

use crate::lang::is_arabic;

/// `text` in the current language.
pub fn tr(text: &str) -> Cow<'_, str> {
    if !is_arabic() || text.chars().any(crate::arabic::is_arabic) {
        return Cow::Borrowed(text);
    }
    if let Some(words) = exact(text) {
        return Cow::Borrowed(words);
    }
    if let Some(words) = pattern(text) {
        return Cow::Owned(words);
    }
    // A composed detail or status: translate sentence by sentence when at
    // least one sentence is known.
    if text.contains(". ") {
        let mut changed = false;
        let parts: Vec<String> = text
            .split(". ")
            .map(|part| {
                let part = part.strip_suffix('.').unwrap_or(part);
                match exact(part).map(str::to_owned).or_else(|| pattern(part)) {
                    Some(words) => {
                        changed = true;
                        words
                    }
                    None => part.to_owned(),
                }
            })
            .collect();
        if changed {
            return Cow::Owned(format!("{}.", parts.join(". ")));
        }
    }
    Cow::Borrowed(text)
}

/// A known string inside a composed one, or the string itself.
fn part(text: &str) -> String {
    exact(text)
        .map(str::to_owned)
        .or_else(|| pattern(text))
        .unwrap_or_else(|| text.to_owned())
}

fn pattern(text: &str) -> Option<String> {
    // "{label}: {value}", the status line after a change. The label must be
    // a known one, so clock-like and path-like strings stay untouched.
    if let Some((label, value)) = text.split_once(": ")
        && let Some(label) = exact(label)
    {
        let (value, suffix) = match value.strip_suffix(", from the next start") {
            Some(value) => (value, "، من التشغيل التالي"),
            None => (value, ""),
        };
        return Some(format!("{label}: {}{suffix}", part(value)));
    }
    if let Some(rest) = text.strip_prefix("This run: ") {
        return Some(format!("هذا التشغيل: {}", part(rest)));
    }
    if let Some(rest) = text.strip_suffix(" saved.") {
        return Some(format!("تم حفظ {}.", part(rest)));
    }
    if let Some((about, var)) = text.split_once(" The environment variable ")
        && let Some(var) = var.strip_suffix(" fixes this value.")
    {
        return Some(format!(
            "{} المتغير البيئي {var} يثبّت هذه القيمة.",
            part(about)
        ));
    }
    // Figures.
    if let Some((ready, total)) = text.split_once(" of ")
        && let Some(total) = total.strip_suffix(" pipelines ready")
    {
        return Some(format!("{ready} من {total} خط شيدر جاهز"));
    }
    if let Some(n) = text.strip_suffix(" ready") {
        return Some(format!("{n} جاهز"));
    }
    if let Some((a, b)) = text.split_once(" building, ")
        && let Some(b) = b.strip_suffix(" queued")
    {
        return Some(format!("قيد البناء {a}، في الانتظار {b}"));
    }
    if let Some(n) = text.strip_suffix(" left") {
        return Some(format!("تبقّى {n}"));
    }
    if let Some(n) = text.strip_suffix("% busy") {
        return Some(match n.strip_prefix("GPU ") {
            Some(n) => format!("كرت الشاشة مشغول بنسبة {n}%"),
            None => format!("مشغول بنسبة {n}%"),
        });
    }
    if let Some(cap) = text
        .strip_prefix("Capped at ")
        .and_then(|s| s.strip_suffix(" FPS"))
    {
        return Some(format!("محدود عند {cap} FPS"));
    }
    if let Some((used, total)) = text.split_once(" of ")
        && let Some(total) = total.strip_suffix(" GB")
        && used.chars().next().is_some_and(|c| c.is_ascii_digit())
    {
        return Some(format!("{used} من {total} GB"));
    }
    if let Some(total) = text
        .strip_prefix(" of ")
        .and_then(|s| s.strip_suffix(" GB"))
    {
        return Some(format!(" من {total} GB"));
    }
    if let Some(rest) = text.strip_prefix("Low on ") {
        let (resource, slots) = rest.split_once(", up to ")?;
        let slots = slots
            .strip_suffix(" workers")
            .or_else(|| slots.strip_suffix(" worker"))?;
        let resource = match resource {
            "virtual memory" => "الذاكرة الافتراضية",
            "free RAM" => "ذاكرة RAM الحرة",
            other => other,
        };
        return Some(format!("{resource} منخفضة، حتى {slots} عامل"));
    }
    // Headline with its figure: "VRAM nearly full, 7.1 of 7.2 GB".
    if let Some((headline, figure)) = text.split_once(", ")
        && let Some(headline) = exact(headline)
    {
        return Some(format!("{headline}، {}", part(figure)));
    }
    // Frame generation reports.
    if let Some(name) = text
        .strip_prefix("Auto (")
        .and_then(|s| s.strip_suffix(')'))
    {
        let name = if name == "none" { "لا شيء" } else { name };
        return Some(format!("تلقائي ({name})"));
    }
    if let Some(n) = text.strip_suffix("x maximum") {
        return Some(format!("الحد الأقصى {n}x"));
    }
    for (prefix, arabic) in [("Runs at ", "يعمل عند"), ("Active at ", "نشط عند")] {
        if let Some((rate, why)) = text.strip_prefix(prefix).and_then(|s| s.split_once("x. ")) {
            return Some(format!("{arabic} {rate}x. {}", part(why)));
        }
    }
    if let Some((name, rest)) = text.split_once(" is used until you restart the game. ") {
        return Some(format!(
            "يُستخدم {name} حتى تعيد تشغيل اللعبة. {}",
            part(rest)
        ));
    }
    if let Some(name) = text.strip_suffix(" then takes over.") {
        return Some(format!("ثم يتولى {name} المهمة."));
    }
    if let Some(name) = text
        .strip_prefix("Until then, ")
        .and_then(|s| s.strip_suffix(" keeps running."))
    {
        return Some(format!("حتى ذلك الحين يستمر {name} في العمل."));
    }
    if let Some(name) = text
        .strip_prefix("To use frame generation now, pick ")
        .and_then(|s| s.strip_suffix('.'))
    {
        return Some(format!("لاستخدام توليد الإطارات الآن اختر {name}."));
    }
    // A blocked report with its advice appended: "{why}. To use frame
    // generation now, pick {name}." and "{why}. Until then, {name} keeps
    // running."
    if let Some((why, name)) = text.split_once(". To use frame generation now, pick ")
        && let Some(name) = name.strip_suffix('.')
    {
        return Some(format!(
            "{}. لاستخدام توليد الإطارات الآن اختر {name}.",
            part(&format!("{why}."))
        ));
    }
    if let Some((why, name)) = text.split_once(". Until then, ")
        && let Some(name) = name.strip_suffix(" keeps running.")
    {
        return Some(format!(
            "{}. حتى ذلك الحين يستمر {name} في العمل.",
            part(&format!("{why}."))
        ));
    }
    if let Some((name, rest)) = text.split_once(" supports up to ") {
        let rest = rest.strip_suffix('.').unwrap_or(rest);
        let (rate, tail) = match rest.split_once("x ") {
            Some((rate, tail)) => (rate, Some(tail)),
            None => (rest.strip_suffix('x').unwrap_or(rest), None),
        };
        let tail = match tail {
            Some("on this GPU") => " على كرت الشاشة هذا",
            Some("on this GPU and driver") => " على كرت الشاشة والتعريف هذا",
            _ => "",
        };
        return Some(format!("{name} يدعم حتى {rate}x{tail}."));
    }
    if let Some(name) =
        text.strip_suffix(" loads only when the game starts. Restart the game to use it.")
    {
        return Some(format!(
            "{name} يُحمّل فقط عند بدء اللعبة. أعد تشغيل اللعبة لاستخدامه."
        ));
    }
    if let Some(name) = text
        .strip_prefix("XeSS was chosen when the game started. Restart the game to use ")
        .and_then(|s| s.strip_suffix('.'))
    {
        return Some(format!(
            "اختير XeSS عند بدء اللعبة. أعد تشغيل اللعبة لاستخدام {name}."
        ));
    }
    if let Some(name) = text.strip_suffix(
        " was not loaded when the game started. On RTX 20 and 30, turn on Unlock frame \
         generation or DLSS INT8 in the launcher, then restart the game.",
    ) {
        return Some(format!(
            "{name} لم يُحمّل عند بدء اللعبة. على RTX 20 و30 فعّل فتح توليد الإطارات أو DLSS INT8 في المشغّل، ثم أعد تشغيل اللعبة."
        ));
    }
    if let Some(name) = text.strip_suffix(
        " frame generation is not installed. Install it under System in the launcher, then restart the game.",
    ) {
        return Some(format!(
            "توليد إطارات {name} غير مثبّت. ثبّته من قسم النظام في المشغّل، ثم أعد تشغيل اللعبة."
        ));
    }
    if let Some(name) = text.strip_suffix(" needs an NVIDIA RTX GPU.") {
        return Some(format!("{name} يحتاج كرت NVIDIA RTX."));
    }
    if let Some(name) =
        text.strip_suffix(" stopped after repeated errors. Restart the game to try it again.")
    {
        return Some(format!(
            "توقف {name} بعد أخطاء متكررة. أعد تشغيل اللعبة للمحاولة مجدداً."
        ));
    }
    // Status lines from the graphics layer.
    if let Some(scale) = text
        .strip_prefix("Active at ")
        .and_then(|s| s.strip_suffix('.'))
    {
        return Some(format!("نشط عند {}.", part(scale)));
    }
    if let Some(scale) = text
        .strip_prefix("Pending ")
        .and_then(|s| s.strip_suffix('.'))
    {
        return Some(format!("بانتظار {}.", part(scale)));
    }
    if let Some((name, why)) = text.split_once(" not there: ") {
        return Some(format!("{name} غير موجود: {}", part(why)));
    }
    if let Some(why) = text.strip_prefix("Not there: ") {
        return Some(format!("غير موجود: {}", part(why)));
    }
    if let Some(name) = text.strip_suffix(" is active.") {
        return Some(format!("{name} نشط."));
    }
    if let Some(nits) = text
        .strip_prefix("Active: HDR10 (paper white ")
        .and_then(|s| s.strip_suffix(" nits)."))
    {
        return Some(format!("نشط: HDR10 (بياض الورق {nits} شمعة)."));
    }
    if let Some(peak) = text
        .strip_prefix("HDR10 display peak used by the game is ")
        .and_then(|s| s.strip_suffix(" nits."))
    {
        return Some(format!(
            "ذروة سطوع شاشة HDR10 التي تستخدمها اللعبة هي {peak} شمعة."
        ));
    }
    if let Some(filter) = text
        .strip_prefix("Off (filter: ")
        .and_then(|s| s.strip_suffix(")."))
    {
        return Some(format!("مغلق (الفلتر: {filter})."));
    }
    if let Some((name, why)) = text.split_once(" failed: ") {
        return Some(format!("فشل {name}: {}", part(why)));
    }
    if let Some((used, fell)) = text
        .strip_prefix("Active (")
        .and_then(|s| s.strip_suffix(" SR fallbacks)."))
        .and_then(|s| s.split_once(" upscalings, "))
    {
        return Some(format!("نشط ({used} رفع دقة، {fell} رجوع إلى SR)."));
    }
    if let Some(value) = text
        .strip_prefix("default (")
        .and_then(|s| s.strip_suffix(')'))
    {
        return Some(format!("الافتراضي ({})", part(value)));
    }
    if let Some(value) = text
        .strip_prefix("title (")
        .and_then(|s| s.strip_suffix(')'))
    {
        return Some(format!("اللعبة ({})", part(value)));
    }
    if let Some(deg) = text.strip_suffix(" deg") {
        return Some(format!("{deg}°"));
    }
    if let Some(nits) = text.strip_suffix(" nits") {
        return Some(format!("{nits} شمعة"));
    }
    // The render size beside the output size: " to 1920×1080".
    if let Some(size) = text.strip_prefix(" to ") {
        return Some(format!(" إلى {size}"));
    }
    None
}

fn exact(text: &str) -> Option<&'static str> {
    Some(match text {
        // Tabs, groups and panel furniture.
        "Graphics" => "الرسوميات",
        "Display" => "العرض",
        "Controls" => "التحكم",
        "Key bindings" => "تعيين المفاتيح",
        "Advanced" => "متقدم",
        "Image quality" => "جودة الصورة",
        "Smoothness and response" => "السلاسة والاستجابة",
        "World detail & density" => "تفاصيل العالم وكثافته",
        "Effects" => "المؤثرات",
        "Experimental" => "تجريبي",
        "Screen & frame rate" => "الشاشة ومعدل الإطارات",
        "Brightness and HDR" => "السطوع وHDR",
        "Camera" => "الكاميرا",
        "S.B.T overlays" => "أوفرلاي S.B.T",
        "Controller" => "يد التحكم",
        "Keyboard" => "لوحة المفاتيح",
        "Mouse & aim" => "الماوس والتصويب",
        "Driving & camera" => "القيادة والكاميرا",
        "On foot" => "على القدمين",
        "Combat" => "القتال",
        "Vehicles" => "المركبات",
        "Aircraft" => "الطائرات",
        "Phone and menus" => "الهاتف والقوائم",
        "Minigames" => "الألعاب المصغرة",
        "Reset" => "إعادة تعيين",
        "S.B.T hotkeys (fixed)" => "مفاتيح S.B.T (ثابتة)",
        "Engine overrides" => "تجاوزات المحرك",
        "Render pipeline" => "خط العرض",
        "Shadows & ray tracing" => "الظلال وتتبع الأشعة",
        "Lighting & fog" => "الإضاءة والضباب",
        "Water & reflections" => "الماء والانعكاسات",
        "Textures & distance" => "الخامات والمسافة",
        "World, vehicles & people" => "العالم والمركبات والناس",
        "Close" => "إغلاق",
        "Language" => "اللغة",
        "Overlay language" => "لغة الأوفرلاي",
        "Arabic" => "العربية",
        "Reset to default" => "إعادة إلى الافتراضي",
        "Press again to reset" => "اضغط مجدداً لإعادة التعيين",
        "Applies" => "يُطبق",
        "Default" => "الافتراضي",
        "Now" => "الآن",
        "Now, the picture resets once" => "الآن، تُعاد الصورة مرة واحدة",
        "Next start" => "التشغيل التالي",
        "After a restart" => "بعد إعادة التشغيل",
        "Not in this session" => "ليس في هذه الجلسة",
        "With upscaling on" => "مع تفعيل رفع الدقة",
        "Restart required" => "يلزم إعادة التشغيل",
        "Not installed" => "غير مثبّت",
        "NVIDIA only" => "NVIDIA فقط",
        "Unavailable" => "غير متاح",
        "Not running" => "لا يعمل",
        "Environment" => "البيئة",
        "Generating now" => "يُولّد الآن",
        "Ready now" => "جاهز الآن",
        "None" => "لا شيء",
        "Move" => "تنقّل",
        "Change" => "غيّر",
        "Next tab" => "التبويب التالي",
        "Hide" => "إخفاء",
        "Cancel" => "إلغاء",
        "Clear" => "مسح",
        "Settings" => "الإعدادات",
        "Dismiss" => "تجاهل",
        "Press a key" => "اضغط مفتاحاً",
        "Press a key or Mouse1 to Mouse5." => "اضغط مفتاحاً أو Mouse1 إلى Mouse5.",
        "(unbound)" => "(غير معيّن)",
        "Game" => "اللعبة",
        "Game default" => "افتراضي اللعبة",
        "Game Default (TAAU)" => "افتراضي اللعبة (TAAU)",
        "title" => "اللعبة",
        "Key binding" => "تعيين مفتاح",
        "This action is unavailable." => "هذا الإجراء غير متاح.",
        // Choices.
        "Off" => "مغلق",
        "On" => "مفعّل",
        "Auto" => "تلقائي",
        "Always" => "دائماً",
        "Full" => "كامل",
        "Half" => "النصف",
        "Quarter" => "الربع",
        "Native" => "أصلي",
        "Ultra quality" => "جودة فائقة",
        "Quality" => "جودة",
        "Balanced" => "متوازن",
        "Performance" => "أداء",
        "Ultra performance" => "أداء فائق",
        "Borderless" => "بدون إطار",
        "Windowed" => "نافذة",
        "Linear" => "خطي",
        "Quadratic" => "تربيعي",
        "Low" => "منخفض",
        "Medium" => "متوسط",
        "High" => "عالٍ",
        "Ultra" => "فائق",
        "Boost" => "تعزيز",
        "Top left" => "أعلى اليسار",
        "Top right" => "أعلى اليمين",
        "Bottom left" => "أسفل اليسار",
        "Bottom right" => "أسفل اليمين",
        "Tap" => "نقرة",
        "Hold A" => "إمساك A",
        "Click" => "نقر",
        "Hold" => "إمساك",
        "Keys" => "مفاتيح",
        "Original" => "الأصلي",
        // F9 performance panel.
        "real FPS" => "FPS الفعلي",
        "Frame gen" => "توليد الإطارات",
        "1% low" => "أدنى 1%",
        "0.1% low" => "أدنى 0.1%",
        "Longest, last minute" => "الأطول، آخر دقيقة",
        "Frame time" => "زمن الإطار",
        "Real frame time" => "زمن الإطار الحقيقي",
        "1% low " => "أدنى 1% ",
        "Whole PC" => "الجهاز كاملاً",
        "Busiest thread" => "أنشط خيط",
        "Copied per frame" => "المنسوخ كل إطار",
        "Windows budget" => "حد ويندوز",
        "Shared memory" => "الذاكرة المشتركة",
        "Pipelines" => "خطوط الشيدر",
        "In progress" => "قيد التقدم",
        "VRAM in use" => "VRAM المستخدمة",
        "Streamed" => "مُبثّة",
        "Textures" => "الخامات",
        "Geometry" => "الهندسة",
        "Copies" => "النسخ",
        "Bindings" => "الارتباطات",
        "Frame generation" => "توليد الإطارات",
        "Sharpening" => "الحدة",
        "Upload" => "الرفع",
        "Readback" => "القراءة الراجعة",
        "Other" => "أخرى",
        "Ready" => "جاهز",
        "Missing Frame Warp library" => "مكتبة Frame Warp مفقودة",
        "NVIDIA feature failed" => "فشلت ميزة NVIDIA",
        "Off with frame generation" => "مغلق مع توليد الإطارات",
        "Incompatible frame generation" => "توليد إطارات غير متوافق",
        "Warp rejected" => "رُفض Frame Warp",
        "Off while stretched" => "مغلق أثناء التمدد",
        "Calibrating mouse" => "معايرة الماوس",
        "Input age" => "عمر الإدخال",
        "Warp GPU time" => "زمن Frame Warp على الكرت",
        // The limiter and its advice.
        "GPU is the limit" => "كرت الشاشة هو الحد",
        "CPU is the limit" => "المعالج هو الحد",
        "VRAM is full" => "ذاكرة VRAM ممتلئة",
        "VRAM nearly full" => "ذاكرة VRAM شبه ممتلئة",
        "System memory is low" => "ذاكرة النظام منخفضة",
        "Shared GPU memory is low" => "ذاكرة الكرت المشتركة منخفضة",
        "Shared GPU memory nearly full" => "ذاكرة الكرت المشتركة شبه ممتلئة",
        "Preparing shaders" => "تجهيز الشيدرز",
        "Checking shaders" => "فحص الشيدرز",
        "Checking the shader cache" => "فحص ذاكرة الشيدرز",
        "Loading shaders from the cache" => "تحميل الشيدرز من الذاكرة",
        "Compiling missing shaders" => "تجميع الشيدرز الناقصة",
        "Compiling shaders" => "تجميع الشيدرز",
        "Finishing up" => "اللمسات الأخيرة",
        "Low memory" => "الذاكرة منخفضة",
        "Turn off Neural Rendering or lower the texture quality" => {
            "أغلق Neural Rendering أو اخفض جودة الخامات"
        }
        "Turn off Ray Reconstruction or lower the texture quality" => {
            "أغلق Ray Reconstruction أو اخفض جودة الخامات"
        }
        "Turn on upscaling or lower the texture quality" => "فعّل رفع الدقة أو اخفض جودة الخامات",
        "Lower the texture quality or upscaling mode" => "اخفض جودة الخامات أو وضع رفع الدقة",
        "Close background apps" => "أغلق تطبيقات الخلفية",
        "Stutters should ease when this finishes" => "سيخف التقطيع عندما ينتهي هذا",
        "Raise the frame rate limit in F10" => "ارفع حد معدل الإطارات في F10",
        "F10 has no higher frame rate limit" => "لا يوجد حد أعلى لمعدل الإطارات في F10",
        "Turn off Neural Rendering or lower the upscaling mode" => {
            "أغلق Neural Rendering أو اخفض وضع رفع الدقة"
        }
        "Turn on frame generation or lower the upscaling mode" => {
            "فعّل توليد الإطارات أو اخفض وضع رفع الدقة"
        }
        "Turn on upscaling" => "فعّل رفع الدقة",
        "Lower the upscaling mode" => "اخفض وضع رفع الدقة",
        "Close background apps. Lower graphics won't help" => {
            "أغلق تطبيقات الخلفية. خفض الرسوميات لن يساعد"
        }
        "Turn on upscaling, then frame generation" => "فعّل رفع الدقة، ثم توليد الإطارات",
        "Turn on frame generation. Lower graphics won't help" => {
            "فعّل توليد الإطارات. خفض الرسوميات لن يساعد"
        }
        "FPS drops, stutters and blurry textures are likely" => {
            "من المرجح هبوط FPS والتقطيع وخامات ضبابية"
        }
        "The game may stutter or crash. Close background apps or free up disk space." => {
            "قد تقطّع اللعبة أو تنهار. أغلق تطبيقات الخلفية أو حرّر مساحة على القرص."
        }
        "The game may stutter or crash. Close background apps." => {
            "قد تقطّع اللعبة أو تنهار. أغلق تطبيقات الخلفية."
        }
        "The game may stutter or show objects late until the shaders are ready." => {
            "قد تقطّع اللعبة أو تظهر الأشياء متأخرة حتى تجهز الشيدرز."
        }
        "Performance alerts dismissed until you restart the game." => {
            "أُخفيت تنبيهات الأداء حتى تعيد تشغيل اللعبة."
        }
        "Limiter bar hidden. Press F11 to show it again." => {
            "شريط الحد مخفي. اضغط F11 لإظهاره مجدداً."
        }
        "Lower texture quality" => "اخفض جودة الخامات",
        "Lower the upscaling mode or draw distance" => "اخفض وضع رفع الدقة أو مسافة الرسم",
        "Ray tracing" => "تتبع الأشعة",
        "Also accelerates. Click the key, then press the new one. Esc cancels." => {
            "يسرّع أيضاً. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Renders below your screen's resolution and rebuilds a sharp picture from it. TAAU is the game's own upscaler. DLSS needs an RTX GPU." => {
            "يعرض تحت دقة شاشتك ويعيد بناء صورة حادة منها. TAAU هو رافع دقة اللعبة نفسه. DLSS يحتاج كرت RTX."
        }
        "Low available RAM" => "ذاكرة RAM المتاحة منخفضة",
        // Catalog rows: labels and explanations.
        "Upscaling" => "رفع الدقة",
        "Rebuilds a sharp image from fewer pixels. TAAU is the game's own upscaler. DLSS needs an RTX GPU." => {
            "يعيد بناء صورة حادة من بكسلات أقل. TAAU هو رافع دقة اللعبة نفسه. DLSS يحتاج كرت RTX."
        }
        "Upscaling mode" => "وضع رفع الدقة",
        "Lower modes render fewer pixels for more FPS. Native renders at full resolution." => {
            "الأوضاع الأقل تعرض بكسلات أقل مقابل FPS أكثر. الأصلي يعرض بالدقة الكاملة."
        }
        "Sharpness" => "الحدة",
        "Raise it for crisper detail. Too high adds bright halos around edges." => {
            "ارفعها لتفاصيل أوضح. الإفراط يضيف هالات مضيئة حول الحواف."
        }
        "Sharpening filter" => "فلتر الحدة",
        "RCAS and NIS work with DLSS and FSR. CAS needs DLSS." => {
            "RCAS وNIS يعملان مع DLSS وFSR. CAS يحتاج DLSS."
        }
        "Ray Reconstruction" => "Ray Reconstruction",
        "Uses DLSS to clean up noise in ray-traced reflections and shadows. Uses more VRAM." => {
            "يستخدم DLSS لتنظيف التشويش في انعكاسات وظلال تتبع الأشعة. يستخدم VRAM أكثر."
        }
        "Adds frames for smoother motion. Needs DLSS, FSR or XeSS upscaling. It adds input delay, so turn it on when the game already runs at 40 FPS or more." => {
            "يضيف إطارات لحركة أسلس. يحتاج رفع دقة DLSS أو FSR أو XeSS. يضيف تأخير إدخال، ففعّله عندما تعمل اللعبة أصلاً عند 40 FPS أو أكثر."
        }
        "Frame generation type" => "نوع توليد الإطارات",
        "DLSS works on RTX 40 and 50. On RTX 20 and 30 it needs Unlock frame generation or DLSS INT8 in the launcher. FSR and XeSS give 2x on NVIDIA and AMD GPUs. XeSS applies after a restart." => {
            "DLSS يعمل على RTX 40 و50. على RTX 20 و30 يحتاج فتح توليد الإطارات أو DLSS INT8 في المشغّل. FSR وXeSS يعطيان 2x على كروت NVIDIA وAMD. XeSS يُطبق بعد إعادة التشغيل."
        }
        "NVIDIA Reflex" => "NVIDIA Reflex",
        "Makes the game react faster to your input. Boost also keeps the GPU clock high, which uses more power." => {
            "يجعل اللعبة تستجيب لإدخالك أسرع. التعزيز يُبقي تردد الكرت عالياً أيضاً، ويستهلك طاقة أكثر."
        }
        "Reflex Frame Warp" => "Reflex Frame Warp",
        "Experimental. Shifts each frame to your latest aim. Needs an RTX GPU and an upscaler. Works with DLSS frame generation or with frame generation off." => {
            "تجريبي. يزيح كل إطار إلى أحدث تصويب لك. يحتاج كرت RTX ورافع دقة. يعمل مع توليد إطارات DLSS أو مع إغلاق توليد الإطارات."
        }
        "Texture quality" => "جودة الخامات",
        "Lower this first if you run out of VRAM. Each step down halves the resolution of streamed textures." => {
            "اخفض هذا أولاً إذا نفدت VRAM. كل خطوة لأسفل تنصّف دقة الخامات المُبثّة."
        }
        "Draw distance" => "مسافة الرسم",
        "How far away objects and grass keep their detail. Below 100%, the game also hides more small objects." => {
            "إلى أي مسافة تحتفظ الأشياء والعشب بتفاصيلها. تحت 100% تخفي اللعبة أشياء صغيرة أكثر أيضاً."
        }
        "Pedestrian density" => "كثافة المشاة",
        "Fewer pedestrians take load off the CPU in busy areas." => {
            "مشاة أقل يخففون الحمل عن المعالج في المناطق المزدحمة."
        }
        "Traffic density" => "كثافة المرور",
        "Fewer moving and parked vehicles take load off the CPU in busy areas." => {
            "مركبات متحركة ومركونة أقل تخفف الحمل عن المعالج في المناطق المزدحمة."
        }
        "Motion blur" => "ضبابية الحركة",
        "Motion blur scale" => "مقياس ضبابية الحركة",
        "Blurs fast movement." => "يُضبّب الحركة السريعة.",
        "Depth of field" => "عمق الميدان",
        "Blurs whatever is outside the camera's focus, mostly in cutscenes." => {
            "يُضبّب ما هو خارج تركيز الكاميرا، غالباً في المشاهد السينمائية."
        }
        "Vignette" => "التظليل الطرفي",
        "Darkens the corners of the screen." => "يُعتم زوايا الشاشة.",
        "Aim and speed vignette" => "تظليل التصويب والسرعة",
        "Darkens the corners while you aim or drive fast." => {
            "يُعتم الزوايا أثناء التصويب أو القيادة السريعة."
        }
        "Dark screen edges" => "حواف شاشة معتمة",
        "Darkens the borders of the picture. If the edges look blocky with this off, turn it back on." => {
            "يُعتم حدود الصورة. إذا بدت الحواف مكعبة مع إغلاقه، أعد تفعيله."
        }
        "Heat haze" => "ضباب الحرارة",
        "Shimmer above hot roads and engines." => "تموّج فوق الطرق والمحركات الساخنة.",
        "Rain fix" => "إصلاح المطر",
        "Brings back missing rain in free roam. Missions and cutscenes keep their own rain." => {
            "يعيد المطر المفقود في التجول الحر. المهام والمشاهد تحتفظ بمطرها الخاص."
        }
        "Neural Rendering" => "Neural Rendering",
        "DLSS 5 lighting for RTX GPUs. Needs Windows and an upscaler. Uses a lot of GPU power and VRAM. Download the runtimes on the launcher's System page first." => {
            "إضاءة DLSS 5 لكروت RTX. يحتاج ويندوز ورافع دقة. يستخدم قوة كرت وVRAM كثيراً. نزّل ملفات التشغيل من صفحة النظام في المشغّل أولاً."
        }
        "Neural Rendering resolution" => "دقة Neural Rendering",
        "Lower values reduce GPU work and soften fine detail. Your display resolution stays the same." => {
            "القيم الأقل تخفف عمل الكرت وتليّن التفاصيل الدقيقة. دقة شاشتك تبقى كما هي."
        }
        "Display mode" => "وضع العرض",
        "Windowed or borderless fullscreen. Alt+Enter switches between them while you play." => {
            "نافذة أو ملء شاشة بدون إطار. Alt+Enter يبدّل بينهما أثناء اللعب."
        }
        "Resolution" => "الدقة",
        "The game sets this once when it starts. Change it in the launcher before you play." => {
            "اللعبة تضبط هذا مرة عند بدئها. غيّره في المشغّل قبل اللعب."
        }
        "Frame rate limit" => "حد معدل الإطارات",
        "A steady lower limit can feel smoother than a higher frame rate that jumps around." => {
            "حد أقل ثابت قد يبدو أسلس من معدل أعلى يقفز حوله."
        }
        "Gamma" => "غاما",
        "Higher values look darker." => "القيم الأعلى تبدو أعتم.",
        "HDR" => "HDR",
        "Turn on HDR in the Windows display settings first." => {
            "فعّل HDR في إعدادات عرض ويندوز أولاً."
        }
        "Peak brightness" => "ذروة السطوع",
        "Set this to your display's maximum brightness. Too high can turn highlights plain white." => {
            "اضبطه على أقصى سطوع لشاشتك. الإفراط قد يحوّل الإضاءات القوية إلى أبيض عادي."
        }
        "Picture brightness" => "سطوع الصورة",
        "Overall brightness in HDR." => "السطوع العام في HDR.",
        "Black level" => "مستوى الأسود",
        "Lower it for deeper blacks. Raise it if dark areas lose detail." => {
            "اخفضه لسواد أعمق. ارفعه إذا فقدت المناطق المعتمة تفاصيلها."
        }
        "HUD brightness" => "سطوع الواجهة",
        "Brightness of the HUD, the menus and these overlays." => {
            "سطوع الواجهة والقوائم وهذه الأوفرلايات."
        }
        "First-person view" => "منظور الشخص الأول",
        "Shows your character's view on foot and in vehicles. F7 switches views while you play. Requires game version 1.0.2.1." => {
            "يعرض منظور شخصيتك على القدمين وفي المركبات. F7 يبدّل المنظور أثناء اللعب. يحتاج إصدار اللعبة 1.0.2.1."
        }
        "First-person field of view" => "مجال رؤية الشخص الأول",
        "How wide the view is, measured horizontally at 16:9. Zoom still works." => {
            "مدى اتساع الرؤية، مقاساً أفقياً عند 16:9. التقريب ما زال يعمل."
        }
        "Performance overlay size" => "حجم أوفرلاي الأداء",
        "Size of the F9 overlay. Press F9 to cycle compact, full and off. Large sizes shrink to fit." => {
            "حجم أوفرلاي F9. اضغط F9 للتنقل بين المدمج والكامل والمغلق. الأحجام الكبيرة تنكمش لتناسب الشاشة."
        }
        "Performance overlay position" => "موضع أوفرلاي الأداء",
        "Choose which corner of the screen shows F9." => "اختر أي زاوية من الشاشة تعرض F9.",
        "Settings menu size" => "حجم قائمة الإعدادات",
        "Resize this F10 menu and its text. The menu stays centered. F10 or Esc closes it." => {
            "غيّر حجم قائمة F10 هذه ونصها. القائمة تبقى في المنتصف. F10 أو Esc يغلقها."
        }
        "Resize the F10 menu and its text. The menu stays centered." => {
            "غيّر حجم قائمة F10 ونصها. القائمة تبقى في المنتصف."
        }
        "Overlay opacity" => "عتامة الأوفرلاي",
        "Lower values show more of the game behind F9, F10 and notices. Text stays solid." => {
            "القيم الأقل تُظهر اللعبة أكثر خلف F9 وF10 والتنبيهات. النص يبقى واضحاً."
        }
        "Performance alerts" => "تنبيهات الأداء",
        "Auto warns when VRAM, memory or shader work lowers FPS. Always shows the limiter bar. F11 dismisses an alert, or toggles that bar." => {
            "التلقائي يحذّر عندما تخفض VRAM أو الذاكرة أو عمل الشيدرز الـFPS. دائماً يعرض شريط الحد. F11 يتجاهل تنبيهاً أو يبدّل ذلك الشريط."
        }
        "Left stick sensitivity" => "حساسية العصا اليسرى",
        "Below 100% also reduces movement speed and steering at full tilt." => {
            "تحت 100% يقلل أيضاً سرعة الحركة والتوجيه عند الإمالة الكاملة."
        }
        "Left stick response" => "استجابة العصا اليسرى",
        "Right stick sensitivity" => "حساسية العصا اليمنى",
        "Below 100% also lowers the top turn speed." => "تحت 100% يخفض أيضاً أقصى سرعة دوران.",
        "Right stick response" => "استجابة العصا اليمنى",
        "Quadratic gives finer control near the center of the stick." => {
            "التربيعي يعطي تحكماً أدق قرب مركز العصا."
        }
        "Render scale" => "مقياس العرض",
        "Render resolution when upscaling is TAAU." => "دقة العرض عندما يكون رفع الدقة TAAU.",
        "Temporal anti-aliasing" => "تنعيم الحواف الزمني",
        "Smooths jagged edges by blending several frames. Set to 0 to turn it off." => {
            "ينعّم الحواف المسننة بمزج عدة إطارات. اضبطه على 0 لإغلاقه."
        }
        "Motion blur limit" => "حد ضبابية الحركة",
        "The longest streak the blur can make." => "أطول خط يمكن أن تصنعه الضبابية.",
        "Motion blur strength" => "قوة ضبابية الحركة",
        "How strong the blur is." => "مدى قوة الضبابية.",
        "Frame Warp reach" => "مدى Frame Warp",
        "The most Frame Warp can turn the view in one frame. Above 1.9° the screen edges can blur." => {
            "أقصى ما يمكن أن يدير Frame Warp الرؤية في إطار واحد. فوق 1.9° قد تضبب حواف الشاشة."
        }
        "Sync interval" => "فاصل المزامنة",
        "How many display refreshes each frame lasts. Only sets the frame rate when the game's limit is zero." => {
            "كم تحديث شاشة يدوم كل إطار. يضبط معدل الإطارات فقط عندما يكون حد اللعبة صفراً."
        }
        "Sun shadows" => "ظلال الشمس",
        "Quality of the sun's shadows." => "جودة ظلال الشمس.",
        "Local light shadows" => "ظلال الإضاءة المحلية",
        "Quality of shadows cast by nearby lights." => "جودة الظلال التي تلقيها الإضاءات القريبة.",
        "Ray-traced sun shadows" => "ظلال شمس بتتبع الأشعة",
        "Quality of ray-traced shadows cast by the sun." => {
            "جودة ظلال تتبع الأشعة التي تلقيها الشمس."
        }
        "Ray-traced local shadows" => "ظلال محلية بتتبع الأشعة",
        "Quality of ray-traced shadows cast by nearby lights." => {
            "جودة ظلال تتبع الأشعة التي تلقيها الإضاءات القريبة."
        }
        "Ray-traced distant lights" => "إضاءات بعيدة بتتبع الأشعة",
        "Uses ray tracing for shadows cast by distant lights." => {
            "يستخدم تتبع الأشعة لظلال الإضاءات البعيدة."
        }
        "Ray-traced moving shadows" => "ظلال متحركة بتتبع الأشعة",
        "Uses ray tracing for shadows of moving objects." => {
            "يستخدم تتبع الأشعة لظلال الأشياء المتحركة."
        }
        "Ray-tracing detail" => "تفاصيل تتبع الأشعة",
        "Quality of the structures the game uses to trace rays through the scene." => {
            "جودة البنى التي تستخدمها اللعبة لتتبع الأشعة في المشهد."
        }
        "On-screen sun shadows" => "ظلال شمس على الشاشة",
        "Quality of sun shadows calculated from what is visible on screen." => {
            "جودة ظلال الشمس المحسوبة مما هو ظاهر على الشاشة."
        }
        "Terrain shadows" => "ظلال التضاريس",
        "Quality of shadows calculated from the height of the terrain." => {
            "جودة الظلال المحسوبة من ارتفاع التضاريس."
        }
        "See-through shadows" => "ظلال شفافة",
        "Quality of shadows cast by see-through surfaces." => {
            "جودة الظلال التي تلقيها الأسطح الشفافة."
        }
        "Tinted shadows" => "ظلال ملوّنة",
        "Lets see-through surfaces tint their shadows." => "يتيح للأسطح الشفافة تلوين ظلالها.",
        "Grass shadows" => "ظلال العشب",
        "Quality of shadows cast by grass." => "جودة الظلال التي يلقيها العشب.",
        "Long shadows" => "ظلال طويلة",
        "Lets objects cast long shadows." => "يتيح للأشياء إلقاء ظلال طويلة.",
        "Particle shadows" => "ظلال الجسيمات",
        "Lets particles cast shadows." => "يتيح للجسيمات إلقاء ظلال.",
        "Soft shadows" => "ظلال ناعمة",
        "Quality of the soft edges of shadows." => "جودة الحواف الناعمة للظلال.",
        "Global illumination" => "الإضاءة الشاملة",
        "Quality of light that bounces off surfaces." => "جودة الضوء الذي يرتد عن الأسطح.",
        "Fog and light shafts" => "الضباب وأعمدة الضوء",
        "Quality of effects such as fog and shafts of light." => {
            "جودة مؤثرات مثل الضباب وأعمدة الضوء."
        }
        "Lighting" => "الإضاءة",
        "Quality of the lighting in the scene." => "جودة الإضاءة في المشهد.",
        "Fog lighting" => "إضاءة الضباب",
        "Quality of the lighting in fog and other effects in the air." => {
            "جودة الإضاءة في الضباب ومؤثرات الهواء الأخرى."
        }
        "Uncapped fog resolution" => "دقة ضباب بلا حد",
        "Removes the resolution limit when tracing light through fog and similar effects." => {
            "يزيل حد الدقة عند تتبع الضوء عبر الضباب ومؤثرات مشابهة."
        }
        "Light through thin surfaces" => "الضوء عبر الأسطح الرقيقة",
        "Quality of light passing through leaves, cloth and other thin surfaces." => {
            "جودة الضوء المار عبر الأوراق والقماش وأسطح رقيقة أخرى."
        }
        "Light under the skin" => "الضوء تحت الجلد",
        "Quality of light scattered just below surfaces such as skin." => {
            "جودة الضوء المتشتت أسفل أسطح مثل الجلد مباشرة."
        }
        "Lens flare resolution" => "دقة توهج العدسة",
        "Resolution of lens flares as a fraction of the screen size." => {
            "دقة توهجات العدسة كجزء من حجم الشاشة."
        }
        "Time of day" => "وقت اليوم",
        "Quality of lighting and other effects that change with the time of day." => {
            "جودة الإضاءة ومؤثرات أخرى تتغير مع وقت اليوم."
        }
        "Water" => "الماء",
        "Quality of the water in the scene." => "جودة الماء في المشهد.",
        "Reflections" => "الانعكاسات",
        "Quality of reflections." => "جودة الانعكاسات.",
        "Mirrors" => "المرايا",
        "Quality of reflections in mirrors." => "جودة الانعكاسات في المرايا.",
        "Water lighting" => "إضاءة الماء",
        "Quality of the lighting on water." => "جودة الإضاءة على الماء.",
        "Water reflection width" => "عرض انعكاس الماء",
        "Width of the reflection on water, in pixels." => "عرض الانعكاس على الماء، بالبكسل.",
        "Water reflection height" => "ارتفاع انعكاس الماء",
        "Height of the reflection on water, in pixels." => "ارتفاع الانعكاس على الماء، بالبكسل.",
        "On-screen reflections on water" => "انعكاسات الشاشة على الماء",
        "Uses what is visible on screen to draw reflections on water." => {
            "يستخدم ما هو ظاهر على الشاشة لرسم الانعكاسات على الماء."
        }
        "Water movement" => "حركة الماء",
        "Quality of the water simulation." => "جودة محاكاة الماء.",
        "Surface waves" => "أمواج السطح",
        "Quality of waves on the surface of the water." => "جودة الأمواج على سطح الماء.",
        "Water surface detail" => "تفاصيل سطح الماء",
        "How finely the game divides the water surface into shapes." => {
            "مدى دقة تقسيم اللعبة لسطح الماء إلى أشكال."
        }
        "Reflection and shading samples" => "عيّنات الانعكاس والتظليل",
        "How many samples the game takes from the screen for reflections and shading where light is blocked." => {
            "كم عيّنة تأخذ اللعبة من الشاشة للانعكاسات والتظليل حيث يُحجب الضوء."
        }
        "Grass distance" => "مسافة العشب",
        "How far away grass keeps its detail." => "إلى أي مسافة يحتفظ العشب بتفاصيله.",
        "Object distance" => "مسافة الأشياء",
        "How far away objects keep their detail." => "إلى أي مسافة تحتفظ الأشياء بتفاصيلها.",
        "Texture distance" => "مسافة الخامات",
        "How far away textures keep their detail." => "إلى أي مسافة تحتفظ الخامات بتفاصيلها.",
        "High-detail material distance" => "مسافة مواد عالية التفاصيل",
        "How far away textures on high-detail materials keep their detail." => {
            "إلى أي مسافة تحتفظ خامات المواد عالية التفاصيل بتفاصيلها."
        }
        "Medium-detail material distance" => "مسافة مواد متوسطة التفاصيل",
        "How far away textures on medium-detail materials keep their detail." => {
            "إلى أي مسافة تحتفظ خامات المواد متوسطة التفاصيل بتفاصيلها."
        }
        "Low-detail material distance" => "مسافة مواد منخفضة التفاصيل",
        "How far away textures on low-detail materials keep their detail." => {
            "إلى أي مسافة تحتفظ خامات المواد منخفضة التفاصيل بتفاصيلها."
        }
        "Building texture distance" => "مسافة خامات المباني",
        "How far away building textures keep their detail." => {
            "إلى أي مسافة تحتفظ خامات المباني بتفاصيلها."
        }
        "Object texture distance" => "مسافة خامات الأشياء",
        "How far away object textures keep their detail." => {
            "إلى أي مسافة تحتفظ خامات الأشياء بتفاصيلها."
        }
        "Detailed model texture distance" => "مسافة خامات النماذج المفصلة",
        "How far away textures on high-detail models keep their detail." => {
            "إلى أي مسافة تحتفظ الخامات على النماذج عالية التفاصيل بتفاصيلها."
        }
        "Standalone model texture distance" => "مسافة خامات النماذج المستقلة",
        "How far away textures keep their detail on high-detail models without a parent model." => {
            "إلى أي مسافة تحتفظ الخامات بتفاصيلها على نماذج عالية التفاصيل بلا نموذج أب."
        }
        "Distant model textures" => "خامات النماذج البعيدة",
        "How far away textures on distant models keep their detail." => {
            "إلى أي مسافة تحتفظ الخامات على النماذج البعيدة بتفاصيلها."
        }
        "Far model textures, level 1" => "خامات النماذج البعيدة، المستوى 1",
        "How far away textures keep their detail on the first level of far models." => {
            "إلى أي مسافة تحتفظ الخامات بتفاصيلها على المستوى الأول من النماذج البعيدة."
        }
        "Far model textures, level 2" => "خامات النماذج البعيدة، المستوى 2",
        "How far away textures keep their detail on the second level of far models." => {
            "إلى أي مسافة تحتفظ الخامات بتفاصيلها على المستوى الثاني من النماذج البعيدة."
        }
        "Far model textures, level 3" => "خامات النماذج البعيدة، المستوى 3",
        "How far away textures keep their detail on the third level of far models." => {
            "إلى أي مسافة تحتفظ الخامات بتفاصيلها على المستوى الثالث من النماذج البعيدة."
        }
        "Far model textures, level 4" => "خامات النماذج البعيدة، المستوى 4",
        "How far away textures keep their detail on the fourth level of far models." => {
            "إلى أي مسافة تحتفظ الخامات بتفاصيلها على المستوى الرابع من النماذج البعيدة."
        }
        "Engine texture quality" => "جودة خامات المحرك",
        "No part of the game is known to read this texture quality setting." => {
            "لا يُعرف أي جزء من اللعبة يقرأ إعداد جودة الخامات هذا."
        }
        "Texture streaming" => "بث الخامات",
        "Quality of texture loading as you move through the world." => {
            "جودة تحميل الخامات أثناء تنقلك في العالم."
        }
        "Texture upgrades per frame" => "ترقيات الخامات كل إطار",
        "How many textures can switch to a higher level of detail in one frame." => {
            "كم خامة يمكن أن تنتقل إلى مستوى تفاصيل أعلى في إطار واحد."
        }
        "Texture detail bias" => "انحياز تفاصيل الخامات",
        "Negative values sharpen textures and positive values soften them." => {
            "القيم السالبة تُحدّ الخامات والموجبة تليّنها."
        }
        "Decoration texture resolution" => "دقة خامات الزخرفة",
        "Resolution of decoration textures as a fraction of their full size." => {
            "دقة خامات الزخرفة كجزء من حجمها الكامل."
        }
        "Small object cutoff" => "حد الأشياء الصغيرة",
        "Objects smaller than this are hidden, so lower values keep more objects visible." => {
            "الأشياء الأصغر من هذا تُخفى، فالقيم الأقل تُبقي أشياء أكثر ظاهرة."
        }
        "Distant stand-ins" => "بدائل بعيدة",
        "Quality of the flat images that stand in for distant objects." => {
            "جودة الصور المسطحة التي تحل محل الأشياء البعيدة."
        }
        "Engine sharpening" => "حدة المحرك",
        "No part of the game is known to read this extra sharpening strength." => {
            "لا يُعرف أي جزء من اللعبة يقرأ قوة الحدة الإضافية هذه."
        }
        "Particles" => "الجسيمات",
        "Quality of particles such as smoke, sparks and dust." => {
            "جودة جسيمات مثل الدخان والشرر والغبار."
        }
        "Trees" => "الأشجار",
        "Quality of the trees in the scene." => "جودة الأشجار في المشهد.",
        "High-detail vehicles" => "مركبات عالية التفاصيل",
        "How many vehicles can appear in high detail at once." => {
            "كم مركبة يمكن أن تظهر بتفاصيل عالية في وقت واحد."
        }
        "Vehicle detail bias" => "انحياز تفاصيل المركبات",
        "Adjusts the level of detail the game chooses for vehicles." => {
            "يضبط مستوى التفاصيل الذي تختاره اللعبة للمركبات."
        }
        "Vehicle texture limit" => "حد خامات المركبات",
        "Highest texture quality allowed for vehicles." => "أعلى جودة خامات مسموحة للمركبات.",
        "Damage models" => "نماذج الضرر",
        "Shows damage to vehicles and objects." => "يعرض الضرر على المركبات والأشياء.",
        "Character texture limit" => "حد خامات الشخصيات",
        "Highest texture quality allowed for people." => "أعلى جودة خامات مسموحة للناس.",
        "Accessory texture limit" => "حد خامات الإكسسوارات",
        "Highest texture quality allowed for people's accessories." => {
            "أعلى جودة خامات مسموحة لإكسسوارات الناس."
        }
        "Weapon texture limit" => "حد خامات الأسلحة",
        "Highest texture quality allowed for weapons." => "أعلى جودة خامات مسموحة للأسلحة.",
        "Hair memory budget" => "ميزانية ذاكرة الشعر",
        "How much GPU memory the game sets aside for hair." => "كم ذاكرة كرت تخصص اللعبة للشعر.",
        "Hair movement" => "حركة الشعر",
        "Quality of the hair simulation." => "جودة محاكاة الشعر.",
        "Fur" => "الفراء",
        "Quality of the fur the game draws." => "جودة الفراء الذي ترسمه اللعبة.",
        "Extra tree geometry" => "هندسة أشجار إضافية",
        "Divides tree surfaces into smaller shapes for finer detail." => {
            "يقسّم أسطح الأشجار إلى أشكال أصغر لتفاصيل أدق."
        }
        "Surface detail" => "تفاصيل الأسطح",
        "How finely the game divides surfaces into smaller shapes." => {
            "مدى دقة تقسيم اللعبة للأسطح إلى أشكال أصغر."
        }
        "Surface depth" => "عمق الأسطح",
        "Quality of the depth effect that makes flat textures look uneven." => {
            "جودة مؤثر العمق الذي يجعل الخامات المسطحة تبدو غير مستوية."
        }
        "Decals" => "الملصقات",
        "Quality of markings applied to surfaces." => "جودة العلامات المطبقة على الأسطح.",
        "Snow, mud and sand" => "الثلج والطين والرمل",
        "Quality of surfaces that change shape, such as snow, mud and sand." => {
            "جودة الأسطح التي يتغير شكلها، مثل الثلج والطين والرمل."
        }
        "Smooth map edges" => "تنعيم حواف الخريطة",
        "Uses multiple samples per pixel to smooth edges on the map." => {
            "يستخدم عيّنات متعددة لكل بكسل لتنعيم حواف الخريطة."
        }
        "Variable-rate shading" => "تظليل بمعدل متغير",
        "Lets the GPU shade different parts of the picture at different levels of detail." => {
            "يتيح للكرت تظليل أجزاء مختلفة من الصورة بمستويات تفاصيل مختلفة."
        }
        "Asynchronous compute" => "حساب غير متزامن",
        "Lets the game send calculations to a separate GPU queue." => {
            "يتيح للعبة إرسال الحسابات إلى قائمة كرت منفصلة."
        }
        "Transfer queues" => "قوائم النقل",
        "Lets the game use separate queues for data transfers." => {
            "يتيح للعبة استخدام قوائم منفصلة لنقل البيانات."
        }
        "Desired frame rate" => "معدل الإطارات المرغوب",
        "No part of the game is known to read this second frame rate setting." => {
            "لا يُعرف أي جزء من اللعبة يقرأ إعداد معدل الإطارات الثاني هذا."
        }
        "Engine graphics preset" => "بريست رسوميات المحرك",
        "No part of the game is known to read this graphics preset number." => {
            "لا يُعرف أي جزء من اللعبة يقرأ رقم بريست الرسوميات هذا."
        }
        "Console settings that were never tested on PC. Some do nothing, and some can break the picture." => {
            "إعدادات كونسول لم تُختبر على PC أبداً. بعضها لا يفعل شيئاً، وبعضها قد يكسر الصورة."
        }
        // Controls and key bindings.
        "Aim sensitivity" => "حساسية التصويب",
        "The [ and ] keys also change this while you play." => {
            "مفتاحا [ و ] يغيّران هذا أيضاً أثناء اللعب."
        }
        "Weapon wheel sensitivity" => "حساسية عجلة الأسلحة",
        "Mouse speed in the weapon wheel and while the mouse moves the right stick." => {
            "سرعة الماوس في عجلة الأسلحة وأثناء تحريك الماوس للعصا اليمنى."
        }
        "Invert Y axis" => "عكس محور Y",
        "Moving the mouse up looks down." => "تحريك الماوس لأعلى ينظر لأسفل.",
        "Scroll wheel switches weapons" => "عجلة التمرير تبدّل الأسلحة",
        "Also changes items inside the weapon wheel. Requires Extra PC keys." => {
            "يغيّر أيضاً العناصر داخل عجلة الأسلحة. يحتاج مفاتيح PC إضافية."
        }
        "Sprint input" => "إدخال الركض",
        "How the optional Auto-sprint key works while you move. Match your controller layout in the game." => {
            "كيف يعمل مفتاح الركض التلقائي الاختياري أثناء حركتك. طابِق تخطيط يد التحكم في اللعبة."
        }
        "Extra PC keys" => "مفاتيح PC إضافية",
        "Separate keys for actions that share one controller button, such as headlights, diving and quick throw." => {
            "مفاتيح منفصلة لإجراءات تشترك في زر يد تحكم واحد، مثل الأنوار والغوص والرمي السريع."
        }
        "Match controller layout" => "مطابقة تخطيط يد التحكم",
        "Keeps on-foot controls in step with the controller layout chosen in the game." => {
            "يُبقي تحكم القدمين متوافقاً مع تخطيط يد التحكم المختار في اللعبة."
        }
        "Button icons" => "أيقونات الأزرار",
        "Which button icons the game shows." => "أي أيقونات أزرار تعرض اللعبة.",
        "Keyboard vehicle controls" => "تحكم المركبات بالكيبورد",
        "PC-style controls for driving and flying. Press F5 to temporarily use on-foot controls." => {
            "تحكم بأسلوب PC للقيادة والطيران. اضغط F5 لاستخدام تحكم القدمين مؤقتاً."
        }
        "Camera auto-center" => "توسيط الكاميرا التلقائي",
        "When the vehicle camera moves back behind you. Auto waits 1.5 seconds after you move the mouse. Once active, press F8 to switch modes." => {
            "متى تعود كاميرا المركبة خلفك. التلقائي ينتظر 1.5 ثانية بعد تحريك الماوس. عند التفعيل اضغط F8 لتبديل الأوضاع."
        }
        "Reset mouse and keyboard" => "إعادة تعيين الماوس والكيبورد",
        "Restores every mouse and keyboard setting and every key binding." => {
            "يستعيد كل إعدادات الماوس والكيبورد وكل تعيينات المفاتيح."
        }
        "Click the key, then press the new one. Esc cancels." => {
            "انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Move forward" => "التحرك للأمام",
        "Also accelerates with keyboard vehicle controls. Click the key, then press the new one. Esc cancels." => {
            "يسرّع أيضاً مع تحكم المركبات بالكيبورد. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Move backward" => "التحرك للخلف",
        "Also brakes with keyboard vehicle controls. Click the key, then press the new one. Esc cancels." => {
            "يفرمل أيضاً مع تحكم المركبات بالكيبورد. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Move left" => "التحرك لليسار",
        "Move right" => "التحرك لليمين",
        "Also steers. Click the key, then press the new one. Esc cancels." => {
            "يوجّه أيضاً. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Auto-sprint" => "الركض التلقائي",
        "Hold while moving to use the selected sprint input. Click the key, then press the new one. Esc cancels." => {
            "امسكه أثناء الحركة لاستخدام إدخال الركض المختار. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Sprint / Confirm" => "ركض / تأكيد",
        "Jump / Climb" => "قفز / تسلق",
        "Crouch" => "انحناء",
        "Look behind" => "النظر للخلف",
        "Dive underwater" => "الغوص تحت الماء",
        "Requires Extra PC keys. Click the key, then press the new one. Esc cancels." => {
            "يحتاج مفاتيح PC إضافية. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Fire" => "إطلاق النار",
        "Aim" => "تصويب",
        "Reload / Cancel" => "إعادة تعبئة / إلغاء",
        "Weapon wheel" => "عجلة الأسلحة",
        "Hold it, then pick with the mouse. Click the key, then press the new one. Esc cancels." => {
            "امسكه، ثم اختر بالماوس. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Take cover" => "الاحتماء",
        "Also fires from a car. Click the key, then press the new one. Esc cancels." => {
            "يطلق النار من سيارة أيضاً. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Quick throw / Detonate" => "رمي سريع / تفجير",
        "Switch shoulder" => "تبديل الكتف",
        "While aiming on foot. Requires Extra PC keys. Click the key, then press the new one. Esc cancels." => {
            "أثناء التصويب على القدمين. يحتاج مفاتيح PC إضافية. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Special ability" => "القدرة الخاصة",
        "Press both sticks at once with one key. Click the key, then press the new one. Esc cancels." => {
            "اضغط العصاتين معاً بمفتاح واحد. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Enter / Exit vehicle" => "دخول / خروج المركبة",
        "Handbrake" => "فرامل اليد",
        "For land vehicles with keyboard vehicle controls. Click the key, then press the new one. Esc cancels." => {
            "للمركبات البرية مع تحكم المركبات بالكيبورد. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Horn" => "البوق",
        "Headlights" => "الأنوار الأمامية",
        "Aim from vehicle" => "التصويب من المركبة",
        "Turn left" => "الدوران لليسار",
        "Turn right" => "الدوران لليمين",
        "Pitch forward" => "الميل للأمام",
        "Lower the nose. Bind both pitch directions to use them. Click the key, then press the new one. Esc cancels." => {
            "اخفض المقدمة. عيّن اتجاهي الميل لاستخدامهما. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Pitch back" => "الميل للخلف",
        "Raise the nose. Bind both pitch directions to use them. Click the key, then press the new one. Esc cancels." => {
            "ارفع المقدمة. عيّن اتجاهي الميل لاستخدامهما. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Landing gear" => "عجلات الهبوط",
        "Takes priority over quick throw while flying. Click the key, then press the new one. Esc cancels." => {
            "له الأولوية على الرمي السريع أثناء الطيران. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Interact" => "تفاعل",
        "Phone" => "الهاتف",
        "D-pad left" => "يسار D-pad",
        "Also moves left in menus. Click the key, then press the new one. Esc cancels." => {
            "يتحرك لليسار في القوائم أيضاً. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Map" => "الخريطة",
        "Pause menu" => "قائمة الإيقاف",
        "Quick navigation" => "التنقل السريع",
        "Hold it and press the Jump / Climb key to change the camera. Click the key, then press the new one. Esc cancels." => {
            "امسكه واضغط مفتاح القفز / التسلق لتغيير الكاميرا. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Mouse as right stick" => "الماوس كعصا يمنى",
        "Hold to move the right stick with the mouse. Click the key, then press the new one. Esc cancels." => {
            "امسكه لتحريك العصا اليمنى بالماوس. انقر المفتاح، ثم اضغط الجديد. Esc يلغي."
        }
        "Right stick up" => "العصا اليمنى لأعلى",
        "Right stick down" => "العصا اليمنى لأسفل",
        "Right stick left" => "العصا اليمنى لليسار",
        "Right stick right" => "العصا اليمنى لليمين",
        "F2 overlay language (Arabic/English) · F5 on-foot controls (temporary) · F6 cursor lock/unlock · F7 first-person view · F8 vehicle camera auto-center · F9 performance overlay (compact/full/off) · F10 these settings · F11 dismiss advisor (toggles the limiter bar when alerts are Always) · [ and ] aim sensitivity · Alt+Enter borderless fullscreen. These layer keys cannot be changed; the gameplay bindings can." => {
            "F2 لغة الأوفرلاي (العربية/English) · F5 تحكم القدمين (مؤقت) · F6 قفل/فتح المؤشر · F7 منظور الشخص الأول · F8 توسيط كاميرا المركبة · F9 أوفرلاي الأداء (مدمج/كامل/مغلق) · F10 هذه الإعدادات · F11 تجاهل المستشار (يبدّل شريط الحد عندما تكون التنبيهات دائماً) · [ و ] حساسية التصويب · Alt+Enter ملء شاشة بدون إطار. مفاتيح الطبقة هذه لا يمكن تغييرها؛ تعيينات اللعب يمكن."
        }
        "F5 on-foot controls (temporary) · F6 cursor lock/unlock · F7 first-person view · F8 vehicle camera auto-center · F9 performance overlay (compact/full/off) · F10 these settings · F11 dismiss advisor (toggles the limiter bar when alerts are Always) · [ and ] aim sensitivity · Alt+Enter borderless fullscreen. These layer keys cannot be changed; the gameplay bindings can." => {
            "F5 تحكم القدمين (مؤقت) · F6 قفل/فتح المؤشر · F7 منظور الشخص الأول · F8 توسيط كاميرا المركبة · F9 أوفرلاي الأداء (مدمج/كامل/مغلق) · F10 هذه الإعدادات · F11 تجاهل المستشار (يبدّل شريط الحد عندما تكون التنبيهات دائماً) · [ و ] حساسية التصويب · Alt+Enter ملء شاشة بدون إطار. مفاتيح الطبقة هذه لا يمكن تغييرها؛ تعيينات اللعب يمكن."
        }
        // Frame generation reports and status lines.
        "XeSS stays on until you restart the game. Auto then picks DLSS or FSR." => {
            "يبقى XeSS مفعّلاً حتى تعيد تشغيل اللعبة. التلقائي يختار عندها DLSS أو FSR."
        }
        "Turn on DLSS, FSR or XeSS upscaling. Frame generation needs it." => {
            "فعّل رفع دقة DLSS أو FSR أو XeSS. توليد الإطارات يحتاجه."
        }
        "Turn on DLSS, FSR or XeSS upscaling, then restart the game." => {
            "فعّل رفع دقة DLSS أو FSR أو XeSS، ثم أعد تشغيل اللعبة."
        }
        "On RTX 40, 3x and 4x need Unlock frame generation in the launcher and a restart." => {
            "على RTX 40، يحتاج 3x و4x فتح توليد الإطارات في المشغّل وإعادة تشغيل."
        }
        "Frame generation does not support this game build." => {
            "توليد الإطارات لا يدعم إصدار اللعبة هذا."
        }
        "Frame generation is not running." => "توليد الإطارات لا يعمل.",
        "This game build cannot apply this setting." => {
            "إصدار اللعبة هذا لا يمكنه تطبيق هذا الإعداد."
        }
        "Could not save settings.ini. Check file access and try again." => {
            "تعذّر حفظ settings.ini. تحقق من الوصول إلى الملف وحاول مجدداً."
        }
        "Could not save the change to bindings.ini." => "تعذّر حفظ التغيير في bindings.ini.",
        "Keyboard and mouse controls are off." => "تحكم الكيبورد والماوس مغلق.",
        "The environment fixes this value." => "البيئة تثبّت هذه القيمة.",
        "Mouse and keyboard reset." => "أُعيد تعيين الماوس والكيبورد.",
        "Rebind cancelled." => "أُلغي إعادة التعيين.",
        "Key bound." => "عُيّن المفتاح.",
        "Binding cleared." => "مُسح التعيين.",
        "No effect while HDR10 is inactive." => "لا تأثير أثناء عدم نشاط HDR10.",
        "Rain Fix unavailable. Requires the weather hook for build 1.0.2.1." => {
            "إصلاح المطر غير متاح. يحتاج خطاف الطقس للإصدار 1.0.2.1."
        }
        "Stick response inactive on this build. Your choices are saved." => {
            "استجابة العصا غير نشطة على هذا الإصدار. اختياراتك محفوظة."
        }
        "Crowd density hooks are unavailable for this build." => {
            "خطافات كثافة المشاة غير متاحة لهذا الإصدار."
        }
        "Traffic density hooks are unavailable for this build." => {
            "خطافات كثافة المرور غير متاحة لهذا الإصدار."
        }
        "not in effect: the title's band choice is not the layer's on this build" => {
            "غير سارٍ: اختيار نطاق اللعبة ليس اختيار الطبقة على هذا الإصدار"
        }
        "Now: borderless fullscreen." => "الآن: ملء شاشة بدون إطار.",
        "Now: windowed." => "الآن: نافذة.",
        "Paused for GPU memory. Waiting for 300 stable frames." => {
            "متوقف مؤقتاً لذاكرة الكرت. بانتظار 300 إطار ثابت."
        }
        "Enable DLSS, FSR or XeSS upscaling to use Neural Rendering." => {
            "فعّل رفع دقة DLSS أو FSR أو XeSS لاستخدام Neural Rendering."
        }
        "Waiting for depth and motion vectors from DLSS, FSR or XeSS." => {
            "بانتظار العمق ومتجهات الحركة من DLSS أو FSR أو XeSS."
        }
        "Waits for the title's frame reset." => "بانتظار إعادة إطار اللعبة.",
        "Taken at the next start." => "يُؤخذ عند التشغيل التالي.",
        "Series S native mode unavailable. Using Quality." => {
            "وضع Series S الأصلي غير متاح. يُستخدم الجودة."
        }
        "DLSS is active." => "DLSS نشط.",
        "FSR is active." => "FSR نشط.",
        "XeSS is active." => "XeSS نشط.",
        "not readied" => "غير مجهّز",
        "XeSS frame generation is unavailable. Enable it at startup with libxess_fg.dll and libxell.dll installed." => {
            "توليد إطارات XeSS غير متاح. فعّله عند البدء مع تثبيت libxess_fg.dll وlibxell.dll."
        }
        "Requested, but Windows HDR is off on this display (running SDR)." => {
            "مطلوب، لكن HDR ويندوز مغلق على هذه الشاشة (يعمل SDR)."
        }
        "Paused while XeSS frame generation uses Intel XeLL." => {
            "متوقف مؤقتاً أثناء استخدام توليد إطارات XeSS لـIntel XeLL."
        }
        "Given to the driver at the title's next frame." => "يُعطى للتعريف عند إطار اللعبة التالي.",
        "The driver refused the mode." => "رفض التعريف الوضع.",
        "Unavailable (NGX SuperSamplingDenoising missing; check bin/dlss/nvngx_dlssd.dll)." => {
            "غير متاح (NGX SuperSamplingDenoising مفقود؛ تحقق من bin/dlss/nvngx_dlssd.dll)."
        }
        "Fell back to DLSS SR after driver refusals." => "رجع إلى DLSS SR بعد رفض التعريف.",
        "Off (DLSS Super Resolution active)." => "مغلق (DLSS Super Resolution نشط).",
        "On (waiting for G-buffer pass)." => "مفعّل (بانتظار تمريرة G-buffer).",
        "FSR's own sharpening (RCAS)." => "حدة FSR نفسها (RCAS).",
        "The title's own upscaler is not sharpened." => "رافع دقة اللعبة نفسه لا يُحدّ.",
        "Using FSR's own RCAS." => "يُستخدم RCAS الخاص بـFSR.",
        // Game setting definitions (the fallback words behind the catalog).
        "Window mode" => "وضع النافذة",
        "Output size the title renders at: its window, its back buffers and the targets sized from the output (the render size is a part of it)." => {
            "حجم الإخراج الذي تعرض اللعبة عنده: نافذتها ومخازنها الخلفية والأهداف المقاسة من الإخراج (حجم العرض جزء منه)."
        }
        "Borderless: fills the whole monitor with Direct Flip and instant Alt+Tab (default). Windowed: standard movable window with a frame. Alt+Enter toggles while playing." => {
            "بدون إطار: يملأ الشاشة كاملة مع Direct Flip وAlt+Tab فوري (الافتراضي). نافذة: نافذة قياسية قابلة للنقل بإطار. Alt+Enter يبدّل أثناء اللعب."
        }
        "HDR10" => "HDR10",
        "HDR10 output (BT.2020 PQ). Requires Windows HDR turned on for your display; falls back cleanly to SDR otherwise." => {
            "إخراج HDR10 (BT.2020 PQ). يحتاج تفعيل HDR ويندوز لشاشتك؛ وإلا يرجع إلى SDR بسلاسة."
        }
        "HDR peak brightness" => "ذروة سطوع HDR",
        "Brightest highlights in HDR, in nits. Set it to your display's peak brightness. The game's default is 1000." => {
            "أقوى الإضاءات في HDR، بالشمعة. اضبطه على ذروة سطوع شاشتك. افتراضي اللعبة 1000."
        }
        "HDR black level" => "مستوى أسود HDR",
        "How dark the shadows get in HDR. Lower gives deeper blacks. The game's default is 50." => {
            "مدى عتمة الظلال في HDR. الأقل يعطي سواداً أعمق. افتراضي اللعبة 50."
        }
        "HDR brightness" => "سطوع HDR",
        "Overall brightness of the picture in HDR. Highlights stay under the peak brightness. The game's default is 50." => {
            "السطوع العام للصورة في HDR. الإضاءات القوية تبقى تحت ذروة السطوع. افتراضي اللعبة 50."
        }
        "HDR HUD brightness" => "سطوع واجهة HDR",
        "Brightness of the HUD, the game's menus and the F9 and F10 overlays in HDR, in nits. The default is 150." => {
            "سطوع الواجهة وقوائم اللعبة وأوفرلاي F9 وF10 في HDR، بالشمعة. الافتراضي 150."
        }
        "Frame-rate cap" => "حد معدل الإطارات",
        "Frames a second the title aims for: the frame interval it asks for and the least step of its game clock." => {
            "الإطارات بالثانية التي تستهدفها اللعبة: فاصل الإطار الذي تطلبه وأصغر خطوة في ساعة لعبتها."
        }
        "Upscaler" => "رافع الدقة",
        "Game Default (TAAU) uses the game's upscaler. At 1920x1080 it renders at 1280x720. Select DLSS, FSR or XeSS to change the render scale." => {
            "افتراضي اللعبة (TAAU) يستخدم رافع دقة اللعبة. عند 1920x1080 يعرض عند 1280x720. اختر DLSS أو FSR أو XeSS لتغيير مقياس العرض."
        }
        "Upscaler mode" => "وضع رافع الدقة",
        "Series S defaults to Quality (1280x720 at 1920x1080), Series X to Performance. Native DLAA on Series S is experimental up to 2560x1440." => {
            "Series S افتراضيه الجودة (1280x720 عند 1920x1080)، وSeries X الأداء. DLAA الأصلي على Series S تجريبي حتى 2560x1440."
        }
        "Upscaler sharpening" => "حدة رافع الدقة",
        "Sharpening strength for the upscaled picture (off to 1.0): RCAS or NIS with DLSS and FSR, CAS with DLSS only." => {
            "قوة الحدة للصورة المرفوعة الدقة (مغلق إلى 1.0): RCAS أو NIS مع DLSS وFSR، وCAS مع DLSS فقط."
        }
        "RCAS (default) or NIS with DLSS and FSR. CAS requires DLSS. Switches live." => {
            "RCAS (الافتراضي) أو NIS مع DLSS وFSR. CAS يحتاج DLSS. يبدّل مباشرة."
        }
        "Use DLSS to denoise ray-traced reflections and shadows. Requires nvngx_dlssd.dll. The title's spatial filters are configured at startup." => {
            "استخدم DLSS لإزالة تشويش انعكاسات وظلال تتبع الأشعة. يحتاج nvngx_dlssd.dll. فلاتر اللعبة المكانية تُضبط عند البدء."
        }
        "Neural Rendering (DLSS 5)" => "Neural Rendering (DLSS 5)",
        "Off by default. Native Windows + upscaler. Get Runtimes in System. RTX 50 uses NVIDIA-signed NGX. RTX 20/30/40 uses hash-pinned openNR." => {
            "مغلق افتراضياً. ويندوز أصلي + رافع دقة. احصل على ملفات التشغيل من النظام. RTX 50 يستخدم NGX موقّعاً من NVIDIA. RTX 20/30/40 يستخدم openNR مثبّت البصمة."
        }
        "Sets the model resolution. Lower settings reduce GPU work and fine detail. The display resolution stays the same." => {
            "يضبط دقة النموذج. الإعدادات الأقل تخفف عمل الكرت والتفاصيل الدقيقة. دقة الشاشة تبقى كما هي."
        }
        "Pictures generated between the title's frames: one, two or three to each (2x to 4x; FSR is 2x; XeSS is 2x on NVIDIA/AMD and up to 4x on Intel Arc). Needs DLSS, FSR or XeSS upscaling." => {
            "صور مولّدة بين إطارات اللعبة: واحدة أو اثنتان أو ثلاث لكل إطار (2x إلى 4x؛ FSR هو 2x؛ XeSS هو 2x على NVIDIA/AMD وحتى 4x على Intel Arc). يحتاج رفع دقة DLSS أو FSR أو XeSS."
        }
        "Frame generator" => "مولّد الإطارات",
        "What generates the pictures between the title's frames: NVIDIA DLSS frame generation (Streamline; RTX 40/50 or MFG-Unlocker), AMD FSR (2x on any card), or Intel XeSS (2x on NVIDIA/AMD, 2x-4x on Intel Arc; libxess_fg.dll + libxell.dll in xess\\ beside vodka.exe; takes effect on restart)." => {
            "ما يولّد الصور بين إطارات اللعبة: توليد إطارات NVIDIA DLSS (Streamline؛ RTX 40/50 أو MFG-Unlocker)، أو AMD FSR (2x على أي كرت)، أو Intel XeSS (2x على NVIDIA/AMD، و2x-4x على Intel Arc؛ libxess_fg.dll + libxell.dll في xess\\ بجانب vodka.exe؛ يسري عند إعادة التشغيل)."
        }
        "The driver starts each frame's game tick as late as the card can take the frame, so what the pad does shows sooner. Boost also holds the card at its highest clock. NVIDIA cards." => {
            "التعريف يبدأ نبضة لعبة كل إطار متأخراً قدر ما يستطيع الكرت أخذ الإطار، فيظهر فعل يد التحكم أسرع. التعزيز يُبقي الكرت عند أعلى تردد أيضاً. كروت NVIDIA."
        }
        "Reflex 2 Frame Warp" => "Reflex 2 Frame Warp",
        "Experimental. Warps the 3D view to your aim. RTX, nvngx_latewarp.dll and an upscaler. Alone or with DLSS FG, not FSR/XeSS FG. Off by default." => {
            "تجريبي. يحرّف رؤية 3D إلى تصويبك. RTX وnvngx_latewarp.dll ورافع دقة. وحده أو مع DLSS FG، لا FSR/XeSS FG. مغلق افتراضياً."
        }
        "Degrees Frame Warp may turn a frame (less in 3rd person, vehicles, low FPS). Above 1.9 leaves NGX's cleanest kernel: more edge smear." => {
            "درجات يمكن أن يدير Frame Warp إطاراً (أقل في منظور الشخص الثالث والمركبات وFPS المنخفض). فوق 1.9 يترك أنظف نواة NGX: تلطيخ حواف أكثر."
        }
        "Texture detail" => "تفاصيل الخامات",
        "Streamed textures one or two levels coarser than the title asks for, at every distance: each level down takes about three quarters off the nearest textures' memory on the card. For a card whose memory fills (the VRAM row of the panel, F9)." => {
            "خامات مُبثّة أخشن بمستوى أو مستويين مما تطلبه اللعبة، عند كل مسافة: كل مستوى لأسفل يزيل نحو ثلاثة أرباع ذاكرة أقرب الخامات على الكرت. لكرت تمتلئ ذاكرته (صف VRAM في اللوحة، F9)."
        }
        "Experimental. Off: no depth-of-field blur, everything stays in focus." => {
            "تجريبي. مغلق: لا ضبابية عمق ميدان، كل شيء يبقى في التركيز."
        }
        "Switches to the character's view on foot and while driving. F7 also toggles it. Game build 1.0.2.1 only." => {
            "يبدّل إلى منظور الشخصية على القدمين وأثناء القيادة. F7 يبدّله أيضاً. إصدار اللعبة 1.0.2.1 فقط."
        }
        "First-person FOV" => "مجال رؤية الشخص الأول",
        "Base horizontal field of view at 16:9. Zoom still works." => {
            "مجال الرؤية الأفقي الأساسي عند 16:9. التقريب ما زال يعمل."
        }
        "Experimental. Off: the corners of the picture are not darkened (the final pass runs a little slower)." => {
            "تجريبي. مغلق: زوايا الصورة لا تُعتم (التمريرة الأخيرة تعمل أبطأ قليلاً)."
        }
        "Experimental, game build 1.0.2.1 only. Off: no dark vignette when aiming or moving fast; the exposure then stays as it is too." => {
            "تجريبي، إصدار اللعبة 1.0.2.1 فقط. مغلق: لا تظليل معتم عند التصويب أو الحركة السريعة؛ والتعريض يبقى كما هو أيضاً."
        }
        "Experimental, partial: if square blocks show, turn it back on. Off: the top, bottom and sides are not darkened." => {
            "تجريبي، جزئي: إذا ظهرت كتل مربعة أعد تفعيله. مغلق: الأعلى والأسفل والجوانب لا تُعتم."
        }
        "Experimental. Off: skips heat shimmer distortion while keeping sky and atmosphere intact." => {
            "تجريبي. مغلق: يتخطى تشويه تموّج الحرارة مع إبقاء السماء والأجواء سليمة."
        }
        "Draw distance scale" => "مقياس مسافة الرسم",
        "Scales object and grass detail distances and raises small-object culling below 100% to cut CPU draw calls live." => {
            "يقيس مسافات تفاصيل الأشياء والعشب ويرفع استبعاد الأشياء الصغيرة تحت 100% لقطع نداءات رسم المعالج مباشرة."
        }
        "Crowd density" => "كثافة الحشود",
        "Scales ambient pedestrian and scenario spawn density live (0% to 150%) to cut CPU AI and draw load (1.0.2.1)." => {
            "يقيس كثافة ظهور المشاة والسيناريوهات مباشرة (0% إلى 150%) لقطع حمل ذكاء ورسم المعالج (1.0.2.1)."
        }
        "Scales road and parked vehicle spawn density live (0% to 150%) to cut CPU simulation and draw load (1.0.2.1)." => {
            "يقيس كثافة ظهور مركبات الطريق والمركونة مباشرة (0% إلى 150%) لقطع حمل محاكاة ورسم المعالج (1.0.2.1)."
        }
        "Render scale (title's)" => "مقياس العرض (اللعبة)",
        "The title's own render size as a part of the output size; while DLSS or FSR upscales its size is used instead." => {
            "حجم عرض اللعبة نفسه كجزء من حجم الإخراج؛ وأثناء رفع DLSS أو FSR يُستخدم حجمه بدلاً من ذلك."
        }
        "The title's temporal anti-aliasing: 0 turns it off, above 0 on (1 is the title's default)." => {
            "تنعيم حواف اللعبة الزمني: 0 يغلقه، وفوق 0 مفعّل (1 هو افتراضي اللعبة)."
        }
        "The title's motion blur." => "ضبابية حركة اللعبة.",
        "Longest blur, the limit of the motion blur's length (the title's default is 16)." => {
            "أطول ضبابية، حد طول ضبابية الحركة (افتراضي اللعبة 16)."
        }
        "Strength of the motion blur, a factor on its length (the title's default is 1)." => {
            "قوة ضبابية الحركة، عامل على طولها (افتراضي اللعبة 1)."
        }
        "The picture's gamma, 2.4 at the title's default of 15 (gamma x 0.0533 + 1.6)." => {
            "غاما الصورة، 2.4 عند افتراضي اللعبة 15 (غاما x 0.0533 + 1.6)."
        }
        "Display refreshes a frame; it sets the frame rate only while the frame-rate cap is 0." => {
            "تحديثات الشاشة لكل إطار؛ يضبط معدل الإطارات فقط أثناء كون حد معدل الإطارات 0."
        }
        "Rain Fix override (F10)" => "تجاوز إصلاح المطر (F10)",
        "Default follows the launcher. On or Off overrides it immediately. Missions and cutscenes keep their own rain." => {
            "الافتراضي يتبع المشغّل. مفعّل أو مغلق يتجاوزه فوراً. المهام والمشاهد تحتفظ بمطرها الخاص."
        }
        "Resize the F9 performance overlay and its text. Large sizes shrink to fit the screen." => {
            "غيّر حجم أوفرلاي أداء F9 ونصه. الأحجام الكبيرة تنكمش لتناسب الشاشة."
        }
        "Perf Alerts" => "تنبيهات الأداء",
        "Auto warns only when VRAM, memory or shader compiling hurts FPS (F11 hides it). Always shows what limits FPS at the top. Off: none." => {
            "التلقائي يحذّر فقط عندما تؤذي VRAM أو الذاكرة أو تجميع الشيدرز الـFPS (F11 يخفيه). دائماً يعرض ما يحد FPS في الأعلى. مغلق: لا شيء."
        }
        "Controller only. Below 100%, a full push reduces movement and steering." => {
            "يد التحكم فقط. تحت 100%، الدفع الكامل يقلل الحركة والتوجيه."
        }
        "Left stick curve" => "منحنى العصا اليسرى",
        "Controller only. Quadratic softens small moves and keeps the full push." => {
            "يد التحكم فقط. التربيعي يليّن الحركات الصغيرة ويُبقي الدفع الكامل."
        }
        "Controller only. Below 100%, a full push turns the camera more slowly." => {
            "يد التحكم فقط. تحت 100%، الدفع الكامل يدير الكاميرا أبطأ."
        }
        "Right stick curve" => "منحنى العصا اليمنى",
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lang::{Lang, set_thread_lang};

    #[test]
    fn arabic_translates_and_english_passes_through() {
        set_thread_lang(Some(Lang::Arabic));
        assert_eq!(tr("Graphics"), "الرسوميات");
        assert_eq!(tr("DLSS"), "DLSS");
        assert_eq!(tr("العربية"), "العربية");
        assert_eq!(tr("English | العربية"), "English | العربية");
        assert_eq!(tr("Upscaling mode: Balanced"), "وضع رفع الدقة: متوازن");
        assert_eq!(
            tr("VRAM nearly full, 7.1 of 7.2 GB"),
            "ذاكرة VRAM شبه ممتلئة، 7.1 من 7.2 GB"
        );
        assert_eq!(tr("97% busy"), "مشغول بنسبة 97%");
        assert_eq!(tr("GPU 97% busy"), "كرت الشاشة مشغول بنسبة 97%");
        assert_eq!(tr("Capped at 60 FPS"), "محدود عند 60 FPS");
        assert_eq!(
            tr("5,607 of 18,204 pipelines ready"),
            "5,607 من 18,204 خط شيدر جاهز"
        );
        assert_eq!(tr("Auto (FSR)"), "تلقائي (FSR)");
        assert_eq!(tr("Auto (none)"), "تلقائي (لا شيء)");
        assert_eq!(
            tr("FSR is used until you restart the game. XeSS then takes over."),
            "يُستخدم FSR حتى تعيد تشغيل اللعبة. ثم يتولى XeSS المهمة."
        );
        assert_eq!(tr("This run: Quality"), "هذا التشغيل: جودة");
        set_thread_lang(Some(Lang::English));
        assert_eq!(tr("Graphics"), "Graphics");
        assert_eq!(tr("Upscaling mode: Balanced"), "Upscaling mode: Balanced");
    }
}
