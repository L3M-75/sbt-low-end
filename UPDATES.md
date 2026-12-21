# تحديثات S.B.T

## للمستخدم

عند فتح اللانشر، يتحقق S.B.T تلقائياً من GitHub Releases إذا كان خيار
**Check automatically for updates / التحقق تلقائياً من وجود تحديثات** مفعّلاً.
يمكن إيقافه من **Settings → Launcher → Version**، ويمكن دائماً الضغط على
**Check for updates / التحقق من وجود تحديثات** يدوياً.

إذا وُجد إصدار أحدث، يظهر رقم الإصدار وملاحظات الإصدار وما الجديد فيه، مع
ثلاثة خيارات:

- **Download & install / تحميل وتثبيت**: يبدأ التحميل فقط بعد موافقتك، ويظهر
  التقدم، ويمكن إلغاء التحميل قبل بدء التثبيت.
- **Later / لاحقاً**: يخفي الإشعار في هذه الجلسة، ويظهر مرة أخرى عند فتح
  اللانشر لاحقاً.
- **Skip this version / تجاوز هذا الإصدار**: لا يزعجك هذا الإصدار مرة أخرى.
  إذا غيّرت رأيك، يمكنك تحميله يدوياً من صفحة Version، وسيظهر الإصدار الأحدث
  منه عند صدوره.

لا يوجد تحديث إجباري ولا تحميل صامت. الإشعار لا يصل إلى جهاز مغلق أو بلا
إنترنت؛ يظهر عند فتح S.B.T واتصاله بالإنترنت والتحقق من GitHub.

قبل التثبيت يتحقق S.B.T من بصمة SHA-256 لملف `sbt-low-end-win64.zip` باستخدام
`SHA256SUMS.txt` من نفس GitHub Release، ويرفض الملف إذا اختلفت البصمة أو جاء
من مضيف غير GitHub أو من مستودع غير مستودع S.B.T المضبوط. تُحفظ إعداداتك
ومسار مجلد اللعبة واللغة والبريستات والحفظ والمودات وكاش الشيدرات، ويُنسخ
`launcher-config.json` و`settings.ini` احتياطياً قبل التثبيت. لا يلمس التحديث
ملفات لعبتك.

## التحديثات التلقائية (اختيارية)

الافتراضي: إشعار داخل اللانشر والمستخدم يختار **Download & install** أو
**Later** أو **Skip this version**. إذا فعّل المستخدم **Automatic updates /
التحديثات التلقائية** من قائمة التحديث أو إعدادات الإصدار، يحمّل S.B.T
الإصدار الجديد ويتحقق منه ويثبّته بنفسه عند فتح اللانشر ثم يعيد التشغيل،
مع بقاء شريط التقدم وزر الإلغاء قبل بدء التثبيت، وبقاء الإصدارات المتجاوزة
متجاوزة. لا روابط خارجية ولا تحميل من المتصفح ولا فك ZIP يدويًا في الحالتين.

عن التحديث الجزئي (delta): البنية الحالية لا تحتوي بيان delta موقّعًا أو
صيغة patch آمنة، فاختراعها الآن قد يكسّر التثبيت. لذلك يحمّل S.B.T حزمة
البرنامج المضغوطة وحدها (لا المثبّت ولا السورس) من داخل اللانشر، يتحقق من
SHA-256، يثبّت ويعيد التشغيل. يمكن إضافة delta لاحقًا فقط مع بيان موقّع
واختبار rollback كامل.

## دورة إصدار تحديث جديد لصاحب المشروع

1. يطلب صاحب المشروع تحسيناً أو إضافة جديدة.
2. ننفّذ التحسين ونختبره، ونرفع رقم الإصدار ونكتب الجديد في `CHANGELOG.md`
   و`RELEASE_NOTES.md`.
3. عندما يقول صاحب المشروع «نزّله» أو يوافق على النشر، نرفع الكود وننشئ tag
   مثل `v0.2.0` مطابقاً لرقم الإصدار.
4. يشغّل GitHub Actions workflow ‏`.github/workflows/sbt-windows.yml`: يبني
   Windows، وينتج `sbt-low-end-win64.zip` و`S.B.T-Setup.exe` و`SHA256SUMS.txt`
   وسورساً مقابلاً لنفس commit باسم `sbt-low-end-source.zip`، ثم ينشر GitHub
   Release بملاحظات `RELEASE_NOTES.md`.
5. عند فتح المستخدمين اللانشر واتصالهم بالإنترنت، يرون الإصدار الجديد
   وملاحظاته ويختارون التحميل أو لاحقاً أو تجاوز هذا الإصدار.

تشغيل workflow يدوياً من Actions يبني artifacts للتجربة فقط ولا ينشر Release.
النشر للمستخدمين يحدث عند دفع tag إصدار صحيح.

## ضبط المستودع أول مرة

مصدر التحديث هو GitHub Releases للمستودع الرسمي
<https://github.com/L3M-75/sbt-low-end> فقط. قيمة `githubRepository` داخل
`sbt-release.json` مضبوطة على `L3M-75/sbt-low-end`، وعند البناء داخل GitHub
Actions يُستخدم `github.repository` تلقائياً حتى لا يشير البناء إلى مستودع
آخر. إذا أصبحت القيمة فارغة أو غير صحيحة، تبقى التحديثات معطّلة
fail-closed ولا تتحول أبداً إلى Vodka أو أي mirror خارجي.

أسماء أصول Release ثابتة ويتعرف عليها updater:

- `sbt-low-end-win64.zip`
- `S.B.T-Setup.exe`
- `SHA256SUMS.txt`
- `sbt-low-end-source.zip`

## English summary

S.B.T checks only its configured GitHub repository's Releases, automatically
on launcher start when enabled and manually from **Check for updates**. A newer
stable release shows its version and notes with **Download & install**,
**Later**, and **Skip this version**. Nothing downloads silently or installs
without approval. Downloads show progress, can be cancelled before install,
and must match the SHA-256 checksum in the same release. Settings, game-folder
path, language, presets, saves, and shader cache are kept; settings are backed
up first and game files are never touched. Publishing happens only from a
matching version tag, which builds Windows and publishes the fixed-name assets
above with editable release notes.
