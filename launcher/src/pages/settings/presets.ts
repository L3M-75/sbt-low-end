import { icons, launchFields } from '../../controls'
import { dlssModelKAdvice, vsyncFgGuidance } from '../../fg-guidance'
import { activeConsoleProfile, needsMoreVram, presetHistory } from '../../graphics-presets'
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

// Suspect-inspired guidance (idea only): how many real frames frame
// generation is built from under the current cap/VSync, and the lighter
// DLSS model K as an A/B on RTX 40. Guidance only, nothing is changed.
function renderFgGuidanceCallouts(): string {
  const notes: string[] = []
  const fg = vsyncFgGuidance({
    frameGeneration: settingValue('frame_generation'),
    frameRate: settingValue('frame_rate'),
    vsync: state.config.launch.vsync,
    syncInterval: settingValue('sync_interval'),
  })
  if (fg && fg.displayedCeiling != null && fg.realFrames != null) {
    const real = Math.round(fg.realFrames * 10) / 10
    notes.push(fg.lowBase
      ? tx('Frame generation {0} under a {1} FPS cap is built from about {2} real frames per second. Under 20 real frames, generated frames can look broken: raise the cap, lower the multiplier, or turn VSync off.', fg.multiplier + '×', fg.displayedCeiling, real)
      : tx('Frame generation {0} under a {1} FPS cap is built from about {2} real frames per second.', fg.multiplier + '×', fg.displayedCeiling, real))
  } else if (fg && state.config.launch.vsync) {
    notes.push(tx('VSync with frame generation {0}: your screen refresh rate divided by {1} is how many real frames the generated frames are built from. Under 20 real frames they can look broken.', fg.multiplier + '×', fg.multiplier))
  }
  if (dlssModelKAdvice({
    arch: state.hardware?.arch,
    dlssPreset: state.config.launch.dlssPreset,
    upscalerMode: settingValue('upscaler_mode'),
  })) {
    notes.push(tx('DLSS model {0} is heavy on RTX 40 at Quality/Balanced. Model K is lighter and may be a little softer in motion: try it as an A/B on the same route. Nothing was changed for you.', state.config.launch.dlssPreset))
  }
  return notes.map(note => `
        <div class="callout" role="note">
          <div class="callout-body">
            <span class="callout-icon">${icons.info}</span>
            <p class="callout-text">${note}</p>
          </div>
        </div>`).join('')
}

export { renderDlssRuntimeCallouts, renderFgGuidanceCallouts }
