import assert from 'node:assert/strict'
import test from 'node:test'
import { catalogEntryFor, gpuCatalog } from '../src/gpu-catalog.ts'

test('catalog lists cards strongest to weakest with the owner cards present', () => {
  assert.equal(gpuCatalog[0].name, 'RTX 5090')
  const names = gpuCatalog.map(entry => entry.name)
  for (const expected of ['RTX 2060 Super', 'RTX 3060 12 GB', 'GTX 1080', 'RX 6600 XT / 6600'.replace('6600 XT / 6600', '6650 XT / 6600 XT / 6600')]) {
    assert.ok(names.includes(expected), expected)
  }
  assert.ok(names.indexOf('RTX 5090') < names.indexOf('RTX 2060 Super'))
  assert.ok(names.indexOf('RTX 2060 Super') < names.indexOf('GTX 1080'))
})

test('only RTX cards are labelled supported; GTX 1080 is unproven', () => {
  for (const entry of gpuCatalog) {
    if (entry.support === 'supported') assert.match(entry.name, /^RTX /)
  }
  assert.equal(catalogEntryFor('NVIDIA GeForce GTX 1080')?.support, 'unproven')
  assert.equal(catalogEntryFor('NVIDIA GeForce RTX 2060 SUPER')?.preset, 'balanced-2060-super')
  assert.equal(catalogEntryFor('AMD Radeon RX 6600 XT')?.support, 'unproven')
  assert.equal(catalogEntryFor(''), undefined)
})

test('every entry points at a real preset id', () => {
  const presets = new Set(['potato', 'ultra-low', 'safe-2060', 'balanced-2060-super', 'balanced-3060', 'balanced', 'quality'])
  for (const entry of gpuCatalog) assert.ok(presets.has(entry.preset), entry.name)
})
