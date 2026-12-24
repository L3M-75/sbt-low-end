# S.B.T {{VERSION}}

## العربية

تحديث جديد مبني على أساس **0.1.3** النظيف. التحديثات التي نُشرت بعد 0.1.3 وكانت فيها مشاكل سُحبت، وهذا الإصدار يبدأ الخط من جديد من 0.1.3.

### ما الجديد؟

- **إصلاح خطأ المحدّث:** كان التحديث من داخل المشغّل يفشل أحيانًا برسالة `shader-replace ... os error 3`. سببها مسارات ويندوز الخاصة التي كانت تصل للمثبّت كما هي. الآن تُنظّف المسارات قبل الاستخراج، ويُفحص التحديث المستخرج قبل التثبيت، وإذا نقص شيء تظهر رسالة واضحة بالعربية والإنجليزية مع خيار التحميل اليدوي بدل خطأ نظام خام.
- **الرجوع إلى إصدار أقدم:** خيار واضح جديد في قسم التحديثات وقائمة الإصدار. اختر إصدار S.B.T أقدم فيُنزّل ويُتحقق منه بـ SHA-256 ويُثبّت من داخل المشغّل، مع حفظ إعداداتك ومسار مجلد اللعبة واللغة والبريستات والحفظ والمودات والاختصارات. قد يحتاج كاش الشيدر إلى إعادة تجهيز، فيكون أول تشغيل بعد الرجوع أبطأ. والرجوع إلى 0.1.3 أو أقدم يعيد خطأ المحدّث القديم، فقد تحتاج التحديث بعده بالمثبّت اليدوي مرة واحدة.
- إذا كنت على نسخة فيها خطأ المحدّث وفشل التحديث من داخل المشغّل، ثبّت هذا الإصدار يدويًا من رابط التحميل المباشر فوق مجلدك الحالي كما هو؛ لا تحذف شيئًا ولا تمسّ ملفات اللعبة. بعد تثبيت 0.1.4 تعود التحديثات من داخل المشغّل طبيعية.
- لا يُدّعى أي تغيير في FPS في هذا الإصدار؛ عمل الأداء مستمر بالقياس قبل/بعد على نفس الظروف.

### التحميل

- **S.B.T-Setup.exe**: مثبت Windows، وهو أيضًا الملف الذي يحمّله التحديث داخل المشغّل ويتحقق منه.
- **SHA256SUMS.txt**: بصمة SHA-256 للتحقق من المثبّت.

هذان هما ملفا التنزيل فقط. السورس عام في مستودع GitHub بموجب GPL، ويوفر GitHub أرشيف Source code تلقائيًا لهذا الـ tag.

إعداداتك ومسار مجلد اللعبة واللغة والبريستات والحفظ والمودات تبقى كما هي. S.B.T لا يحتوي على ملفات لعبة ولا يلمس ملفات لعبتك.

## English

A fresh update built on the clean **0.1.3** base. The problem updates published after 0.1.3 were withdrawn, and this release restarts the line from 0.1.3.

### What's new?

- **Updater fix:** in-launcher updates could fail with `shader-replace ... os error 3`, caused by Windows verbatim paths reaching the installer unchanged. Paths are now cleaned before extraction, the extracted update is validated before installing, and if anything is missing you get a clear Arabic/English message with a manual-download option instead of a raw system error.
- **Roll back to an older version:** a new explicit option in the Updates section and version menu. Pick an older S.B.T release and it downloads, SHA-256-verifies, and installs from inside the launcher, preserving your settings, game-folder path, language, presets, saves, mods, and shortcuts. The shader cache may need re-preparation, so the first launch after rolling back can be slower. Rolling back to 0.1.3 or older brings back the old updater bug, so updating again afterwards may need the manual installer once.
- If you are on a version with the updater bug and the in-launcher update fails, install this release manually from the direct download over your current folder as-is; do not delete anything and do not touch your game files. After 0.1.4 is installed, in-launcher updates work normally again.
- No FPS change is claimed in this release; performance work continues with before/after measurement under identical conditions.

### Download

- **S.B.T-Setup.exe**: the Windows installer, also the file the in-launcher updater downloads and verifies.
- **SHA256SUMS.txt**: the SHA-256 checksum for verifying the installer.

These are the only two download files. The source is public in the GitHub repository under the GPL, and GitHub provides a Source code archive for this tag automatically.

Your settings, game-folder path, language, presets, saves, and mods stay as they are. S.B.T contains no game files and never touches your game files.

## Support S.B.T / دعم S.B.T

الدعم اختياري ويساعد على استمرار تطوير S.B.T:
https://ko-fi.com/l3m75
