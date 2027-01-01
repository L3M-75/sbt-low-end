# S.B.T {{VERSION}}

## العربية

تحديث تجريبي v0.1.37 يركز كامل على طبقة التوافق بين ملفات اللعبة والكمبيوتر: مفتاح رئيسي واحد «تجريبي: طبقة التوافق الكاملة» في الإعدادات > المتقدمة > الأداء، مطفأ افتراضيًا. تشغيله يطبّق حزمة الطبقة المنتقاة معًا (مواضع المعالج على E-cores، صوت async + MMCSS، دمج الحواجز والإرسال، الإرسال المسبق، دمج الهيب وإعادة استخدام ألواح النسخ، حماية DirectStorage وأولويتها، تجهيز كاش تعريف الشيدرز، حماية المترجم، مسارات تسجيل سريعة مستوحاة من AMER v7.0.3 وكاش بحث خامات وسقف kept-mips ‏256MiB لراحة VRAM في الجلسات الطويلة) لاختبار A/B بنفس المسار؛ وتقرير القياس يختم حالة الحزمة ON/OFF ويحذّر من تعريف NVIDIA ‏621.x المعروف بكراشاته (المُوصى 616.92 أو 617.42). أفكار AMER منسوبة لصاحبها في CREDITS، بدون نسخ كود أو هوية. مفاتيح ENG-0004 الخطرة مو مجمعة وتبقى منفصلة ومطفأة. طفّي المفتاح ترجع للمستقر فورًا، والرجوع لإصدار أقدم متاح. حزم المودات الأربع مرفقة على إصدار v0.1.37 بنفس الملفات المتحقق منها. إعداداتك وحفظك وموداتك محفوظة، وF9/F10 مثل ما هي. جرّب مرتب: (1) المفتاح مطفأ، نفس المشهد 3 دقائق بعد تجهيز الشيدرز، انسخ تقرير القياس. (2) شغّل المفتاح، نفس المشهد، انسخ التقرير. (3) قارن ms للفريم الصافي و1% low واكتمال الطرق/الخامات أثناء القيادة وصفر تسريب VRAM وبدون كراش؛ خلّيه شغال بس إذا فاز، وبلّغ عن أي مشكلة مع التقرير.

S.B.T مشروع L3M-75. أي نسخة معدّلة لازم تحتفظ بإشعارات الحقوق والنسبة والترخيص GPL-3.0-or-later، وما تُقدَّم على أنها إصدار S.B.T الرسمي.

### التحميل
- **S.B.T-Setup.exe**: مثبت Windows.
- **SHA256SUMS.txt**: بصمة التحقق.
- إضافة إلى حزم المودات الأربع الاختيارية، ينزّلها المشغّل عند تثبيت مود من داخله.
- الدعم اختياري عبر Ko-fi: https://ko-fi.com/l3m75

## English

Experimental prerelease v0.1.37 focused completely on the compatibility layer between the title files and the PC: one master switch, "Experimental: complete compatibility layer", in Settings > Advanced > Performance, off by default. Turning it on applies the curated layer bundle together (background E-core placement, async audio + MMCSS, barrier/submit coalescing, submit-ahead, heap coalescing, copy-slab reuse, DirectStorage starvation guard + priority matching, forced driver shader-cache warm, compiler guard, AMER v7.0.3-inspired recording fast paths, texture-lookup cache, and a 256 MiB kept-mip ceiling for long-session VRAM headroom) for one same-route A/B; the benchmark report stamps bundle ON/OFF and warns on NVIDIA 621.x drivers (known crashes; 616.92 or 617.42 recommended). AMER ideas are credited in CREDITS; no code or branding copied. The risky ENG-0004 switches are not bundled and stay separate and off. Turn the switch off to return to stable behavior instantly; rollback to an older release stays available. The four mods packs are attached to the v0.1.37 prerelease with the same verified archives. Settings, saves and mods preserved; F9/F10 untouched. Organized test: (1) switch OFF, same scene 3+ minutes after full shader preparation, copy the benchmark report. (2) Switch ON, same scene, copy the report. (3) Compare ms per native frame, 1% low, road/texture completion at driving speed, zero VRAM spill, no crash; keep it on only if it wins, and report any problem with the report.

S.B.T is an L3M-75 project. Modified versions must retain the copyright, attribution and GPL-3.0-or-later license notices, and must not be presented as an official S.B.T release.

### Download
- **S.B.T-Setup.exe**: Windows installer.
- **SHA256SUMS.txt**: checksum.
- Plus the four optional mods packs, downloaded by the launcher when installing a mod from inside it.
- Optional support via Ko-fi: https://ko-fi.com/l3m75
