import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { dlssModelKAdvice, fgMultiplier, vsyncFgGuidance } from '../src/fg-guidance.ts'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')

test('fg multiplier parses only real multipliers', () => {
  assert.equal(fgMultiplier('2x'), 2)
  assert.equal(fgMultiplier('4x'), 4)
  assert.equal(fgMultiplier('default'), 1)
  assert.equal(fgMultiplier(undefined), 1)
})

test('vsync fg guidance: cap divided by multiplier is the real base', () => {
  const low = vsyncFgGuidance({ frameGeneration: '4x', frameRate: '60', vsync: true })
  assert.equal(low.displayedCeiling, 60)
  assert.equal(low.realFrames, 15)
  assert.equal(low.lowBase, true)
  const ok = vsyncFgGuidance({ frameGeneration: '2x', frameRate: '60', vsync: true })
  assert.equal(ok.realFrames, 30)
  assert.equal(ok.lowBase, false)
  // No numeric cap: ceiling unknown, never guessed from VSync alone.
  const unknown = vsyncFgGuidance({ frameGeneration: '2x', frameRate: 'default', vsync: true })
  assert.equal(unknown.displayedCeiling, null)
  assert.equal(unknown.realFrames, null)
  assert.equal(unknown.lowBase, false)
  assert.equal(vsyncFgGuidance({ frameGeneration: 'default', frameRate: '60', vsync: true }), null)
})

test('dlss model K advice only for RTX 40 M/L at quality/balanced', () => {
  assert.equal(dlssModelKAdvice({ arch: 'ada', dlssPreset: 'M', upscalerMode: 'quality' }), true)
  assert.equal(dlssModelKAdvice({ arch: 'ada', dlssPreset: 'L', upscalerMode: 'balanced' }), true)
  assert.equal(dlssModelKAdvice({ arch: 'ada', dlssPreset: 'K', upscalerMode: 'quality' }), false)
  assert.equal(dlssModelKAdvice({ arch: 'turing', dlssPreset: 'M', upscalerMode: 'quality' }), false)
  assert.equal(dlssModelKAdvice({ arch: 'ada', dlssPreset: 'M', upscalerMode: 'performance' }), false)
})

test('guidance is wired into settings, benchmark, and save restore', () => {
  assert.match(read('../src/pages/settings.ts'), /renderFgGuidanceCallouts\(\)/)
  assert.match(read('../src/benchmark.ts'), /Frame-generation base verdict/)
  assert.match(read('../src/benchmark.ts'), /VSync \+ frame generation/)
  assert.match(read('../src/pages/saves/confirm.ts'), /made before your newest save/)
  assert.match(read('../src/pages/saves.ts'), /confirmSaveRestore\(entry, snapshot\?\.current\?\.newest\)/)
  assert.match(read('../src/benchmark.ts'), /Measurement protocol \(owner test sequence\)/)
  assert.match(read('../../PERFORMANCE.md'), /60-native measurement \/ bottleneck plan/)
})
