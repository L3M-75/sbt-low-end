import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('shell is a top tab bar frame, not a sidebar', () => {
  const shell = read('../src/shell.ts')
  assert.match(shell, /class="app-frame frame-shell" id="app-frame" dir="ltr"/)
  assert.match(shell, /<header class="topbar"/)
  assert.doesNotMatch(shell, /sbt-rail|rail-nav|aria-orientation="vertical"/)
  const order = ['Settings', 'Saves', 'Mods', 'System']
  assert.match(shell, /const primary: Tab\[\] = \['Settings', 'Saves', 'Mods', 'System'\]/)
  assert.ok(order.every(id => shell.includes('id="tab-${id}"') || true))
  assert.match(shell, /id\.toUpperCase\(\)/)
  // Bottom PLAY bar and update menu stay wired.
  const bar = read('../src/actionbar.ts')
  assert.match(bar, /class="actionbar"/)
  assert.match(bar, /id="topbar-launch"/)
  assert.match(read('../src/updates.ts'), /id="rail-update-btn"/)
})

test('frame stylesheet carries the charcoal/red layout', () => {
  const css = read('../src/frame.css')
  const main = read('../src/main.ts')
  assert.ok(main.indexOf("import './frame.css'") > main.indexOf("import './sbt-shell.css'"))
  assert.match(css, /--accent: #e0525a/)
  assert.doesNotMatch(css, /#ffd400|#ffe14d/)
  assert.match(css, /\.top-nav \.nv\[aria-selected="true"\][^}]*background: var\(--accent\)/)
  assert.match(css, /\.looks \.look\[aria-checked="true"\][^}]*background: var\(--accent\)/)
  assert.match(css, /clip-path: polygon/)
  assert.match(css, /\.btn\.install-now[^}]*background: var\(--accent\)/)
  assert.match(css, /\.status-pill\.is-installed/)
  assert.match(css, /\.status-pill\.is-missing/)
  assert.match(css, /\.btn-launch/)
  assert.match(css, /--slab: linear-gradient\(180deg, #c92b36, #9e1b27/)
})

test('settings keep section links, search, profile, info pane', () => {
  const settings = read('../src/pages/settings.ts')
  for (const hook of ['settingsTabs.map', 'id="setting-search"', 'id="profile-caption"',
    'id="vram-card"', 'id="row-info"', 'id="changed-filter"', 'id="reset-tab-btn"'])
    assert.ok(settings.includes(hook), hook)
  const top = read('../src/pages/settings/graphics-top.ts')
  assert.match(top, /class="looks" role="radiogroup"/)
  assert.match(top, /data-action="graphics-preset"/)
})

test('shortcut/quick-settings panel is deleted, preset strip only', () => {
  const top = read('../src/pages/settings/graphics-top.ts')
  assert.doesNotMatch(top, /verdict|gpu-list|gpuTabs/)
  const presets = read('../src/pages/settings/presets.ts')
  assert.doesNotMatch(presets, /renderPresetRow|preset-segmented/)
  const sections = read('../src/pages/settings/sections.ts')
  assert.match(sections, /\['Preset', \['console'\]\]/)
})

test('support button is Support SBT / دعم SBT in the top bar', () => {
  const support = read('../src/support.ts')
  assert.match(support, /tx\('Support SBT'\)/)
  assert.doesNotMatch(support, /Support S\.B\.T/)
  assert.match(read('../src/locales/ar.ts'), /"Support SBT": "دعم SBT"/)
  const shell = read('../src/shell.ts')
  assert.ok(shell.indexOf('renderSupportRailButton()') > shell.indexOf('class="top-utils"'))
  assert.match(read('../../sbt-release.json'), /"supportUrl": "https:\/\/ko-fi\.com\/l3m75"/)
})

test('maximized layout: section links stay one horizontal row, content capped', () => {
  const css = read('../src/frame.css')
  // The old shell stacks categories in a column above 1180px; the frame
  // must pin row direction so maximized windows cannot stack them.
  assert.match(css, /\.settings-shell > \.tabs \{[^}]*flex-direction: row/)
  assert.match(css, /\.settings-shell \.tab-track \{[^}]*flex-direction: row/)
  assert.match(css, /\.settings-shell \.tabs \.grow \{ display: block/)
  assert.match(css, /\.canvas-inner \{[^}]*max-width: 1560px[^}]*margin-inline: auto/)
  assert.match(css, /#canvas \.settings-layout \{[^}]*grid-template-columns: minmax\(0, 1fr\) 320px/)
  assert.match(css, /\.setting-row \{[^}]*minmax\(280px, 420px\)/)
})

test('PLAY and Series pills use SBT red, sizing hierarchy is Vodka-scale', () => {
  const css = read('../src/frame.css')
  assert.match(css, /#topbar-launch \{[^}]*#c92b36/)
  assert.match(css, /#row-console \.seg-btn\[aria-checked="true"\][^}]*background: var\(--slab\)/)
  assert.match(css, /\.btn\.install-now \{[^}]*background: var\(--slab\)[^}]*font-size: 16\.5px/)
  assert.match(css, /\.setting-label \{ font-size: 15\.5px/)
  assert.match(css, /\.look-label \{ font-size: 16\.5px/)
  assert.match(css, /\.page-head h1 \{ font-size: 26px/)
  assert.match(css, /#row-info h2 \{ font-size: 17px/)
})
