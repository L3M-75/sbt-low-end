// Local release history shown inside the launcher. Keep in step with
// CHANGELOG.md; no external download links belong here.
export interface ReleaseEntry {
  version: string
  en: string[]
  ar: string[]
}

export const releaseHistory: ReleaseEntry[] = [
  {
    version: '0.1.38',
    en: ['Experimental prerelease (guard batch, warning/detection only): diagnostics and the benchmark report now detect game-folder proxy mods by name (for example gta6-arabic.dll or an Arabic folder with .dll files) and state that native-mods-off does not disable them. When NVIDIA 621.x + Unlock frame generation + a proxy mod are all present, the startup-crash-risk line names the full combination with the one-change-at-a-time order: Unlock frame generation off, proxy mod temporarily renamed, driver 617.42/616.92, ultrawide off. No default, setting, or quality change; the compatibility-layer/Engine B switch stays off by default; F9/F10 untouched. Mods packs move to v0.1.38; stable v0.1.36 remains Latest until the owner A/B verdict. No FPS claim.'],
    ar: ['إصدار تجريبي (دفعة حماية، تحذير وكشف فقط): التشخيصات وتقرير القياس صارا يكشفان مودات مجلد اللعبة بالاسم (مثل gta6-arabic.dll أو مجلد Arabic فيه ملفات .dll) ويوضحان أن إيقاف المودات الأصلية لا يوقفها. وإذا اجتمع تعريف NVIDIA ‏621.x مع «فتح توليد الإطارات» ومود مجلد لعبة، سطر خطر كراش التشغيل يسمّي التركيبة كاملة مع ترتيب تغيير واحد كل مرة: إيقاف فتح توليد الإطارات، إعادة تسمية مود المجلد مؤقتًا، تعريف 617.42/616.92، إيقاف ultrawide. بدون أي تغيير افتراضي أو إعداد أو جودة؛ مفتاح طبقة التوافق/Engine B يبقى مطفأ افتراضيًا؛ F9/F10 مثل ما هي. حزم المودات على v0.1.38؛ والمستقر v0.1.36 يبقى Latest حتى حكم تجربة المالك A/B. بدون ادعاء FPS.'],
  },
  {
    version: '0.1.37',
    en: ['Experimental prerelease: complete compatibility layer behind one master switch in Settings > Advanced > Performance, off by default. On applies the curated layer bundle (CPU placement, audio MMCSS, barrier/submit coalescing, submit-ahead, heap/copy-slab reuse, DirectStorage guard + priority, driver-cache warm, AMER-inspired recording fast paths + texture cache + 256 MiB kept-mip VRAM ceiling) plus Engine B second engine (direct upload/memory path, isolated cache/saves, may crash on some drivers) for one same-route A/B; the benchmark report stamps bundle ON/OFF and warns on NVIDIA 621.x drivers. Risky ENG-0004 switches stay separate and off. Turn it off to return to stable behavior; F9/F10 untouched.'],
    ar: ['إصدار تجريبي: طبقة التوافق الكاملة وراء مفتاح رئيسي واحد في الإعدادات > المتقدمة > الأداء، مطفأ افتراضيًا. تشغيله يطبّق حزمة الطبقة المنتقاة (مواضع المعالج، MMCSS للصوت، دمج الحواجز والإرسال، الإرسال المسبق، إعادة استخدام الهيب وألواح النسخ، حماية وأولوية DirectStorage، تجهيز كاش التعريف، مسارات تسجيل سريعة مستوحاة من AMER وكاش خامات وسقف kept-mips ‏256MiB) ومعها المحرك الثاني Engine B (مسار رفع/ذاكرة مباشر، كاش وحفظ منفصلين، وقد يكرش على بعض التعريفات) لاختبار نفس المسار A/B؛ وتقرير القياس يختم حالة الحزمة ويحذّر من تعريف NVIDIA ‏621.x. مفاتيح ENG-0004 الخطرة تبقى منفصلة ومطفأة. طفّيه للرجوع للمستقر؛ F9/F10 مثل ما هي.'],
  },
  {
    version: '0.1.36',
    en: ['Suspect-inspired guidance: Settings shows how many real frames frame generation is built from under your cap/VSync and warns under 20 real frames; benchmark report adds the same verdict. RTX 40 with DLSS model M/L gets a lighter model-K A/B hint. Restoring an old save backup now warns if it predates your newest save. Nothing changed for you automatically; F9/F10 untouched.'],
    ar: ['إرشادات مستوحاة من Suspect: الإعدادات تعرض كم إطار حقيقي يُبنى عليه توليد الإطارات مع حدّك/VSync وتحذّر تحت 20 إطار حقيقي؛ وتقرير القياس فيه نفس الحكم. RTX 40 مع موديل DLSS M/L يحصل تلميح تجربة موديل K الأخف. واسترجاع نسخة حفظ قديمة صار يحذّر إذا كانت قبل أحدث حفظ عندك. ما تغيّر شي تلقائيًا؛ F9/F10 مثل ما هي.'],
  },
  {
    version: '0.1.35',
    en: ['Crash fix: copy placement headroom is off by default and clamped to a safer VRAM reserve for saved-on configs, reducing spill/crash risk on weak cards. Mods install from inside the launcher as before. F9/F10 untouched.'],
    ar: ['إصلاح كراشات: مساحة نسخ الستريمنق صارت مطفأة افتراضيًا ومحدودة باحتياطي VRAM آمن للإعدادات المحفوظة، لتقليل التسريب والكراش على الكروت الضعيفة. المودات تُثبّت من داخل المشغّل مثل قبل. F9/F10 مثل ما هي.'],
  },
  {
    version: '0.1.34',
    en: [
      'Streaming completion focus: owner A/B showed the experimental preset deep quality cuts gave the same native FPS with slower texture/road completion at driving speed, so Balanced upscaling, half textures, 50% draw and 30% density are restored (disclosed, undoable).',
      'Copy placement headroom is on by default for faster streaming completion; one experimental streaming-priority toggle stays off by default in Settings > Advanced > Performance. One decisive drive judges completion at speed plus VRAM spill. Benchmark report adds a streaming completion verdict. Mods install from inside the launcher as before.',
    ],
    ar: [
      'تركيز على اكتمال الستريمنق: تجربة المالك أظهرت أن قصّ الجودة العميق بالإعداد التجريبي أعطى نفس الفريمات الصافية مع اكتمال أبطأ للخامات والطرق أثناء القيادة، فأُرجعت ترقية Balanced وخامات نصف ورسم 50% وكثافة 30% (مكشوف وقابل للتراجع).',
      'مساحة نسخ الستريمنق شغالة افتراضيًا لاكتمال أسرع؛ ومفتاح أولوية ستريمنق تجريبي واحد يبقى مطفأ افتراضيًا في الإعدادات > المتقدمة > الأداء. قيادة حاسمة وحدة تحكم على الاكتمال بالسرعة وتسريب VRAM. تقرير القياس صار فيه حكم اكتمال الستريمنق. المودات تُثبّت من داخل المشغّل مثل قبل.',
    ],
  },
  {
    version: '0.1.33',
    en: [
      'Experimental Native 60 preset (disclosed and undoable, not a promise): 1920x1080, Ultra Performance upscaling, quarter textures, 40% draw, 20% density, smart 2x frame generation. Three experimental engine switches are separate opt-in A/B toggles, off by default; test one at a time on the same route.',
      'Benchmark report adds an Experimental A/B section: which switches were on, warm-cache proof, and a zero-spill VRAM verdict. Mods install from inside the launcher as before, same verified packs. No quality setting is lowered silently.',
      'The experimental preset also resets heavy detail overrides and manual memory budgets to Auto (disclosed, undoable) and minimizes the launcher while playing, so nothing heavy is inherited silently; the report names manual budgets, heavy overrides, and background RAM headroom.',
    ],
    ar: [
      'إعداد تجريبي «60 صافي» (مكشوف وقابل للتراجع، مو وعد): إخراج 1920x1080، ترقية Ultra Performance، خامات ربع، رسم 40%، كثافة 20%، توليد إطارات ذكي 2x. وثلاثة مفاتيح محرك تجريبية كخيارات A/B منفصلة، مطفأة افتراضيًا؛ جرّب واحدًا كل مرة بنفس المسار.',
      'تقرير القياس صار فيه قسم A/B تجريبي: أي المفاتيح كانت شغالة، إثبات الكاش الدافئ، وحكم صفر تسريب VRAM. المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما ينقص أي إعداد جودة بصمت.',
      'الإعداد التجريبي يعيد أيضًا التجاوزات الثقيلة وميزانيات الذاكرة اليدوية إلى تلقائي (مكشوف وقابل للتراجع) ويصغّر المشغّل أثناء اللعب، حتى لا يُورث شيء ثقيل بصمت؛ والتقرير يسمّي الميزانيات اليدوية والتجاوزات الثقيلة وهامش رام الخلفية.',
    ],
  },
  {
    version: '0.1.32',
    en: [
      'Benchmark report adds frame-cost accounting: ms per native frame, how much less work per frame 30/60 native still needs, and how to read CPU/GPU utilization honestly. The ladder now suggests a disclosed draw/density rung before more resolution cuts, and VRAM numbers (card total vs budget vs estimate vs peak) are explained in the report and fit meter.',
      'Mods install from inside the launcher as before, same verified packs. No quality setting is lowered silently; every rung is disclosed and undoable.',
    ],
    ar: [
      'تقرير القياس صار فيه حساب تكلفة الفريم: كم ملي ثانية للفريم الصافي، وكم لازم يخف الشغل لكل فريم عشان 30/60 صافي، وكيف تقرأ استهلاك المعالج والكرت بصدق. السلّم صار يقترح درجة رسم/كثافة مكشوفة قبل قصّ دقة زيادة، وأرقام VRAM (إجمالي الكرت مقابل الميزانية والتقدير والذروة) صارت موضحة في التقرير وعداد الملاءمة.',
      'المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما ينقص أي إعداد جودة بصمت؛ كل درجة مكشوفة وقابلة للتراجع.',
    ],
  },
  {
    version: '0.1.31',
    en: [
      'VRAM Trim to fit now offers 1920x1080 output before deeper texture or frame-generation cuts when a card is over budget, with undo; a warning appears for output above 1080p on RTX 2060-class cards. Benchmark report adds VRAM over-budget/shared-spill, low system RAM, output-resolution, and frame-tail verdicts with disclosed rungs.',
      'Mods install from inside the launcher as before, same verified packs. No quality setting is lowered silently; every rung is disclosed and undoable.',
    ],
    ar: [
      'قصّ VRAM صار يعرض إخراج 1920x1080 قبل قصّ أعمق للخامات أو توليد الإطارات إذا الكرت فوق الميزانية، مع تراجع؛ ويظهر تنبيه للإخراج فوق 1080p على كروت فئة RTX 2060. تقرير القياس صار فيه أحكام تجاوز ميزانية VRAM والتسريب للذاكرة المشتركة وانخفاض رامات النظام ودقة الإخراج وذيول الإطارات مع درجات مكشوفة.',
      'المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما ينقص أي إعداد جودة بصمت؛ كل درجة مكشوفة وقابلة للتراجع.',
    ],
  },
  {
    version: '0.1.30',
    en: [
      'Benchmark report now collects a CPU/GPU/wait frame-time split from a diagnostic capture run and states a bound verdict, so the next performance cut targets the measured bottleneck instead of guessing. Frame cap choices now include 144 and 240 for high-refresh displays.',
      '8 GiB-class cards that report slightly under 8 GiB are no longer flagged below the supported floor. Mods install from inside the launcher as before, same verified packs. No quality setting was lowered.',
    ],
    ar: [
      'تقرير القياس صار يجمع تقسيم زمن الإطار بين المعالج وكرت الشاشة والانتظار من تشغيل تشخيصي ويعطي حكمًا بعنق الزجاجة، عشان القصّ الجاي يستهدف المقاس فعليًا مو التخمين. خيارات سقف الإطارات صارت تشمل 144 و240 للشاشات السريعة.',
      'كروت فئة 8GB اللي تبلّغ أقل بشوي من 8 ما عادت تنحسب تحت الحد المدعوم. المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما نزلنا أي إعداد جودة.',
    ],
  },
  {
    version: '0.1.29',
    en: [
      'Safe 2060 and Balanced 2060 Super presets now open the frame cap to 60 and enable smart 2x frame generation (FSR fallback, DLSS when ready; adds VRAM/latency, best with a stable base frame rate). Mid-VRAM AMD cards routed to Balanced 2060 Super get the same path. No quality settings were lowered.',
      'Benchmark report adds translation-health and memory verdicts, stable-30 and 60 FPS readiness, and rendered-vs-generated frame separation. Mods install from inside the launcher as before, same verified packs.',
    ],
    ar: [
      'إعدادات Safe 2060 وBalanced 2060 Super صارت تفتح سقف الإطارات إلى 60 وتشغّل توليد إطارات ذكي 2× (بديل FSR، وDLSS إذا جاهز؛ يستهلك ذاكرة وتأخير إضافي، وأفضل مع أساس إطارات ثابت). كروت AMD المتوسطة اللي تروح لنفس الإعداد تاخذ نفس الطريق. ما نزلنا أي إعداد جودة.',
      'تقرير القياس صار فيه حكم صحة الترجمة والذاكرة، وثبات 30 وجاهزية 60 FPS، وفصل الإطارات الأصلية عن المولّدة. المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها.',
    ],
  },
  {
    version: '0.1.28',
    en: [
      'Benchmark report now shows median absolute deviation, trimmed mean vs mean, p90/p10 and p75/p25 spread ratios, windows within +/-10% of the median, fast outliers, measured time below 30/60 FPS windows, hitch windows per 1000 frames, mean longest/median frame, p99 longest-frame tail ratio, and mean + p95 drift between session halves.',
      'Mods install from inside the launcher as before, same verified packs. No design or settings change; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يوضح الانحراف المطلق الوسيطي، والمتوسط المقصوص مقارنة بالمتوسط، ونسب انتشار p90/p10 وp75/p25، والنوافذ ضمن +/-10% من الوسيط، والشواذ السريعة، وحصة الوقت تحت نوافذ 30/60 FPS، ونوافذ التقطيع لكل 1000 إطار، ومتوسط أطول/وسيط إطار، ونسبة ذيل p99 أطول إطار، وانحراف المتوسط وp95 بين نصفي الجلسة.',
      'المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما تغيّر الشكل ولا الإعدادات، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.27',
    en: [
      'Benchmark report now shows tail ratios (p95/median and p99/median), very tight consistency (windows within 1.1x median), outlier windows (slower than 2x median), slowest/fastest range ratio, p75/p95 longest frame, p99 per-window median, typical worst-frame ratio, frames inside hitch windows, windows below 120 FPS, and p90 drift between session halves.',
      'Mods install from inside the launcher as before, same verified packs. No design or settings change; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يوضح نسب الذيل (p95 وp99 مقارنة بالوسيط)، والاتساق الضيق جدًا (نوافذ ضمن 1.1x الوسيط)، والنوافذ الشاذة (أبطأ من ضعف الوسيط)، ونسبة أبطأ/أسرع نافذة، وp75/p95 أطول إطار، وp99 وسيط النافذة، ونسبة أسوأ إطار معتاد، والإطارات داخل نوافذ التقطيع، والنوافذ تحت 120 FPS، وانحراف p90 بين نصفي الجلسة.',
      'المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما تغيّر الشكل ولا الإعدادات، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.26',
    en: [
      'Benchmark report now uses each window\'s own median frame time: median/p90 per-window median, mean-vs-own-median gap (slow tail inside windows), median coverage, p5 frame time, frames per window, hitch-free measured time, p99 longest frame, and windows below 90 FPS.',
      'Mods install from inside the launcher as before, same verified packs. No design or settings change; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يستخدم وسيط كل نافذة نفسه: وسيط/p90 وسيط الإطار بكل نافذة، وفجوة المتوسط عن وسيط النافذة (الذيل البطيء داخل النوافذ)، وتغطية الوسيط، وزمن إطار p5، والإطارات بكل نافذة، ووقت اللعب بدون تقطيع، وp99 أطول إطار، والنوافذ تحت 90 FPS.',
      'المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما تغيّر الشكل ولا الإعدادات، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.25',
    en: [
      'Benchmark report now shows p10 frame time, tight consistency (windows within 1.25x median), median/p90 longest frame per window, longest hitch-free stretch in seconds, average window length, frame-time skewness, and windows below 45 FPS.',
      'Mods install from inside the launcher as before, same verified packs. No design or settings change; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يوضح زمن إطار p10، والاتساق الضيق (نوافذ ضمن 1.25x الوسيط)، ووسيط/p90 أطول إطار بكل نافذة، وأطول فترة بدون تقطيع بالثواني، ومتوسط طول النافذة، وانحراف زمن الإطار، والنوافذ تحت 45 FPS.',
      'المودات تُثبّت من داخل المشغّل مثل قبل، بنفس الحزم المتحقق منها. ما تغيّر الشكل ولا الإعدادات، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.24',
    en: [
      'Benchmark report now shows mean vs median frame time, p25/p75 spread (IQR), severe hitch time share and longest severe run, the longest hitch-free run, and p99 tail drift between session halves.',
      'Report also states measurement completeness (longest-frame coverage, measured session coverage), shader newly-translated rate and pipeline yield, and VRAM budget use.',
      'Lighter present-line parsing in the launcher while you play.',
      'No setting or preset changed; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يوضح متوسط زمن الإطار مقابل الوسيط، وانتشار p25/p75 (IQR)، وحصة زمن التقطيع الشديد وأطول سلسلة تقطيع شديد، وأطول فترة بدون تقطيع، وانحراف ذيل p99 بين نصفي الجلسة.',
      'التقرير يوضح بعد اكتمال القياس (تغطية أطول إطار، وتغطية الجلسة المقاسة)، ونسبة الشيدر المترجم جديدًا وعائد الـ pipelines، واستخدام ميزانية VRAM.',
      'فحص سطور القياس أخف في المشغّل أثناء اللعب.',
      'ما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.23',
    en: [
      'Benchmark report now shows hitch time share: how much of your measured play time was inside hitch windows, not just how many there were.',
      'Lighter shader preparation: the progress drawer only updates the screen when a value changes, and preparation log lines are checked more cheaply.',
      'Includes the prepared v0.1.22 batch below, which was not published on its own.',
      'Benchmark report now shows hitch clustering (longest run of hitch windows in a row) and session drift (second half vs first half median frame time), so clustered stutter and a session that slows down are not averaged away.',
      'Lighter launcher: pacing statistics are computed in one pass and the live status chip only updates the screen when its text changes.',
      'No setting or preset changed; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يوضح حصة زمن التقطيع: كم من وقت لعبك المقاس راح داخل نوافذ التقطيع، مو بس عددها.',
      'تحضير شيدر أخف: درج التقدم ما يحدّث الشاشة إلا إذا تغيّرت قيمة، وسطور سجل التحضير تنفحص بطريقة أرخص.',
      'يشمل دفعة v0.1.22 المجهّزة تحت، اللي ما نُشرت لوحدها.',
      'تقرير القياس صار يوضح تجمّع التقطيعات (أطول سلسلة نوافذ تقطيع ورا بعض) وانحراف الجلسة (وسيط زمن الإطار بالنصف الثاني مقابل الأول)، عشان التقطيع المتجمّع أو جلسة تبطأ مع الوقت ما يضيعون بالمتوسط.',
      'مشغّل أخف: إحصائيات الإيقاع تنحسب بمرور واحد، ومؤشر الحالة الحي ما يحدّث الشاشة إلا إذا تغيّر نصه.',
      'ما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.21',
    en: [
      'Benchmark report now judges its own sample: too short / usable / good, so a preset is not changed based on a few seconds of play. Severe hitches per minute are reported too.',
      'Lighter launcher while you play and while shaders prepare: log lines are checked cheaply first, and window-resize work is coalesced instead of firing per event.',
      'No setting or preset changed; F9/F10 untouched.',
    ],
    ar: [
      'تقرير القياس صار يحكم على عيّنته بنفسه: قصيرة جدًا / صالحة / ممتازة، عشان ما يتغيّر preset بناءً على ثواني لعب. والتقطيعات الشديدة بالدقيقة تنذكر بعد.',
      'مشغّل أخف أثناء اللعب وأثناء تحضير الشيدر: سطور السجل تنفحص بطريقة رخيصة أولًا، وشغل تغيير حجم النافذة يتجمّع بدل ما يشتغل مع كل حدث.',
      'ما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.20',
    en: [
      'Spec batch: benchmark report adds median window FPS, windows below 30/60 FPS, and hitch windows per minute.',
      'Clear hardware support lines: VRAM vs the 8 GiB floor, RAM below 16 GiB warning, CPU threads, plus a warm/still-warming shader cache verdict.',
      'Lower launcher resource use while you play: live chip stops updating while unfocused and refreshes on return.',
      'No setting or preset changed; F9/F10 untouched.',
    ],
    ar: [
      'دفعة بنود: تقرير القياس صار يوضح FPS الوسيط ونسبة النوافذ تحت 30/60 FPS وعدد التقطيعات بالدقيقة.',
      'حكم واضح على العتاد: VRAM مقابل حد 8GB، تحذير إذا RAM أقل من 16GB، خيوط المعالج، وحالة كاش الشيدر دافئ أو لسه يسخّن.',
      'استهلاك أقل للمشغّل أثناء اللعب: المؤشر الحي يوقف التحديث إذا النافذة غير مفعّلة ويتحدّث أول ما ترجع.',
      'ما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.19',
    en: [
      'Lower resource use: the launcher stops polling settings.ini from disk while you play, while hidden, or while unfocused, so it does not compete with the game; refocus refreshes immediately.',
      'System RAM is detected and shown in System and the benchmark report, with VRAM peak/median load as % of the card and a clear verdict above 92%.',
      'Mods list is faster and tidier: no disk rescan on every tab switch, each author in his own card with subtle hover motion, and installing a mod shows a progress bar with percentage and stage.',
      'No setting or preset changed; F9/F10 untouched.',
    ],
    ar: [
      'استهلاك أقل: المشغّل يوقف قراءة settings.ini من القرص أثناء اللعب أو إذا النافذة مخفية أو غير مفعّلة، فما ينافس اللعبة؛ وأول ما ترجع للنافذة يتحدّث فورًا.',
      'RAM الجهاز الكلي يظهر في System وفي تقرير القياس، مع حمل VRAM الأقصى والمتوسط كنسبة من الكرت وحكم واضح إذا تجاوز 92%.',
      'قائمة المودات أسرع وأرتب: ما تعيد مسح القرص كل تبديل تبويب، وكل مؤلف في بطاقة خاصة فيه بحركة خفيفة، وتثبيت المود يظهر شريط تحميل مع النسبة والمرحلة.',
      'ما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي.',
    ],
  },
  {
    version: '0.1.18',
    en: [
      'Maximized layout fixed: section links stay one horizontal row with search and profile on the same line, content is capped and centered on large screens, and the VRAM + info card stays a fixed right column.',
      'SBT dark/red colors from the old board, with the layout and sizing from the video: active tab, active preset, Series pills, PLAY and the big Install now button use the SBT red accent.',
      'Old mods clean-reinstall: on first launch, catalog mods installed by old versions are cleaned and reinstalled correctly so they show Installed; your own mods, saves and settings are never touched, and any failure restores the old files.',
      'Bigger, clearer type and controls: labels, preset cards, steppers, toggles and the info card are easier to read and hit. No setting or preset changed.',
    ],
    ar: [
      'انصلح انكسار الواجهة عند تكبير النافذة: أقسام الإعدادات صف أفقي واحد دائمًا والبحث والبروفايل على نفس السطر، والمحتوى محصور ومتوسّط في الشاشات الكبيرة، وبطاقة VRAM والشرح ثابتة يمين.',
      'الألوان ألوان SBT الداكنة/الحمراء من البورد القديم، والشكل والمقاسات نفس الفيديو: التبويب المفعّل والبريست المفعّل وSeries وPLAY وزر «تثبيت الآن» الكبير بالأحمر حق SBT.',
      'تنظيف المودات القديمة وإعادة تثبيتها: أول تشغيل ينظّف مودات الكتالوج المثبتة من نسخ قديمة ويعيد تثبيتها صح عشان تظهر «مثبتة»؛ موداتك الخاصة وحفظك وإعداداتك ما تنلمس، وإذا فشل شيء ترجع ملفاتك القديمة.',
      'خطوط وخيارات أكبر وأوضح: العناوين والبريستات والأسهم والمفاتيح وبطاقة الشرح أسهل في القراءة والضغط. ما تغيّر أي إعداد أو preset.',
    ],
  },
  {
    version: '0.1.17',
    en: [
      'New launcher frame: SETTINGS / SAVES / MODS / SYSTEM tab bar with a yellow active tab, angled preset strip, setting rows with VRAM + info card on the right, and the big PLAY block in the bottom bar. The old sidebar is gone; no setting or preset changed.',
      'The shortcut/quick-settings panel is deleted completely; that area is now the preset strip plus setting rows and the info card. Top-right support is Support SBT (Ko-fi).',
      'Mods installed state is exact: Installed only when that author\'s own launcher/app file is really there; otherwise Not installed with a big yellow Install now button, then Open app after installing.',
    ],
    ar: [
      'واجهة جديدة للمشغّل: شريط SETTINGS وSAVES وMODS وSYSTEM والتبويب المفعّل أصفر، صف بريستات مائل، صفوف إعدادات وبطاقة VRAM وشرح الخيار على اليمين، وزر PLAY الكبير في الشريط السفلي. الشريط الجانبي القديم انحذف، وما تغيّر أي إعداد أو preset.',
      'الإعدادات المختصرة انحذفت كاملة، وصار مكانها صف البريستات وصفوف الإعدادات وبطاقة الشرح. زر الدعم فوق على اليمين صار «دعم SBT».',
      'حالة تثبيت المودات صارت دقيقة: «مثبّتة» بس إذا ملف لانشر صاحب المود موجود فعلًا، وغير المثبّت يظهر «غير مثبّتة» مع زر «تثبيت الآن» أصفر كبير، وبعد التثبيت يصير «فتح التطبيق».',
    ],
  },
  {
    version: '0.1.16',
    en: [
      'Each author his own section: the main button installs only that author\'s launcher/app, and side files are optional downloads with their own buttons inside his section (мoaaтн: speedometer, activity status, repair).',
      'Launcher updates arrive inside the author\'s own launcher; a new side file is added in a later S.B.T update as an optional download. No preset or default changed.',
      'The Online section was removed from the launcher and the F12 menu: no server entry and no Story Mode/Online choice in S.B.T. Oden\'s own app stays in his section unchanged.',
    ],
    ar: [
      'كل صاحب مود له قسمه لحاله: الزر الرئيسي يثبّت لانشر/تطبيق صاحب المود بس، والملفات الجانبية اختيارية كل ملف بزر لحاله داخل قسمه (мoaaтн: عدّاد السرعة، حالة النشاط، الإصلاح).',
      'تحديث اللانشر يوصلك داخل لانشر صاحبه نفسه، والملف الجانبي الجديد ينضاف في تحديث S.B.T الجاي كتنزيل اختياري. ما تغيّر أي preset أو إعداد افتراضي.',
      'قسم الأونلاين انحذف من المشغّل ومن قائمة F12: ما عاد فيه اختيار سيرفر أو Story Mode/Online داخل S.B.T، وتطبيق Oden باقي في قسمه مثل ما هو.',
    ],
  },
  {
    version: '0.1.15',
    en: [
      'Settings sections Graphics / Display / Controls / Game / Launcher / Advanced each carry a clear description. No setting or preset changed.',
      'Mods page: ready per-author cards with an Install now button; open and configure each mod yourself. It also shows a scan summary from both loader folders and the last launch load report, so it never looks empty while SBT features are installed.',
    ],
    ar: [
      'أقسام الإعدادات: الرسومات، العرض، التحكم، اللعبة، المشغّل، متقدم — لكل قسم وصف واضح. ما تغيّر أي إعداد أو preset.',
      'صفحة المودات: بطاقات جاهزة لكل صاحب مود بزر تثبيت الآن، وتفتحه وتضبطه بنفسك. وتعرض ملخص فحص من مجلدي التحميل وتقرير آخر تشغيل، فما تظهر فاضية وميزات SBT مثبتة.',
    ],
  },
  {
    version: '0.1.14',
    en: [
      'Online first: choose your server and Story Mode | Online in the launcher online section, or in the F12 online section in game. The choice is saved and applies next launch.',
      'F12 sections complete: online, arabization, cars, handling & speedometer, homes & store — 17 rows with plain names. Benchmark report adds steadiness metrics. Measurement only, no FPS claim.',
    ],
    ar: [
      'الأونلاين أولًا: اختر سيرفرك وStory Mode أو Online من قسم الأونلاين في المشغّل، أو من قسم الأونلاين في قائمة F12 داخل اللعبة. الاختيار ينحفظ ويطبق التشغيل الجاي.',
      'أقسام F12 كاملة: الأونلاين، التعريب، السيارات، الوزنية والعداد، البيوت والمتجر — 17 خيارًا بأسماء واضحة. تقرير القياس أضاف مقاييس ثبات. قياس فقط، بدون ادعاء FPS.',
    ],
  },
  {
    version: '0.1.13',
    en: [
      'F12 is now a complete mods menu like F10: categories, on/off switches, Enter opens the mod menu, state and explanation per feature.',
      'F9/F10/F12 overlays are truly sharp: presentation runs at native output resolution instead of Windows upscaling the picture.',
    ],
    ar: [
      'F12 صارت قائمة مودات متكاملة مثل F10: أقسام، مفاتيح تشغيل/إيقاف، Enter يفتح قائمة المود، وحالة وشرح لكل ميزة.',
      'واجهات F9/F10/F12 صارت حادة فعلًا: العرض بدقة الشاشة الأصلية بدل تكبير ويندوز للصورة.',
    ],
  },
  {
    version: '0.1.12',
    en: [
      'Mods actually load: sibling dependencies in mods/ resolve now, and any mod that fails to load is shown on the mods page.',
      'F12 board: Enter on an enabled feature closes the board and opens its menu. F9/F10/F12 overlays are sharper at the same size.',
    ],
    ar: [
      'المودات صارت تُحمَّل فعليًا: تبعياتها بجانبها في مجلد mods تنحل الحين، وأي مود يفشل تحميله يظهر في صفحة المودات.',
      'لوحة F12: Enter على ميزة مفعّلة يقفل اللوحة ويفتح قائمتها. واجهات F9/F10/F12 أحدّ بنفس الحجم.',
    ],
  },
  {
    version: '0.1.11',
    en: [
      'Diagnostics batch: benchmark report now adds p99.9 frame time, 0.1% low FPS estimate, frame-time std dev, hitch-window rate and a stability verdict (frame pacing / VRAM pressure). Measurement only; gameplay, presets and defaults unchanged.',
      'F12 board fix: full Arabic feature list with highlighted selection, arrows navigate, Enter activates (native menus now, others toggle for next launch). Settings, saves, mods and shader cache are preserved. No FPS change is claimed.',
    ],
    ar: [
      'دفعة تشخيص: تقرير القياس صار يضيف زمن إطار p99.9 وتقدير 0.1% low FPS وانحراف زمن الإطار ونسبة نوافذ التقطيع وحكم ثبات (إيقاع الإطارات / ضغط VRAM). قياس فقط؛ اللعب والبريستات والافتراضيات ما تغيرت.',
      'إصلاح لوحة F12: قائمة الميزات العربية كاملة مع تمييز المختار، الأسهم للتنقل وEnter للتشغيل (القوائم الأصلية الآن، والباقي للتشغيل الجاي). الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.10',
    en: [
      'F12 in game opens the SBT main mod board: online, arabic, cars, handling, speedometer, map, wrestling, houses. Arrow keys select, Enter details, F12 closes.',
      'Settings, saves, mods and shader cache are preserved. No FPS change is claimed.',
    ],
    ar: [
      'زر F12 داخل اللعبة يفتح لوحة مود SBT الرئيسية: الأونلاين، التعريب، السيارات، الوزنية، عدّاد السرعة، الخريطة، المصارعة، البيوت. الأسهم للاختيار وEnter للتفاصيل وF12 للإقفال.',
      'الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.9',
    en: [
      'The SBT hub inside the launcher presents everything as the SBT mod with plain feature names (arabization, cars, handling, speedometer, online, map, wrestling, homes).',
      'Settings, saves, mods and shader cache are preserved. No FPS change is claimed.',
    ],
    ar: [
      'مركز SBT داخل المشغّل يجمع كل شيء باسم مود SBT وبأسماء ميزات بسيطة (التعريب، السيارات، الوزنية، عدّاد السرعة، الأونلاين، الخريطة، المصارعة، البيوت).',
      'الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.8',
    en: [
      'Based on v0.1.3 exactly as it was, plus only requested additions: unified SBT mod combining all mods with install/enable all and a full Arabic guide.',
      'Mod menus now open with F12 in game (CarsVIMod, speedometer, handling) instead of Home, which many keyboards lack; physical Home still works.',
      'SBT mod apps now open to the front from the mods list, with a clear error if they close immediately.',
      'The four mods packs are attached to the v0.1.8 release.',
      'Settings, saves, mods and shader cache are preserved. No FPS change is claimed.',
    ],
    ar: [
      'مبني على v0.1.3 مثل ما كان، مع الإضافات المطلوبة بس: مود SBT الموحّد يجمع كل المودات مع تثبيت/تشغيل الكل ودليل عربي كامل.',
      'قوائم المودات تنفتح الحين بزر F12 داخل اللعبة (CarsVIMod وعدّاد السرعة والوزنية) بدل Home اللي كثير كيبوردات ما فيها؛ وHome الأصلي يشتغل بعد.',
      'برامج مود SBT تنفتح قدامك من قائمة المودات، مع خطأ واضح إذا أغلقت فورًا.',
      'حزم المودات الأربع مرفقة على إصدار v0.1.8.',
      'الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.7',
    en: [
      'Mods now really activate: Handling and CarsVIMod deploy into the mods folder where the loader reads them; existing broken installs get an Install/repair button — press it once, then enable the mods you want. SBT mod apps open from the list and install from inside, with a clear error if they close immediately.',
      'Mod shortcuts corrected: F1 arabization, F3 cars and F4 handling open that feature card in game and in the launcher (F2/F5-F11 are fixed in-game layer keys); Home opens the CarsVIMod and speedometer menus in game. Enable/disable stays the launcher master switch for the next launch.',
      'F9/F10 restored exactly as in v0.1.2/v0.1.3: same small size and quality, no enlargement.',
      'The four mods packs are attached to the v0.1.7 release; the launcher downloads only the chosen author\'s pack and verifies SHA-256.',
      'Settings, saves, mods and shader cache are preserved. No FPS change is claimed.',
    ],
    ar: [
      'المودات صارت تشتغل فعليًا: الوزنية وCarsVIMod ينثبتون في مجلد المودات حيث يقرأهم المشغّل؛ والتثبيتات المكسورة القديمة يظهر لها زر تثبيت/إصلاح — اضغطه مرة وحدة ثم فعّل المودات اللي تبغاها. برامج مود SBT تفتح من القائمة ويُثبَّت المود من داخلها، مع خطأ واضح إذا أغلقت فورًا.',
      'اختصارات المودات انصلحت: F1 التعريب وF3 السيارات وF4 الوزنية تفتح بطاقة الميزة داخل اللعبة وفي اللانشر (F2/F5-F11 مفاتيح ثابتة داخل اللعبة)؛ وHome يفتح قوائم CarsVIMod وعدّاد السرعة داخل اللعبة. التشغيل والإيقاف يبقى مفتاح اللانشر الرئيسي ويطبق التشغيل التالي.',
      'F9/F10 رجعت بالضبط مثل v0.1.2/v0.1.3: نفس الحجم الصغير والجودة، بدون تكبير.',
      'حزم المودات الأربع مرفقة على إصدار v0.1.7؛ والمشغّل ينزّل الحزمة اللي تختارها فقط ويتحقق من SHA-256.',
      'الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.6',
    en: [
      'New Mods list in the launcher: all SBT mod features in one list — each feature with its own toggle for the installed file.',
      'Arabization joins the list: homes, store and street cars, toggles for installed files.',
      'Black screen after shaders load fixed on low-memory PCs; Safe Mode now also turns off frame generation, native mods and async compute to isolate black screens and sudden exits.',
      'Add your own mod: import a .dll or .asi file into the mods folder from the launcher, safely and without overwriting existing mods.',
      'Graphics card list split into RTX, AMD and Custom tabs: detected card highlighted, recommended preset labeled per vendor, and Custom lets you edit your own settings manually.',
      'Measurement & diagnostics: frame-pacing, shader-cache integrity and session-health sections in the local benchmark report. Measurement only, no FPS claim.',
      'Manual update check now always offers the latest version, even after rollback or Skip.',
      'Settings, saves, mods and shader cache are preserved. No FPS change is claimed.',
    ],
    ar: [
      'قائمة مودات جديدة في المشغّل: كل ميزات مود SBT في قائمة وحدة — ولكل خاصية مفتاحها الخاص للملف المثبّت.',
      'التعريب انضم للقائمة: البيوت والمتجر وسيارات الشوارع، ومفاتيح للملفات المثبّتة.',
      'أُصلحت الشاشة السوداء بعد تحميل الشيدرز على الأجهزة قليلة الذاكرة؛ والوضع الآمن يعطّل الآن توليد الإطارات والمودات الأصلية والحوسبة غير المتزامنة لعزل الشاشة السوداء والخروج المفاجئ.',
      'أضف مودًا من عندك: استورد ملف .dll أو .asi إلى مجلد المودات من المشغّل بأمان وبدون استبدال المودات الموجودة.',
      'قائمة الكروت مقسومة ثلاثة خيارات RTX وAMD ومخصص، كرتك المكتشف معلّم والبريست مكتوب عليه الموصى به أو موصى بها لكروت AMD، ومخصص تعدّل فيه إعداداتك بيدك.',
      'قياس وتشخيص: أقسام frame pacing وسلامة كاش الشيدرز وصحة الجلسة في تقرير القياس المحلي. قياس فقط، بدون ادعاء FPS.',
      'فحص التحديثات يدويًا يعرض الآن أحدث إصدار دائمًا، حتى بعد الرجوع أو التجاوز.',
      'الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.5',
    en: [
      'Stability batch. Changing frame generation, controller mode, overlay language or runtime folders no longer replays the startup shader list, so small settings changes stop slowing the next launch.',
      'On low-memory PCs the NVIDIA driver shader-cache check at startup is now skipped instead of blocking the launch (LARP_DRIVER_CACHE_WARM=0|1|auto).',
      'Rolling back to an older version now also works on pre-rename installs that still have the old core name beside the launcher.',
      'Settings, saves, mods and shader cache are preserved. First launch after updating still refreshes the startup list once. No FPS change is claimed.',
    ],
    ar: [
      'دفعة ثبات. تغيير توليد الإطارات أو وضع اليد أو لغة الأوفرلاي أو مجلدات التشغيل لم يعد يعيد قائمة شيدرز بدء التشغيل، فالتغييرات الصغيرة لا تبطئ الفتح التالي.',
      'على الأجهزة قليلة الذاكرة يُتخطى فحص كاش شيدر NVIDIA عند بدء التشغيل بدل أن يعطّل الفتح ‏(LARP_DRIVER_CACHE_WARM=0|1|auto).',
      'الرجوع إلى إصدار أقدم صار يعمل أيضًا على التثبيتات القديمة التي ما زال فيها اسم النواة السابق بجانب المشغّل.',
      'الإعدادات والحفظ والمودات وكاش الشيدرز محفوظة. أول تشغيل بعد التحديث يحدّث قائمة بدء التشغيل مرة واحدة. لا يُدّعى أي تغيير في FPS.',
    ],
  },
  {
    version: '0.1.4',
    en: [
      'Fresh update built on the 0.1.3 base: the problem updates after 0.1.3 were withdrawn and the line restarts cleanly from here.',
      'Fixed the updater error that stopped in-launcher updates with a shader-replace path message (os error 3). The extracted update is now checked before installing, and if anything is missing you get a clear message with a manual-download option instead of a raw system error.',
      'New clear option in Updates: Roll back to an older version. Pick an older S.B.T release and it installs from inside the launcher, keeping your settings, saves, mods and game files. The shader cache may need re-preparation, so the first launch after rolling back can be slower.',
      'No FPS change is claimed in this release.',
    ],
    ar: [
      'تحديث جديد مبني على أساس 0.1.3: سُحبت التحديثات التي بعد 0.1.3 وكانت فيها مشاكل، والخط يبدأ نظيفًا من هنا.',
      'أُصلح خطأ المحدّث الذي كان يوقف التحديث من داخل المشغّل برسالة مسار shader-replace ‏(os error 3). الآن يُفحص التحديث المستخرج قبل التثبيت، وإذا نقص شيء تظهر رسالة واضحة مع خيار التحميل اليدوي بدل خطأ نظام خام.',
      'خيار واضح جديد في التحديثات: الرجوع إلى إصدار أقدم. اختر إصدار S.B.T أقدم فيُثبّت من داخل المشغّل، مع حفظ إعداداتك وحفظك وموداتك وملفات اللعبة. قد يحتاج كاش الشيدر إلى إعادة تجهيز، فيكون أول تشغيل بعد الرجوع أبطأ.',
      'لا يُدّعى أي تغيير في FPS في هذا الإصدار.',
    ],
  },
  {
    version: '0.1.3',
    en: [
      'Launcher calm-layout pass from the owner video review: preset cards are roomier with readable text, the selected card is a deep red tint instead of a bright slab, and the Custom card is now a real button that describes your own mix instead of doing nothing.',
      'Fixed the visual glitch when moving the mouse over options: the explanation panel no longer resizes the page on every hover, scrolling no longer jumps or clips cards, and hover changes colour only.',
      'Settings rows keep labels and controls close in one aligned column; the footer and game-folder card are larger and wrap instead of clipping.',
      'Adapted from upstream v0.9.0: a disk cache that caused multi-second driving freezes is off by default, raw mouse input is reclaimed after an overlay (such as NVIDIA) lets go, Trim to fit turns heavy extras off before lowering your preset, changing overlay position/scale/opacity no longer invalidates the warm shader cache, and retired shader files are no longer treated as foreign files.',
      'Still needs your test: mouse smoothness in menus and in game, and FPS / 1% low on your RTX 2060 Super. No FPS number is claimed before that measurement.',
    ],
    ar: [
      'إصلاح تخطيط اللانشر من مراجعة فيديو التجربة: بطاقات البريستات أوسع ونصها مقروء، والبطاقة المختارة حمراء غامقة هادئة بدل الأحمر الفاقع، وبطاقة «مخصص» صارت زراً حقيقياً يشرح خلطتك بدل أن لا تفعل شيئاً.',
      'أُصلح الغلتش البصري عند مرور الماوس فوق الخيارات: لوحة الشرح لم تعد تغيّر حجم الصفحة مع كل مرور، والتمرير لم يعد يقفز أو يقص البطاقات، والمرور يغيّر اللون فقط.',
      'صفوف الإعدادات صارت عناوينها وتحكماتها قريبة ومتحاذية في عمود واحد، والشريط السفلي وبطاقة مجلد اللعبة أكبر ويلتفان بدل أن يُقصّا.',
      'من إصدار الأساس v0.9.0: كاش قرص كان يسبب تجميداً لثوانٍ أثناء القيادة صار متوقفاً افتراضياً، وإدخال الماوس الخام يُستعاد بعد أن يتركه أوفرلاي مثل NVIDIA، و«Trim to fit» يطفئ الإضافات الثقيلة قبل تخفيض بريستك، وتغيير موضع/حجم/شفافية الأوفرلاي لم يعد يبطل كاش الشيدرز الدافئ، وملفات الشيدرز المتقاعدة لم تعد تُعامل كملفات غريبة.',
      'يحتاج تجربتك: سلاسة الماوس في القوائم وداخل اللعبة، وFPS و1% low على RTX 2060 Super عندك. لا رقم FPS يُدّعى قبل قياسك.',
    ],
  },
  {
    version: '0.1.2',
    en: [
      'New Potato preset, lighter than Ultra Low, for the weakest supported cards: 1280×720, Performance upscaling, quarter textures, 40% draw, 20% density, 30 FPS cap, frame generation off.',
      'Honest support limits: GTX, RDNA 1 and older AMD, and Intel cards have no supported compatibility path in this build, and the launcher now says so plainly instead of promising support.',
      'Performance and input fixes adapted from the newest upstream testing line: less lock and shadow-scan work on the CPU, streaming pressure that recovers gradually instead of staying stuck, and mouse-wheel presses that no longer queue up when you reverse direction.',
      'Rebinding a key in F10 keeps your on-foot layout, and in-game Default settings survive profile switches and exports.',
      'Settings search and scrolling are smoother: fast typing is coalesced instead of redrawing the whole list per keystroke, and off-screen rows skip rendering work.',
      'Dropdowns are now themed black-and-red menus with smooth opening, full keyboard navigation, and type-to-search, instead of plain system lists. Long localized inspector button labels wrap inside their panel.',
      'The in-game F9 and F10 overlays are now Arabic by default, with correct joined letters and right-to-left layout. An English | العربية switch inside both overlays changes both together and remembers your choice.',
      'Balanced 2060 Super is lighter after a real 23 FPS test: draw distance 50% and crowd/traffic density 30% to cut CPU load toward a stable 30 FPS.',
    ],
    ar: [
      'بريست جديد «وضع البطاطس» أخف من Ultra Low لأضعف الكروت المدعومة: 1280×720، رفع دقة Performance، ربع الخامات، رسم 40%، كثافة 20%، حد 30 إطارًا، وتوليد الإطارات متوقف.',
      'حدود دعم صريحة: كروت GTX وRDNA 1 والأقدم من AMD وIntel لا تملك مسار توافق مدعوماً في هذا البيلد، واللانشر يقول ذلك بوضوح بدل وعد كاذب.',
      'إصلاحات أداء وإدخال مأخوذة من أحدث خط اختبار عند الأساس: عمل أقل على المعالج في الأقفال ومسح الظلال، وضغط بثّ يتعافى تدريجياً بدل أن يبقى عالقاً، وضغطات عجلة ماوس لا تتراكم عند عكس الاتجاه.',
      'إعادة تعيين زر في F10 تحفظ تخطيط المشي، وإعدادات Default داخل اللعبة تبقى عند تبديل البروفايلات والتصدير.',
      'بحث الإعدادات والتمرير أسلس: الكتابة السريعة تُدمج بدل إعادة رسم القائمة كاملة مع كل حرف، والصفوف خارج الشاشة تتخطى عمل الرسم.',
      'القوائم المنسدلة صارت قوائم سوداء وحمراء بهوية S.B.T تفتح بسلاسة، مع تنقل كامل بالكيبورد وبحث بالحروف، بدل قوائم النظام العادية. وأزرار اللوحة الجانبية الطويلة تلتف داخل لوحتها.',
      'أوفرلاي F9 وF10 داخل اللعبة صار بالعربية افتراضياً، بحروف متصلة صحيحة واتجاه من اليمين لليسار. وزر English | العربية داخل الأوفرلايين يبدّل اللغة فيهما معاً ويحفظ اختيارك.',
      'بريست Balanced 2060 Super صار أخف بعد تجربة حقيقية عند 23 FPS: مسافة رسم 50% وكثافة مشاة ومرور 30% لتخفيف ضغط المعالج نحو 30 FPS ثابت.',
    ],
  },
  {
    version: '0.1.1',
    en: [
      'Support S.B.T now opens the Ko-fi page directly with one click. The crypto support option was removed.',
      'The launcher and core are now SBT-Launcher.exe and sbt.exe. Updating in place keeps your settings, game folder, language, presets, saves, mods, and shortcuts.',
      'The launcher and support area carry the S.B.T name only.',
      'A new version is offered with Download & install, Later, and Skip this version. Updates are never forced.',
      'Moving the mouse and scrolling in Settings are lighter and smoother.',
      'This update list was added inside the launcher, in English and Arabic.',
      'Balanced 2060 Super is retuned for a stable 30 FPS target: Performance upscaling, 60% draw, 40% density, 30 FPS cap with VSync, frame generation off. Every preset resets VSync/tearing instead of inheriting it.',
      'The in-game F9/F10 overlay now uses the black-and-red S.B.T identity and shows the S.B.T version.',
      'Arabic text in the launcher no longer overlaps: letter-spacing is disabled for joined Arabic script.',
      'Desktop and Start Menu shortcuts refresh to the red S icon after updating.',
      'That retune follows a real RTX 2060 Super test at 20-26 FPS with drops on the earlier Balanced tuning; 30 FPS still needs confirmation after shader preparation finishes.',
    ],
    ar: [
      'زر دعم S.B.T يفتح صفحة Ko-fi مباشرة بضغطة واحدة، وأُلغي خيار الدعم بالعملات الرقمية.',
      'صار اسم اللانشر SBT-Launcher.exe واسم النواة sbt.exe. التحديث يحفظ إعداداتك ومجلد اللعبة واللغة والبريستات والحفظ والمودات والاختصارات.',
      'واجهة اللانشر ومنطقة الدعم باسم S.B.T فقط.',
      'عند توفر إصدار جديد تختار: تحميل وتثبيت أو لاحقًا أو تجاوز هذا الإصدار. التحديث ليس إجبارياً.',
      'حركة الماوس والتمرير في الإعدادات أخف وأسلس.',
      'أُضيفت قائمة التحديثات هذه داخل اللانشر بالعربية والإنجليزية.',
      'بريست Balanced 2060 Super أُعيد ضبطه لهدف 30 FPS ثابت: رفع دقة Performance، رسم 60%، كثافة 40%، حد 30 FPS مع VSync، وتوليد الإطارات متوقف. وكل بريست يعيد ضبط VSync والتمزق بدل وراثتهما.',
      'أوفرلاي F9/F10 داخل اللعبة صار بهوية S.B.T السوداء والحمراء ويعرض إصدار S.B.T.',
      'النص العربي في اللانشر لم يعد متداخلاً: أُلغي تباعد الحروف عن الخط العربي المتصل.',
      'اختصارات سطح المكتب وقائمة ابدأ تتجدد إلى أيقونة S الحمراء بعد التحديث.',
      'هذا الضبط بعد تجربة حقيقية على RTX 2060 Super بين 20 و26 FPS مع نزولات على الضبط السابق؛ والوصول إلى 30 يحتاج تأكيداً بعد اكتمال تحضير الشيدرز.',
    ],
  },
  {
    version: '0.1.0',
    en: [
      'First S.B.T release: black-and-red identity with the S logo, English by default with an Arabic RTL switch, and an explanation under launcher options.',
      'Choose your own game folder in place; S.B.T contains no game files and never copies them.',
      'Low-end presets for RTX 2060, 2060 Super, and 3060 class cards, with DLSS, FSR, XeSS, Frame Generation, and Reflex options.',
      'In-launcher updates with SHA-256 verification, plus Support S.B.T on Ko-fi.',
    ],
    ar: [
      'أول إصدار من S.B.T: هوية سوداء وحمراء بشعار S، إنجليزية افتراضياً مع زر عربي واتجاه RTL، وشرح تحت خيارات اللانشر.',
      'اختر مجلد لعبتك من مكانه؛ S.B.T لا يحتوي على ملفات لعبة ولا ينسخها أبداً.',
      'بريستات للأجهزة الضعيفة لفئة RTX 2060 و2060 Super و3060، مع خيارات DLSS وFSR وXeSS وتوليد الإطارات وReflex.',
      'تحديثات داخل اللانشر مع تحقق SHA-256، ودعم S.B.T عبر Ko-fi.',
    ],
  },
]
