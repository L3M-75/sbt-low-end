import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
const main = read('../src/main.ts')
const benchmark = read('../src/benchmark.ts')
const modsPage = read('../src/pages/mods.ts')
const mods = read('../src/mods.ts')
const modsCss = read('../src/mods.css')

test('launcher does not poll settings.ini while playing, hidden, or unfocused', () => {
  assert.match(main, /document\.hidden \|\| !document\.hasFocus\(\) \|\| state\.process\?\.active/)
  assert.match(main, /document\.hidden \|\| !document\.hasFocus\(\) \|\| !state\.process\?\.active/)
})

test('benchmark report includes system RAM and VRAM load verdict', () => {
  assert.match(benchmark, /System RAM: \$\{gib\(hw\?\.ramBytes\)\}/)
  assert.match(benchmark, /VRAM peak load:/)
  assert.match(benchmark, /Resource verdict: VRAM peak above 92%/)
})

test('mods list reuses a fresh scan and dedupes refreshes', () => {
  assert.match(modsPage, /modsRefreshInFlight/)
  assert.match(modsPage, /Date\.now\(\) - modsRefreshedAt < 4000/)
  assert.match(modsPage, /refreshMods\(true\)/)
  assert.match(mods, /installedIds/)
})

test('mod install shows progress bar with stage and percent', () => {
  assert.match(mods, /mod-progress-fill/)
  assert.match(mods, /Downloading mod… \{0\}%/)
  assert.match(modsPage, /mods-progress/)
  assert.match(modsCss, /prefers-reduced-motion: reduce/)
  assert.match(modsCss, /\.author-cards \{ grid-template-columns: repeat\(auto-fit/)
})

test('benchmark report includes hardware support, pacing targets, cache verdict', () => {
  assert.match(benchmark, /\[Hardware support\]/)
  assert.match(benchmark, /below the 8 GiB supported floor/)
  assert.match(benchmark, /Windows below 30 FPS:/)
  assert.match(benchmark, /Hitch windows per measured minute:/)
  assert.match(benchmark, /Cache verdict: warm cache/)
  assert.match(main, /!document\.hasFocus\(\) \|\| !state\.process\?\.active/)
})

test('benchmark report states measurement quality and severe hitch rate', () => {
  assert.match(benchmark, /Measurement quality: too short to judge a preset/)
  assert.match(benchmark, /Severe hitch windows per measured minute:/)
})

test('log-line parsing and resize work are gated/coalesced', () => {
  const frameMetrics = read('../src/frameMetrics.ts')
  const shaderStats = read('../src/shaderStats.ts')
  assert.match(frameMetrics, /text\.includes\('times between presents'\)/)
  assert.match(shaderStats, /lower\.includes\('shaders \('\)/)
  assert.match(main, /resizeFrame = requestAnimationFrame/)
})

test('benchmark report states hitch clustering and session drift', () => {
  assert.match(benchmark, /Longest run of consecutive hitch windows:/)
  assert.match(benchmark, /Median frame-time drift \(2nd half vs 1st\):/)
  assert.match(benchmark, /Hitch clustering: 3\+ hitch windows in a row/)
  const actionbar = read('../src/actionbar.ts')
  assert.match(actionbar, /only touch the DOM/)
  assert.match(actionbar, /titleEl\.textContent !== title/)
})

test('benchmark report states hitch time share; drawer and shader parsing stay cheap', () => {
  assert.match(benchmark, /Measured time inside hitch windows:/)
  assert.match(benchmark, /Hitch time share: over 10%/)
  const play = read('../src/pages/play.ts')
  assert.match(play, /function setDrawerText/)
  assert.match(play, /element\.textContent !== text/)
  const shaderStats = read('../src/shaderStats.ts')
  assert.match(shaderStats, /digit-free lines/)
})

test('benchmark report states mean/IQR, severe share, calm streak, coverage, tail drift', () => {
  assert.match(benchmark, /Mean window frame time:/)
  assert.match(benchmark, /p25\/p75 window frame time:/)
  assert.match(benchmark, /Measured time inside severe hitch windows:/)
  assert.match(benchmark, /Longest hitch-free run:/)
  assert.match(benchmark, /Longest-frame coverage:/)
  assert.match(benchmark, /p99 frame-time drift \(2nd half vs 1st\):/)
  assert.match(benchmark, /Severe hitch time share: over 5%/)
  assert.match(benchmark, /Measurement completeness:/)
  assert.match(benchmark, /Newly translated rate:/)
  assert.match(benchmark, /Pipeline yield:/)
  assert.match(benchmark, /Measured coverage:/)
  assert.match(benchmark, /VRAM budget use:/)
  const frameMetrics = read('../src/frameMetrics.ts')
  assert.match(frameMetrics, /text\.includes\('median'\)/)
  assert.match(frameMetrics, /text\.includes\('longest'\)/)
})

test('benchmark report states p10, tight consistency, longest-frame median, calm seconds, skewness', () => {
  assert.match(benchmark, /p10 window frame time:/)
  assert.match(benchmark, /Tight consistent windows \(within 1\.25x median\):/)
  assert.match(benchmark, /Median \/ p90 longest frame per window:/)
  assert.match(benchmark, /Longest hitch-free stretch:/)
  assert.match(benchmark, /Average window length:/)
  assert.match(benchmark, /Frame-time skewness:/)
  assert.match(benchmark, /Windows below 45 FPS:/)
  assert.match(benchmark, /Tail skew: frame-time skewness above 0\.5/)
  assert.match(benchmark, /Tight consistency: under 80%/)
})

test('benchmark report states per-window median, mean-median gap, calm share', () => {
  assert.match(benchmark, /Median \/ p90 per-window median frame time:/)
  assert.match(benchmark, /Mean-vs-median gap inside windows:/)
  assert.match(benchmark, /Median coverage:/)
  assert.match(benchmark, /Measured time without hitches:/)
  assert.match(benchmark, /p99 longest frame per window:/)
  assert.match(benchmark, /Windows below 90 FPS:/)
  assert.match(benchmark, /Inside-window tail:/)
  assert.match(benchmark, /Calm time:/)
})

test('benchmark report states tail ratios, outlier windows, frame shares, p90 drift', () => {
  assert.match(benchmark, /Tail ratios: p95\/median/)
  assert.match(benchmark, /Very tight consistent windows \(within 1\.1x median\):/)
  assert.match(benchmark, /Outlier windows \(slower than 2x median\):/)
  assert.match(benchmark, /Window frame-time range ratio \(slowest\/fastest\):/)
  assert.match(benchmark, /p75 \/ p95 longest frame per window:/)
  assert.match(benchmark, /p99 per-window median frame time:/)
  assert.match(benchmark, /Typical worst-frame ratio:/)
  assert.match(benchmark, /Measured frames inside hitch windows:/)
  assert.match(benchmark, /Windows below 120 FPS:/)
  assert.match(benchmark, /p90 frame-time drift \(2nd half vs 1st\):/)
  assert.match(benchmark, /Tail ratio: p99 window frame time over 2x the median/)
  assert.match(benchmark, /Outlier windows: over 5%/)
  assert.match(benchmark, /p90 drift: second-half p90 over 10%/)
})

test('benchmark report states MAD, trimmed mean, spread ratios, time shares, drift', () => {
  assert.match(benchmark, /Median absolute deviation:/)
  assert.match(benchmark, /Trimmed mean window frame time/)
  assert.match(benchmark, /Spread ratios: p90\/p10/)
  assert.match(benchmark, /Windows within \+\/-10% of median:/)
  assert.match(benchmark, /Measured time below 60 FPS windows:/)
  assert.match(benchmark, /Hitch windows per 1000 frames:/)
  assert.match(benchmark, /Mean longest \/ mean median frame per window:/)
  assert.match(benchmark, /Worst-frame tail ratio:/)
  assert.match(benchmark, /Mean frame-time drift \(2nd half vs 1st\):/)
  assert.match(benchmark, /p95 frame-time drift \(2nd half vs 1st\):/)
  assert.match(benchmark, /Robust spread: median absolute deviation over 25%/)
  assert.match(benchmark, /Time below 60 FPS: over 10%/)
  assert.match(benchmark, /Extreme windows: the mean sits over 10%/)
  assert.match(benchmark, /p95 drift: second-half p95 over 10%/)
})

test('v0.1.29: 2060-class presets open 60 cap + smart FG, report translation/memory verdicts', () => {
  const presets = read('../src/graphics-presets.ts')
  assert.match(presets, /id: 'safe-2060'[\s\S]*?frameRate: '60', frameGen: true/)
  assert.match(presets, /id: 'balanced-2060-super'[\s\S]*?frameRate: '60', frameGen: true/)
  assert.match(presets, /smart 2× frame generation \(FSR fallback, DLSS when ready; adds VRAM\/latency/)
  // Potato keeps Performance upscaling: no silent quality cut for weakest cards.
  assert.match(presets, /id: 'potato', label: 'Potato', console: 'series-s', resolution: '1280x720',\n    mode: 'performance'/)
  assert.match(benchmark, /\[Translation health and memory\]/)
  assert.match(benchmark, /Translation verdict: warm cache reused/)
  assert.match(benchmark, /CPU\/GPU\/wait frame-time split: not collected/)
  assert.match(benchmark, /Memory verdict: VRAM peak/)
  assert.match(benchmark, /Stable-30 verdict:/)
  assert.match(benchmark, /Rendered-vs-generated:/)
  assert.match(benchmark, /60 FPS readiness:/)
  assert.match(benchmark, /Ultra Performance upscaling \(disclosed trade-off: softer image\)/)
  const launcherSh = read('../../linux/tests/launcher.sh')
  assert.doesNotMatch(launcherSh, /LARP_LOG_FILE=\$\(</)
})

test('v0.1.30: split capture, 144/240 caps, 8 GiB class floor, preset parity guard', () => {
  const frameMetrics = read('../src/frameMetrics.ts')
  assert.match(frameMetrics, /updateFrameSplit/)
  assert.match(frameMetrics, /text\.includes\(SPLIT_MARKER\)/)
  assert.match(benchmark, /Bound verdict: GPU-bound/)
  assert.match(benchmark, /Bound verdict: CPU\/layer-bound/)
  assert.match(benchmark, /enable GPU crash diagnostics in Settings for one run/)
  assert.match(benchmark, /7\.5 \* 2 \*\* 30/)
  assert.match(benchmark, /Native base estimate/)
  const controls = read('../src/controls.ts')
  assert.match(controls, /\{ value: '144', label: '144' \}/)
  assert.match(controls, /\{ value: '240', label: '240' \}/)
  const env = read('../src-tauri/src/process/environment.rs')
  assert.match(env, /child\.env\("LARP_CARD_TIMES", "1"\)/)
  // Preset parity: every preset frame cap is a real control choice, and
  // every preset upscaler mode is a known tier (no invented values).
  const presets = read('../src/graphics-presets.ts')
  const caps = [...controls.matchAll(/\{ value: '(\d+)', label: '\d+' \}/g)].map(m => m[1])
  for (const m of presets.matchAll(/frameRate: '(\d+)'/g)) assert.ok(caps.includes(m[1]), m[1])
  for (const m of presets.matchAll(/mode: '([a-z ]+)'/g)) {
    assert.ok(['performance', 'balanced', 'quality', 'ultra quality', 'ultra performance'].includes(m[1]), m[1])
  }
})

test('v0.1.31: VRAM trim resolution rung, 2060 output warning, memory/tail verdicts', () => {
  const budget = read('../src/budget.ts')
  assert.match(budget, /\['resolution', '1920x1080'\]/)
  assert.match(budget, /\['upscaler_mode', 'ultra performance'\]/)
  const presets = read('../src/graphics-presets.ts')
  assert.match(presets, /Output above 1920x1080 on an RTX 2060-class card/)
  assert.match(benchmark, /VRAM over-budget verdict/)
  assert.match(benchmark, /System RAM pressure verdict/)
  assert.match(benchmark, /Output resolution verdict/)
  assert.match(benchmark, /Tail verdict/)
})

test('v0.1.32: frame-cost accounting, draw/density rung, VRAM number clarity', () => {
  assert.match(benchmark, /\[Frame cost\]/)
  assert.match(benchmark, /halving work per frame/)
  assert.match(benchmark, /Cost factor to 60 native/)
  assert.match(benchmark, /draw 40%, crowd\/traffic density 20%/)
  assert.match(benchmark, /VRAM numbers explained/)
  const fit = read('../src/vram-fit.ts')
  assert.match(fit, /Estimate vs usable budget, not card total/)
})

test('v0.1.33: experimental native-60 preset, ENG-0004 A/B switches, warm-cache/zero-spill proof', () => {
  const presets = read('../src/graphics-presets.ts')
  assert.match(presets, /native-60-experimental/)
  assert.match(presets, /mode: 'balanced', texture: '1 level down', draw: '50%', density: '30%'/)
  assert.match(presets, /gave the same native FPS with slower texture completion/)
  assert.match(presets, /Experimental, not a promise/)
  const env = read('../src-tauri/src/process/environment.rs')
  for (const name of ['LARP_CBV_SCRATCH_REUSE', 'LARP_ASYNC_CLOSE', 'LARP_COPY_SLAB_BINS']) {
    assert.match(env, new RegExp('child\\.env\\("' + name + '", "1"\\)'))
  }
  const config = read('../src-tauri/src/config.rs')
  assert.match(config, /exp_cbv_scratch_reuse: false/)
  assert.match(config, /exp_async_close: false/)
  assert.match(config, /exp_copy_slab_bins: false/)
  assert.match(benchmark, /\[Experimental A\/B\]/)
  assert.match(benchmark, /Warm-cache proof/)
  assert.match(benchmark, /Zero-spill verdict/)
  assert.match(benchmark, /one thing per run/)
  // Deepened held batch: no silent heavy inheritance under the light preset.
  assert.match(presets, /resets heavy detail overrides and manual memory budgets to Auto/)
  assert.match(presets, /launch\.streamBudget = null/)
  assert.match(presets, /launch\.cardBudget = null/)
  assert.match(presets, /launch\.keptMipsMb = null/)
  assert.match(presets, /launch\.autoMinimize = true/)
  assert.match(benchmark, /Manual memory budget verdict/)
  assert.match(benchmark, /Heavy detail override verdict/)
  assert.match(benchmark, /Background headroom verdict/)
  // Adjusted from owner v0.1.32 video: 1440p output inherited, spill, busiest thread 100%.
  assert.match(presets, /launch\.ultrawide = false/)
  assert.match(benchmark, /Ultrawide output verdict/)
  assert.match(benchmark, /Single-thread verdict/)
})

test('v0.1.34: streaming completion switches, restored preset quality, verdict', () => {
  const env = read('../src-tauri/src/process/environment.rs')
  assert.match(env, /child\.env\("LARP_THIN_PRIORITY", "above"\)/)
  assert.match(env, /child\.env\("LARP_COPY_ADMIT_RESERVE_MB", "512"\)/)
  const config = read('../src-tauri/src/config.rs')
  assert.match(config, /exp_stream_priority: false/)
  assert.match(config, /exp_copy_headroom: false/)
  assert.match(benchmark, /Streaming completion verdict/)
  const controls = read('../src/controls.ts')
  assert.match(controls, /Experimental: streaming translator priority/)
  assert.match(controls, /Copy placement headroom/)
})
