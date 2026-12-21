import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

// The product the user sees is S.B.T only. Upstream names may remain in
// credits/licence files and in internal migration code, never in launcher
// text or translations.
test('launcher text and translations carry no upstream product names', async () => {
  const dir = new URL('../src/locales/', import.meta.url)
  for (const file of readdirSync(dir).filter(f => f.endsWith('.ts'))) {
    const { default: catalog } = await import(new URL(file, dir))
    for (const [key, value] of Object.entries(catalog)) {
      assert.doesNotMatch(value, /vodka|larp/i, `${file}: ${key}`)
    }
  }
  const src = new URL('../src/', import.meta.url)
  const walk = url => readdirSync(url, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? walk(new URL(entry.name + '/', url)) : [new URL(entry.name, url)])
  for (const url of walk(src)) {
    if (!/\.(ts|css|html)$/.test(url.pathname) || url.pathname.includes('/locales/')) continue
    // backend-text.ts and logs.ts only match legacy backend wording in
    // order to display S.B.T instead.
    if (/\/(backend-text|logs)\.ts$/.test(url.pathname)) continue
    const text = readFileSync(url, 'utf8')
    assert.doesNotMatch(text, /VODKA|Vodka|LarpCity/, url.pathname)
  }
})

test('a new version offers update now, later, or skip, and is not forced', () => {
  const updates = readFileSync(new URL('../src/updates.ts', import.meta.url), 'utf8')
  for (const label of ['Download & install', 'Later', 'Skip this version']) {
    assert.ok(updates.includes(`tx('${label}')`), label)
  }
  assert.match(updates, /autoInstallUpdatesEnabled\(\)[\s\S]*?=== true/)
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
  assert.match(main, /autoInstallUpdates \?\?= false/)
})

test('the launcher carries a local bilingual update list', async () => {
  const { releaseHistory } = await import('../src/changelog.ts').catch(() => ({ releaseHistory: null }))
  const source = readFileSync(new URL('../src/changelog.ts', import.meta.url), 'utf8')
  assert.match(source, /version: '0\.1\.1'/)
  assert.match(source, /version: '0\.1\.0'/)
  assert.doesNotMatch(source, /https?:\/\//)
  const updates = readFileSync(new URL('../src/updates.ts', import.meta.url), 'utf8')
  assert.match(updates, /data-action="show-changelog"/)
  assert.match(updates, /getLanguage\(\) === 'ar' \? entry\.ar : entry\.en|arabic \? entry\.ar : entry\.en/)
})
