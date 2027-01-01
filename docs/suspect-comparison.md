# Suspect v3.3.0 comparison (2027-01-01)

Deep comparison of DKSus17/Suspect v3.3.0 (GPL-3.0; Classic engine +
Suspect Native, a modified Darner) against S.B.T v0.1.35, done to adopt
the safe, separable wins. Ideas only; no Suspect/Darner code was copied.
Correctness > stability > performance; no preset/default change without
on-device measurement; F9/F10 untouched.

## Already in S.B.T (verified, no change needed)

- **Prepare shaders before play**: "Prepare shaders only" + "Prepare &
  play", preparation invalidation on path/mode change, warm-cache proof
  in the benchmark report. Suspect's stop-without-losing-progress and
  shutdown-when-done are not adopted (see deferred).
- **Controls remapping in the launcher**: keybind groups with conflict
  detection, persisted to bindings.ini (~39 actions vs Suspect Native's
  69; the missing ones are Native-engine actions S.B.T's engine does not
  expose, so adding rows without engine support would be fake UI).
- **Save import/transfer**: import with preview, replaced-slot list,
  older-than-current warning, backup-before-import/restore/update,
  restore with undo backup. v0.1.36 adds the missing restore-side
  newer-progress warning.
- **DLSS model choices**: Default(K)/M/L/K/J/E/D/C/B/A plus INT8 modes
  for RTX 20/30. Suspect's RTX 40 Quality/Balanced model-K default is
  adopted as guidance only (no default change without measurement).
- **Frame generation for RTX 20**: FSR FG and XeSS FG, DLSS FG via INT8
  path; smart 2x in presets. MVFG itself is deferred (below).
- **Diagnostics**: crash card with likely cause/next steps, copy-report,
  log filters, benchmark report with pacing/VRAM/cache verdicts.
- **Updates/versions**: in-launcher update, skip/later, rollback to
  previous versions, manual check resurfacing skipped versions.
- **Mods**: per-author sections, install-now, per-mod toggles,
  start-without-mods, add-your-own-mod.
- **Watchdog feeding**: the title watchdog is already fed during long
  pipeline waits (pipeline/make.rs), which covers part of Suspect's
  "three long frames" stop in the waits S.B.T controls.

## Adopted in v0.1.36

- VSync + frame-generation real-frame guidance in Settings (cap ÷
  multiplier; refresh-rate wording when no cap is set) and in the
  benchmark report, including the under-20-real-frames broken-generation
  warning (Suspect Native's F1 floor).
- DLSS model-K A/B suggestion on RTX 40 (Ada) with model M/L at
  Quality/Balanced. Guidance only.
- Save-restore warning when the backup predates the newest current save.

## Deferred, with reasons

- **Shader crash single-retry isolation** (retry the one shader alone
  next start, skip only the failing one): engine preparation-path
  change; needs a reproducible driver-crash fixture and on-device
  (Windows/NVIDIA + AMD) verification before it can be called safe.
  Not separable in the launcher.
- **Bypass 3-long-frame intentional stop**: title-internal stop; the
  exact check in this engine build is not identified, and patching an
  unidentified stop risks masking real hangs. Watchdog feeding already
  covers S.B.T-controlled waits.
- **Retain more shaders with free RAM / 16 GB**: S.B.T's on-disk shader
  cache has no eviction cap to raise; the in-memory pipeline retention
  Suspect changed lives in its Native engine. Changing S.B.T engine
  retention needs memory-pressure measurement on 16 GB hardware first.
- **MVFG (2x-6x built-in)**: a whole frame-generation engine
  (motion-vector interpolation); FSR/XeSS FG already cover RTX 20.
  Porting ps5-mvfg is a separate project with its own visual QA.
- **Engine choice (Classic/Native)**: S.B.T ships one engine; a second
  engine means a second binary, caches, saves and update channel.
  Product decision, not a separable batch.
- **Prepare-shaders shutdown-when-done**: OS power action from the
  launcher; needs explicit opt-in UX and Windows verification.
- **Settings share code / import from other launchers / auto-optimize /
  before-after compare**: separable launcher features, but each needs
  its own preview/undo design and localization pass; candidates for a
  later batch, not bundled untested into this one.
- **DLSS model K as RTX 40 default, RR-on-by-default, texture RAM
  cache default**: default changes; require A/B measurement on the
  target hardware first, per project rules.
