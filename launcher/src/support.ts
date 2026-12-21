import { icons } from './controls'
import { tx } from './render'
import { state } from './state'

export function supportConfigured(): boolean {
  return state.boot?.platform?.supportConfigured === true
}

export function renderSupportRailButton(): string {
  const configured = supportConfigured()
  const detail = configured
    ? tx('Ko-fi · one-time or monthly')
    : tx('Coming soon')
  return `<button type="button" class="rail-link support-sbt" data-action="open-support"
      aria-label="${tx('Support S.B.T')}"
      title="${tx('Optional support helps S.B.T continue and improve.')}">
    <span class="rail-link-icon">${icons.kofi}</span>
    <span class="rail-link-text"><strong>${tx('Support S.B.T')}</strong><small>${detail}</small></span>
  </button>`
}

export function renderSupportSection(): string {
  const configured = supportConfigured()
  return `<div class="adv-section support-section" id="support-sbt">
    <h3 class="adv-section-title">${tx('Support S.B.T')}</h3>
    <div class="support-card">
      <div class="support-primary">
        <div>
          <strong>${tx('Support S.B.T')}</strong>
          <p class="setting-desc">${tx('Optional support helps S.B.T continue and improve. Ko-fi is the easiest option for most people, with one-time or monthly support by card or PayPal where available.')}</p>
          ${configured ? '' : `<p class="support-status" role="status">${tx('Coming soon — the S.B.T Ko-fi page is not configured in this build yet.')}</p>`}
        </div>
        <button type="button" class="btn primary support-button" data-action="open-support"${configured ? '' : ' disabled aria-disabled="true"'}>
          ${icons.kofi}<span>${tx('Support S.B.T')}</span>
        </button>
      </div>
    </div>
  </div>`
}
