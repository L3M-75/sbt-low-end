// SBT Online section: launch mode (Story Mode | Online) and server choice,
// persisted locally. The online feature loads before the title starts, so
// the choice applies on the next launch. No server list is bundled: the
// inspected online program is closed and exposes no documented server
// interface, so the user enters the server they play on.
import { esc } from './ui'

const MODE_KEY = 'sbt-online-mode'
const SERVER_KEY = 'sbt-online-server'

export type OnlineMode = 'story' | 'online'

export function onlineMode(): OnlineMode {
  try { return localStorage.getItem(MODE_KEY) === 'online' ? 'online' : 'story' } catch { return 'story' }
}
export function setOnlineMode(mode: OnlineMode) {
  try { localStorage.setItem(MODE_KEY, mode) } catch { /* session only */ }
}
export function onlineServer(): string {
  try { return localStorage.getItem(SERVER_KEY) ?? '' } catch { return '' }
}
export function setOnlineServer(server: string) {
  try { localStorage.setItem(SERVER_KEY, server.trim()) } catch { /* session only */ }
}

export function renderOnlineSection(busy: boolean): string {
  const mode = onlineMode()
  const server = onlineServer()
  return `<section class="mods-panel sbt-online" id="sbt-hub-online">
    <header class="mods-section-head compact"><span class="mods-eyebrow">ONLINE</span><h2>الأونلاين</h2>
    <p>اختر السيرفر هنا، واختر كيف تبدأ: القصة أو الأونلاين. اختيارك ينحفظ ويطبق التشغيل الجاي، وفعّل ميزة الأونلاين من قائمة المودات تحت.</p></header>
    <div class="mod-buttons sbt-online-modes" role="group" aria-label="Story Mode / Online">
      <button type="button" class="btn ${mode === 'story' ? '' : 'ghost'}" data-action="online-mode" data-mode="story" ${busy ? 'disabled' : ''}>Story Mode</button>
      <button type="button" class="btn ${mode === 'online' ? '' : 'ghost'}" data-action="online-mode" data-mode="online" ${busy ? 'disabled' : ''}>Online</button>
    </div>
    <label class="sbt-online-server">السيرفر
      <input type="text" id="sbt-online-server" dir="ltr" placeholder="server name or address" value="${esc(server)}" ${busy ? 'disabled' : ''}>
    </label>
    <div class="mod-buttons">
      <button type="button" class="btn ghost" data-action="online-server-save" ${busy ? 'disabled' : ''}>حفظ السيرفر</button>
    </div>
    <p class="mod-note">داخل اللعبة اضغط F12 وافتح قسم الأونلاين: Story Mode وOnline هناك بعد، والاختيار نفسه.</p>
  </section>`
}
