# تقرير مقارنة فيديو Vodka v0.8.1 مع S.B.T

## الطريقة

تم فحص فيديو مدثر (نحو 61 ثانية) باستخراج إطار كل ثانية ومراجعة لقطات
مكبّرة من الأقسام الظاهرة، ثم مقارنة كل وظيفة ظاهرة مع كود S.B.T الحالي.
لم تُنسخ أي مسارات شخصية ظهرت في الفيديو إلى الكود أو الوثائق أو الحزمة.
S.B.T مبني على نفس قاعدة Vodka v0.8.1، لذلك أغلب الوظائف موجودة أصلًا؛
الفرق المقصود هو ترتيب الواجهة وهوية S.B.T الخضراء والدعم والتحديثات
والبريستات الإضافية، لا نسخ شكل Vodka حرفيًا.

إعدادات مدثر الظاهرة في الفيديو: Custom، Series S، DLSS Performance،
2560×1440، توليد إطارات 2× مع unlocker، Reflex يعمل، مسافة رسم 20%،
وكثافة مشاة/مرور 0%. هذه إعداداته الشخصية ولا تُفرض على مستخدمي S.B.T.

## النتيجة حسب القسم

| القسم الظاهر في الفيديو | الحالة في S.B.T |
| --- | --- |
| SETTINGS / SAVES / MODS / SYSTEM | موجود — في شريط جانبي عمودي بأسلوب S.B.T بدل الأعلى |
| Find a setting + Profile + أزرار مجتمع/دعم | موجود — البحث والبروفايلات كما هي؛ الدعم صار Support S.B.T / دعم S.B.T على Ko-fi مدثر، بدون روابط Vodka |
| تبويبات Graphics / Display / Controls / Game / Launcher / Advanced | موجودة كلها |
| بريستات Max FPS / Performance / Balanced / Quality / Custom | أُضيف Max FPS وPerformance بنفس قيم Vodka بجانب بريستات S.B.T الستة؛ Balanced وQuality موجودان بقيم S.B.T؛ Custom كشف تلقائي |
| رسالة ملاءمة RTX 2060 SUPER وVRAM estimate وشرح كل خيار وتأثير FPS/VRAM | موجود |
| Series S / X / PS5 Pro | موجود |
| Show changed وReset section/Auto | موجود |
| Upscaling DLSS/FSR/XeSS، mode، RCAS sharpening، sharpness | موجود |
| Ray Reconstruction Beta | موجود |
| Frame generation 2×/النوع/unlock | موجود مع smart 2× |
| Reflex Frame Warp Beta وInput delay/NVIDIA Reflex | موجود |
| Texture quality وDraw distance وكثافة المشاة/المرور | موجود |
| Effects: Motion blur، Depth of field، Vignette، Aim/speed vignette، Dark screen edges، Heat haze | موجود |
| Experimental Neural Rendering + resolution | موجود |
| Display: Borderless، الدقة، Ultrawide، VSync، FPS limit، Gamma، HDR، Performance overlay/size/alerts، Shader progress bar | موجود |
| Controls: Raw mouse aim، الحساسيات، Invert Y، cursor، scroll weapons | موجود |
| Key bindings وعداد التغييرات | موجود |
| Button icons، Extra PC keys، Match controller layout، Keyboard vehicle controls، Vehicle camera auto-center، Sprint input | موجود |
| PlayStation input، Adaptive triggers، Trigger Strength، Haptic، Light bar، stick sensitivities/responses | موجود |
| Game: اللغة، Skip intro، First-person/FOV، Dynamic weather/Rain fixes، محتوى Ultimate Edition/Vice City Pack | موجود |
| Launcher: اللغة، حجم الواجهة، الثيمات وPalette Studio، التصغير أثناء اللعب، تثبيت runtimes تلقائيًا، تذكّر النافذة، اختصار سطح المكتب، الإصدار، مجلدات اللعبة/النواة/الحفظ/الكاش/ملف المفاتيح | موجود |
| Advanced: DLSS preset، INT8، Frame Warp reach، render scale، temporal AA، motion blur strength/limit، async compute، rendering threads، shader preparation، compile on demand، GPU crash diagnostics، VRAM limit، texture streaming/cache/LOD bias، DirectStorage cache، allow tearing، sync interval | موجود |
| Engine overrides وعدادها، frame-gen unlocker DLL، shader replacements، Apply NV Profile، Reload INI | موجود |
| Saves: الخانات، أحدث حفظ، نسخ قبل التحديث/الاستيراد مع التواريخ والاستعادة/الفتح، الاستيراد من تثبيت آخر/اختيار مجلد، Backup now | موجود |
| Mods: مفتاح native mods، حالة لا مودات، مجلد إضافي/تصفح، سجلات المودات الفاشلة، تعليمات الإضافة/فتح المجلد/التحديث، التطبيق عند التشغيل التالي | موجود |
| System: Health/Runtimes/Logs، Ready to play، GPU/VRAM/driver/CPU/OS، فحص/تحضير الشيدرز، مجلد اللعبة/تغييره، runtimes verified، توصيات الجهاز، فحوصات ناجحة، Recheck all، Copy diagnostics بدون مسارات شخصية، Open logs | موجود |
| Footer: رقم الإصدار، Check for updates، Ready to play مع ملخص الإعداد الحالي، PLAY | موجود في شريط إجراء S.B.T |
| نافذة التحديث وخيارات Download & install / Later / Skip this version وAutomatic updates | أُضيف/اكتمل في هذه الجولة (انظر UPDATES.md) |

## ما لم يظهر في الفيديو

- داخل اللعبة F9 (لوحة الأداء) وF10 (الإعدادات) وباقي مفاتيح الطبقة:
  لم تظهر في الفيديو، لكنها موجودة في الكود ومحفوظة كما هي.
- نافذة تحديث فعلية، وفتح كل قائمة وبروفايل وkeybinding واحدًا واحدًا:
  لم تظهر، فلم نخترع سلوكًا لها؛ الموجود في الكود بقي كما هو.

## يحتاج اختبار Windows

كل ما سبق مراجعة كود وواجهة على Linux. التشغيل الفعلي، والفريمات،
والثبات، وF9/F10 داخل اللعبة، والتحديث من Release حقيقي، ودعم AMD،
تحتاج بناء Windows واختبار مدثر على RTX 2060 Super وجهاز AMD حقيقي.
لا يوجد ادعاء أن S.B.T أسرع من Vodka قبل قياس نفس المشهد بنفس الإعدادات.
