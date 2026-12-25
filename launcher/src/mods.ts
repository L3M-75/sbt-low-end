import { icons } from './controls'
import { t } from './i18n'
import { MODS_CATALOG, catalogMatch } from './mods-catalog'
import { renderOnlineSection } from './online'
import { esc, renderSwitch } from './ui'

type ModFile = { name: string; enabled: boolean; conflict: boolean }
type NativeMod = ModFile & { path: string; folder: string; shadowed: boolean; viaViceHook: boolean }
type Vise = {
  enabled: boolean; canToggle: boolean; pluginsDir: string; scriptsDir: string
  watch: boolean; plugins: ModFile[]; scripts: ModFile[]
}
export interface ModList {
  folders: { path: string; exists: boolean; default: boolean; fromEnv: boolean }[]
  mods: NativeMod[]
  noMods: boolean
  warnings: string[]
  vise: Vise | null
  // Catalog hubs/archives installed under mods/community/<feature>/.
  community?: { feature: string; path: string; kind: string }[]
}

// Each row is bound to the exact file shown. A rescan or reordering never
// retargets a click to another file at the same position.
export type ModChange =
  | { kind: 'native' | 'vise' }
  | { kind: 'file'; path: string }
  | { kind: 'plugin' | 'script'; name: string }

export function renderMods(list: ModList | undefined, extra: string, nativeOff: boolean, busy: boolean) {
  const refresh = `<button type="button" class="btn" id="mods-refresh" data-action="mods-refresh">${icons.refresh}${esc(t('Refresh'))}</button>`
  if (!list) return refresh
  const openButton = (kind: string, label: string, style = '') =>
    `<button type="button" class="btn ${style}" data-action="mods-open" data-folder="${kind}" id="mods-open-${kind}">${icons.folder}${esc(label)}</button>`
  function folder(kind: string, path: string, title: string) {
    return `<div class="mod-folder">
      <div><strong>${esc(title)}</strong><bdi class="mod-path" dir="ltr">${esc(path)}</bdi></div>
      ${openButton(kind, t('Open folder'), 'ghost')}
    </div>`
  }
  function row(label: string, change: ModChange, checked: boolean, note = '', locked = false) {
    const key = encodeURIComponent(JSON.stringify(change))
    const path = change.kind === 'file' ? change.path : ''
    return `<label class="mod-row"${path ? ` title="${esc(path)}"` : ''}><span><bdi>${esc(label)}</bdi>${note ? `<small>${esc(note)}</small>` : ''}</span>
      ${renderSwitch('mod', key, label, checked, busy || locked)}</label>`
  }
  const disabled = nativeOff || list.noMods
  const paused = t('Inactive')
  const conflict = t('File conflict')
  const native = list.folders.map(dir => {
    const kind = dir.default ? 'default' : 'extra'
    const title = dir.default ? t('Mods folder') : t('Extra mods folder')
    const files = list.mods.filter(file => file.folder === dir.path)
    // The side panel opens the default folder, so its files need no heading.
    return (dir.default ? '' : folder(kind, dir.path, title)) + files.map(file => {
      const note = file.conflict ? conflict : file.shadowed ? t('Duplicate name') : disabled ? paused : file.viaViceHook ? 'ViceHook' : ''
      return row(file.name, { kind: 'file', path: file.path }, file.enabled, note, file.conflict)
    }).join('')
  }).join('')
  const vise = list.vise
  function group(kind: 'plugin' | 'script', path: string, files: ModFile[]) {
    const title = kind === 'plugin' ? t('Plugins') : t('Scripts')
    const inactive = !vise?.enabled || (kind === 'script' &&
      !vise.plugins.some(file => file.enabled && file.name.toLowerCase() === 'vise-luau.asi'))
    return folder(kind + 's', path, title) + files.map(file =>
      row(file.name, { kind, name: file.name }, file.enabled, file.conflict ? conflict : inactive ? paused : '', file.conflict),
    ).join('')
  }
  const visePanel = vise ? `
    <section class="mod-group">
      ${row('VISE', { kind: 'vise' }, vise.enabled, vise.canToggle ? '' : t('Check the VISE installation.'), !vise.canToggle)}
      ${group('plugin', vise.pluginsDir, vise.plugins)}
      ${group('script', vise.scriptsDir, vise.scripts)}
      ${vise.scripts.length ? `<p class="mod-note">${esc(t('Scripts require vise-luau.asi.'))} ${vise.watch ? '' : esc(t('Live reload is off.'))}</p>` : ''}
    </section>` : ''
  const featureRow = (feature: (typeof MODS_CATALOG)[number]['features'][number]) => {

    const file = catalogMatch(feature, list.mods)
    const hub = list.community?.find(c => c.feature === feature.id)
    const rivalOn = feature.conflictGroup && MODS_CATALOG.some(other =>
      other.features.some(f => f.id !== feature.id && f.conflictGroup === feature.conflictGroup &&
        catalogMatch(f, list.mods)?.enabled))
    const notes = [file?.conflict ? conflict : '', feature.note ? t(feature.note) : '',
      rivalOn && !file?.enabled ? t('Conflicts with an enabled mod above. Turn that one off first.') : ''].filter(Boolean).join(' ')
    const installed = Boolean(file || hub)
    const hotkey = feature.hotkey ? `<kbd class="hotkey-badge" dir="ltr" title="${esc(t('Press {0} in the launcher to open or enable this mod.', feature.hotkey))}">${esc(feature.hotkey)}</kbd>` : ''
    const status = `<span class="status-pill ${installed ? 'is-installed' : 'is-missing'}">${esc(t(installed ? 'Installed' : 'Not installed'))}</span>`
    const body = (action: string) => `<li class="catalog-feature"${feature.hotkey ? ` data-hotkey="${esc(feature.hotkey)}"` : ''}>
        <div class="feature-main">
          <div class="feature-name"><strong><bdi>${esc(t(feature.label))}</bdi></strong>${hotkey}${status}</div>
          ${notes ? `<p class="feature-note">${esc(notes)}</p>` : ''}
        </div>
        <div class="feature-action">${action}</div>
      </li>`
    if (!file && hub) {
      const repair = feature.install && ['mohammed-merged', 'mohammed-cars'].includes(feature.id)
        ? `<button type="button" class="btn ghost" data-action="mods-install" data-feature="${esc(feature.id)}" ${busy ? 'disabled' : ''}>${esc(t('Install / repair in mods folder'))}</button>` : ''
      const action = hub.kind === 'hub'
        ? `<span class="mod-buttons"><button type="button" class="btn" data-action="mods-launch-hub" data-feature="${esc(feature.id)}" ${busy ? 'disabled' : ''}>${esc(t('Open the mod app'))}</button>${repair}</span>`
        : `<small>${esc(t('Archive saved in the mods folder.'))}</small>`
      return body(action)
    }
    if (!file) {
      const action = feature.install
        ? `<button type="button" class="btn" data-action="mods-install" data-feature="${esc(feature.id)}" ${busy ? 'disabled' : ''}>${esc(t('Download, install & enable'))} v${esc(feature.install.version)}</button>`
        : `<small>${esc(t('Install source is being prepared'))}</small>`
      return body(action)
    }
    if (feature.control === 'language') {
      return body(`<span class="mod-buttons">
          <button type="button" class="btn ${file.enabled ? '' : 'ghost'}" data-action="mods-language" data-feature="${esc(feature.id)}" data-lang="ar" ${busy || file.conflict || (rivalOn && !file.enabled) ? 'disabled' : ''}>عربي</button>
          <button type="button" class="btn ${file.enabled ? 'ghost' : ''}" data-action="mods-language" data-feature="${esc(feature.id)}" data-lang="en" ${busy || file.conflict ? 'disabled' : ''}>English</button>
        </span>`)
    }
    const key = encodeURIComponent(JSON.stringify({ kind: 'file', path: file.path }))
    return body(renderSwitch('mod', key, t(feature.label), file.enabled,
      busy || file.conflict || Boolean(rivalOn && !file.enabled)))
  }
  const allFeatures = MODS_CATALOG.flatMap(m => m.features)
  const installedCount = allFeatures.filter(f => catalogMatch(f, list.mods) || list.community?.some(c => c.feature === f.id)).length
  const catalog = `<section class="mods-catalog" aria-label="${esc(t('Mods list'))}">
      <header class="mods-section-head">
        <span class="mods-eyebrow">MODS</span>
        <h2>${esc(t('Mods list'))}</h2>
        <p>${esc(t('One SBT mod combining every feature below. Install, open and toggle each feature from inside the launcher; in game press F12 for the mod menus.'))}</p>
        <p class="hotkey-note">${esc(t('In the launcher only: F1 arabization · F3 cars · F4 handling. In game: F12 opens the cars and speedometer menus; F5-F11 are S.B.T layer keys (F9/F10 overlays). The arabization apps must be opened and installed from inside the app.'))}</p>
      </header>
      <article class="author-card sbt-unified">
        <header class="author-head">
          <span class="author-badge" aria-hidden="true">S</span>
          <div class="author-title">
            <h3><bdi>SBT</bdi> <span aria-hidden="true">—</span> <bdi>${esc(t('Unified mod'))}</bdi></h3>
            <p>${esc(t('All mods in one place: choose what to turn on or off. Changes apply the next time you play.'))}</p>
          </div>
          <span class="author-count">${installedCount}/${allFeatures.length}</span>
        </header>
        <nav class="sbt-hub-nav" aria-label="SBT">${MODS_CATALOG.map(mod => `<a href="#sbt-hub-${esc(mod.id)}">${esc(t(mod.project))}</a>`).join('')}<a href="#sbt-hub-guide">${esc(t('SBT mod guide'))}</a></nav>
        <p class="mod-note">${esc(t('SBT hub: install, open, edit and toggle every feature here. Hub and feature updates arrive with SBT releases — check for updates in the launcher.'))}</p>
        <div class="mod-buttons sbt-unified-actions">
          <button type="button" class="btn" data-action="mods-install-all" ${busy ? 'disabled' : ''}>${esc(t('Install all'))}</button>
          <button type="button" class="btn ghost" data-action="mods-toggle-all" data-enabled="true" ${busy ? 'disabled' : ''}>${esc(t('Enable all'))}</button>
          <button type="button" class="btn ghost" data-action="mods-toggle-all" data-enabled="false" ${busy ? 'disabled' : ''}>${esc(t('Disable all'))}</button>
        </div>
        ${MODS_CATALOG.map(mod => `<section class="sbt-feature-group" id="sbt-hub-${esc(mod.id)}">
          <h4><bdi>${esc(t(mod.project))}</bdi></h4>
          <ul class="feature-list">${mod.features.map(featureRow).join('')}</ul>
        </section>`).join('')}
      </article>
      <details class="sbt-guide" id="sbt-hub-guide">
        <summary>${esc(t('SBT mod guide'))}</summary>
        <div dir="rtl" lang="ar">
          <h4>كيف تشغّل مود SBT؟</h4>
          <ol>
            <li>من قائمة المودات اضغط «تثبيت الكل» مرة وحدة، أو ثبّت كل ميزة لحالها بزر «تحميل وتثبيت وتشغيل».</li>
            <li>شغّل أو طفّ أي ميزة بالمفتاح اللي جنبها، أو «تشغيل الكل» / «إيقاف الكل». التغيير يطبق المرة الجاية اللي تدخل فيها اللعبة.</li>
            <li>برامج التعريب: اضغط «افتح برنامج المود» وثبّت التعريب من داخل البرنامج نفسه، بعدين ادخل اللعبة.</li>
            <li>داخل اللعبة اضغط <bdi dir="ltr">F12</bdi> لفتح قوائم المودات (السيارات وعدّاد السرعة والوزنية). <bdi dir="ltr">F9</bdi> و<bdi dir="ltr">F10</bdi> للأوفرلاي، و<bdi dir="ltr">F5–F11</bdi> مفاتيح طبقة SBT.</li>
            <li>في المشغّل: <bdi dir="ltr">F1</bdi> التعريب، <bdi dir="ltr">F3</bdi> السيارات، <bdi dir="ltr">F4</bdi> الوزنية — تفتح أو تشغّل الميزة بسرعة.</li>
          </ol>
          <h4>شرح الميزات</h4>
          <ul>
            <li><b>الأونلاين:</b> اختر السيرفر من قسم الأونلاين في المشغّل، واختر Story Mode أو Online هناك أو من قسم الأونلاين في قائمة F12 داخل اللعبة. الاختيار ينحفظ ويطبق التشغيل الجاي، وفعّل ميزة الأونلاين من القائمة.</li>
            <li><b>التعريب:</b> لغة اللعبة عربي/English، البيوت (بيوت وأثاث وحيوانات وكراجات)، المتجر، وسيارات الشوارع.</li>
            <li><b>التعريب والأدوات:</b> التعريب والقائمة، الأونلاين حتى 30 لاعب، توليد الإطارات FG (قد يأثر على الأداء)، الخريطة، والمصارعة. خيارا التعريب ما يشتغلون مع بعض — اختر واحد.</li>
            <li><b>الوزنية وعدّاد السرعة:</b> الوزنية، عدّاد السرعة بثلاثة أشكال يتبدل بـ<bdi dir="ltr">F12</bdi>، حالة النشاط، والإصلاح.</li>
            <li><b>السيارات:</b> قائمة وتخصيص سيارات (ألوان وقطع وتضبيط)، قائمتها داخل اللعبة بـ<bdi dir="ltr">F12</bdi>.</li>
          </ul>
          <h4>إعدادات ونصائح</h4>
          <ul>
            <li>إذا ميزة ما اشتغلت: اضغط «تثبيت/إصلاح» إن ظهر، تأكد إنها مشغّلة، وسكّر اللعبة وافتحها من جديد.</li>
            <li>تقدر تضيف مودك الخاص من قسم «أضف مودًا من عندك» (ملف dll أو asi) ويظهر في القائمة تحت.</li>
            <li>كل الميزات داخل مود SBT واحد وبأسماء وظيفتها. تحديثات مركز SBT وميزاته توصل مع إصدارات SBT — افحص التحديثات من المشغّل.</li>
          </ul>
        </div>
      </details>
    </section>`
  const on = list.mods.filter(file => file.enabled && !file.conflict && !file.shadowed).length
  return `<div class="mods-page">
    <div class="page-head">
      <div><h1>${esc(t('Mods list'))}</h1>
        <p>${esc(t('Changes apply the next time you play.'))}</p></div>
      ${row(t('Native mods'), { kind: 'native' }, !disabled, '', list.noMods)}
    </div>
    <div class="mods-stack">
    ${busy ? `<p class="callout" role="status">${esc(t('Stop the current operation before changing mods.'))}</p>` : ''}
    ${list.warnings.length ? `<details class="mod-warning"><summary>${esc(t('Check your mod folders.'))}</summary>
      ${list.warnings.map(warning => `<bdi class="mod-path">${esc(warning)}</bdi>`).join('')}</details>` : ''}
    ${renderOnlineSection(busy)}
    ${catalog}
    <section class="mods-panel add-own">
      <header class="mods-section-head compact"><span class="mods-eyebrow">+</span><h2>${esc(t('Add your own mod'))}</h2>
      <p>${esc(t('Only add mods you trust.'))} ${esc(t('Import a .dll or .asi file into the mods folder.'))}</p></header>
      <div class="mod-buttons add-own-actions">
        <button type="button" class="btn" id="mods-import" data-action="mods-import" ${busy ? 'disabled' : ''}>${esc(t('Add your own mod'))}</button>
        ${list.folders.some(dir => dir.default) ? openButton('default', t('Open mods folder')) : ''}
        ${refresh}
      </div>
    </section>
    <section class="mods-panel native-mods${disabled ? ' is-off' : ''}">
      <div class="mod-folder"><div><strong>${esc(t('Native mods'))}</strong>
        <p>${esc(!list.mods.length ? t('No native mods found.') : disabled ? t('Mods are off') : t('{0} of {1} mods are on', on, list.mods.length))}</p></div></div>
      ${list.folders.length ? native : `<p class="mod-note">${esc(t('Check the game folder and S.B.T core in Settings → Launcher → Folders.'))}</p>`}
    </section>
    ${visePanel}
    <div class="mod-folder extra-folder">
      <div><strong>${esc(t('Extra mods folder'))}</strong>
        <p>${esc(t('Optional. Mods here load first.'))}</p>
        ${extra && !list.folders.some(f => f.path === extra) ? `<bdi class="mod-path" dir="ltr">${esc(extra)}</bdi>` : ''}
      </div>
      <div class="mod-buttons">
        ${extra ? `<button type="button" id="mods-clear" class="btn ghost" data-action="mods-clear" ${busy ? 'disabled' : ''}>${esc(t('Clear'))}</button>` : ''}
        <button type="button" id="mods-browse" class="btn" data-action="mods-browse" ${busy ? 'disabled' : ''}>${esc(t('Browse'))}</button>
      </div>
    </div>
    <div class="mod-folder"><p>${esc(t('Check Logs for mods that failed to load.'))}</p>
      <button type="button" class="btn" data-tab="Logs">${esc(t('Logs'))}</button></div>
    </div>
    </div>
  </div>`
}
