# S.B.T performance and GPU support

S.B.T is designed for weaker PCs first: stable frame pacing, lower VRAM
pressure, fewer hitches, and safer defaults before maximum image quality.
It is a GPL-3.0-or-later fork based on Vodka `v0.8.1`
(`da4549a766325faecbd58d7c0b830b1614d2b44b`). The compatibility-layer core
and upstream credits remain with Vodka, larp, and their contributors; see
[CREDITS.md](CREDITS.md).

> **Honest status:** S.B.T has not yet been benchmarked against Vodka on the
> project owner's RTX 2060 Super or on a real AMD test system. Do not treat
> the design goal as a measured result. The repeatable protocol below is how
> that claim will be earned.

## GPU support matrix

| GPU family | Current path | Status | Recommended starting point |
| --- | --- | --- | --- |
| NVIDIA RTX 20 (Turing) | DLSS | Supported path; VRAM matters | RTX 2060 6 GB: **Ultra Low** or **Safe 2060**. RTX 2060 Super 8 GB: **Balanced 2060 Super**. |
| NVIDIA RTX 30 (Ampere) | DLSS | Supported path; VRAM matters | RTX 3060 8 GB: **Safe 2060**. RTX 3060 12 GB: **Balanced 3060**. |
| NVIDIA RTX 40 (Ada) | DLSS | Supported path | **Balanced** first; raise quality only after VRAM and frame-time checks. |
| NVIDIA RTX 50 (Blackwell) | DLSS | Supported path | **Balanced** or **Quality**, depending on VRAM and display resolution. |
| AMD RDNA2 / RX 6000 | FSR | **Experimental** | Start with **Safe 2060**-level settings, frame generation off, and update the driver first. |
| AMD RDNA3 / RX 7000 | FSR | **Experimental** | Start conservative, then raise one setting at a time. |
| AMD RDNA4 / RX 9000 | FSR | **Experimental** | Start conservative; some AMD paths intentionally skip risky work by default. |
| AMD before RDNA2 or unknown AMD device | No confirmed translation path | **Unsupported / untested** | Do not expect S.B.T to run correctly yet. |
| Intel Arc / Intel iGPU | XeSS exists as an upscaler/frame-generation component, but the core translation path is not confirmed for Intel | **Unsupported / untested** | Do not treat XeSS availability as full Intel GPU support. |
| NVIDIA GTX / non-RTX | No confirmed translation path | **Unsupported / untested** | A future test matrix is required before any support claim. |

The upstream minimum is an RTX or Radeon RX 6000+ with **8 GB or more VRAM**,
Direct3D 12, Shader Model 6.6, Resource Binding Tier 3, and 32-lane waves.
Cards below that floor may still be useful for testing with Ultra Low, but
they are not promised to work.

## Low-end preset principles

The low-end presets use only settings the code actually reads. Their shared
rules are:

- Series S console profile for low-end presets.
- DLSS on NVIDIA; FSR on AMD and other non-NVIDIA paths that reach the
  upscaler. XeSS is only selected where the existing runtime path supports it.
- Frame generation and the MFG unlocker off in Potato, Ultra Low, Safe 2060,
  and Balanced 2060 Super, so those measured frame rates are native rendered
  frames and VRAM is not spent on generated frames. Balanced 3060, Balanced,
  and Quality use smart 2× frame generation only when the existing runtime
  stack reports it ready; benchmark comparisons must state this explicitly.
- Ray Reconstruction, Neural Rendering, and Frame Warp off in low-end
  presets.
- Full shader preparation and lazy pipelines off, trading a longer first
  preparation for fewer first-visit compilation hitches.
- Async compute on and a conservative frame cap for frame pacing. Potato,
  Ultra Low, Safe 2060, and Balanced 2060 Super also enable VSync and the
  performance overlay; higher presets leave VSync off.
- Texture detail, draw scale, crowd density, traffic density, resolution,
  and upscaler mode reduced together instead of relying on one aggressive
  setting.
- Streaming/card/kept-mip budgets left on Auto unless a measured device
  profile proves a fixed budget is better. Invented fixed budgets can make
  one card faster and another card crash.

Preset intent:

| Preset | Exact starting values |
| --- | --- |
| **Max FPS** | Upscaling-only parity preset: Performance upscaling · textures 1 level down · 50% draw · 40% crowd/traffic · smart frame generation. Console profile, resolution, frame cap, and effects unchanged. |
| **Performance** | Upscaling-only parity preset: Balanced upscaling · full textures · 70% draw · 50% crowd/traffic · smart frame generation. Console profile, resolution, frame cap, and effects unchanged. |
| **Potato** | Series S · 1280×720 · Performance upscaling · textures 2 levels down (quarter) · 40% draw · 20% crowd/traffic · 30 FPS cap · frame generation off · effects off · VSync + overlay on. |
| **Ultra Low** | Series S · 1280×720 · Performance upscaling · textures 2 levels down (quarter) · 50% draw · 40% crowd/traffic · 30 FPS cap · frame generation off · effects off · VSync + overlay on. |
| **Safe 2060** | Series S · 1920×1080 · Performance upscaling · textures 1 level down (half) · 50% draw · 50% crowd/traffic · 40 FPS cap · frame generation off · effects off · VSync + overlay on. |
| **Balanced 2060 Super** | Series S · 1920×1080 · Performance upscaling · textures 1 level down (half) · 50% draw · 30% crowd/traffic · 30 FPS cap · frame generation off · effects off · VSync + overlay on. Retuned in 0.1.1/0.1.2 after real RTX 2060 Super tests (20–26 FPS, then 23 FPS); stable 30 still needs on-device confirmation. |
| **Balanced 3060** | Series S · 1920×1080 · Quality upscaling · full textures · 80% draw · 75% crowd/traffic · 60 FPS cap · smart 2× frame generation. RTX 3060 8 GB should start at Balanced 2060 Super instead. |
| **Balanced** | Series X · Auto resolution · Quality upscaling · full textures · 80% draw · 75% crowd/traffic · 60 FPS cap · smart 2× frame generation. This is not a low-end preset. |
| **Quality** | Series X · Auto resolution · Ultra Quality upscaling · full textures · 100% draw/density · no frame cap · smart 2× frame generation. Ray Reconstruction/Neural Rendering/Frame Warp are left as the user chose them. |

The full presets (Potato through Quality) use full shader preparation, lazy
pipelines off, async compute on, and default LOD scale; Max FPS and
Performance are upscaling-only parity presets and change none of those.
Except for Quality, Ray Reconstruction, Neural Rendering, and Frame Warp are
forced off. Per-card starting presets live in the launcher's Default
settings by GPU list (`launcher/src/gpu-catalog.ts`); AMD entries stay
conservative because AMD is experimental — Potato for RX 6400/6500 XT class,
Balanced 2060 Super values for RX 6600/7600 class, Balanced 3060 or Balanced
values above that, and Quality is never auto-recommended for AMD.

## Safe Mode and recovery

Safe Mode is for a crash, black screen, severe stutter, or a settings change
that made the game worse. It should preserve a backup/profile of the previous
settings where the existing profile system allows it, then apply Ultra Low
with the performance overlay and full shader preparation. It must not delete
saves or game files. Undo/profile restore remains the way back.

## Repeatable Vodka vs S.B.T benchmark

Use the same PC, driver, game folder, save, scene/route, display resolution,
console profile, and graphics settings for both builds. Do not compare a
warm-cache run against a cold-cache run.

1. Record GPU, VRAM, CPU, RAM, driver, Windows version, display resolution,
   preset, upscaler/mode, frame cap, and whether frame generation is off.
2. Prepare shaders fully in both builds.
3. Warm up for at least 3 minutes in the test scene.
4. Measure the same route for at least 3 minutes. Repeat three times.
5. Record average FPS, median FPS, 1% low FPS, median frame time, p99 frame
   time, long-frame/hitch count, VRAM peak, RAM use, CPU/GPU utilization,
   loading time, crashes, and visual problems.
6. Use **F9** during the run for FPS/frame-time/VRAM context and copy the
   local S.B.T benchmark report from the launcher after the run. The report is
   generated locally and excludes the game folder and personal paths.
7. Report the median of the three runs, not only the best run.

Suggested scenes: a dense city drive, a fast drive, an indoor scene, and the
same save/route that previously crashed or stuttered. A result only counts as
better if frame time, 1% low, hitches, VRAM pressure, and crashes improve or
stay equal; a higher average FPS with worse hitches is not a win.

## 60-native measurement / bottleneck plan (RTX 2060-class)

The benchmark report carries this protocol in its `[60 native plan]`
section; this is the same sequence for the owner test. 60 native needs
16.67 ms/frame; at ~18–23 native FPS that is ~2.6–3.3× less work per
frame, so no single toggle is promised to reach it. Stable 30 native +
2× frame generation is the realistic 60-displayed path meanwhile.

1. **Run 0 baseline**: recommended preset, experimental switches all
   off, frame generation off, shaders fully prepared, warm cache ≥90%
   (below that the run does not count), same scene/route, 3+ minutes
   after warm-up, copy the benchmark report.
2. **Gate 1 — leak/spill zero**: the zero-spill verdict must hold (VRAM
   peak within budget). If not, fix spill first (real 1920×1080 output,
   ultrawide off, Auto budgets) and re-baseline; spill alone caps FPS
   and poisons every later comparison.
3. **Gate 2 — output A/B**: same scene at real 1920×1080 vs 2560×1440,
   nothing else changed. Keep 1080p only if ms/native-frame drops.
4. **One rung at a time, chosen by shares**: GPU queue share dominant →
   upscaler/internal-resolution rung; CPU layer share or busiest thread
   dominant → draw/density rung; VRAM peak/spill dominant →
   texture/budget rung. One experimental switch at a time, never
   bundled; copy headroom only with zero spill.
5. **Keep/revert rule**: after each rung, same route, frame generation
   off, copy the report. Keep the rung only if ms/native-frame and 1%
   low improve with spill still zero; otherwise revert it before trying
   the next rung. Quality traded for no measured gain is not kept.
6. **Frame generation last**: 2× (FSR on RTX 20) only once the real base
   is stable at/above 20 FPS, ideally 30; report displayed vs native
   separately. Under 20 real frames, generated frames come out broken.

## Known gaps and closure plan

- Test S.B.T on the owner's RTX 2060 Super + Ryzen 5 3600X + 32 GB RAM and
  publish the protocol results before claiming it beats Vodka.
- Test RDNA2, RDNA3, and RDNA4 separately on real AMD hardware with current
  drivers; keep AMD marked experimental until then.
- Expand AMD device detection only with device IDs and test evidence, never
  by guessing.
- Investigate Intel Arc only as a separate compatibility project: wave size,
  descriptor behavior, translation policy, and crash evidence must be proven
  before support is claimed.
- Measure RTX 2060 6 GB and RTX 3060 8 GB separately from their higher-VRAM
  namesakes.
- Only import fork fixes with a clear GPL-compatible license and credits.
- Deep compatibility-layer changes require before/after measurements on real
  hardware; random tuning is not accepted as optimization.
