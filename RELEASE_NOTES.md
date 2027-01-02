# S.B.T {{VERSION}}

## العربية

تحديث تجريبي v0.1.38 (دفعة حماية، تحذير وكشف فقط): التشخيصات وتقرير القياس صارا يكشفان مودات مجلد اللعبة بالاسم فقط (مثل gta6-arabic.dll في جذر اللعبة أو مجلد Arabic فيه ملفات .dll؛ بدون مسارات شخصية وبدون تشغيل أي ملف) ويوضحان أن إيقاف المودات الأصلية لا يوقفها لأنها تُحمَّل من مجلد اللعبة خارج مجلدات المودات. هذا بعد كراش تشغيل v0.1.36 عند المالك (0xC0000005 مع تعريف NVIDIA ‏621.47 و«فتح توليد الإطارات» شغال، والستاك مرّ بمود مجلد لعبة). وإذا اجتمع تعريف NVIDIA ‏621.x مع «فتح توليد الإطارات» ومود مجلد لعبة مكتشف، سطر خطر كراش التشغيل في تقرير القياس يسمّي التركيبة كاملة مع ترتيب اختبار تغيير واحد كل مرة: (A) إيقاف فتح توليد الإطارات، (B) إعادة تسمية مود مجلد اللعبة مؤقتًا (لا تحذفه)، (C) تعريف 617.42 أو 616.92، (D) إيقاف ultrawide. بدون أي تغيير افتراضي أو إعداد أو جودة؛ ومفتاح «تجريبي: طبقة التوافق الكاملة»/Engine B يبقى مطفأ افتراضيًا مثل v0.1.37 — تذكير اختبار التوافق A/B: نفس المشهد/المسار والمفتاح مطفأ ثم شغال، قارن ms للفريم الصافي و1% low واكتمال الطرق/الخامات أثناء القيادة وصفر تسريب VRAM وبدون كراش، وخلّيه شغال بس إذا فاز. حزم المودات الأربع مرفقة على إصدار v0.1.38 بنفس الملفات المتحقق منها وتُثبّت من داخل المشغّل مثل قبل. المستقر v0.1.36 يبقى Latest حتى حكم تجربة المالك A/B. إعدادات وحفظ ومودات المحرك المستقر محفوظة، وF9/F10 مثل ما هي. بدون ادعاء FPS؛ بلّغ عن أي كراش مع تقرير القياس ورقم التعريف وأي خطوة A-D وصلت لها.

S.B.T مشروع L3M-75. أي نسخة معدّلة لازم تحتفظ بإشعارات الحقوق والنسبة والترخيص GPL-3.0-or-later، وما تُقدَّم على أنها إصدار S.B.T الرسمي.

### التحميل
- **S.B.T-Setup.exe**: مثبت Windows.
- **SHA256SUMS.txt**: بصمة التحقق.
- إضافة إلى حزم المودات الأربع الاختيارية، ينزّلها المشغّل عند تثبيت مود من داخله.
- الدعم اختياري عبر Ko-fi: https://ko-fi.com/l3m75

## English

Experimental prerelease v0.1.38 (guard batch, warning/detection only): diagnostics and the benchmark report now detect game-folder proxy mods by name only (for example gta6-arabic.dll in the game root or an Arabic/ folder containing .dll files; no personal paths, nothing executed) and state that native-mods-off does not disable them, because they load from the game folder, outside the mods folders. This follows the owner v0.1.36 Play crash (0xC0000005 with NVIDIA 621.47 + Unlock frame generation on, stack through a game-folder proxy mod). When NVIDIA 621.x + Unlock frame generation + a detected proxy mod are all present, the benchmark report's startup-crash-risk line names the full combination with the one-change-at-a-time test order: (A) Unlock frame generation off, (B) proxy mod temporarily renamed (do not delete it), (C) driver 617.42 or 616.92, (D) ultrawide off. No default, setting, or quality change; the "Experimental: complete compatibility layer" / Engine B master switch stays off by default as in v0.1.37 — compatibility A/B reminder: same scene/route with the switch OFF then ON, compare ms per native frame, 1% low, road/texture completion at driving speed, zero VRAM spill, and no crash; keep it on only if it wins. The four mods packs are attached to the v0.1.38 prerelease with the same verified archives, installing from inside the launcher as before. Stable v0.1.36 remains Latest until the owner A/B verdict. Stable settings, saves and mods preserved; F9/F10 untouched. No FPS claim; report any crash with the benchmark report, driver version, and which A-D step you reached.

S.B.T is an L3M-75 project. Modified versions must retain the copyright, attribution and GPL-3.0-or-later license notices, and must not be presented as an official S.B.T release.

### Download
- **S.B.T-Setup.exe**: Windows installer.
- **SHA256SUMS.txt**: checksum.
- Plus the four optional mods packs, downloaded by the launcher when installing a mod from inside it.
- Optional support via Ko-fi: https://ko-fi.com/l3m75
