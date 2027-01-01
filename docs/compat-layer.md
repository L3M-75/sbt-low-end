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
| Recording CPU (AMER-inspired) | `LARP_OPT_VIEW_MIRROR=1`, `LARP_OPT_RELEASE_HELD=1`, `LARP_TEXTURE_AT_CACHE=1` | Descriptor view-mirror + release-held fast paths and bounded texture-lookup cache: less recording-thread CPU (new deltas) |
| VRAM long session (AMER-inspired) | `LARP_KEPT_MIPS_MB=256` | Cap kept unused mips at 256 MiB for VRAM headroom in long sessions; an explicit player kept-mips setting still wins (new delta) |
| Second engine (Engine B) | `LARP_ENGINE=engine-b`, `LARP_OBJECT_DIRECT=1`, `LARP_HEAP_DIRECT=1`, `LARP_FED_DIRECT=1` | Alternate direct upload/memory engine path (below), isolated `engine-b` cache/data directories |

Most of these are already default-on in the engine; the bundle sets them
explicitly so an inherited kill-switch cannot silently disable part of the
layer, and the launcher clears their inherited values when the switch is
off. The honest new deltas are MMCSS, DirectStorage priority matching,
forced driver-cache warm, submit-ahead, the AMER-inspired recording
fast paths, and the 256 MiB kept-mip ceiling.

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
stop bypass, in-memory shader retention at 16 GB RAM, and MVFG — each
needs its own design/measurement. See `docs/suspect-comparison.md`.

## Second engine (Engine B) — owner-directed

AMER (Native PC/Classic/No-RT) and Suspect (Native/Classic) ship two
engines with separate files, caches, settings and saves. At the owner's
direction the v0.1.37 bundle now carries S.B.T's second engine, **Engine
B**, inside the same master switch: switch off = stable engine, switch
on = Engine B, instantly reversible.

What Engine B actually is, honestly: the **same S.B.T binary** running its
alternate **direct upload/memory engine path** — buffer objects, the fed
heap and fed slabs are written in place in CPU-mapped card memory
(`LARP_OBJECT_DIRECT`, `LARP_HEAP_DIRECT`, `LARP_FED_DIRECT`, existing
opt-in engine paths) instead of going through queued copy-queue uploads.
That can cut recording/upload CPU and copy-queue latency; it can also
crash on some drivers, which is exactly what this experimental A/B is
for. It is **not** AMER Native, Suspect Native or Darner code, and no
code, branding or assets were copied (GPL ideas credited in CREDITS.md).

Isolation, like the dual-engine launchers: Engine B uses
`<cache>/engine-b` and `<data>/engine-b`, so its shader cache, settings
and saves never mix with the stable engine's. First Engine B run
therefore prepares shaders into its own cache and starts from its own
settings/saves; turning the switch off returns to the stable engine with
its cache and saves untouched. The engine logs `S.B.T engine` with
`engine=engine-b` or `engine=stable`, diagnostics record `"engine"`, and
the benchmark report stamps Engine B ON/OFF, so any crash report names
the engine that crashed. Report crashes with the copied benchmark report
and the driver version; they go first into the next update.

## AMER comparison (v7.0.3, MorizBrasco/amer, GPL-3.0)

Inspected 2027-01-01: AMER v7.0.3 (2026-12-31) is a 4 GB VRAM stability/
recovery hotfix on top of v7.0.2 (VRAM handling, pause-map smoothness,
DLSS Multi-Frame Generation, 4 GB mode, Export/Import settings, full
DualSense in Native PC), v7.0.1 (long-session VRAM/gameplay smoothness,
extra crash protection, smarter system warnings) and v7.0.0 (Native PC
engine, synced F9/F10, keybind editor, frame generation in both
engines). Ideas adopted into this bundle, credited, no AMER code,
branding or assets copied: the recording fast paths AMER runs by
default (`OPT_VIEW_MIRROR`, `OPT_RELEASE_HELD` — already present in
S.B.T's engine as opt-ins), the bounded texture-lookup cache, a
kept-mip VRAM ceiling for long-session headroom (AMER's VRAM theme,
adapted to S.B.T's 8 GiB floor instead of its 4 GB quality preset),
and the NVIDIA 621.x known-crash driver warning in the benchmark
report (616.92 / 617.42 recommended; warning only).

Already in S.B.T, so nothing to add: 1-click pagefile fix, NVIDIA
shader-heap profile, high-performance GPU preference, settings
export/import via profiles, DualSense controls, keybind editor,
frame generation (incl. FSR/XeSS on RTX 20), crowd/traffic density,
FPS cap, shader preparation, crash diagnostics, rollback updates.

Not added, with reasons: AMER's Native PC engine binary itself and DLSS
MVFG (separate projects; S.B.T's Engine B above is its own direct
upload/memory path, not AMER code), F9/F10 redesign
(owner rule: untouched), 4 GB quality-cut preset (below S.B.T's
8 GiB floor; no quality cut in this bundle), tiered WDDM residency
priority (S.B.T resources are placed; `SetResidencyPriority` on placed
resources is forbidden and triggers 0x887A0001 — see `mips.rs`),
committed-RT placed test, NVAPI CVV, descriptor stripes, fast heap
tables, copy memo, memory orphans and ownerless-view cap (engine
ports from AMER's tree; each needs its own design and on-device
measurement before it can ship, even experimental).
