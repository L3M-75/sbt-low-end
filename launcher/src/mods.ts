import { icons } from './controls'
import { t } from './i18n'
import { MODS_CATALOG, catalogMatch } from './mods-catalog'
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
  loadReport?: { loaded: number; failed: number; noMods: boolean } | null
}

// Each row is bound to the exact file shown. A rescan or reordering never
// retargets a click to another file at the same position.
export type ModChange =
  | { kind: 'native' | 'vise' }
  | { kind: 'file'; path: string }
  | { kind: 'plugin' | 'script'; name: string }

export interface ModInstallProgress { feature: string; stage: string; percent: number | null }

export function renderMods(list: ModList | undefined, extra: string, nativeOff: boolean, busy: boolean, migrationError = '', installing: ModInstallProgress | null = null) {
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
  // Installed state is exact per item. A feature counts only when its own
  // file is present: its exact native filename, its own extracted hub app
  // (kind 'hub' — a leftover archive never counts), or, for the repair
  // archive feature, its own saved archive. Sibling features and broad
  // filename fragments must not mark an author installed.
  // Compute exact installed state once per render (was rescanned per row).
  const installedIds = new Set<string>()
  for (const mod of MODS_CATALOG) for (const f of mod.features) {
    if (catalogMatch(f, list.mods) || list.community?.some(c =>
      c.feature === f.id && c.kind === (f.control === 'repair' ? 'archive' : 'hub'))) installedIds.add(f.id)
  }
  const featureInstalled = (f: (typeof MODS_CATALOG)[number]['features'][number]) => installedIds.has(f.id)
  // The author's main launcher/app: exact file, or the same hub app
  // extracted under a sibling feature folder by an older build.
  const mainInstalledOf = (mod: (typeof MODS_CATALOG)[number],
    main: (typeof MODS_CATALOG)[number]['features'][number] | undefined) =>
    Boolean(main && (featureInstalled(main) || list.community?.some(c =>
      c.kind === 'hub' && mod.features.some(f => f.id === c.feature &&
        f.install?.archive === main.install?.archive))))
  const authorCard = (mod: (typeof MODS_CATALOG)[number]) => {
    const main = mod.features.find(f => f.id === mod.launcherFeature)
    const side = mod.sideFeatures
      .map(id => mod.features.find(f => f.id === id)).filter(Boolean) as typeof mod.features
    const mainInstalled = mainInstalledOf(mod, main)
    const installed = mainInstalled
    // Main button installs ONLY this author's launcher/app. Side files are
    // separate optional downloads below, never bundled into it.
    const mainButtons = main ? (mainInstalled
      ? `<button type="button" class="btn open-app" data-action="mods-launch-hub" data-feature="${esc(main.id)}" ${busy ? 'disabled' : ''}>${esc(t('Open the mod app'))}</button>`
      : `<button type="button" class="btn install-now" data-action="mods-install" data-feature="${esc(main.id)}" data-install-scope="launcher-only" ${busy ? 'disabled' : ''}>${esc(t(mod.installLabel, mod.author))}</button>`) : ''
    const sideSection = side.length ? `
      <div class="side-files">
        <h4>${esc(t('Optional side files'))}</h4>
        <p class="mod-note">${esc(t('Optional. Install only if you want it; it is not part of the main launcher button.'))}</p>
        ${side.map(f => `<div class="side-file-row">
          <span><bdi>${esc(t(f.label))}</bdi>
            <span class="status-pill ${featureInstalled(f) ? 'is-installed' : 'is-missing'}">${esc(t(featureInstalled(f) ? 'Installed' : 'Not installed'))}</span></span>
          ${featureInstalled(f)
            ? `<button type="button" class="btn open-app" data-action="mods-install" data-feature="${esc(f.id)}" data-install-scope="optional-side-file" ${busy ? 'disabled' : ''}>${esc(t('Reinstall — {0}', t(f.label)))}</button>`
            : `<button type="button" class="btn install-now" data-action="mods-install" data-feature="${esc(f.id)}" data-install-scope="optional-side-file" ${busy ? 'disabled' : ''}>${esc(t('Install now — {0}', t(f.label)))}</button>`}
        </div>`).join('')}
      </div>` : `
      <p class="mod-note">${esc(t('Everything else from {0} is inside his app — no separate side files here.', mod.author))}</p>`
    const cardInstalling = installing && mod.features.some(f => f.id === installing.feature) ? installing : null
    const progressBar = cardInstalling ? `<div class="mod-progress" role="status" aria-live="polite">
        <div class="mod-progress-head"><span class="mod-spinner" aria-hidden="true"></span>
        <strong>${esc(cardInstalling.stage === 'downloading'
          ? t('Downloading mod… {0}%', cardInstalling.percent ?? 0)
          : cardInstalling.stage === 'verifying' ? t('Verifying mod…') : t('Installing mod…'))}</strong></div>
        <div class="mod-progress-track"><div class="mod-progress-fill${cardInstalling.percent == null ? ' is-indeterminate' : ''}"${cardInstalling.percent == null ? '' : ` style="width:${Math.min(100, Math.max(0, cardInstalling.percent))}%"`}></div></div>
      </div>` : ''
    return `<article class="author-card${cardInstalling ? ' is-installing' : ''}" data-author-section="${esc(mod.id)}">
      <header class="author-head">
        <span class="author-badge" aria-hidden="true">${esc(mod.author.trim().charAt(0) || 'S')}</span>
        <div class="author-title">
          <h3><bdi>${esc(mod.author)}</bdi> <span aria-hidden="true">—</span> <bdi>${esc(t(mod.launcherName))}</bdi></h3>
          <p>${esc(t(mod.description))}</p>
          <p>${mod.features.map(f => esc(t(f.label)) + (f.hotkey ? ` <kbd class="hotkey-badge" data-hotkey="${esc(f.hotkey)}" dir="ltr">${esc(f.hotkey)}</kbd>` : '')).join(' · ')}</p>
        </div>
        <span class="status-pill ${installed ? 'is-installed' : 'is-missing'}">${esc(t(installed ? 'Installed' : 'Not installed'))}</span>
      </header>
      <div class="mod-buttons">${mainButtons}</div>
      ${progressBar}
      ${sideSection}
      <p class="mod-note">${esc(t('After installing, open and configure it yourself. Changes apply the next time you play.'))} ${esc(t('In game F12 opens the cars and speedometer menus.'))}${mod.features.some(f => list.community?.some(c => c.feature === f.id && c.kind === 'archive')) ? ' ' + esc(t('Archive saved in the mods folder.')) : ''}</p>
    </article>`
  }
  const catalog = `<section class="mods-catalog" aria-label="${esc(t('Mods list'))}">
      <header class="mods-section-head">
        <span class="mods-eyebrow">MODS</span>
        <h2>${esc(t('Mods list'))}</h2>
        <p>${esc(t('Ready mods by their authors. Install the one you want, then open and configure it yourself.'))}</p>
        <p>${esc(t("Each author has his own section. The main button installs only that author's launcher/app; side files are optional downloads you may install or skip. Launcher updates arrive inside the author's own launcher."))}</p>
      </header>
      <div class="author-cards">${MODS_CATALOG.map(authorCard).join('')}</div>
    </section>`
  const on = list.mods.filter(file => file.enabled && !file.conflict && !file.shadowed).length
  const communityCount = list.community?.length ?? 0
  const scanSummary = `<p class="mod-note" role="status">${esc(t('Scanned {0} mod folder(s): {1} native mod file(s), {2} SBT feature app(s) installed.', list.folders.length, list.mods.length, communityCount))}${list.loadReport ? ' ' + esc(t('Last launch loaded {0} mod(s), {1} failed.', list.loadReport.loaded, list.loadReport.failed)) : ''}</p>`
  const nativeEmpty = !list.mods.length
    ? (communityCount ? t('No native DLL/ASI mods in the scanned folders, but SBT features are installed above.') : t('No native mods found.'))
    : disabled ? t('Mods are off') : t('{0} of {1} mods are on', on, list.mods.length)
  return `<div class="mods-page">
    <div class="page-head">
      <div><h1>${esc(t('Mods list'))}</h1>
        <p>${esc(t('Changes apply the next time you play.'))}</p></div>
      ${row(t('Native mods'), { kind: 'native' }, !disabled, '', list.noMods)}
    </div>
    <div class="mods-stack">
    ${migrationError ? `<div class="callout" role="alert"><p class="callout-text">${esc(t('Old mods clean-reinstall failed; your old files were restored.'))} <bdi>${esc(migrationError)}</bdi></p><div class="mod-buttons"><button type="button" class="btn" data-action="mods-migration-retry">${esc(t('Retry clean reinstall'))}</button><button type="button" class="btn ghost" data-action="mods-migration-dismiss">${esc(t('Dismiss'))}</button></div></div>` : ''}
    ${busy ? `<p class="callout" role="status">${esc(t('Stop the current operation before changing mods.'))}</p>` : ''}
    ${scanSummary}
    ${list.warnings.length ? `<details class="mod-warning"><summary>${esc(t('Check your mod folders.'))}</summary>
      ${list.warnings.map(warning => `<bdi class="mod-path">${esc(warning)}</bdi>`).join('')}</details>` : ''}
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
        <p>${esc(nativeEmpty)}</p></div></div>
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
