# S.B.T {{VERSION}}

## العربية

دفعة قائمة المودات وإصلاح الشاشة السوداء. فُحص الأساس Vodka بتاريخ 2026-12-24 وآخر إصدار عنده ما زال v0.9.2، فلا جديد يُنقل هذه الدورة. إعدادات بريستات الشيدرز الافتراضية كما هي حتى يكتمل قياس A/B على جهاز المالك.

### ما الجديد؟

- المشغّل يتعرف على كرت الشاشة عندك تلقائيًا ويعلّمه في القائمة ويقترح البريست المناسب له (مثل Safe 2060 / Balanced 2060 Super) مع زر تطبيق بضغطة واحدة.
- تبويب **مخصص** جنب RTX وAMD تعدّل فيه إعداداتك بيدك يدويًا بدل الافتراضية، وخلطتك تبقى محفوظة.
- **قائمة كروت الشاشة** في الإعدادات ← الرسومات مقسومة ثلاثة خيارات واضحة **RTX** و**AMD** و**مخصص**: تضغط RTX تطلع كروت RTX كاملة، وتضغط AMD تطلع كروت AMD كاملة، وتضغط مخصص تعدّل إعداداتك بيدك، وتبويب كرتك المكتشف يفتح أولًا وكرتك معلّم والبريست مكتوب عليه «الموصى به» أو «موصى بها لكروت AMD» مع زر تطبيق. الكروت من الأقوى إلى الأضعف، وكروت AMD وقليلة الذاكرة موسومة تجريبي، والضعيفة جدًا (GTX وRDNA 1 وأقدم وIntel) موسومة غير مدعوم. بدون ادعاءات FPS.
- **قائمة المودات** داخل المشغّل: مودات المجتمع من معارض سوالف تيك مرتبة حسب صاحب المشروع واسم مشروعه — Oden — مودات وأدوات Oden، وмoaaтн — مودات мoaaтн، وMohammed — المود المدمج وتعديل السيارات، وRyū — تعريبات معراب؛ Oden (العربية وقائمة المودات، الأونلاين، توليد الإطارات، الخريطة التفاعلية، المصارعة)، وмoaaтн (قائمة التحكم، عداد السرعة بثلاثة أشكال، حالة النشاط، إصلاح modsdk)، وMohammed (المود المدمج وتعديل السيارات). لكل خاصية مفتاحها الخاص يتحكم في الملف المثبّت، والخاصية غير المثبّتة تظهر على أنها غير مثبّتة. ملفات المودات في حزمة منفصلة **SBT-Mods-Pack.zip** (نحو 150 MB) على نفس الإصدار، لا داخل المثبّت؛ المشغّل ينزّلها عند الطلب ويتحقق من بصمة SHA-256 للحزمة ولكل مود، مع حفظ أسماء الأصحاب وبإذنهم.
- **Ryū — تعريبات معراب (MeerabHub)** انضم لقائمة المودات: برنامج MeerabHub وHomestead معرّب وpandamart وسيارات الشوارع، بأسماء صاحبها ومفاتيح للملفات المثبّتة. ملفاته في حزمة المودات المنفصلة ببصمة SHA-256 موثقة وبإذن صاحبها.
- **إصلاح الشاشة السوداء بعد تحميل الشيدرز:** على الأجهزة قليلة الذاكرة كان فحص كاش الشيدرز يُتخطى فيبقى إنشاء الشيدرز داخل اللعبة مقيدًا وتُحذف أعمال الإضاءة، فتظهر شاشة سوداء. الآن تُفتح البوابة بعد أول شيدر يُنشأ بنجاح. و**الوضع الآمن** صار يعطّل أيضًا توليد الإطارات والمودات الأصلية والحوسبة غير المتزامنة والأوفرلاي ويفعّل تشخيصات تعطل كرت الشاشة، لعزل الشاشة السوداء والخروج المفاجئ في تشغيل واحد. إذا استمرت المشكلة: طبّق الوضع الآمن، وإذا بقيت سوداء ابعث سجل التشغيل.
- **تثبيت المودات بضغطة:** كل مودات القائمة (Oden وмoaaтн وMohammed CarsVIMod v1.1.1 وRyū معراب) تتثبت بضغطة من حزمة SBT-Mods-Pack.zip على نفس الإصدار وتشتغل من داخل المشغّل، بدون تثبيت يدوي؛ الحزمة تُنزّل مرة وتُحفظ، وكل مود له تشغيل وإيقاف. ملفات hub (Oden/MeerabHub) تتثبت في mods/community، وإصلاح modsdk يصل كأرشيف موثق (عداد السرعة يحمل modsdk.dll أصلًا). زر لغة اللعبة عربي/English تحت Ryū — تعريبات معراب وOden، وقواعد تعارض تمنع تشغيل تعريبين أو قائمتي مودات معًا.
- **أضف مودًا من عندك:** استورد ملف `.dll` أو `.asi` إلى مجلد المودات من المشغّل مباشرة. الاستيراد لا يستبدل مودًا موجودًا، ويرفض ملفات النظام والتشغيل والملفات الضخمة، وينسخ باسم مؤقت فلا يترك مودًا ناقصًا عند الفشل.
- **قياس وتشخيص (من بنود المواصفات):** تقرير القياس المحلي صار فيه قياس frame pacing (متوسط FPS، وسيط وp99 لزمن الإطار، تقدير 1% low، التباين، نوافذ التقطّع، أطول إطار)، وسلامة كاش الشيدرز (نسبة الإصابة والمتخطى)، وصحة الجلسة ومساحة VRAM الفارغة عند الذروة. قياس فقط، بدون تغيير إعدادات افتراضية وبدون ادعاء FPS.
- إعداداتك وحفظك وموداتك وكاش الشيدرز وملفات اللعبة محفوظة. لا يُدّعى أي تغيير في FPS.

### التحميل

- **S.B.T-Setup.exe**: مثبت Windows، وهو أيضًا الملف الذي يحمّله التحديث داخل المشغّل ويتحقق منه.
- **SHA256SUMS.txt**: بصمة SHA-256 للتحقق من المثبّت.

إضافة إلى **SBT-Mods-Pack.zip**: حزمة مودات المجتمع الاختيارية، ينزّلها المشغّل عند تثبيت مود.

### الدعم

- الدعم اختياري عبر Ko-fi: https://ko-fi.com/l3m75 السورس عام في مستودع GitHub بموجب GPL، ويوفر GitHub أرشيف Source code تلقائيًا لهذا الـ tag.

إعداداتك ومسار مجلد اللعبة واللغة والبريستات والحفظ والمودات تبقى كما هي. S.B.T لا يحتوي على ملفات لعبة ولا يلمس ملفات لعبتك.

## English

A mods-list and black-screen-fix batch. Upstream Vodka was checked on 2026-12-24 and its latest is still v0.9.2, so there is nothing new to port this cycle. Shader preset defaults are unchanged pending A/B measurement on the owner's PC.

### What's new?

- **Graphics card list** split into clear **RTX**, **AMD** and **Custom** tabs: RTX/AMD each show that vendor's full card list strongest to weakest, your detected card's tab opens first with your card highlighted, and its recommended preset is labeled "Recommended" (RTX) or "Recommended for AMD cards" (AMD) with one-click apply; the Custom tab lets you edit your own settings manually instead of the defaults, and your mix stays saved. AMD/low-VRAM cards stay marked experimental, very weak cards unsupported.
- **Mods list** in the launcher: community mods from the Sawalftech galleries, catalogued with their authors' names — Oden (Arabic + mod menu, online mode, frame generation, interactive map, wrestling), мoaaтн (handling menu, speedometer with 3 styles, activity status, modsdk fix), and Mohammed (merged mod, car customization). Each feature has its own toggle driving the matching installed file; features that are not installed are shown as such. Mod files ship as a separate **SBT-Mods-Pack.zip** asset (~150 MB) on the same release, not inside the installer; the launcher downloads it on demand and verifies SHA-256 for the pack and each mod, with author credits and permission.
- **معراب (MeerabHub) by Ryū** joins the mods list: MeerabHub program, arabized Homestead, pandamart and street cars, credited to their author with toggles for installed files. Its files are in the separate mods pack with verified SHA-256 and author permission.
- **Black screen after shaders load — fixed:** on low-memory PCs the skipped driver-cache probe left in-world shader creation gated, so lighting work timed out and was dropped, presenting a black scene. The gate now opens after the first successful uncached shader. **Safe Mode** also now switches off frame generation, native mods, async compute and the performance overlay and turns GPU crash diagnostics on, so a black screen or sudden exit can be isolated in one launch. If it persists: apply Safe Mode, and if still black, send the launch log.
- **One-click mod install:** Every catalog mod (Oden, мoaaтн, Mohammed CarsVIMod v1.1.1, Ryū MeerabHub) installs in one click from SBT-Mods-Pack.zip on the same release and enables inside the launcher — no manual install; the pack downloads once and is cached, each mod toggles on/off. Hub apps (Oden/MeerabHub) install under mods/community; the modsdk fix ships as a verified archive (the speedometer pack already carries modsdk.dll). عربي/English game-language buttons sit under Ryū — تعريبات معراب and Oden, and conflict rules stop two arabizations or mod menus running together.
- **Add your own mod:** import a `.dll`/`.asi` file into the mods folder from the launcher. The import never overwrites an existing mod, refuses runtime/system file names and oversized files, and copies via a temporary name so a failed copy leaves no partial mod.
- **Measurement & diagnostics (spec items):** the local benchmark report now includes frame-pacing measurement (average FPS, median/p99 frame time, 1% low estimate, variance, hitch windows, longest frame), shader-cache integrity (hit ratio, skipped entries), and session health with VRAM headroom at peak. Measurement only; no defaults changed, no FPS claim.
- Your settings, saves, mods, shader cache, and game files are preserved. No FPS change is claimed.

### Download

- **S.B.T-Setup.exe**: the Windows installer, also the file the in-launcher updater downloads and verifies.
- **SHA256SUMS.txt**: the SHA-256 checksum for verifying the installer.

Plus **SBT-Mods-Pack.zip**: optional community mods pack, downloaded by the launcher when installing a mod.

### Support

- Optional support via Ko-fi: https://ko-fi.com/l3m75 The source is public on GitHub under GPL, and GitHub provides the automatic Source code archives for this tag.

Your settings, game-folder path, language, presets, saves, and mods stay as they are. S.B.T contains no game files and never touches your game files.
