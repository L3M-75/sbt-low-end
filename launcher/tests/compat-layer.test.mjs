import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')

test('v0.1.37 compatibility layer master switch is off by default and local-only', () => {
  const config = read('../src-tauri/src/config.rs')
  assert.match(config, /exp_compat_layer: false/)
  assert.match(config, /exp_compat_layer: defaults\.exp_compat_layer/)
  assert.match(config, /exp_compat_layer: local\.exp_compat_layer/)
  assert.match(read('../src/persistence.ts'), /'expCompatLayer'/)
  assert.match(read('../src-tauri/src/profiles.rs'), /"expCompatLayer"/)
  assert.match(read('../src/types.ts'), /expCompatLayer: boolean/)
})

test('bundle applies curated layer switches and never bundles ENG-0004', () => {
  const env = read('../src-tauri/src/process/environment.rs')
  const bundle = env.slice(env.indexOf('COMPAT_LAYER_ENV'), env.indexOf('/// A `LARP_*` variable'))
  for (const key of [
    'LARP_BG_ECORES', 'LARP_AUDIO_ASYNC', 'LARP_AUDIO_MMCSS', 'LARP_BARRIER_MERGE',
    'LARP_COALESCE_SENDS', 'LARP_COALESCE_LIST_BARRIERS', 'LARP_COALESCE_MIXED_BARRIERS',
    'LARP_HEAP_COALESCE', 'LARP_COPY_SLAB_REUSE', 'LARP_DSTORAGE_STARVATION_GUARD',
    'LARP_DSTORAGE_PRIORITY', 'LARP_DRIVER_CACHE_WARM', 'LARP_SUBMIT_AHEAD',
    'LARP_COMPILER_GUARD', 'LARP_OPT_VIEW_MIRROR', 'LARP_OPT_RELEASE_HELD',
    'LARP_TEXTURE_AT_CACHE', 'LARP_KEPT_MIPS_MB',
    'LARP_ENGINE', 'LARP_OBJECT_DIRECT', 'LARP_HEAP_DIRECT', 'LARP_FED_DIRECT',
  ]) assert.ok(bundle.includes(key), key)
  assert.match(bundle, /\("LARP_ENGINE", "engine-b"\)/)
  for (const risky of [
    'LARP_CBV_SCRATCH_REUSE', 'LARP_ASYNC_CLOSE', 'LARP_COPY_SLAB_BINS',
    'LARP_THIN_PRIORITY', 'LARP_COPY_ADMIT_RESERVE_MB',
  ]) assert.ok(!bundle.includes(risky), risky)
  assert.match(env, /if launch\.exp_compat_layer/)
})

test('settings UI, benchmark stamp, diagnostics and docs name the bundle', () => {
  assert.match(read('../src/controls.ts'), /Experimental: complete compatibility layer/)
  assert.match(read('../src/pages/settings/sections.ts'), /'expCompatLayer'/)
  assert.match(read('../src/benchmark.ts'), /Compatibility layer bundle: ON/)
  assert.match(read('../src/benchmark.ts'), /Compatibility layer bundle: OFF/)
  assert.match(read('../src-tauri/src/diagnostics.rs'), /"expCompatLayer": opt\.exp_compat_layer/)
  const doc = read('../../docs/compat-layer.md')
  assert.match(doc, /experimental prerelease/)
  assert.match(doc, /How to test/)
  assert.match(doc, /AMER/)
  assert.match(read('../src/benchmark.ts'), /621/)
  assert.match(read('../src/benchmark.ts'), /Engine B second engine/)
  assert.match(read('../src-tauri/src/process/environment.rs'), /join\("engine-b"\)/)
  assert.match(read('../src-tauri/src/diagnostics.rs'), /"engine": if opt\.exp_compat_layer/)
  assert.match(read('../../apps/larp/src/main.rs'), /LARP_ENGINE/)
  assert.match(read('../../CREDITS.md'), /MorizBrasco\/amer/)
})

test('v0.1.37 report warns on 621.x + MFG unlocker startup-crash combination', () => {
  const bench = read('../src/benchmark.ts')
  assert.match(bench, /Startup crash risk: NVIDIA 621\.x driver \+ Unlock frame generation/)
  assert.match(bench, /badDriver && launch\.useMfgUnlocker/)
  assert.match(bench, /game-folder proxy mods .* still load/)
  // tracing-core is a dependency at 0.1.36; the 0.1.37 version bump must
  // never rewrite it (that broke the first v0.1.37 release build).
  for (const lock of ['../../Cargo.lock', '../src-tauri/Cargo.lock']) {
    assert.match(read(lock), /name = "tracing-core"\nversion = "0\.1\.36"/)
  }
})
