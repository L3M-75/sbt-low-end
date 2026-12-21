// Local release history shown inside the launcher. Keep in step with
// CHANGELOG.md; no external download links belong here.
export interface ReleaseEntry {
  version: string
  en: string[]
  ar: string[]
}

export const releaseHistory: ReleaseEntry[] = [
  {
    version: '0.1.3',
    en: [
      'New Potato preset, lighter than Ultra Low, for the weakest supported cards: 1280×720, Performance upscaling, quarter textures, 40% draw, 20% density, 30 FPS cap, frame generation off.',
      'Honest support limits: GTX, RDNA 1 and older AMD, and Intel cards have no supported compatibility path in this build, and the launcher now says so plainly instead of promising support.',
    ],
    ar: [
      'بريست جديد «وضع البطاطس» أخف من Ultra Low لأضعف الكروت المدعومة: 1280×720، رفع دقة Performance، ربع الخامات، رسم 40%، كثافة 20%، حد 30 إطارًا، وتوليد الإطارات متوقف.',
      'حدود دعم صريحة: كروت GTX وRDNA 1 والأقدم من AMD وIntel لا تملك مسار توافق مدعوماً في هذا البيلد، واللانشر يقول ذلك بوضوح بدل وعد كاذب.',
    ],
  },
  {
    version: '0.1.2',
    en: [
      'Performance and input fixes adapted from the newest upstream testing line: less lock and shadow-scan work on the CPU, streaming pressure that recovers gradually instead of staying stuck, and mouse-wheel presses that no longer queue up when you reverse direction.',
      'Rebinding a key in F10 keeps your on-foot layout, and in-game Default settings survive profile switches and exports.',
      'Settings search and scrolling are smoother: fast typing is coalesced instead of redrawing the whole list per keystroke, and off-screen rows skip rendering work.',
      'Dropdowns are now themed black-and-red menus with smooth opening, full keyboard navigation, and type-to-search, instead of plain system lists. Long localized inspector button labels wrap inside their panel.',
      'The in-game F9 and F10 overlays are now Arabic by default, with correct joined letters and right-to-left layout. An English | العربية switch inside both overlays changes both together and remembers your choice.',
      'Balanced 2060 Super is lighter after a real 23 FPS test: draw distance 50% and crowd/traffic density 30% to cut CPU load toward a stable 30 FPS.',
    ],
    ar: [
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
