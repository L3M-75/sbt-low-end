import { backendText } from './backend-text'
import { icons } from './controls'
import { closeDropdown, dropdownTarget, syncDropdowns } from './dropdown'
import { setNotice } from './feedback'
import { getLanguage, t } from './i18n'
import { releaseHistory } from './changelog'
import { flushPendingWrites } from './pages/settings'
import { saveConfig } from './persistence'
import { el, formatBytes, isBusyProcess, tx } from './render'
import { state } from './state'
import { type UpdateInfo } from './types'
import { esc } from './ui'
import { views } from './views'
import { invoke } from '@tauri-apps/api/core'

// Legacy builds stored "Later" forever. Migrate that one version to the
// explicit Skip choice once; new Later choices last only for this session,
// so the user is reminded next launch but can still skip a version for good.
const laterKey = 'vodka.updateLater'

function autoCheckUpdatesEnabled(): boolean {
  return state.config?.autoCheckUpdates !== false
}

function autoInstallUpdatesEnabled(): boolean {
  return state.config?.autoInstallUpdates === true
}

function loadUpdatePreferences(): void {
  state.skippedVersion = state.config?.skippedUpdateVersion ?? ''
  if (state.skippedVersion) return
  try {
    const legacy = localStorage.getItem(laterKey)
    if (legacy) {
      state.skippedVersion = legacy
      void saveConfig(undefined, { key: 'skippedUpdateVersion', value: legacy })
        .then(() => { try { localStorage.removeItem(laterKey) } catch { /* ignore */ } })
        .catch(() => { /* keep the legacy marker for the next launch */ })
    }
  } catch { /* storage unavailable: session-only preferences */ }
}

function dismissUpdate(): void {
  const version = state.updateInfo?.latestVersion
  if (!version) return
  state.dismissedVersion = version
  drawUpdateUi()
  el('rail-update-btn')?.focus({ preventScroll: true })
}

async function skipUpdate(): Promise<void> {
  const version = state.updateInfo?.latestVersion
  if (!version) return
  const previous = state.skippedVersion
  state.skippedVersion = version
  drawUpdateUi()
  try {
    await saveConfig(undefined, { key: 'skippedUpdateVersion', value: version })
  } catch {
    state.skippedVersion = previous
    drawUpdateUi()
  }
  el('rail-update-btn')?.focus({ preventScroll: true })
}

function updateBusy(): boolean {
  return state.editingProfile || isBusyProcess() || state.runtimeBusy || state.modsBusy || !!state.setupBusy || state.updateInstalling
}

function releaseSummary(info: UpdateInfo): string {
  const lines = info.notes.split(/\r?\n/).map(line => line.trim())
  const first = lines.find(line => line && !line.startsWith('#') && !line.startsWith('<!--'))
  return (first ?? info.releaseName).replace(/^[-*+]\s+/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*\x60]/g, '')
}

function updateMenu(): string {
  return `<button type="button" class="rail-update-btn" id="rail-update-btn" popovertarget="update-menu"
      aria-label="${tx('S.B.T version')}"></button>
    <div class="action-menu" popover id="update-menu" role="group" aria-label="${tx('S.B.T update')}">
      <p>${tx('Installed v{0}', state.boot.appVersion)}</p>
      <button type="button" data-action="show-changelog">${icons.refresh}${tx("What's new")}</button>
      ${state.boot.platform?.updateMode === 'disabled' ? `
      <p role="status">${tx('Updates are disabled in this build.')}</p>` : state.boot.platform?.updateMode === 'manual' ? `
      <p>${tx('Download {0} and extract it into a new folder.', state.boot.platform.archive)}</p>
      ${state.boot.platform.repositoryConfigured
        ? `<button type="button" data-action="open-link" data-link="releases">${icons.download}${tx('Open releases')}</button>`
        : `<p role="status">${tx('Coming soon')}</p>`}` : `
      <button type="button" data-action="review-update" id="menu-update" hidden></button>
      <button type="button" data-action="check-update" id="menu-check">${icons.refresh}${tx('Check for updates')}</button>
      <label class="update-auto-check">
        <input type="checkbox" data-launcher="autoCheckUpdates"${autoCheckUpdatesEnabled() ? ' checked' : ''}>
        <span>${tx('Check automatically for updates')}</span>
      </label>
      <p>${tx('When on, S.B.T checks GitHub when the launcher opens and shows new versions here. Nothing downloads or installs without your approval unless Automatic updates is on.')}</p>
      <label class="update-auto-check">
        <input type="checkbox" data-launcher="autoInstallUpdates"${autoInstallUpdatesEnabled() ? ' checked' : ''}>
        <span>${tx('Automatic updates')}</span>
      </label>
      <p>${tx('When on, S.B.T downloads, verifies and installs a new version by itself when the launcher opens, then restarts. Skipped versions are still skipped.')}</p>
      <button type="button" data-action="previous-versions" id="menu-versions">${icons.revert}${tx('Roll back to an older version')}</button>
      <p role="status" id="update-result" hidden></p>`}
    </div>`
}

export function positionUpdateMenu(): void {
  const menu = el('update-menu')
  const trigger = el('rail-update-btn')
  if (!menu?.matches(':popover-open') || !trigger) return
  const anchor = trigger.getBoundingClientRect()
  const { width, height } = menu.getBoundingClientRect()
  const margin = 12
  const gap = 6
  const left = document.documentElement.dir === 'rtl' ? anchor.right - width : anchor.left
  const above = anchor.top - height - gap
  const below = anchor.bottom + gap
  const top = above >= margin || anchor.top > window.innerHeight - anchor.bottom ? above : below
  menu.style.left = Math.max(margin, Math.min(left, window.innerWidth - width - margin)) + 'px'
  menu.style.top = Math.max(margin, Math.min(top, window.innerHeight - height - margin)) + 'px'
}

function drawUpdateUi(): void {
  const close = document.querySelector<HTMLButtonElement>('[data-action="win-close"]')
  if (close) close.disabled = updateLocksClose()
  const info = state.updateInfo
  const available = state.boot.platform?.updateMode === 'automatic' && info?.updateAvailable ? info : null
  const notified = available && available.latestVersion !== state.skippedVersion ? available : null
  const version = state.boot.appVersion
  const rail = el<HTMLButtonElement>('rail-update-btn')
  if (rail) {
    rail.disabled = state.updateInstalling
    rail.classList.toggle('has-update', !!notified && !state.updateInstalling)
    const label = state.updateInstalling ? t('Updating…') : state.updateChecking ? t('Checking…')
      : notified ? t('Update v{0}', notified.latestVersion) : state.boot.platform?.updateMode !== 'automatic' ? t('Updates') : t('Check for updates')
    rail.innerHTML = `<bdi dir="ltr" class="rail-update-ver">v${esc(version)}</bdi><span class="rail-update-label">${esc(label)}</span>`
    rail.title = `S.B.T v${version} · ${label}`
    rail.setAttribute('aria-label', rail.title)
  }
  const review = el<HTMLButtonElement>('menu-update')
  if (review) {
    review.hidden = !notified
    review.disabled = updateBusy() || state.updateChecking
    if (notified) review.innerHTML = icons.download + tx('Download & install v{0}', notified.latestVersion)
  }
  const check = el<HTMLButtonElement>('menu-check')
  if (check) check.setAttribute('aria-disabled', String(state.updateChecking || state.updateInstalling))
  const versions = el<HTMLButtonElement>('menu-versions')
  if (versions) versions.disabled = updateBusy()
  const progress = el('update-progress')
  if (progress) {
    progress.hidden = !state.updateInstalling
    if (state.updateInstalling) drawInstallProgress(progress)
  }
  const banner = el('update-banner')
  if (!banner) return
  banner.hidden = !notified || !state.ready || !!state.process?.active || state.updateInstalling ||
    notified.latestVersion === state.dismissedVersion
  if (!available || banner.hidden) return
  if (banner.dataset.version !== available.latestVersion) {
    banner.dataset.version = available.latestVersion
    banner.innerHTML = `
      <div class="update-banner-head">
        ${icons.download}
        <div class="update-banner-copy">
          <strong>${tx('S.B.T {0} is available', available.latestVersion)}</strong>
          <small>${esc(releaseSummary(available))}</small>
        </div>
        <div class="update-banner-actions">
          <button type="button" class="btn sm ghost" data-action="dismiss-update">${tx('Later')}</button>
          <button type="button" class="btn sm ghost" data-action="skip-update">${tx('Skip this version')}</button>
          <button type="button" class="btn sm primary" data-action="review-update">${tx('Download & install')}</button>
        </div>
      </div>`
  }
  banner.querySelector<HTMLButtonElement>('[data-action="review-update"]')!.disabled = updateBusy() || state.updateChecking
}

function drawInstallProgress(banner: HTMLElement): void {
  const p = state.updateProgress
  const msg = p?.message ? backendText(p.message) : t('Preparing update…')
  const hasTotal = p?.total != null && p.total > 0
  const pct = hasTotal ? Math.min(100, Math.round((p!.bytes / p!.total!) * 100)) : null
  const detail =
    p?.stage === 'downloading' && hasTotal
      ? `${t('{0} / {1}', formatBytes(p.bytes), formatBytes(p.total!))} (${pct}%)`
      : p?.stage === 'downloading' && p.bytes > 0
        ? formatBytes(p.bytes)
        : ''
  const cancellable = ['checking', 'downloading', 'verifying'].includes(p?.stage ?? '')
  banner.innerHTML = `
    <div class="update-banner-head">
      <div class="update-banner-copy">
        <strong>${esc(msg)}</strong>
        ${detail ? `<small>${esc(detail)}</small>` : ''}
      </div>
      ${cancellable ? `<div class="update-banner-actions">
        <button type="button" class="btn sm ghost" data-action="cancel-update"${state.updateCancelling ? ' disabled' : ''}>${tx(state.updateCancelling ? 'Cancelling update…' : 'Cancel download')}</button>
      </div>` : ''}
    </div>
    <div class="update-banner-track${pct == null ? ' indeterminate' : ''}">
      <div class="update-banner-fill" style="width:${pct ?? 35}%"></div>
    </div>`
}

function showCheckResult(text: string, error = false, pending = false): void {
  const result = el('update-result')
  if (!result) return
  result.hidden = false
  result.classList.toggle('error', error)
  result.textContent = text
  if (!pending && !el('update-menu')?.matches(':popover-open')) setNotice(text, error)
}

async function checkForUpdates(manual: boolean): Promise<void> {
  if (state.boot?.platform?.updateMode !== 'automatic') return
  loadUpdatePreferences()
  if (!manual && !autoCheckUpdatesEnabled() && !autoInstallUpdatesEnabled()) return
  if (state.updateChecking || state.updateInstalling || (!manual && state.updateInfo)) return
  state.updateChecking = true
  if (manual) showCheckResult(t('Checking…'), false, true)
  drawUpdateUi()
  try {
    const info = await invoke<UpdateInfo>('check_update')
    state.updateInfo = info
    // A manual check is an explicit request to see the latest version, so it
    // overrides Skip/rollback suppression: clear the skipped marker for this
    // version (persisted) and any session dismissal, otherwise the banner,
    // rail label and Download & install button stay hidden even though the
    // check found the update.
    const wasSkipped = manual && info.updateAvailable && info.latestVersion === state.skippedVersion
    if (manual && info.updateAvailable) {
      if (state.dismissedVersion === info.latestVersion) state.dismissedVersion = ''
      if (wasSkipped) {
        state.skippedVersion = ''
        void saveConfig(undefined, { key: 'skippedUpdateVersion', value: '' }).catch(() => { /* offer still shows this session */ })
      }
    }
    if (manual) showCheckResult(info.updateAvailable
      ? wasSkipped
        ? t('You skipped S.B.T {0}. You can still download it here.', info.latestVersion)
        : t('S.B.T {0} is available', info.latestVersion)
      : t("You're up to date"))
    // Opt-in automatic updates: only from the startup check, only once per
    // version per launch, never for a skipped version, and never while the
    // game or another task is busy. The download still shows progress, can
    // be cancelled before install, and must pass the SHA-256 check.
    if (!manual && autoInstallUpdatesEnabled() && info.updateAvailable &&
        info.latestVersion !== state.skippedVersion &&
        info.latestVersion !== state.dismissedVersion &&
        state.autoUpdateAttempted !== info.latestVersion &&
        !updateBusy() && !state.firstRunPending) {
      state.autoUpdateAttempted = info.latestVersion
      void installUpdate()
    }
  } catch (error) {
    if (manual) showCheckResult(backendText(String(error)), true)
  } finally {
    state.updateChecking = false
    drawUpdateUi()
  }
}

function guardRepeat(event: KeyboardEvent): void {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
}

function showUpdate(): void {
  if (state.boot?.platform?.updateMode !== 'automatic') return
  const info = state.updateInfo
  if (!info?.updateAvailable || state.updateChecking || updateBusy() || document.querySelector('dialog.version-picker')) return
  const dialog = document.createElement('dialog')
  dialog.className = 'version-picker'
  dialog.setAttribute('aria-labelledby', 'version-title')
  const size = info.assetSize ? ` · ${formatBytes(info.assetSize)}` : ''
  dialog.innerHTML = `
    <h2 id="version-title">${tx('S.B.T {0} is available', info.latestVersion)}${esc(size)}</h2>
    <p>${tx('Installed v{0}', info.currentVersion)}</p>
    <p>${tx('S.B.T will verify the download against the SHA-256 checksum from {0}.', info.source ?? 'GitHub')}</p>
    <div class="release-notes" tabindex="0" dir="auto">${esc(info.notes.trim() || info.releaseName)}</div>
    <p>${tx('Your settings, game folder, language, presets, saves and shader cache are kept. S.B.T backs up its settings before installing and never touches your game files.')}</p>
    <div class="version-actions">
      <button class="btn" type="button" autofocus>${tx('Later')}</button>
      <button class="btn" type="button">${tx('Skip this version')}</button>
      <button class="btn primary" type="button">${tx('Download & install')}</button>
    </div>`
  const [cancel, skip, next] = dialog.querySelectorAll('button')
  dialog.onkeydown = guardRepeat
  dialog.onclose = () => dialog.remove()
  cancel.onclick = () => { dismissUpdate(); dialog.close() }
  skip.onclick = () => { void skipUpdate(); dialog.close() }
  next.onclick = event => {
    if (!dialog.open || event.detail > 1 || info.latestVersion !== state.updateInfo?.latestVersion) return
    dialog.close()
    void installUpdate()
  }
  document.querySelector('#app')!.append(dialog)
  dialog.showModal()
}

// Lock the editable regions, keeping the progress banner and window buttons
// available. A picker opened before the lock may return even after a failed
// update. Its result belongs to the previous revision and must be discarded.
function setUpdateEditingLocked(locked: boolean): void {
  state.updateInstalling = locked
  if (locked) {
    state.updateRevision++
    state.cacheEdit = undefined
    const cache = el<HTMLInputElement>('path-cacheDir')
    if (cache) cache.value = cache.title = state.config.paths.cacheDir
    state.capturingBind = null
  }
  for (const region of document.querySelectorAll<HTMLElement>('.sbt-rail, .page-head, #pane, .actionbar, #palette-drawer')) {
    region.inert = locked
  }
}

function updateLocksClose(): boolean {
  return state.updateInstalling && (state.updateProgress?.stage === 'installing' || state.updateProgress?.stage === 'restarting')
}

function showChangelog(): void {
  if (document.querySelector('dialog.version-picker')) return
  const dialog = document.createElement('dialog')
  dialog.className = 'version-picker'
  dialog.setAttribute('aria-labelledby', 'version-title')
  const arabic = getLanguage() === 'ar'
  dialog.innerHTML = `
    <h2 id="version-title">${tx("What's new")}</h2>
    <div class="release-notes" tabindex="0">${releaseHistory.map(entry => `
      <h3>S.B.T ${esc(entry.version)}</h3>
      <ul>${(arabic ? entry.ar : entry.en).map(item => `<li>${esc(item)}</li>`).join('')}</ul>`).join('')}
    </div>
    <div class="version-actions">
      <button class="btn primary" type="button" autofocus>${tx('Close')}</button>
    </div>`
  dialog.onkeydown = guardRepeat
  dialog.onclose = () => dialog.remove()
  dialog.querySelector('button')!.onclick = () => dialog.close()
  document.querySelector('#app')!.append(dialog)
  dialog.showModal()
}

// Fetch only on request. Keep the selected tag local to this dialog, separate
// from the latest-version banner and any in-flight startup update check.
async function showPreviousVersions(): Promise<void> {
  if (state.boot?.platform?.updateMode !== 'automatic') return
  if (updateBusy() || document.querySelector('dialog.version-picker')) return
  const dialog = document.createElement('dialog')
  dialog.className = 'version-picker'
  dialog.setAttribute('aria-labelledby', 'version-title')
  dialog.innerHTML = `
    <h2 id="version-title">${tx('Roll back to an older version')}</h2>
    <p role="status">${tx('Loading versions…')}</p>
    <div class="select-wrap" hidden>
      <select class="select-native" aria-label="${tx('Choose a version')}"></select>
      <span class="select-chevron">${icons.chevron}</span>
    </div>
    <div class="version-actions">
      <button class="btn" type="button" autofocus>${tx('Cancel')}</button>
      <button class="btn primary" type="button" hidden disabled>${tx('Roll back')}</button>
    </div>`
  const title = dialog.querySelector('h2')!
  const status = dialog.querySelector('p')!
  const picker = dialog.querySelector('select')!
  const [cancel, next] = dialog.querySelectorAll('button')
  dialog.onkeydown = guardRepeat
  cancel.onclick = () => dialog.close()
  dialog.onclose = () => {
    closeDropdown(dialog)
    dialog.remove()
  }
  document.querySelector('#app')!.append(dialog)
  dialog.showModal()
  try {
    const versions = await invoke<UpdateInfo[]>('previous_releases')
    if (!dialog.open) return
    if (!versions.length) {
      status.textContent = t('No older versions available.')
      return
    }
    status.textContent = t('Choose a version')
    picker.add(new Option(t('Choose a version'), '', true, true))
    for (const { latestVersion, assetSize } of versions) {
      const size = assetSize ? ' · ' + formatBytes(assetSize) : ''
      const option = new Option('v' + latestVersion + size, latestVersion)
      option.dir = 'ltr'
      picker.add(option)
    }
    picker.parentElement!.hidden = next.hidden = false
    picker.onchange = () => { next.disabled = !picker.value }
    syncDropdowns(picker)
    dropdownTarget(picker)?.focus()
    next.onclick = () => {
      const version = picker.value
      if (!versions.some(v => v.latestVersion === version)) return
      title.textContent = t('Install S.B.T v{0}?', version)
      status.textContent = t('This replaces S.B.T and its launcher. Your settings, saves, mods and game files stay in place. Older versions may ignore newer settings, and the shader cache may need re-preparation, so the first launch can be slower. Rolling back to 0.1.3 or older also brings back the old updater bug, so updating again afterwards may need the manual installer once.')
      closeDropdown(dialog)
      picker.parentElement!.hidden = true
      next.textContent = t('Install and restart')
      cancel.focus()
      next.onclick = event => {
        // A double-click on Roll back must not approve the replacement.
        if (!dialog.open || event.detail > 1) return
        dialog.close()
        void installUpdate('v' + version)
      }
    }
  } catch {
    status.textContent = t('Could not load previous versions. Check your connection and try again.')
  }
}

async function cancelUpdate(): Promise<void> {
  if (!state.updateInstalling || state.updateCancelling) return
  if (!['checking', 'downloading', 'verifying'].includes(state.updateProgress?.stage ?? '')) return
  state.updateCancelling = true
  drawUpdateUi()
  try {
    await invoke<void>('cancel_update')
  } catch (error) {
    state.updateCancelling = false
    setNotice(error, true)
    drawUpdateUi()
  }
}

async function installUpdate(version?: string): Promise<void> {
  if (state.boot?.platform?.updateMode !== 'automatic') return
  if (state.updateInstalling) return
  if (state.editingProfile || state.modsBusy || state.setupBusy) {
    setNotice(t('Wait for the current task to finish before updating.'), true)
    return
  }
  if (isBusyProcess()) {
    setNotice(t('Stop S.B.T before installing an update.'), true)
    return
  }
  if (state.runtimeBusy) {
    setNotice(t('Wait for runtime installation to finish before updating.'), true)
    return
  }
  setUpdateEditingLocked(true)
  state.updateCancelling = false
  state.updateProgress = { stage: 'checking', message: 'Starting update…', bytes: 0, total: null }
  views.updateChrome()
  try {
    if (state.runtimeAuto?.active) await state.runtimeAuto.stop()
    // Rolling back: mark the version being left as skipped, so the older
    // launcher does not immediately re-offer it. A manual check still finds it.
    if (version && state.boot.appVersion) {
      state.skippedVersion = state.boot.appVersion
      await saveConfig(undefined, { key: 'skippedUpdateVersion', value: state.boot.appVersion })
    }
    await flushPendingWrites()
    await invoke<UpdateInfo>('install_update', { larpExe: state.config.paths.larpExe, version: version ?? null })
  } catch (error) {
    setUpdateEditingLocked(false)
    state.updateCancelling = false
    state.updateProgress = undefined
    setNotice(backendText(String(error)), true)
    views.updateChrome()
    state.runtimeAuto?.settled()
  }
}

export { autoCheckUpdatesEnabled, autoInstallUpdatesEnabled, cancelUpdate, checkForUpdates, dismissUpdate, drawUpdateUi, guardRepeat, loadUpdatePreferences, showChangelog, showPreviousVersions, showUpdate, skipUpdate, updateLocksClose, updateMenu }
