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
  const catalog = `<section class="mod-group mods-catalog">
      <div class="mod-folder"><div><strong>${esc(t('Mods list'))}</strong>
        <p>${esc(t('Community mods grouped by creator and project. Download, install and enable from inside the launcher; no manual install.'))}</p></div></div>
      ${MODS_CATALOG.map(mod => `<div class="catalog-mod catalog-creator">
        <div class="mod-folder"><div><strong><bdi>${esc(mod.creator)}</bdi> — <bdi>${esc(t(mod.project))}</bdi></strong>
          <small>${esc(t('by {0}', mod.author))} · <bdi>${esc(mod.source)}</bdi></small>
          <p>${esc(t(mod.description))}</p></div></div>
        ${mod.features.map(feature => {
          const file = catalogMatch(feature, list.mods)
          const hub = list.community?.find(c => c.feature === feature.id)
          // Conflict rules: Arabic (Ryū vs Oden) and mod menus are mutually
          // exclusive — an enabled rival locks this toggle with a clear note.
          const rivalOn = feature.conflictGroup && MODS_CATALOG.some(other =>
            other.features.some(f => f.id !== feature.id && f.conflictGroup === feature.conflictGroup &&
              catalogMatch(f, list.mods)?.enabled))
          const notes = [feature.note ? t(feature.note) : '',
            rivalOn && !file?.enabled ? t('Conflicts with an enabled mod above. Turn that one off first.') : ''].filter(Boolean).join(' ')
          if (!file && hub) {
            // Hub app (.exe) or saved archive: installed, open it from here.
            const action = hub.kind === 'hub'
              ? `<button type="button" class="btn" data-action="mods-launch-hub" data-feature="${esc(feature.id)}" ${busy ? 'disabled' : ''}>${esc(t('Open the mod app'))}</button>`
              : `<small>${esc(t('Archive saved in the mods folder.'))}</small>`
            return `<div class="mod-row"><span><bdi>${esc(t(feature.label))}</bdi><small>${esc(t('Installed'))}${notes ? ' · ' + esc(notes) : ''}</small></span>${action}</div>`
          }
          if (!file) {
            const action = feature.install
              ? `<button type="button" class="btn" data-action="mods-install" data-feature="${esc(feature.id)}" ${busy ? 'disabled' : ''}>${esc(t('Download, install & enable'))} v${esc(feature.install.version)}</button>`
              : `<small>${esc(t('Install source is being prepared'))}</small>`
            return `<div class="mod-row"><span><bdi>${esc(t(feature.label))}</bdi><small>${esc(t('Not installed'))}${notes ? ' · ' + esc(notes) : ''}</small></span>${action}</div>`
          }
          if (feature.control === 'language') {
            return `<div class="mod-row"><span><bdi>${esc(t(feature.label))}</bdi><small>${esc(t('Installed'))}${notes ? ' · ' + esc(notes) : ''}</small></span>
              <span class="mod-buttons">
                <button type="button" class="btn ${file.enabled ? '' : 'ghost'}" data-action="mods-language" data-feature="${esc(feature.id)}" data-lang="ar" ${busy || file.conflict || (rivalOn && !file.enabled) ? 'disabled' : ''}>عربي</button>
                <button type="button" class="btn ${file.enabled ? 'ghost' : ''}" data-action="mods-language" data-feature="${esc(feature.id)}" data-lang="en" ${busy || file.conflict ? 'disabled' : ''}>English</button>
              </span></div>`
          }
          return row(t(feature.label), { kind: 'file', path: file.path }, file.enabled,
            file.conflict ? conflict : [t('Installed'), notes].filter(Boolean).join(' · '),
            file.conflict || Boolean(rivalOn && !file.enabled))
        }).join('')}
      </div>`).join('')}
    </section>`
  const on = list.mods.filter(file => file.enabled && !file.conflict && !file.shadowed).length
  return `<div class="mods-page">
    <div class="page-head">
      <div><h1>${esc(t('Mods list'))}</h1>
        <p>${esc(t('Changes apply the next time you play.'))}</p></div>
      ${row(t('Native mods'), { kind: 'native' }, !disabled, '', list.noMods)}
    </div>
    <div class="page-cols"><div class="page-main mod-list">
    ${busy ? `<p class="callout" role="status">${esc(t('Stop the current operation before changing mods.'))}</p>` : ''}
    ${list.warnings.length ? `<details class="mod-warning"><summary>${esc(t('Check your mod folders.'))}</summary>
      ${list.warnings.map(warning => `<bdi class="mod-path">${esc(warning)}</bdi>`).join('')}</details>` : ''}
    ${catalog}
    <section class="mod-group native-mods${disabled ? ' is-off' : ''}">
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
    <aside class="side-card">
      <h2>${esc(t('Add your own mod'))}</h2>
      <p>${esc(t('Only add mods you trust.'))} ${esc(t('Import a .dll or .asi file into the mods folder.'))}</p>
      <button type="button" class="btn" id="mods-import" data-action="mods-import" ${busy ? 'disabled' : ''}>${esc(t('Add your own mod'))}</button>
      ${list.folders.some(dir => dir.default) ? openButton('default', t('Open mods folder')) : ''}
      ${refresh}
    </aside></div>
  </div>`
}
