# S.B.T compatibility layer — v0.1.37 experimental

S.B.T is a compatibility layer between the title's Xbox files and the PC:
it loads the title, translates its Xbox graphics/storage/audio/input calls
to Windows/Direct3D 12, prepares shaders, and keeps the frame pacing and
memory budgets a low-end PC needs. v0.1.37 is an **experimental prerelease**
focused completely on that layer. It is working and tested before publish,
but it is a test build: the master switch is **off by default**, off means
stable behavior, and rollback to the previous stable release stays available.

## What the layer is (files)

- `apps/larp` — main binary: run/hooks, translation preparation, shader
  preparation and manifest, mods, evidence/diagnostics.
- `crates/larp-loader` + `crates/larp-pe` — loading the title into the
  process, threads, detours/thunks, crash guard.
- `crates/larp-hle` — Xbox service emulation: D3D12X, DirectStorage,
  audio/APU/DSP, display, files/saves, game input (keyboard/mouse,
  DualSense), kernel/lifecycle, memory, user/system/store, settings.
- `crates/larp-gpu` — D3D12 translation core: device/queues/command lists,
  descriptors/root signatures, heaps/VRAM residency, barriers/fences,
  pipelines/PSO cache, shader cache/replacement, textures/mips/streaming,
  copy placement, DLSS/FSR/XeSS + frame generation, ray tracing, HDR,
  overlay performance, crash diagnostics (DRED/Aftermath).
- `crates/larp-shader` — Xbox shader translation to DXIL with
  optimizations and validation.
- `crates/larp-formats`, `larp-pipeline`, `larp-core`, `larp-deflate`,
  `larp-opus`, `larp-overlay` (F9/F10/F12, unchanged), `larp-ultrawide`,
  `larp-game` — formats, PSO cache, config/logging, decompression, audio,
  overlays, ultrawide, title specifics.
- `shaders/replace` — replacement HLSL shaders; `shaders/disabled`.
- `launcher` — hardware detection, PC setup, shader preparation, crash
  diagnosis, profiles/presets, settings with explanations, updater with
  rollback, save import, per-author mods.

## The v0.1.37 master switch

Settings → Advanced → Performance → **Experimental: complete compatibility
layer** («تجريبي: طبقة التوافق الكاملة»). Off by default; local to this
machine (never shared in profiles). Turning it on applies one curated
bundle of existing layer switches together for a single A/B test:

| Group | Switch | Effect |
| --- | --- | --- |
| CPU/threading | `LARP_BG_ECORES=1` | Background decompression/pipeline workers on E-cores (hybrid CPUs) |
| Audio | `LARP_AUDIO_ASYNC=1`, `LARP_AUDIO_MMCSS=1` | Opus/DSP on dedicated threads; MMCSS real-time audio scheduling (new delta) |
| GPU/D3D12 | `LARP_BARRIER_MERGE=1`, `LARP_COALESCE_LIST_BARRIERS=1`, `LARP_COALESCE_MIXED_BARRIERS=1` | Merge/coalesce barriers, less GPU sync cost |
| GPU submit | `LARP_COALESCE_SENDS=1`, `LARP_SUBMIT_AHEAD=1` | Coalesce ExecuteCommandLists; submit-ahead offloads queue submission to the layer thread (new delta) |
| Memory/VRAM | `LARP_HEAP_COALESCE=1`, `LARP_COPY_SLAB_REUSE=1` | Coalesce heap writes; reuse freed copy-slab slots |
| Storage/streaming | `LARP_DSTORAGE_STARVATION_GUARD=1`, `LARP_DSTORAGE_PRIORITY=match` | Guard reader starvation; DirectStorage workers match translator priority (new delta) |
| Shaders | `LARP_DRIVER_CACHE_WARM=1`, `LARP_COMPILER_GUARD=1` | Force driver shader-cache warm at startup (new delta); guard driver compiler faults (AMD) |

Most of these are already default-on in the engine; the bundle sets them
explicitly so an inherited kill-switch cannot silently disable part of the
layer, and the launcher clears their inherited values when the switch is
off. The honest new deltas are MMCSS, DirectStorage priority matching,
forced driver-cache warm, and submit-ahead.

**Deliberately not bundled:** the ENG-0004 switches (CBV scratch reuse,
async command-list close, copy slab bins, streaming translator priority,
copy placement headroom). Owner A/B showed them together worse (more
hitching, drawing delay, artifacts), so they stay individual opt-in
toggles, off by default, one at a time. No quality setting is lowered, no
preset/default changed outside this switch, F9/F10 untouched, no game
files, no protection bypass, GPL credits kept.

## How to test (organized)

1. Install v0.1.37 (experimental prerelease, manual download; the in-launcher
   updater keeps offering stable releases, rollback stays available).
2. Baseline: master switch **off**, recommended preset, prepare shaders
   fully, same scene/route 3+ minutes after warm-up, copy the benchmark
   report. It stamps `Compatibility layer bundle: OFF`.
3. Experimental: turn the master switch **on**, same preset, same
   scene/route, copy the report. It stamps `Compatibility layer bundle: ON`.
4. Judge: ms per native frame, 1% low, streaming completion at driving
   speed (roads/textures complete before arrival), zero VRAM spill, no
   crash/black screen. Keep the switch on only if it wins; turn it off to
   return to stable behavior instantly.
5. Report problems with the copied benchmark report; they go first into
   the next update.

Deferred with reasons: shader-crash single-retry isolation, 3-long-frame
stop bypass, in-memory shader retention at 16 GB RAM, MVFG, and a second
engine — each needs its own design/measurement and bundling them here would
risk stability. See `docs/suspect-comparison.md`.
