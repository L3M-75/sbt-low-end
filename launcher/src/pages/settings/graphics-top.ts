import type { ConfigFit } from '../../budget'
import { detectedTab, gpusForTab, matchGpu, type GpuVendorTab } from '../../gpu-list'
import { gpuWarnings, graphicsPresets, matchesPreset, presetHistory, recommendedPreset } from '../../graphics-presets'
import { t } from '../../i18n'
import { compactGpuName, displayChoice, el, formatChoiceLabel, formatSliderReadout, replaceContent, settingValue, tx } from '../../render'
import { state } from '../../state'
import { esc } from '../../ui'
import { renderFitHint } from '../../vram-fit'
import { settingCopy } from './copy'

const customHint = 'Your own mix of the settings below.'
type GpuTab = GpuVendorTab | 'custom'
let gpuTab: GpuTab | undefined

function verdict(fit: ConfigFit, preset?: string): string {
  if (!fit.budget_gb) return t('Quality preset')
  const gpu = compactGpuName(state.hardware?.gpu)
  if (fit.verdict === 'over') {
    return preset ? t('{0} needs more VRAM than your {1} has', preset, gpu) : t('Your mix needs more VRAM than your {0} has', gpu)
  }
  // Compute advice also makes the verdict tight, without any shortage of memory.
  if (fit.reasons.some(reason => !reason.params.length)) {
    return preset ? t('{0} only just fits your {1}', preset, gpu) : t('Your mix only just fits your {0}', gpu)
  }
  return preset ? t('{0} fits your {1}', preset, gpu) : t('Your mix fits your {0}', gpu)
}


function gpuTabs(recommended: ReturnType<typeof recommendedPreset>): string {
  const detected = matchGpu(state.hardware?.gpu)
  const active = gpuTab ?? detectedTab(state.hardware?.gpu)
  const panel = (tab: GpuVendorTab) => {
    const mine = detected && gpusForTab(tab).includes(detected)
    const showRecommended = mine && recommended && detected.status !== 'unsupported'
    const label = !recommended ? '' : tab === 'amd'
      ? tx('Recommended for AMD cards: {0}', t(recommended.label))
      : tx('Recommended: {0}', t(recommended.label))
    return `<section class="gpu-panel gpu-panel-${tab}">
      ${showRecommended ? `<p><strong>${label}</strong> <button type="button" class="link-btn" data-action="graphics-preset" data-profile="${recommended!.id}">${tx('Apply recommended preset')}</button></p>` : ''}
      <ul>${gpusForTab(tab).map(gpu => `<li${gpu === detected ? ' class="gpu-detected"' : ''}><bdi>${esc(gpu.name)}</bdi>${gpu === detected ? ` · <strong>${tx('Your card')}</strong>` : ''} · ${esc(gpu.vram)}${gpu.status === 'supported' ? '' : ` · <strong>${tx(gpu.status === 'experimental' ? 'Experimental' : 'Unsupported')}</strong>`}</li>`).join('')}</ul>
    </section>`
  }
  const customPanel = `<section class="gpu-panel gpu-panel-custom gpu-custom"><h2>${tx('Custom')}</h2>
      <p>${tx('Set your own settings below, exactly as you want them. Your mix stays saved and is not overwritten by the recommended preset.')}</p>
    </section>`
  return `<div class="gpu-tabs">
    <input type="radio" name="gpu-vendor" id="gpu-tab-rtx" value="rtx"${active === 'rtx' ? ' checked' : ''}>
    <input type="radio" name="gpu-vendor" id="gpu-tab-amd" value="amd"${active === 'amd' ? ' checked' : ''}>
    <input type="radio" name="gpu-vendor" id="gpu-tab-custom" value="custom"${active === 'custom' ? ' checked' : ''}>
    <div class="gpu-tabbar" role="tablist" aria-label="${tx('Graphics cards, strongest to weakest')}">
      <label for="gpu-tab-rtx" role="tab">RTX</label>
      <label for="gpu-tab-amd" role="tab">AMD</label>
      <label for="gpu-tab-custom" role="tab">${tx('Custom')}</label>
    </div>
    ${panel('rtx')}${panel('amd')}${customPanel}
  </div>`
}

export function renderGraphicsTop(fit: ConfigFit): string {
  const presets = graphicsPresets()
  const current = presets.find(matchesPreset)
  const history = presetHistory(current?.id)
  const entry = current ?? presets.find(item => item.id === history?.id) ?? presets.find(item => item.id === 'balanced')!
  const recommended = recommendedPreset()
  const pending = state.hardwarePending || !state.settingsLoaded
  const hint = renderFitHint(fit) + (history?.undo
    ? `<button type="button" class="link-btn" id="undo-preset" data-action="undo-preset">${tx('Undo')}</button>` : '')
    + `<button type="button" class="link-btn" data-action="safe-mode">${tx('Safe Mode')}</button>`
  const warnings = gpuWarnings().map(warning =>
    `<p class="preset-warning" role="note">${tx(warning)}</p>`).join('')
  return `<div class="verdict"><h1>${esc(verdict(fit, current && t(current.label)))}</h1>${hint}</div>
    ${warnings}
    <div class="looks" role="radiogroup" aria-label="${tx('Quality preset')}">
      ${presets.map(item => `<button type="button" class="look" role="radio" id="graphics-${item.id}"
        data-action="graphics-preset" data-profile="${item.id}" aria-checked="${item === current}"
        tabindex="${item === entry ? 0 : -1}"${pending ? ' disabled' : ''}>
        <span class="look-label">${tx(item.label)}${item.id === recommended?.id ? `<small class="look-badge">${tx('Recommended for your GPU')}</small>` : ''}</span>
        <span class="look-hint">${tx(item.hint)}</span></button>`).join('')}
      <button type="button" class="look custom" role="radio" data-action="graphics-preset" data-profile="custom"
        aria-checked="${!current && !pending}" tabindex="-1"${pending ? ' disabled' : ''}><span class="look-label">${tx('Custom')}</span>
        <span class="look-hint">${tx(customHint)}</span></button>
    </div>
    <details class="gpu-list"><summary>${tx('Graphics cards, strongest to weakest')}</summary>
      ${state.hardware?.gpu ? `<p>${tx('Your graphics card: {0}', compactGpuName(state.hardware.gpu))}</p>` : ''}
      <p>${tx('Needs an RTX or RX 6000-series (RDNA 2) card or newer with 8 GB VRAM or more. AMD is experimental in this build; very weak cards are marked unsupported.')}</p>
      ${gpuTabs(recommended)}
      <p>${tx('Other cards (GTX, Intel, integrated graphics) are unsupported.')}</p>
    </details>`
}

/** Describe a preset, or the player's own mix, in the side panel. */
export function showPreset(id?: string): void {
  const info = el('row-info')
  if (!info) return
  const presets = graphicsPresets()
  const preset = id === 'custom' ? undefined : presets.find(item => item.id === id) ?? presets.find(matchesPreset)
  document.querySelector('.setting-row.focused')?.classList.remove('focused')
  const value = (key: string) => preset?.settings[key] ?? settingValue(key)
  const textures = value('texture_detail')
  const facts: [string, string][] = [
    ['console', ({ 'series-s': 'Series S', 'series-x': 'Series X' } as Record<string, string>)[preset?.launch.console ?? state.config.launch.console] ?? 'Series S'],
    ['resolution', preset?.launch.resolution && preset.launch.resolution !== 'default'
      ? formatChoiceLabel(preset.launch.resolution) : t('Auto')],
    ['upscaler_mode', formatChoiceLabel(preset ? value('upscaler_mode') : displayChoice('upscaler_mode'))],
    ['texture_detail', formatChoiceLabel(textures === 'default' ? 'full' : textures)],
    ...['draw_scale', 'crowd_density', 'traffic_density'].map(key => [key, formatSliderReadout(key, value(key)).text] as [string, string]),
    ['frame_rate', formatChoiceLabel(value('frame_rate'))],
    ['frame_generation', formatChoiceLabel(value('frame_generation'))],
  ]
  info.dataset.preset = preset?.id ?? 'custom'
  info.innerHTML = `<h2>${tx(preset?.label ?? 'Custom')}</h2><p>${tx(preset?.hint ?? customHint)}</p>
    <dl class="costs">${facts.map(([key, text]) => `<div><dt>${tx(settingCopy[key].label)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`
}

export function drawGraphicsTop(fit: ConfigFit, show: boolean): void {
  const host = el('graphics-top')
  if (!host) return
  host.hidden = !show
  replaceContent(host, show ? renderGraphicsTop(fit) : '')
  host.querySelectorAll<HTMLInputElement>('input[name="gpu-vendor"]').forEach(input =>
    input.addEventListener('change', () => { gpuTab = input.value as GpuTab }))
}
