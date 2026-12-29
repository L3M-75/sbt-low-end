import assert from 'node:assert/strict'
import test from 'node:test'
import { updateFrameMetrics } from '../src/frameMetrics.ts'

const session = () => ({ startedAt: 0, fps: null, frameMs: null })
const report = (n, us) =>
  'INFO times between presents over ' + n + ' frames: median 10.0, longest 95.0; total interval ' + us + ' us'
const lastSecond = '60.0 fps, 16.7 ms/frame (13.1 ms preparing)'

test('the one-second line cannot overwrite the matching window', () => {
  const stats = session()
  assert.ok(updateFrameMetrics(stats, report(100, 5000000)))
  assert.equal(updateFrameMetrics(stats, lastSecond), false)
  assert.deepEqual([stats.fps, stats.frameMs], [20, 50])
  assert.ok(updateFrameMetrics(stats, report(301, 5000000)))
  assert.deepEqual([stats.fps, stats.frameMs], [60.2, 5000 / 301])
})

test('a fresh session can still read an old runtime', () => {
  const stats = session()
  assert.equal(updateFrameMetrics(stats, 'times between presents over 50 frames: median 21.0'), false)
  assert.ok(updateFrameMetrics(stats, lastSecond))
  assert.deepEqual([stats.fps, stats.frameMs], [60, 16.7])
  assert.ok(updateFrameMetrics(stats, report(150, 5000000)))
  assert.deepEqual([stats.fps, stats.frameMs], [30, 1000 / 30])
})

test('a cap or invalid count cannot change either reading', () => {
  const stats = session()
  for (const line of ['cap 60 fps', report(0, 5000000), report(50, 0), report(3, '9007199254740992')]) {
    assert.equal(updateFrameMetrics(stats, line), false)
  }
  assert.deepEqual(stats, session())
})

import { summarizeFramePacing } from '../src/frameMetrics.ts'

test('frame pacing summary measures tails, variance and hitches', () => {
  const stats = session()
  updateFrameMetrics(stats, report(100, 1667000)) // 16.67ms avg, longest 95
  updateFrameMetrics(stats, 'times between presents over 100 frames: median 16.0, longest 20.0; total interval 1667000 us')
  const pacing = summarizeFramePacing(stats.frameWindows)
  assert.equal(pacing.windows, 2)
  assert.equal(pacing.frames, 200)
  assert.ok(Math.abs(pacing.avgFps - 60) < 0.1)
  assert.equal(pacing.hitchWindows, 1)
  assert.equal(pacing.longestMs, 95)
  assert.ok(pacing.low1FpsEstimate > 59 && pacing.low1FpsEstimate < 61)
  assert.equal(summarizeFramePacing([]), null)
  assert.equal(summarizeFramePacing(undefined), null)
})

test('frame pacing summary reports 0.1% low estimate and hitch rate', () => {
  const windows = Array.from({ length: 100 }, (_, i) => ({
    frames: 60, frameMs: i === 99 ? 100 : 16.67, medianMs: 16, longestMs: i === 99 ? 120 : 20,
  }))
  const pacing = summarizeFramePacing(windows)
  assert.equal(pacing.p999FrameMs, 100)
  assert.ok(Math.abs(pacing.low01FpsEstimate - 10) < 0.01)
  assert.equal(pacing.hitchWindows, 1)
  assert.equal(pacing.hitchWindowRatePercent, 1)
  assert.ok(pacing.stdDevMs > 0)
})

test('frame pacing summary reports target rates and hitches per minute', () => {
  const windows = [
    { frames: 60, frameMs: 1000 / 60, medianMs: null, longestMs: 20 },
    { frames: 30, frameMs: 1000 / 30, medianMs: null, longestMs: 80 },
    { frames: 20, frameMs: 50, medianMs: null, longestMs: 120 },
  ]
  const summary = summarizeFramePacing(windows)
  assert.ok(Math.abs(summary.medianFps - 30) < 0.01)
  assert.ok(Math.abs(summary.below30FpsWindowRatePercent - 100 / 3) < 0.01)
  assert.ok(Math.abs(summary.below60FpsWindowRatePercent - 200 / 3) < 0.01)
  // 2 hitch windows over (1000+1000+1000) ms measured = 40/min.
  assert.ok(Math.abs(summary.hitchWindowsPerMinute - 40) < 0.01)
})

test('frame window ring stays bounded without copying', () => {
  const stats = session()
  for (let i = 0; i < 700; i++) updateFrameMetrics(stats, report(60, 1000000))
  assert.equal(stats.frameWindows.length, 600)
})

test('measurement quality and severe hitch rate gate preset judgements', () => {
  const win = (longestMs) => ({ frames: 60, frameMs: 1000 / 60, medianMs: null, longestMs })
  // 10 windows x 1 s = too short, even with a severe hitch.
  const short = summarizeFramePacing(Array.from({ length: 10 }, (_, i) => win(i === 0 ? 150 : 20)))
  assert.equal(short.measurementQuality, 'too-short')
  assert.ok(Math.abs(short.severeHitchWindowsPerMinute - 6) < 0.01)
  // 120 windows x 1 s = usable; 400 windows x 1 s = good.
  assert.equal(summarizeFramePacing(Array.from({ length: 120 }, () => win(20))).measurementQuality, 'usable')
  assert.equal(summarizeFramePacing(Array.from({ length: 400 }, () => win(20))).measurementQuality, 'good')
  // Long measured time but few windows is still too short.
  const sparse = summarizeFramePacing(Array.from({ length: 10 }, () => ({ frames: 600, frameMs: 50, medianMs: null, longestMs: 20 })))
  assert.equal(sparse.measurementQuality, 'too-short')
})

test('hitch clustering and session drift are measured, not averaged away', () => {
  const win = (frameMs, longestMs) => ({ frames: 60, frameMs, medianMs: null, longestMs })
  // Three hitches in a row, one calm window, then two more: longest run 3.
  const clustered = summarizeFramePacing([win(16, 80), win(16, 90), win(16, 120), win(16, 20), win(16, 80), win(16, 80)])
  assert.equal(clustered.longestHitchRun, 3)
  assert.equal(clustered.hitchWindows, 5)
  assert.equal(clustered.medianDriftPercent, null) // under 20 windows
  // 20 windows: first half 10 ms median, second half 12.5 ms = +25% drift.
  const drifted = summarizeFramePacing([
    ...Array.from({ length: 10 }, () => win(10, 20)),
    ...Array.from({ length: 10 }, () => win(12.5, 20)),
  ])
  assert.ok(Math.abs(drifted.medianDriftPercent - 25) < 0.01)
  assert.equal(drifted.longestHitchRun, 0)
})

test('hitch time share weights long hitch windows by measured time', () => {
  const win = (frames, frameMs, longestMs) => ({ frames, frameMs, medianMs: null, longestMs })
  // 9 calm windows of 1000 ms + 1 hitch window of 1000 ms = 10% of time.
  const even = summarizeFramePacing([...Array.from({ length: 9 }, () => win(60, 1000 / 60, 20)), win(20, 50, 80)])
  assert.ok(Math.abs(even.hitchTimeSharePercent - 10) < 0.01)
  // Same hitch count, but the hitch window lasts 9x longer: 50% of time.
  const heavy = summarizeFramePacing([...Array.from({ length: 9 }, () => win(60, 1000 / 60, 20)), win(180, 50, 80)])
  assert.ok(Math.abs(heavy.hitchTimeSharePercent - 50) < 0.01)
  assert.equal(summarizeFramePacing([win(60, 16, 20)]).hitchTimeSharePercent, 0)
})

test('mean, IQR, severe share/run, calm streak and coverage are measured', () => {
  const win = (frameMs, longestMs) => ({ frames: 60, frameMs, medianMs: null, longestMs })
  // 8 calm 10 ms windows, then 2 severe 50 ms windows (longest 150 ms).
  const pacing = summarizeFramePacing([
    ...Array.from({ length: 8 }, () => win(10, 20)),
    win(50, 150), win(50, 150),
  ])
  assert.ok(Math.abs(pacing.meanFrameMs - 18) < 0.01) // (8*600 + 2*3000)/600 frames
  assert.equal(pacing.p25FrameMs, 10)
  assert.equal(pacing.p75FrameMs, 10)
  assert.equal(pacing.iqrMs, 0)
  // Severe windows hold 6000 of 10800 measured ms.
  assert.ok(Math.abs(pacing.severeHitchTimeSharePercent - 100 * 6000 / 10800) < 0.01)
  assert.equal(pacing.longestSevereHitchRun, 2)
  assert.equal(pacing.longestCalmRun, 8)
  assert.equal(pacing.longestCoveragePercent, 100)
  assert.equal(pacing.tailDriftPercent, null) // under 20 windows
  // A window without longest-frame data lowers coverage and breaks runs.
  const partial = summarizeFramePacing([win(10, 20), win(10, null), win(10, 20)])
  assert.ok(Math.abs(partial.longestCoveragePercent - 200 / 3) < 0.01)
  assert.equal(partial.longestCalmRun, 1)
})

test('tail drift sees p99 degradation the median misses', () => {
  const win = (frameMs) => ({ frames: 60, frameMs, medianMs: null, longestMs: 20 })
  // Both halves median 10 ms; second half tail is 40 ms vs 10 ms = +300%.
  const pacing = summarizeFramePacing([
    ...Array.from({ length: 20 }, () => win(10)),
    ...Array.from({ length: 19 }, () => win(10)), win(40),
  ])
  assert.ok(Math.abs(pacing.medianDriftPercent) < 0.01)
  assert.ok(Math.abs(pacing.tailDriftPercent - 300) < 0.01)
})

test('tail ratios, outlier windows, frame shares and range ratio are measured', () => {
  const win = (frameMs, medianMs, longestMs) => ({ frames: 60, frameMs, medianMs, longestMs })
  // 8 calm 10 ms windows, then 2 severe 50 ms windows (longest 150 ms).
  const pacing = summarizeFramePacing([
    ...Array.from({ length: 8 }, () => win(10, 10, 20)),
    win(50, 40, 150), win(50, 40, 150),
  ])
  assert.equal(pacing.p95MedianRatio, 5) // p95 50 ms / median 10 ms
  assert.equal(pacing.p99MedianRatio, 5)
  assert.equal(pacing.iqrMedianPercent, 0)
  assert.equal(pacing.veryTightConsistentWindowRatePercent, 80)
  assert.equal(pacing.outlierWindowRatePercent, 20) // 50 ms > 2x median
  assert.equal(pacing.below120FpsWindowRatePercent, 100) // all > 1000/120 ms
  assert.equal(pacing.p75LongestMs, 20)
  assert.equal(pacing.p95LongestMs, 150)
  assert.equal(pacing.p99MedianMs, 40)
  assert.equal(pacing.medianLongestRatio, 2) // median longest 20 / median 10
  assert.equal(pacing.hitchFrameSharePercent, 20) // 120 of 600 frames
  assert.equal(pacing.severeHitchFrameSharePercent, 20)
  assert.equal(pacing.p90DriftPercent, null) // under 20 windows
  assert.equal(pacing.maxMinFrameRatio, 5)
  // No longest/median data: ratio fields stay null, shares stay 0.
  const bare = summarizeFramePacing([win(10, null, null)])
  assert.equal(bare.p75LongestMs, null)
  assert.equal(bare.p99MedianMs, null)
  assert.equal(bare.medianLongestRatio, null)
  assert.equal(bare.hitchFrameSharePercent, 0)
})

test('p90 drift sees upper-quartile degradation the median misses', () => {
  const win = (frameMs) => ({ frames: 60, frameMs, medianMs: null, longestMs: 20 })
  // Both halves median 10 ms; second-half p90 is 20 ms vs 10 ms = +100%.
  const pacing = summarizeFramePacing([
    ...Array.from({ length: 20 }, () => win(10)),
    ...Array.from({ length: 15 }, () => win(10)),
    ...Array.from({ length: 5 }, () => win(20)),
  ])
  assert.ok(Math.abs(pacing.medianDriftPercent) < 0.01)
  assert.ok(Math.abs(pacing.p90DriftPercent - 100) < 0.01)
})

test('MAD, trimmed mean, spread ratios and time shares are measured', () => {
  const win = (frameMs, medianMs, longestMs) => ({ frames: 60, frameMs, medianMs, longestMs })
  // 8 calm 10 ms windows, then 2 severe 50 ms windows (longest 150 ms).
  const pacing = summarizeFramePacing([
    ...Array.from({ length: 8 }, () => win(10, 10, 20)),
    win(50, 40, 150), win(50, 40, 150),
  ])
  assert.equal(pacing.medianAbsoluteDeviationMs, 0) // median deviation is 0
  assert.equal(pacing.madMedianPercent, 0)
  // Trim drops floor(10*0.05)=0 windows, so trimmed mean equals the mean.
  assert.ok(Math.abs(pacing.trimmedMeanFrameMs - pacing.meanFrameMs) < 0.01)
  assert.ok(Math.abs(pacing.trimmedMeanGapPercent) < 0.01)
  assert.equal(pacing.p90p10Ratio, 5) // p90 50 / p10 10
  assert.equal(pacing.p75p25Ratio, 1)
  assert.equal(pacing.withinTenPercentMedianRatePercent, 80)
  assert.equal(pacing.fastOutlierWindowRatePercent, 0)
  // Severe windows hold 6000 of 10800 measured ms, all below 30 FPS.
  assert.ok(Math.abs(pacing.below30TimeSharePercent - 100 * 6000 / 10800) < 0.01)
  assert.ok(Math.abs(pacing.below60TimeSharePercent - 100 * 6000 / 10800) < 0.01)
  assert.ok(Math.abs(pacing.hitchWindowsPer1000Frames - 2000 / 600) < 0.01)
  assert.equal(pacing.meanLongestMs, 46) // (8*20 + 2*150) / 10
  assert.equal(pacing.meanMedianMs, 16) // (8*10 + 2*40) / 10
  assert.equal(pacing.p99LongestRatio, 15) // 150 / median 10
  assert.equal(pacing.meanDriftPercent, null) // under 20 windows
  assert.equal(pacing.p95DriftPercent, null)
  const bare = summarizeFramePacing([win(10, null, null)])
  assert.equal(bare.meanLongestMs, null)
  assert.equal(bare.meanMedianMs, null)
  assert.equal(bare.p99LongestRatio, null)
})

test('mean and p95 drift see session degradation', () => {
  const win = (frameMs) => ({ frames: 60, frameMs, medianMs: null, longestMs: 20 })
  // First half all 10 ms; second half all 20 ms: mean and p95 drift +100%.
  const pacing = summarizeFramePacing([
    ...Array.from({ length: 20 }, () => win(10)),
    ...Array.from({ length: 20 }, () => win(20)),
  ])
  assert.ok(Math.abs(pacing.meanDriftPercent - 100) < 0.01)
  assert.ok(Math.abs(pacing.p95DriftPercent - 100) < 0.01)
  assert.equal(pacing.medianAbsoluteDeviationMs, 0) // median 10, half the deviations are 0
})

test('diagnostic capture lines fill the CPU/GPU/wait split, absent lines stay null', () => {
  const stats = session()
  assert.equal(updateFrameMetrics(stats, 'INFO ordinary play line'), false)
  assert.equal(stats.frameSplit, undefined)
  updateFrameMetrics(stats, "INFO the card's time by what ran (LARP_CARD_TIMES), per frame over 600 frames: graphics queue 41.20 ms in 30 kinds, compute queue 2.10 ms in 4 kinds, 0.0 marks not taken")
  updateFrameMetrics(stats, "INFO the title's frame in the layer (LARP_CARD_TIMES), per frame over 600 frames: its calls as ms inside (calls a frame, the longest in ms): ExecuteCommandLists 3.20 (40.0, 1.10); the present 1.10 (1.0, 2.00); of the waits for a frame event 1.0 a frame slept, 4.50 ms; from the title's signal of a fence to the fence's value: none signalled")
  updateFrameMetrics(stats, "INFO the title's own Sleep calls (LARP_CARD_TIMES), per frame over 600 frames, by the place in the title's image that called (the return address; the heaviest of 3 places, 6.25 ms in all of them, threads added up): +0x1234 Sleep(1) 20.0 calls, 5.00 ms asleep, 1.25 ms between the calls of a loop")
  assert.deepEqual(stats.frameSplit, {
    graphicsQueueMs: 41.2, computeQueueMs: 2.1, layerCallsMs: 4.3,
    eventWaitMs: 4.5, sleepMs: 6.25, frames: 600,
  })
})
