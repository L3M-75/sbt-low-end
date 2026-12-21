import { icons } from '../../controls'
import { safeModeState } from '../../graphics-presets'
import { tx } from '../../render'
import { state } from '../../state'
import { esc } from '../../ui'

// Extra Advanced sections: safe recovery, the fixed in-game hotkeys and the
// local benchmark report. The original Advanced option groups render after
// these, unchanged.

export function renderSafeModeSection(): string {
  const pending = state.hardwarePending || !state.settingsLoaded || state.editingProfile
  return `<div class="adv-section safe-mode-section" id="safe-mode">
    <h3 class="adv-section-title">${tx('Safe Mode')}</h3>
    <div class="support-card">
      <p class="setting-desc">${tx('Saves your current settings as a backup profile, then applies Ultra Low with the performance overlay and full shader preparation. Your saves and game files are not touched.')}</p>
      ${safeModeState.backupProfile
        ? `<p class="setting-desc" role="status">${tx('Backup profile: {0}', safeModeState.backupProfile)}</p>` : ''}
      <button type="button" class="btn primary" data-action="safe-mode"${pending ? ' disabled' : ''}>
        ${icons.shieldCheck}<span>${tx('Apply Safe Mode')}</span>
      </button>
    </div>
  </div>`
}

const hotkeys: { keys: string; description: string }[] = [
  { keys: 'F5', description: 'Switch between on-foot and vehicle keyboard controls.' },
  { keys: 'F6', description: 'Show or hide the mouse cursor in game.' },
  { keys: 'F7', description: 'First-person camera on foot and in vehicles. Press F7 to toggle.' },
  { keys: 'F8', description: 'Toggle vehicle camera auto-center.' },
  { keys: 'F9', description: 'Press F9 to cycle through the compact overlay, the full overlay with a frame time graph, and Off.' },
  { keys: 'F10', description: 'Open the in-game settings menu. Changes there apply live.' },
  { keys: 'F11', description: 'Dismiss or toggle the performance advisor warning.' },
  { keys: '[ ]', description: 'Lower or raise aim sensitivity in game.' },
  { keys: 'Alt+Enter', description: 'Switch between windowed and borderless fullscreen.' },
]

export function renderHotkeysSection(): string {
  const rows = hotkeys.map(({ keys, description }) => `
    <div class="hotkey-row">
      <span class="hotkey-keys" dir="ltr">${keys.split(' ').map(key => `<kbd>${esc(key)}</kbd>`).join('')}</span>
      <p class="setting-desc">${tx(description)}</p>
    </div>`).join('')
  return `<div class="adv-section hotkeys-section" id="hotkeys">
    <h3 class="adv-section-title">${tx('In-game hotkeys')}</h3>
    <p class="setting-desc">${tx('These S.B.T layer keys are fixed in this version. Gameplay bindings can be changed in Controls or in the F10 menu.')}</p>
    <div class="hotkey-list">${rows}</div>
    <button type="button" class="btn sm" data-settings-tab="controls">${tx('Open Controls')}</button>
  </div>`
}

export function renderBenchmarkSection(): string {
  return `<div class="adv-section benchmark-section" id="benchmark">
    <h3 class="adv-section-title">${tx('Benchmark report')}</h3>
    <div class="support-card">
      <p class="setting-desc">${tx('Copies a local report with your GPU, preset and graphics settings for troubleshooting. No personal paths are included and nothing is sent anywhere.')}</p>
      <button type="button" class="btn" data-action="copy-benchmark">
        ${icons.copy}<span>${tx('Copy report')}</span>
      </button>
    </div>
  </div>`
}
