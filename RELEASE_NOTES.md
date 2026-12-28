# S.B.T {{VERSION}}

## العربية

تحديث عادي إلى v0.1.24 يظهر داخل المشغّل. الجديد قياسات أعمق بدون أي تغيير إعدادات: تقرير القياس صار يوضح متوسط زمن الإطار مقابل الوسيط، وانتشار p25/p75 ‏(IQR)، وحصة زمن التقطيع الشديد وأطول سلسلة تقطيع شديد ورا بعض، وأطول فترة لعب بدون تقطيع، وانحراف ذيل p99 بين نصفي الجلسة — عشان جلسة تسوء أسوأ نوافذها مع الوقت ما تضيع بالمتوسط. ويوضح بعد اكتمال القياس نفسه (تغطية أطول إطار وتغطية الجلسة المقاسة)، ونسبة الشيدر المترجم جديدًا وعائد الـ pipelines لكل عنصر، واستخدام ميزانية VRAM. والمشغّل أخف: فحص سطور القياس أثناء اللعب صار أرخص. حزم المودات الأربع مرفقة على إصدار v0.1.24 بنفس الملفات المتحقق منها. إعداداتك وحفظك وموداتك محفوظة، وما تغيّر أي إعداد أو preset، وF9/F10 مثل ما هي. جرّب: حدّث من داخل المشغّل، العب دقيقتين على الأقل ثم انسخ تقرير القياس وشوف أسطر المتوسط/الانتشار وحصة التقطيع الشديد وأطول فترة بدون تقطيع وانحراف الذيل واكتمال القياس.

### التحميل
- **S.B.T-Setup.exe**: مثبت Windows.
- **SHA256SUMS.txt**: بصمة التحقق.
- إضافة إلى حزم المودات الأربع الاختيارية، ينزّلها المشغّل عند تثبيت مود.
- الدعم اختياري عبر Ko-fi: https://ko-fi.com/l3m75

## English

A normal in-launcher update to v0.1.24. Deeper measurement only, no settings changed: the benchmark report now shows mean vs median window frame time, p25/p75 spread (IQR), severe hitch time share and the longest severe run, the longest hitch-free run, and p99 tail drift between session halves — so a session whose worst windows degrade over time is not averaged away. It also states measurement completeness (longest-frame coverage and measured session coverage), shader newly-translated rate and pipeline yield per processed entry, and VRAM budget use. The launcher is lighter too: present-line parsing while playing is cheaper. The four mods packs are attached to the v0.1.24 release with the same verified archives. Settings, saves and mods preserved; no setting or preset changed; F9/F10 untouched. Please test: update inside the launcher, play at least two minutes, copy the benchmark report and check the mean/spread, severe-share, hitch-free-run, tail-drift and completeness lines.

### Download
- **S.B.T-Setup.exe**: Windows installer.
- **SHA256SUMS.txt**: checksum.
- Plus the four optional mods packs, downloaded by the launcher when installing a mod.
- Optional support via Ko-fi: https://ko-fi.com/l3m75
