# S.B.T {{VERSION}}

## العربية

تحديث عادي إلى v0.1.21 يظهر داخل المشغّل، دفعة جديدة من بنود المواصفات: تقرير القياس صار يحكم على عيّنته بنفسه — قصيرة جدًا (أقل من 60 ثانية قياس أو 30 نافذة) أو صالحة أو ممتازة (5 دقائق قياس و100 نافذة فأكثر) — عشان ما يتغيّر أي preset بناءً على ثواني لعب، ومعه عدد التقطيعات الشديدة (أكثر من 100ms) بالدقيقة. والمشغّل صار أخف أثناء اللعب وأثناء تحضير الشيدر: سطور السجل تنفحص بطريقة رخيصة أولًا قبل أي تحليل، وشغل تغيير حجم النافذة يتجمّع في إطار واحد بدل ما يشتغل مع كل حدث سحب. حزم المودات الأربع مرفقة على إصدار v0.1.21، وتحديثات برنامج Mohammed الأخيرة توصلك داخل برنامجه نفسه. إعداداتك وحفظك وموداتك محفوظة، وما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي. جرّب: العب دقيقتين على الأقل ثم انسخ تقرير القياس وشوف سطر جودة القياس، واسحب حافة النافذة وكبّرها وصغّرها وتأكد إن الحجم والمقياس يضبطون.

### التحميل
- **S.B.T-Setup.exe**: مثبت Windows.
- **SHA256SUMS.txt**: بصمة التحقق.
- إضافة إلى حزم المودات الأربع الاختيارية، ينزّلها المشغّل عند تثبيت مود.
- الدعم اختياري عبر Ko-fi: https://ko-fi.com/l3m75

## English

A normal in-launcher update to v0.1.21, another spec batch: the benchmark report now judges its own sample — too short (under 60 measured seconds or 30 windows), usable, or good (5+ measured minutes and 100+ windows) — so no preset gets changed based on a few seconds of play, and severe hitch windows (>100 ms) per measured minute are reported. The launcher is lighter while you play and while shaders prepare: log lines get a cheap marker check before any parsing, and window-resize work coalesces into one animation frame instead of firing per drag event. The four mods packs are attached to the v0.1.21 release, and Mohammed's latest program updates arrive inside his own program. Settings, saves and mods preserved; no setting or preset changed; F9/F10 untouched. Please test: play at least two minutes, copy the benchmark report and check the measurement-quality line; drag the window edge and maximize/restore to confirm size and scale settle correctly.

### Download
- **S.B.T-Setup.exe**: Windows installer.
- **SHA256SUMS.txt**: checksum.
- Plus the four optional mods packs, downloaded by the launcher when installing a mod.
- Optional support via Ko-fi: https://ko-fi.com/l3m75
