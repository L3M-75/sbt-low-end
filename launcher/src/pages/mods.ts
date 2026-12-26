import { setNotice } from '../feedback'
import { t } from '../i18n'
import { renderMods, type ModChange, type ModInstallProgress, type ModList } from '../mods'
import { MODS_CATALOG, catalogMatch } from '../mods-catalog'
import { saveConfig } from '../persistence'
import { el, isBusyProcess } from '../render'
import { state } from '../state'
import { type Page, views } from '../views'
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { open } from '@tauri-apps/plugin-dialog'

function modsLocked(): boolean {
  return state.modsBusy || isBusyProcess() || state.stopping || state.runtimeBusy || state.updateInstalling
}

// One-time v0.1.18 clean-reinstall of old-version mods (backend flag
// makes it run once; failure restores old files and offers retry/dismiss).
let migrationChecked = false
let migrationError = ''
async function runMigration(): Promise<void> {
  const report = await invoke<{ ran: boolean; removed: string[]; reinstalled: string[] }>(
    'migrate_mods', { config: state.config })
  migrationError = ''
  if (report.ran && report.reinstalled.length)
    setNotice(t('Old mods were cleaned and reinstalled correctly: {0}', report.reinstalled.join(', ')))
}

let modsRefreshInFlight: Promise<void> | null = null
let modsRefreshedAt = 0
let installing: ModInstallProgress | null = null
let progressWired = false

function wireInstallProgress(): void {
  if (progressWired) return
  progressWired = true
  void listen<ModInstallProgress>('mods-progress', ({ payload }) => {
    installing = payload
    if (state.tab === 'Mods') views.renderPane()
  }).catch(() => { progressWired = false })
}

// Focus/tab switches used to rescan the disk every time (slow list).
// Reuse a fresh scan for a few seconds and dedupe overlapping refreshes;
// explicit Refresh and post-change refreshes always force a rescan.
async function refreshMods(force = false): Promise<void> {
  if (modsRefreshInFlight) return modsRefreshInFlight
  if (!force && state.mods && Date.now() - modsRefreshedAt < 4000) return
  modsRefreshInFlight = doRefreshMods().finally(() => { modsRefreshInFlight = null })
  return modsRefreshInFlight
}

async function doRefreshMods(): Promise<void> {
  const id = ++state.modsRequest
  const root = state.config.paths.larpExe
  const extra = state.config.paths.modsDir
  try {
    if (!migrationChecked) {
      migrationChecked = true
      try { await runMigration() } catch (error) { migrationError = String(error) }
    }
    const next = await invoke<ModList>('list_mods', { config: state.config })
    if (id !== state.modsRequest || root !== state.config.paths.larpExe || extra !== state.config.paths.modsDir) return
    state.mods = next
    modsRefreshedAt = Date.now()
    if (state.tab === 'Mods') views.renderPane()
  } catch (error) {
    if (id === state.modsRequest && state.tab === 'Mods') setNotice(error, true)
  }
}

async function changeMods(action: () => Promise<unknown>): Promise<void> {
  if (modsLocked()) { views.renderPane(); return }
  state.modsBusy = true
  ++state.modsRequest
  const focusId = document.activeElement?.id
  if (state.tab === 'Mods') views.renderPane()
  try {
    await action()
  } catch (error) {
    setNotice(error, true)
  } finally {
    state.modsBusy = false
    installing = null
    state.runtimeAuto?.settled()
    await refreshMods(true)
    if (state.tab === 'Mods' && focusId && document.activeElement === document.body) el(focusId)?.focus({ preventScroll: true })
  }
}

async function setMod(change: ModChange, enabled: boolean): Promise<void> {
  switch (change.kind) {
    case 'native': {
      const previous = state.config.launch.disableNativeMods
      state.config.launch.disableNativeMods = !enabled
      try { await saveConfig('Native mods') }
      catch (error) { state.config.launch.disableNativeMods = previous; throw error }
      break
    }
    case 'file':
      await invoke('toggle_mod', { config: state.config, path: change.path, enabled })
      break
    case 'vise':
      await invoke('toggle_vise', { config: state.config, enabled })
      break
    case 'plugin':
    case 'script':
      await invoke('toggle_vise_item', { config: state.config, kind: change.kind, name: change.name, enabled })
  }
}

async function chooseModFolder(clear: boolean): Promise<void> {
  const old = state.config.paths.modsDir
  const selected = clear ? '' : await open({ directory: true, multiple: false, defaultPath: old || undefined })
  if (typeof selected !== 'string') return
  state.config.paths.modsDir = selected ? await invoke<string>('check_mods_dir', { config: state.config, path: selected }) : ''
  try { await saveConfig('Extra mods folder') }
  catch (error) { state.config.paths.modsDir = old; throw error }
}

function renderModsPage(): string {
  wireInstallProgress()
  return renderMods(state.mods, state.config.paths.modsDir, state.config.launch.disableNativeMods, modsLocked(), migrationError, installing)
}

// Launcher-only F1/F3/F4 open/enable the matching mod (F2 and F5-F11 are
// fixed in-game layer keys). Ignored while typing or with modifiers held.
let hotkeysWired = false
function wireModHotkeys(): void {
  if (hotkeysWired) return
  hotkeysWired = true
  document.addEventListener('keydown', event => {
    if (state.tab !== 'Mods' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    if (!/^F[134]$/.test(event.key)) return
    const target = event.target as HTMLElement | null
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && target.getAttribute('type') !== 'checkbox') return
    const row = document.querySelector<HTMLElement>(`.mods-page [data-hotkey="${event.key}"]`)
    if (!row) return
    event.preventDefault()
    row.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const control = row.querySelector<HTMLButtonElement | HTMLInputElement>(
      'button[data-action="mods-launch-hub"]:enabled, button[data-action="mods-install"]:enabled, input[type="checkbox"]:enabled, button:enabled')
    control?.click()
    if (!control) row.querySelector<HTMLElement>('button, input')?.focus()
  })
}

function wireModKeys(): void {
  wireModHotkeys()
  for (const row of document.querySelectorAll<HTMLElement>('.mods-page .mod-row')) {
    row.onkeydown = event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault()
        row.querySelector('input')?.click()
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        const controls = [...document.querySelectorAll<HTMLInputElement>('.mods-page [data-mod]:enabled')]
        const index = controls.indexOf(event.target as HTMLInputElement)
        controls[(index + (event.key === 'ArrowUp' ? -1 : 1) + controls.length) % controls.length]?.focus()
      }
    }
  }
}

const modsPage: Page = {
  render: renderModsPage, restoreFocus: true, mounted: wireModKeys,
}

async function runModAction(name: string, triggerBtn?: HTMLButtonElement): Promise<void> {
  switch (name) {
    case 'mods-refresh':
      await refreshMods(true)
      break
    case 'mods-migration-retry':
      await changeMods(async () => { await runMigration() })
      break
    case 'mods-migration-dismiss':
      await changeMods(async () => {
        await invoke('dismiss_mods_migration', { config: state.config })
        migrationError = ''
      })
      break
    case 'mods-open':
      await invoke('open_mods_folder', { config: state.config, kind: triggerBtn?.dataset.folder })
      break
    case 'mods-clear':
    case 'mods-browse':
      await changeMods(() => chooseModFolder(name === 'mods-clear'))
      break
    case 'mods-install':
      // One click: download from the author's stable source, install into
      // the mods folder and enable — no manual download or file copying.
      // Hub mods (.exe) install under mods/community/ and open from the list.
      installing = { feature: triggerBtn?.dataset.feature ?? '', stage: 'downloading', percent: 0 }
      await changeMods(async () => {
        await invoke('install_catalog_mod', { config: state.config, feature: triggerBtn?.dataset.feature })
        setNotice(t('Installed. Use the button beside the mod to open or enable it.'))
      })
      break
    case 'mods-launch-hub':
      // The notice sits at the top of a long page; without scrolling to it
      // a hub that failed (or opened) looked like the button did nothing.
      await changeMods(async () => {
        try {
          await invoke('launch_catalog_hub', { config: state.config, feature: triggerBtn?.dataset.feature })
          setNotice(t('Mod app opened. Install or enable the mod inside it, then start the game.'))
        } catch (error) {
          setNotice(error, true)
        }
        el('notice')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      })
      break
    case 'mods-install-all':
      // Unified SBT mod: install every missing feature once per archive;
      // hub features share one archive, so dedupe by archive name.
      await changeMods(async () => {
        const seen = new Set<string>()
        for (const feature of MODS_CATALOG.flatMap(m => m.features)) {
          if (!feature.install || seen.has(feature.install.archive)) continue
          seen.add(feature.install.archive)
          const installed = state.mods && (catalogMatch(feature, state.mods.mods) ||
            state.mods.community?.some(c => c.feature === feature.id))
          if (!installed) await invoke('install_catalog_mod', { config: state.config, feature: feature.id })
        }
        setNotice(t('Installed. Use the button beside the mod to open or enable it.'))
      })
      break
    case 'mods-toggle-all': {
      const enabled = triggerBtn?.dataset.enabled === 'true'
      await changeMods(async () => {
        const done = new Set<string>()
        for (const feature of MODS_CATALOG.flatMap(m => m.features)) {
          const file = state.mods ? catalogMatch(feature, state.mods.mods) : undefined
          if (!file || file.conflict || done.has(file.path) || file.enabled === enabled) continue
          // Never enable both sides of a conflict group (e.g. two arabizations).
          if (enabled && feature.conflictGroup && MODS_CATALOG.some(m => m.features.some(f =>
            f.id !== feature.id && f.conflictGroup === feature.conflictGroup &&
            state.mods && catalogMatch(f, state.mods.mods)?.enabled))) continue
          done.add(file.path)
          await setMod({ kind: 'file', path: file.path }, enabled)
        }
      })
      break
    }
    case 'mods-language': {
      const feature = MODS_CATALOG.flatMap(m => m.features).find(f => f.id === triggerBtn?.dataset.feature)
      const file = feature && state.mods ? catalogMatch(feature, state.mods.mods) : undefined
      if (file) await changeMods(() => setMod({ kind: 'file', path: file.path }, triggerBtn?.dataset.lang === 'ar'))
      break
    }
    case 'mods-import': {
      const selected = await open({
        multiple: false,
        filters: [{ name: 'Mods', extensions: ['dll', 'asi'] }],
      })
      if (typeof selected === 'string') {
        await changeMods(() => invoke('import_mod', { config: state.config, path: selected }))
      }
      break
    }
  }
}

export { changeMods, modsPage, refreshMods, runModAction, setMod }
