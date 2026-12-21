import { icons } from './controls'
import { t } from './i18n'
import { qrSvg } from './qr'
import { tx } from './render'
import { state } from './state'
import { esc } from './ui'

export function supportConfigured(): boolean {
  return state.boot?.platform?.supportConfigured === true
}

export function cryptoWallets() {
  return state.boot?.platform?.cryptoWallets ?? []
}

export function renderSupportRailButton(): string {
  const configured = supportConfigured()
  const detail = configured
    ? tx('Ko-fi · one-time or monthly')
    : tx('Coming soon')
  return `<button type="button" class="rail-link support-sbt" data-action="support-sbt"
      aria-label="${tx('Support S.B.T')}"
      title="${tx('Optional support helps S.B.T continue and improve.')}">
    <span class="rail-link-icon">${icons.kofi}</span>
    <span class="rail-link-text"><strong>${tx('Support S.B.T')}</strong><small>${detail}</small></span>
  </button>`
}

function renderWallet(wallet: ReturnType<typeof cryptoWallets>[number], index: number): string {
  const title = wallet.label?.trim() || `${wallet.coin} · ${wallet.network}`
  const qr = qrSvg(wallet.address, t('QR code for the {0} public address', title))
  return `<article class="support-wallet">
    <div class="support-wallet-head">
      <div>
        <strong>${esc(title)}</strong>
        <small>${tx('Coin')}: <bdi dir="ltr">${esc(wallet.coin)}</bdi> · ${tx('Network')}: <bdi dir="ltr">${esc(wallet.network)}</bdi></small>
      </div>
      <button type="button" class="btn sm" data-action="copy-wallet" data-wallet-index="${index}">
        ${icons.copy}<span>${tx('Copy address')}</span>
      </button>
    </div>
    <code class="support-address" dir="ltr">${esc(wallet.address)}</code>
    ${qr || `<p class="setting-desc">${tx('This address is too long for the built-in QR code. Use Copy address and check every character before sending.')}</p>`}
  </article>`
}

export function renderSupportSection(): string {
  const configured = supportConfigured()
  const wallets = cryptoWallets()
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
      <div class="support-crypto">
        <h4>${tx('Crypto (secondary option)')}</h4>
        <p class="setting-desc">${tx('For people who prefer crypto, public wallet addresses can be listed here by coin and network.')}</p>
        ${wallets.length
          ? `<div class="support-wallets">${wallets.map(renderWallet).join('')}</div>`
          : `<p class="support-status" role="status">${tx('Coming soon — no public crypto wallet address is configured in this build yet.')}</p>`}
        <p class="support-warning" role="note">${tx('Send only the exact coin on the exact network shown. A transfer sent with the wrong coin or network may be lost and cannot be reversed.')}</p>
        <p class="setting-desc">${tx('S.B.T only ever publishes public receiving addresses. Never enter or share a seed phrase or private key.')}</p>
      </div>
      <p class="setting-desc support-credits">${tx('Support here is for S.B.T. Credits for Vodka, larp, and other upstream work remain separate in CREDITS.md.')}</p>
    </div>
  </div>`
}
