import { icons, launchFields } from '../../controls'
import { catalogEntryFor, gpuCatalog } from '../../gpu-catalog'
import { activeConsoleProfile, gpuWarnings, needsMoreVram, graphicsPresets, matchesPreset, presetHistory, recommendedPreset } from '../../graphics-presets'
import { settingCopy } from './copy'
import { t } from '../../i18n'
import { getFieldDimState, isBusyProcess, isNvidiaGpu, renderSegmentedHtml, runtimeInstallStatus, selectedFrameGenProvider, settingValue, tx } from '../../render'
import { state } from '../../state'
import { esc } from '../../ui'

export const consoleField = launchFields.find(field => field.key === 'console')!

export function renderConsoleProfileControl(): string {
  const current = activeConsoleProfile()
  const lowVram = needsMoreVram('ps5-pro')
  const options = consoleField.choices!.map(([value, label]) =>
    lowVram && value === 'ps5-pro' ? { value, label, title: 'Needs 12 GB VRAM' } : { value, label })
  const control = renderSegmentedHtml('option', 'console', current, options, state.hardwarePending || !state.settingsLoaded)
  const undo = state.tab === 'Settings' && presetHistory()?.undo
  return `<div class="console-choice">${control}
    ${lowVram && current === 'ps5-pro' ? `<div class="quick-hint reason">${tx('Needs 12 GB VRAM')}</div>` : ''}
    ${undo ? `<button type="button" class="link-btn" data-action="undo-preset">${tx('Undo')}</button>` : ''}
  </div>`
}

function renderDlssRuntimeCallouts(): string {
  if (!state.runtimesChecked) return ''
  const dlssAvailable = !getFieldDimState('ray_reconstruction').disabled
  const fg = settingValue('frame_generation')
  const fgActive = fg !== 'default' && fg !== 'off'
  const wantsXess = settingValue('upscaler') === 'xess' || (fgActive && settingValue('frame_generator') === 'xess')
  const features = [
    { enabled: isNvidiaGpu() && ['default', 'dlss'].includes(settingValue('upscaler')), id: 'dlss', label: 'DLSS' },
    { enabled: isNvidiaGpu() && !state.config.linux && settingValue('neural_rendering') === 'on',
      id: state.hardware?.arch === 'blackwell' ? 'dlss-nr' : 'dlss-nr-compat', label: t('Neural Rendering') },
    { enabled: isNvidiaGpu() && settingValue('frame_warp') === 'on', id: 'dlss-latewarp', label: t('Reflex 2 Frame Warp') },
    { enabled: wantsXess, id: 'xess', label: 'Intel XeSS 3.0.2' },
    { enabled: dlssAvailable && settingValue('ray_reconstruction') === 'on', id: 'dlss-rr', label: t('DLSS Ray Reconstruction') },
    // The frame generator row already offers a single install for its entire stack.
    { enabled: dlssAvailable && state.config.launch.dlssInt8 !== 'off' && selectedFrameGenProvider() !== 'int8',
      id: 'dlss-int8', label: t('DLSS INT8 Accelerator') },
  ]
  const unavailable = !state.config.paths.larpExe
  const disabled = unavailable || state.runtimeBusy || !!state.runtimeAuto?.active || isBusyProcess() || state.updateInstalling
  return features
    .filter(({ enabled, id }) => enabled && state.packages.some(pkg => pkg.id === id && pkg.status === 'Missing'))
    .map(({ id, label }) => {
      const status = runtimeInstallStatus(id, label)
      if (status === '') return ''
      const action = status ? '' : `
        <div class="callout-actions">
          <button type="button" class="btn sm primary" data-runtime="${esc(id)}" data-unavailable="${unavailable}"${disabled ? ' disabled' : ''}>
            ${icons.download}<span>${tx('Install {0}', label)}</span>
          </button>
        </div>`
      return `
        <div class="callout" role="note">
          <div class="callout-body">
            <span class="callout-icon">${icons.info}</span>
            <p class="callout-text">${status ?? tx('Install {0} to use this option.', label)}</p>
          </div>
          ${action}
        </div>`
    })
    .join('')
}

export { renderDlssRuntimeCallouts }

export function renderPresetRow(): string {
  const presets = graphicsPresets()
  const current = presets.find(matchesPreset)
  const history = presetHistory(current?.id)
  const reset = presets.find(item => item.id === history?.id) ?? presets.find(item => item.id === 'balanced')!
  const recommended = recommendedPreset()
  const pending = state.hardwarePending || !state.settingsLoaded
  const buttons = presets.map(item => `<button type="button" class="seg-btn" role="radio" id="graphics-${item.id}"
    data-action="graphics-preset" data-profile="${item.id}" title="${tx(item.hint)}" aria-checked="${item === current}"
    tabindex="${item === (current ?? reset) ? 0 : -1}"${pending ? ' disabled' : ''}>${tx(item.label)}${item.id === recommended?.id ? ` · ${tx('Recommended')}` : ''}</button>`).join('')
  const warnings = gpuWarnings().map(warning => `<p class="setting-desc preset-warning" role="note">${tx(warning)}</p>`).join('')
  return `<div class="setting-row" data-row-key="preset">
    <div class="setting-info"><span class="setting-label">${tx('Quality preset')}</span>
      <p class="setting-desc">${tx(settingCopy.preset.description!)}</p>${warnings}</div>
    <div class="setting-control-cell">
      ${history?.undo ? `<button type="button" class="link-btn" data-action="undo-preset">${tx('Undo')}</button>` : ''}
      <button class="revert-btn" data-action="graphics-preset" data-profile="balanced"${pending ? ' disabled' : ''}>${tx('Default')}</button>
      <div class="segmented preset-segmented" role="radiogroup" aria-label="${tx('Quality preset')}">${buttons}</div>
    </div></div>${renderGpuCatalog(presets, pending)}`
}

/**
 * Default settings by GPU: every card from strongest to weakest with its
 * recommended preset, so "does my card run it?" is answered inside the
 * launcher. The detected card is highlighted; cards without a proven
 * compatibility path say so under their name.
 */
function renderGpuCatalog(presets: ReturnType<typeof graphicsPresets>, pending: boolean): string {
  const detected = state.hardwarePending ? undefined : catalogEntryFor(state.hardware?.gpu ?? '')
  const rows = gpuCatalog.map(entry => {
    const preset = presets.find(item => item.id === entry.preset)
    const mine = entry === detected
    return `<div class="gpu-catalog-row${mine ? ' gpu-catalog-mine' : ''}">
      <div class="gpu-catalog-name"><span dir="ltr">${esc(entry.name)}</span>${mine ? ` <span class="gpu-catalog-badge">${tx('Your GPU')}</span>` : ''}
        ${entry.support === 'unproven' ? `<span class="gpu-catalog-status">${tx('Unsupported or experimental')}</span>` : ''}</div>
      <div class="gpu-catalog-preset">${preset ? tx(preset.label) : ''}</div>
      <button type="button" class="btn sm" data-action="graphics-preset" data-profile="${entry.preset}"${pending ? ' disabled' : ''}>${tx('Apply')}</button>
    </div>`
  }).join('')
  return `<details class="gpu-catalog" data-row-key="gpu-catalog">
    <summary>${tx('Default settings by GPU')}</summary>
    <p class="setting-desc">${tx('Every card from strongest to weakest with its recommended starting preset. Your detected card is highlighted and its preset is marked Recommended above. Applying a preset is your choice, and every option stays adjustable by hand afterwards. Cards labelled Unsupported or experimental have no proven compatibility path in this build, so no preset can promise they will run.')}</p>
    <div class="gpu-catalog-list">${rows}</div>
  </details>`
}
