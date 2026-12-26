import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { LAUNCHER_LANGUAGES, setLanguage, t } from '../src/i18n.ts'
import { frameGenProvider, launchHook, runtimePlan, vendor, warnNeuralRendering } from '../src/runtimePlan.ts'

registerHooks({
  resolve(specifier, context, next) {
    return next(/^(\.\/locales\/|\.\/(controls|ui|i18n|mods-catalog)$)/.test(specifier) ? specifier + '.ts' : specifier, context)
  },
})
const { renderMods } = await import('../src/mods.ts')

function fixture() {
  return {
    folders: [{ path: 'mods', default: true }, { path: 'other', fromEnv: true }],
    mods: [
      { name: '<x>&.asi', enabled: true, path: 'mods/<x>&.asi', folder: 'mods', shadowed: true },
      { name: 'a.dll', enabled: true, path: 'other/a.dll', folder: 'other', conflict: true },
    ],
    warnings: ['<script>bad()</script>'],
    noMods: true,
    vise: { enabled: true, canToggle: false, pluginsDir: 'plugins', scriptsDir: 'scripts', watch: false,
      plugins: [{ name: 'vise-luau.asi', enabled: false }], scripts: [{ name: 'one.luau', enabled: true }] },
  }
}
const inputs = html => html.match(/<input[^>]*>/g) ?? []

test('Mods safely renders every language and keeps file actions tied to their original paths', async () => {
  globalThis.document = { documentElement: {} }
  for (const [language] of LAUNCHER_LANGUAGES.slice(1)) {
    await setLanguage(language)
    const html = renderMods(fixture(), 'other', false, false)
    assert.ok(html.includes(t('Native mods')))
    assert.ok(html.includes(t('Inactive')))
    assert.ok(html.includes(t('Live reload is off.')))
    assert.doesNotMatch(html, /LARP_|vodka|larp/i)
    assert.doesNotMatch(html, /<x>|<script>/)
    assert.match(html, /&lt;x&gt;&amp;\.asi/)
    const switches = inputs(html).filter(i => i.includes('type="checkbox"'))
    assert.equal(switches.length, 6) // native + 2 files + VISE/plugin/script; catalog rows are buttons/states
    assert.deepEqual(switches.map(s => s.includes(' disabled')), [true, false, true, true, false, false])
    assert.match(html, /data-action="mods-install" data-feature="mohammed-merged"/)
    const key = switches[1].match(/data-mod="([^"]+)"/)[1]
    assert.deepEqual(JSON.parse(decodeURIComponent(key)), { kind: 'file', path: 'mods/<x>&.asi' })
  }
  await setLanguage('en')
})

test('the active headline excludes shadowed duplicates and conflicting native mods', () => {
  const list = fixture()
  list.noMods = false
  list.mods.push({ name: '<x>&.asi', enabled: true, path: 'other/<x>&.asi', folder: 'other' })
  const html = renderMods(list, 'other', false, false)
  assert.match(html, /<h1>Mods list<\/h1>/)
  assert.match(html, /<p>1 of 3 mods are on<\/p>/)
  assert.match(html, /Duplicate name/)
})

test('busy state prevents changes but leaves browsing and refresh available', () => {
  const list = fixture()
  const html = renderMods(list, 'other', false, true)
  assert.ok(inputs(html).every(input => input.includes(' disabled')))
  for (const kind of ['default', 'extra', 'plugins', 'scripts']) assert.ok(html.includes('id="mods-open-' + kind + '"'))
  assert.match(html, /data-action="mods-clear" disabled/)
  assert.match(html, /data-action="mods-browse" disabled/)
  assert.match(html, /data-action="mods-refresh">/)
  assert.match(renderMods({ ...list, vise: null, mods: [] }, '', false, false), new RegExp(t('No native mods found.').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
})

const packages = ['agility', 'sdl', 'dlss', 'dlss-int8', 'dlss-rr', 'dlss-latewarp', 'streamline', 'mfg', 'fsr', 'xess']
  .map(id => ({ id, status: 'Verified' }))
const settings = { upscaler: 'default', generator: 'default', generation: 'off', int8: false, rr: 'off', unlocker: false, frameWarp: 'off' }
test('only recommend packages needed by the selected GPU and features', () => {
  const plan = (vendorId, overrides, arch) => runtimePlan(packages, { vendorId, arch }, { ...settings, ...overrides }).recommended.map(p => p.id)
  assert.deepEqual(plan(0x1002), ['agility', 'sdl', 'fsr'])
  assert.deepEqual(plan(0x1002, { upscaler: 'dlss', generator: 'dlss', generation: '2x', unlocker: true, frameWarp: 'on' }), ['agility', 'sdl', 'fsr'])
  assert.deepEqual(plan(0x8086, { upscaler: 'xess' }), ['agility', 'sdl', 'xess'])
  assert.deepEqual(plan(0x10de, { upscaler: 'off' }), ['agility', 'sdl'])
  assert.deepEqual(plan(0x10de, { rr: 'on', int8: true, frameWarp: 'on', generation: '3x', unlocker: true }, 'ada'),
    ['agility', 'sdl', 'dlss', 'dlss-int8', 'dlss-rr', 'dlss-latewarp', 'streamline', 'mfg'])
  assert.equal(vendor({ vendorId: 0x1002, gpu: 'NVIDIA' }), 'amd')
  assert.equal(vendor({ gpu: 'Intel Arc' }), 'intel')
  assert.equal(vendor(), 'unknown')
})
test('DLSS providers and openNR warnings track the selected generation path, including Auto', () => {
  for (const [arch, int8, two, multi] of [
    ['ada', false, 'native', 'unlocker'], ['rtx40', true, 'native', 'unlocker'],
    ['blackwell', false, 'native', 'native'], ['rtx50', true, 'native', 'native'],
    ['turing', false, 'unlocker', 'unlocker'], ['rtx20', true, 'int8', 'int8'],
    ['ampere', true, 'int8', 'int8'], ['rtx30', false, 'unlocker', 'unlocker'],
    ['rdna3', true, 'none', 'none'], ['unknown', false, 'none', 'none'], [undefined, true, 'none', 'none'],
  ]) {
    for (const generator of ['default', 'dlss', 'fsr', 'xess']) {
      for (const multiplier of ['off', 'default', '2x', '3x', '4x']) {
        const dlss = ['default', 'dlss'].includes(generator)
        const expected = !dlss || ['off', 'default'].includes(multiplier) ? 'none' : multiplier === '2x' ? two : multi
        const provider = frameGenProvider(arch, int8, multiplier, generator)
        const label = [arch, int8, multiplier, generator].join('/')
        assert.equal(provider, expected, label)
        for (const unlocker of [true, false]) {
          assert.equal(warnNeuralRendering(false, provider, multiplier, unlocker), false, label)
          const warning = expected === 'unlocker' && (unlocker || multiplier === '3x' || multiplier === '4x')
          assert.equal(warnNeuralRendering(true, provider, multiplier, unlocker), warning, label)
        }
      }
    }
  }
})

// The same table as dlss_fg_runtime in the launcher backend.
test('a launch loads the RTX 20/30 hook while frame generation is off or FSR generates', () => {
  const hooks = (arch, cases) => {
    for (const [multiplier, generator, neural, expected] of cases) {
      const label = [arch, multiplier, generator, neural].join('/')
      assert.equal(launchHook(arch, false, multiplier, generator, neural), expected, label)
    }
  }
  for (const arch of ['turing', 'rtx20', 'ampere', 'rtx30']) {
    hooks(arch, [
      ['off', 'default', false, 'unlocker'], ['default', 'dlss', false, 'unlocker'], ['2x', 'dlss', false, 'unlocker'],
      ['2x', 'fsr', false, 'unlocker'], ['off', 'xess', false, 'unlocker'], ['2x', 'xess', false, 'none'],
      // openNR keeps it out until DLSS frame generation is saved. Auto is DLSS here.
      ['off', 'default', true, 'none'], ['off', 'dlss', true, 'none'], ['2x', 'fsr', true, 'none'],
      ['2x', 'dlss', true, 'unlocker'], ['3x', 'default', true, 'unlocker'],
    ])
    for (const neural of [true, false]) {
      for (const multiplier of ['off', '2x']) {
        for (const generator of ['default', 'dlss', 'fsr']) {
          assert.equal(launchHook(arch, true, multiplier, generator, neural), 'int8', 'openNR does not pause with INT8')
        }
      }
      assert.equal(launchHook(arch, true, '2x', 'xess', neural), 'none')
    }
  }
  for (const arch of ['ada', 'rtx40']) {
    hooks(arch, [
      ['off', 'dlss', false, 'none'], ['2x', 'dlss', false, 'none'], ['3x', 'dlss', false, 'unlocker'],
      ['4x', 'default', true, 'unlocker'], ['4x', 'fsr', false, 'none'],
    ])
  }
  for (const arch of ['blackwell', 'rtx50', 'rdna3', undefined]) {
    for (const multiplier of ['off', '2x', '4x']) assert.equal(launchHook(arch, false, multiplier), 'none')
  }
})

test('the plan installs what a standby hook needs for the live switch in F10', () => {
  const fg = ['streamline', 'mfg', 'dlss-int8', 'xess']
  const plan = (arch, overrides, vendorId = 0x10de) => runtimePlan(packages, { vendorId, arch },
    { ...settings, upscaler: 'fsr', unlocker: true, ...overrides }).recommended.map(pkg => pkg.id).filter(id => fg.includes(id))
  for (const arch of ['turing', 'ampere']) {
    for (const generation of ['off', 'default']) {
      assert.deepEqual(plan(arch, { generation }), ['streamline', 'mfg'], generation)
      assert.deepEqual(plan(arch, { generation, unlocker: false }), [])
      assert.deepEqual(plan(arch, { generation, customUnlocker: true }), ['streamline'])
      assert.deepEqual(plan(arch, { generation, neuralRendering: true }), [])
      for (const unlocker of [true, false]) {
        assert.deepEqual(plan(arch, { generation, int8: true, neuralRendering: true, unlocker }), ['dlss-int8', 'streamline'])
      }
    }
    assert.deepEqual(plan(arch, { generation: '2x', generator: 'fsr' }), ['streamline', 'mfg'])
    assert.deepEqual(plan(arch, { generation: '2x', neuralRendering: true }), ['streamline', 'mfg'])
    // Streamline stays out of an XeSS run.
    assert.deepEqual(plan(arch, { generation: '2x', generator: 'xess' }), ['xess'])
  }
  for (const arch of ['ada', 'blackwell', 'unknown', undefined]) {
    assert.deepEqual(plan(arch, {}), [], arch)
    assert.deepEqual(plan(arch, { int8: true }), [], arch)
  }
  assert.deepEqual(plan('ampere', { int8: true }, 0x1002), [])
})

test('FG package recommendations ignore stale unlocker flags and include INT8 even with FSR upscaling', () => {
  for (const [arch, generation, int8, extra] of [
    ['ada', '2x', false, []], ['ada', '3x', false, ['mfg']], ['blackwell', '4x', false, []],
    ['ampere', '2x', true, ['dlss-int8']], ['turing', '2x', false, ['mfg']],
  ]) {
    const gpu = { arch, vendorId: 0x10de }
    const plan = runtimePlan(packages, gpu, { ...settings, upscaler: 'fsr', generation, int8, unlocker: true })
    assert.deepEqual(plan.recommended.map(pkg => pkg.id).filter(id => ['mfg', 'dlss-int8'].includes(id)), extra, arch)
  }
})

test('an installed package with a mismatched hash still needs repair', () => {
  const altered = packages.map(p => ({ ...p, status: p.id === 'fsr' ? 'Installed' : p.id === 'mfg' ? 'Missing' : p.status }))
  const plan = runtimePlan(altered, { vendorId: 0x1002 }, settings)
  assert.deepEqual(plan.pending.map(p => p.id), ['fsr'])
  assert.equal(plan.verified, 2)
})

test('DLSS frame generation alone does not install the DLSS upscaling package', () => {
  for (const upscaler of ['fsr', 'off', 'dlss', 'default']) {
    const plan = runtimePlan(packages, { arch: 'ada', vendorId: 0x10de },
      { ...settings, upscaler, generator: 'dlss', generation: '2x' })
    const ids = plan.recommended.map(pkg => pkg.id)
    assert.equal(ids.includes('streamline'), true)
    assert.equal(ids.includes('dlss'), ['dlss', 'default'].includes(upscaler))
  }
})

test('Mods catalog credits gallery authors and only toggles installed files', async () => {
  const { MODS_CATALOG, catalogMatch } = await import('../src/mods-catalog.ts')
  assert.deepEqual(MODS_CATALOG.map(m => m.project), ['Arabic & tools', 'Handling & speedometer', 'Cars', 'Arabization'])
  assert.ok(MODS_CATALOG.flatMap(m => m.features).every(f => !f.label.startsWith('SBT ')))
  assert.deepEqual(MODS_CATALOG.map(m => m.author), ['Oden', 'мoaaтн', 'Mohammed 𓂃 ☁ ⋆', 'Ryū (معراب)'])
  for (const mod of MODS_CATALOG) assert.ok(mod.features.length >= 2 && mod.source.includes('Sawalftech'))
  const speedo = MODS_CATALOG[1].features.find(f => f.id === 'moaath-speedometer')
  assert.equal(catalogMatch(speedo, [{ name: 'MoaathSpeed.dll' }])?.name, 'MoaathSpeed.dll')
  assert.equal(catalogMatch(speedo, [{ name: 'Speedometer.asi' }]), undefined)
  assert.equal(catalogMatch(speedo, [{ name: 'other.dll' }]), undefined)
  await setLanguage('ar', null)
  const html = renderMods(fixture(), '', false, false)
  assert.doesNotMatch(html, /Story Mode|sbt-online|online-mode|الأونلاين/)
  assert.ok(!MODS_CATALOG.flatMap(m => m.features).some(f => f.id === 'oden-online'))
  assert.doesNotMatch(MODS_CATALOG[0].description, /online/i)
  assert.ok(html.includes('قائمة المودات') && /Oden/.test(html) && /Ryū/.test(html) && html.includes('mods-import'))
  await setLanguage('en', null)
})

test('installed hub mods show Open instead of install again', async () => {
  const list = { ...fixture(), mods: [], community: [
    { feature: 'meerab-hub', path: 'mods/community/meerab-hub/MeerabHub (2).exe', kind: 'hub' },
    { feature: 'moaath-modsdk', path: 'mods/community/moaath-modsdk/moaath-modsdk.rar', kind: 'archive' },
  ] }
  const html = renderMods(list, '', false, false)
  assert.match(html, /data-action="mods-launch-hub" data-feature="meerab-hub"/)
  assert.doesNotMatch(html, /data-action="mods-install" data-feature="meerab-hub"/)
  assert.match(html, /Archive saved in the mods folder/)
})

test('mods page has per-author cards, add-own, and DLL/ASI sections', () => {
  const html = renderMods(fixture(), '', false, false)
  assert.equal((html.match(/class="author-card"/g) ?? []).length, 4)
  assert.ok(html.includes('Install now — Oden app'))
  assert.doesNotMatch(html, /Unified mod|SBT mod guide/)
  assert.match(html, /status-pill is-missing/)
  const catalog = html.indexOf('class="mods-catalog"')
  const addOwn = html.indexOf('mods-panel add-own')
  const native = html.indexOf('mods-panel native-mods')
  assert.ok(catalog > -1 && addOwn > catalog && native > addOwn)
  assert.doesNotMatch(html, /side-card/)
})

test('launcher F-keys F1/F3/F4 only; F2/F5-F11 stay in-game layer keys', async () => {
  const { MOD_HOTKEYS } = await import('../src/mods-catalog.ts')
  assert.deepEqual(MOD_HOTKEYS, { F1: 'meerab-hub', F3: 'mohammed-merged', F4: 'moaath-handling' })
  const html = renderMods(fixture(), '', false, false)
  for (const k of ['F1','F3','F4']) assert.ok(html.includes(`data-hotkey="${k}"`), k)
  assert.equal((html.match(/hotkey-badge/g) ?? []).length, 3)
  assert.ok(html.includes('F12 opens the cars and speedometer menus'))
})

test('scan summary prevents false-empty when SBT features are installed', async () => {
  await setLanguage('en')
  const list = { folders: [{ path: 'mods', default: true }], mods: [], warnings: [], noMods: false, vise: null,
    community: [{ feature: 'x', path: 'mods/community/x', kind: 'hub' }],
    loadReport: { loaded: 2, failed: 1, noMods: false } }
  const html = renderMods(list, '', false, false)
  assert.match(html, /Scanned 1 mod folder\(s\): 0 native mod file\(s\), 1 SBT feature app\(s\) installed\./)
  assert.match(html, /Last launch loaded 2 mod\(s\), 1 failed\./)
  assert.doesNotMatch(html, /No native mods found\./)
})

test('mods page shows per-author install cards, no unified presentation', async () => {
  await setLanguage('en')
  const html = renderMods(fixture(), 'other', false, false)
  for (const name of ['Oden', 'мoaaтн', 'Mohammed', 'Ryū']) assert.ok(html.includes(name), name)
  assert.match(html, /Install now — Oden app/)
  assert.match(html, /data-action="mods-install" data-feature="mohammed-merged"/)
  assert.doesNotMatch(html, /Unified mod|SBT mod guide|Install all/)
})

test('each author has his own section; main button is launcher-only, side files optional', async () => {
  await setLanguage('en')
  const html = renderMods(fixture(), '', false, false)
  for (const id of ['oden', 'moaath', 'mohammed', 'meerab'])
    assert.ok(html.includes(`data-author-section="${id}"`), id)
  // Main buttons: exactly one per author, launcher/app feature only.
  const main = [...html.matchAll(/data-action="mods-install" data-feature="([^"]+)" data-install-scope="launcher-only"/g)].map(m => m[1])
  assert.deepEqual(main, ['oden-arabic-menu', 'moaath-handling', 'mohammed-merged', 'meerab-hub'])
  assert.match(html, /Install now — мoaaтн launcher/)
  assert.match(html, /Install now — Mohammed 𓂃 ☁ ⋆ app/)
  assert.match(html, /Install now — Ryū \(معراب\) app/)
  // Side files: only мoaaтн's real separate files, each its own button.
  const side = [...html.matchAll(/data-action="mods-install" data-feature="([^"]+)" data-install-scope="optional-side-file"/g)].map(m => m[1])
  assert.deepEqual(side, ['moaath-speedometer', 'moaath-rpc', 'moaath-modsdk'])
  assert.equal((html.match(/Optional side files/g) ?? []).length, 1)
  // No side file is bundled into a main button, and hub-inside features
  // get no invented separate download.
  for (const id of side) assert.ok(!main.includes(id), id)
  for (const id of ['oden-fg', 'oden-map', 'meerab-homestead', 'mohammed-cars'])
    assert.doesNotMatch(html, new RegExp(`data-action="mods-install" data-feature="${id}"`))
  assert.match(html, /Everything else from Oden is inside his app/)
  assert.match(html, /side files are optional downloads you may install or skip/)
  assert.match(html, /Launcher updates arrive inside the author/)
})

test('author sections state the rule in Arabic and side files show installed state', async () => {
  await setLanguage('ar', null)
  const list = { ...fixture(), mods: [{ name: 'vi_rpc.asi', enabled: true, path: 'mods/vi_rpc.asi', folder: 'mods' }],
    community: [{ feature: 'moaath-modsdk', path: 'mods/community/moaath-modsdk/moaath-modsdk.rar', kind: 'archive' }] }
  const html = renderMods(list, '', false, false)
  assert.ok(html.includes('كل صاحب مود له قسمه لحاله'))
  assert.ok(html.includes('الملفات الجانبية اختيارية'))
  assert.match(html, /تثبيت الآن — لانشر/)
  assert.match(html, /تثبيت الآن — تطبيق .?Oden/)
  assert.match(html, /باقي أشياء .?Oden.? داخل تطبيقه نفسه/)
  // Installed side files still offer their own button (reinstall/repair).
  assert.match(html, /data-feature="moaath-rpc" data-install-scope="optional-side-file"/)
  assert.match(html, /data-feature="moaath-modsdk" data-install-scope="optional-side-file"/)
  await setLanguage('en', null)
})

test('installed state is exact per author and per side file', async () => {
  await setLanguage('en')
  const base = { folders: [{ path: 'mods', default: true }], mods: [], warnings: [],
    noMods: false, vise: null, community: [], loadReport: null }
  const pills = html => [...html.matchAll(/status-pill (is-installed|is-missing)/g)].map(m => m[1])
  // Nothing installed: every author + side file is Not installed, big install buttons.
  let html = renderMods(base, '', false, false)
  assert.ok(pills(html).length >= 7 && pills(html).every(p => p === 'is-missing'))
  assert.equal((html.match(/btn install-now/g) ?? []).length, 7)
  assert.doesNotMatch(html, /btn open-app/)
  // Only Oden's hub present: only Oden installed.
  html = renderMods({ ...base, community: [
    { feature: 'oden-arabic-menu', path: 'mods/community/oden-arabic-menu/Oden.exe', kind: 'hub' }] }, '', false, false)
  assert.match(html, /data-author-section="oden"[\s\S]*?status-pill is-installed/)
  assert.match(html, /data-action="mods-launch-hub" data-feature="oden-arabic-menu"/)
  for (const id of ['moaath', 'mohammed', 'meerab'])
    assert.match(html, new RegExp(`data-author-section="${id}"[\\s\\S]*?status-pill is-missing`))
  // A side file alone does not mark the main launcher installed.
  html = renderMods({ ...base, mods: [
    { name: 'vi_rpc.asi', enabled: true, path: 'mods/vi_rpc.asi', folder: 'mods' }] }, '', false, false)
  assert.match(html, /data-author-section="moaath"[\s\S]*?status-pill is-missing/)
  assert.match(html, /data-action="mods-install" data-feature="moaath-handling" data-install-scope="launcher-only"/)
  // Broad names never false-positive other features.
  html = renderMods({ ...base, mods: [
    { name: 'card-game.dll', enabled: true, path: 'mods/card-game.dll', folder: 'mods' },
    { name: 'maple.asi', enabled: true, path: 'mods/maple.asi', folder: 'mods' },
    { name: 'rpc-helper.dll', enabled: true, path: 'mods/rpc-helper.dll', folder: 'mods' },
    { name: 'oden-helper.dll', enabled: true, path: 'mods/oden-helper.dll', folder: 'mods' },
  ], community: [
    { feature: 'meerab-hub', path: 'mods/community/meerab-hub/leftover.rar', kind: 'archive' },
  ] }, '', false, false)
  assert.ok(pills(html).every(p => p === 'is-missing'), pills(html).join(','))
  // Exact native files do count, including a parked .disabled copy.
  html = renderMods({ ...base, mods: [
    { name: 'Handling.asi', enabled: true, path: 'mods/Handling.asi', folder: 'mods' },
    { name: 'CarsVIMod.dll.disabled', enabled: false, path: 'mods/CarsVIMod.dll.disabled', folder: 'mods' },
  ] }, '', false, false)
  assert.match(html, /data-author-section="moaath"[\s\S]*?status-pill is-installed/)
  assert.match(html, /data-author-section="mohammed"[\s\S]*?status-pill is-installed/)
  assert.match(html, /data-author-section="oden"[\s\S]*?status-pill is-missing/)
})

test('old-location installs are recognized; migration failure offers retry/dismiss', async () => {
  await setLanguage('en')
  const base = { folders: [{ path: 'mods', default: true }], mods: [], warnings: [],
    noMods: false, vise: null, community: [], loadReport: null }
  // Handling launcher exe in the mods folder (old location) counts.
  let html = renderMods({ ...base, community: [
    { feature: 'moaath-handling', path: 'mods/Handling.exe', kind: 'hub' }] }, '', false, false)
  assert.match(html, /data-author-section="moaath"[\s\S]*?status-pill is-installed/)
  assert.match(html, /data-action="mods-launch-hub" data-feature="moaath-handling"/)
  // Migration failure: clear error with retry and dismiss, nothing hidden.
  html = renderMods(base, '', false, false, 'download failed')
  assert.match(html, /clean-reinstall failed; your old files were restored/)
  assert.match(html, /data-action="mods-migration-retry"/)
  assert.match(html, /data-action="mods-migration-dismiss"/)
})
