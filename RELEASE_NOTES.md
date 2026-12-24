# S.B.T {{VERSION}}

## العربية

دفعة ثبات. فُحص الأساس Vodka بتاريخ 2026-12-24 وآخر إصدار عنده ما زال v0.9.2؛ أُخذت منه الحمايات القابلة للفصل مع حفظ الحقوق، وأُجّلت بنود بث الخامات وإيقاع الإطارات وإصلاحات الشيدر البصرية لدفعات مقاسة على جهاز المالك.

### ما الجديد؟

- **بدء أسرع للشيدرز عند تغيير الإعدادات:** تغيير توليد الإطارات أو وضع اليد أو لغة الأوفرلاي أو مجلدات التشغيل والكاش واللعبة لم يعد يبطل قائمة بدء التشغيل الدافئة، فلا تُعاد قائمة الأنابيب عند الفتح بعد كل تغيير صغير. إعدادات البريستات الافتراضية كما هي حتى يكتمل قياس A/B: بريستات الأجهزة الضعيفة تجهّز كاملة لتقليل التقطيع داخل اللعب مقابل ثوانٍ عند الفتح.
- **حماية كاش شيدر NVIDIA عند الفتح:** خيار جديد `LARP_DRIVER_CACHE_WARM=0|1|auto` والافتراضي `auto`. عند قلة الذاكرة الحرة يُتخطى فحص الكاش القسري عند بدء التشغيل، فلا تدفع الأجهزة الضعيفة ثمن مسح كاش مُعطِّل عند الفتح.
- **تقوية التحديث والرجوع:** الرجوع لإصدار أقدم بدون مسار نواة محفوظ يجد الآن `vodka.exe` القديم بجانب المشغّل بدل أن يفشل، واختبارات المحدّث السبع المتعثرة صارت تؤكد سلوك التثبيت الرسمي بأسماء S.B.T.
- **تقرير قياس أكمل:** ملاحظات القياس اليدوية تطلب الآن 0.1% low FPS وتباين زمن الإطار ووقت تحميل الشيدرز عند الفتح الدافئ وأول فتح بعد التحديث.
- إعداداتك وحفظك وموداتك وكاش الشيدرز وملفات اللعبة محفوظة. أول تشغيل بعد التحديث يحدّث قائمة بدء التشغيل مرة واحدة. لا يُدّعى أي تغيير في FPS.

### التحميل

- **S.B.T-Setup.exe**: مثبت Windows، وهو أيضًا الملف الذي يحمّله التحديث داخل المشغّل ويتحقق منه.
- **SHA256SUMS.txt**: بصمة SHA-256 للتحقق من المثبّت.

هذان هما ملفا التنزيل فقط. السورس عام في مستودع GitHub بموجب GPL، ويوفر GitHub أرشيف Source code تلقائيًا لهذا الـ tag.

إعداداتك ومسار مجلد اللعبة واللغة والبريستات والحفظ والمودات تبقى كما هي. S.B.T لا يحتوي على ملفات لعبة ولا يلمس ملفات لعبتك.

## English

A stability batch. Upstream Vodka was checked on 2026-12-24 and its latest is still v0.9.2; separable safeguards were adapted with credits kept, while texture streaming, frame pacing, and the visual shader fixes are deferred to batches measured on the owner's PC.

### What's new?

- **Faster shader startup after settings changes:** changing frame generation, controller mode, overlay language, or runtime/cache/game folders no longer invalidates the warm startup pipeline list, so small changes stop replaying it at launch. Preset defaults are unchanged pending A/B measurement: low-end presets still prepare fully, trading startup seconds for fewer in-game hitches.
- **NVIDIA driver shader-cache safeguard:** new `LARP_DRIVER_CACHE_WARM=0|1|auto`, default `auto`. With low free-memory headroom the forced startup cache probe is skipped, so weak PCs do not pay a blocking cache walk at launch.
- **Updater/rollback hardening:** rolling back with no saved core path now finds a pre-rename `vodka.exe` beside the launcher instead of failing, and the seven long-failing updater tests now assert the canonical S.B.T install semantics.
- **Fuller benchmark report:** manual notes now ask for 0.1% low FPS, frame-time variance/p99, and warm vs first-after-update startup shader-load seconds.
- Your settings, saves, mods, shader cache, and game files are preserved. The first launch after updating still refreshes the startup pipeline list once. No FPS change is claimed.

### Download

- **S.B.T-Setup.exe**: the Windows installer, also the file the in-launcher updater downloads and verifies.
- **SHA256SUMS.txt**: the SHA-256 checksum for verifying the installer.

These are the only two download files. The source is public in the GitHub repository under the GPL, and GitHub provides a Source code archive for this tag automatically.

Your settings, game-folder path, language, presets, saves, and mods stay as they are. S.B.T contains no game files and never touches your game files.

## Support S.B.T / دعم S.B.T

الدعم اختياري ويساعد على استمرار تطوير S.B.T:
https://ko-fi.com/l3m75
