# Kurukshetra performance and release checks

## Scenery and impact pass on 17 December 2026

Build `main-LXQOWZDM.js` keeps the full shadow caster lists. Each camera view packs visible scenery into a smaller number of draws and reuses the instance data on still frames. Foot contacts and Bhima’s ground strike share the existing shading and dust passes.

The M1 Pro ran the [five-second comparisons](benchmarks/LXQOWZDM/comparison.json) on Chrome with ANGLE Metal, a 2560 × 1440 window and Performance at 1920 × 1080 with 4× MSAA. The two builds used identical uncapped settings. Calls and triangles describe the final sampled view. The camera and simulated combat can reach slightly different positions.

| Act | Draws before → after | Triangles before → after | Mean FPS before → after | p99 ms before → after |
| --- | ---: | ---: | ---: | ---: |
| First Morning | 105 → 64 | 1,009,781 → 846,889 | 216.0 → 220.1 | 10.2 → 10.3 |
| Fourteenth Night | 134 → 68 | 833,720 → 730,169 | 193.4 → 196.8 | 10.1 → 10.9 |
| Field of Mourning | 136 → 68 | 768,380 → 666,856 | 210.8 → 212.0 | 8.6 → 11.6 |

The average rates moved little. The slowest one percent got worse, particularly in the final act. [Longer combat sweeps](benchmarks/LXQOWZDM/benchmark-fast-uncapped-monitor-sweep.json) recorded 103.1, 92.6 and 58.8 FPS over a minute per act. Rates also dropped markedly in unchanged games on the worker during this session. These results do not establish a sustained improvement or a physical display rate. The 8.33 ms goal remains open.

The checks covered 605,916 scenery comparisons, a stationary camera with zero redundant uploads, footprints, a terrain-aligned mace impact, all four fighters, the scripting fallback, landscape phone and rotated layouts and a 7680 × 4320 still. That still uses a separate export path.

## Earlier C++ and browser rendering on 17 December 2026

The previous release used `main-LXURHJCM.js` from `a28fd13`. On the M1 Pro, Performance averaged **180–205 FPS** across three 60-second combat tests. The previous release averaged 132–159 in a new run of the same test. **The 120 FPS frame-time target remains open.** The slowest 1% of intervals still exceed 8.33 ms in all three acts.

### Comparing combat runs

On Chrome 159.0.8154.59 with ANGLE Metal, all Performance runs used 1920 × 1080, 4× MSAA and ASTC materials in a 2560 × 1440 viewport. A controller script steered Arjuna, defended and attacked while the camera swept at 180°/s. Each build used a fresh browser profile for its three acts. The hero responds to nearby opponents, so the paths and encounters vary. The differences describe these runs only.

| Act | Previous FPS | Current FPS with JS | Current FPS with C++ | C++ p95 ms | C++ p99 ms | C++ worst ms | C++ over 33 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First Morning | 131.6 | 154.5 | 180.2 | 11.4 | 13.4 | 46.9 | 3 |
| Fourteenth Night | 156.7 | 179.3 | 192.4 | 7.9 | 10.1 | 13.7 | 0 |
| Field of Mourning | 159.0 | 186.0 | 205.3 | 6.9 | 9.1 | 15.0 | 0 |

The two current FPS columns use the same build. Only visibility selection changes. The JavaScript run uses the previous grid of soldiers. The C++ path averaged 7–17% more FPS in these trials, with lower p99 frame times. Its morning and night p95 frame times were higher. The full release also uses lighter mid-distance characters and shadows, terrain multi-draw and less work on the render thread.

Two morning runs each had three intervals over 33 ms. The second run, after filtering unrelated preview rebuilds, averaged 165.1 FPS with a 5.8 ms median, 12 ms p95, 13.7 ms p99 and a worst interval of 50 ms. Filtering rebuilds alone did not fix the stalls. All three main C++ runs missed the p95 target of at most 1.35 times the median.

Headless Chrome ran uncapped, with vertical sync off and all sixteen game sounds routed to a silent sink. Average FPS includes the final wait for the GPU to finish. Percentiles describe animation callback intervals, excluding the explicit synchronization at either end. These measurements do not establish monitor refresh, controller latency or speaker output. Performance used 78 prewarmed shaders and an estimated 205.46 MiB for textures and render targets. Other GPU allocations are excluded. Full qualification requires three cold runs per preset and act.

### What changed

- The 3,302-byte C++17 WebAssembly module tests four soldiers at once, accounts for formation movement and selects one of ten draw groups. Stable groups reuse their GPU buffers. The renderer falls back to the JavaScript grid on older devices. The three-act test checked 603,625 visibility cases against a separate sphere test.
- WebGL multi-draw skips hidden patches of the terrain while retaining the original shared edge normals. A temporary worker generates three contact maps and decodes eleven Meshopt index buffers. The new meshes share the original skin, expression and material attributes. The closest fighters, portraits, Fidelity and tiled 8K photos retain the original mesh selection.
- **Settings** offers unaccelerated mouse input and a screen wake request during visible play. Game input still works if either request fails. The preview watcher now honors the configured SSH session and filters filesystem notifications for unrelated files.
- All four heroes passed the mission and timing checks. Eleven of twelve unguarded runs lost. The pose check covered 4,608 samples. Browser tests included a 7680 × 4320 photo, saves, gameplay in all acts, landscape touch controls in both orientations and a full run with Worker, Wasm and terrain multi-draw masked.
- After deployment, the HTML, main module, preparation worker, stylesheet, Meshopt license and manifest matched the local release. Chrome checked all three acts against the public site in a desktop viewport and both landscape and tall touch viewports. The worker recorded a 20.07-second sample of all four fighters with 602 frames of 1080p video and a matching AAC audio track.
- The loopback profiler samples WebGL timer queries asynchronously. Metal can report overlapping durations. Compare individual passes and avoid summing them. Frame throughput is measured separately with the profiler disabled.

A separate [60-second morning trace](benchmarks/LXURHJCM/benchmark-fast-uncapped-monitor-sweep-passes-phase=0.json) recorded intervals of 37.1 and 43.2 ms between animation callbacks. Neither interval contained a call longer than 13 ms among the 17 WebGL operations traced. One `bufferSubData` call took 14 ms just after the first stall. The cause remains unresolved. The timing wrappers add overhead, so the table excludes this run.

Adaptive spot checks rendered 2176 × 1224 internally with temporal reconstruction to 2560 × 1440. The three five-second windows averaged 152.4, 144.0 and 155.6 FPS. Their p99 intervals were 11.3, 11.8 and 11.3 ms. All three met the short-run Adaptive gates. The separate diagnostic run showed median simulation cost of 0.1–0.2 ms and scene submission of 2.8–3.8 ms including driver waits.

[Previous release](benchmarks/LXURHJCM/previous/benchmark-fast-uncapped-monitor-sweep.json) · [JavaScript visibility](benchmarks/LXURHJCM/benchmark-fast-uncapped-monitor-sweep-cells.json) · [C++ visibility](benchmarks/LXURHJCM/benchmark-fast-uncapped-monitor-sweep.json) · [Morning repeat](benchmarks/LXURHJCM/benchmark-fast-uncapped-monitor-sweep-phase=0.json) · [Adaptive](benchmarks/LXURHJCM/benchmark-auto-uncapped-monitor-sweep.json) · [Pass timings](benchmarks/LXURHJCM/benchmark-fast-uncapped-monitor-sweep-passes.json)

## Earlier M1 Pro results on 17 December 2026

The previous release used `main-ZFUT2MAE.js` from `29f2139`. Performance averaged above 120 FPS in each 60-second window. **The sustained 120 FPS target remains open.** No Performance run met the 8.33 ms p99 budget.

### Moving combat

Chrome 159.0.8154.59 used ANGLE Metal on the M1 Pro with a 2560 × 1440 viewport. Performance rendered at 1920 × 1080 with four MSAA samples. Adaptive sampled 2176 × 1224 and reconstructed to 2560 × 1440. Both used ASTC 6×6 materials. The 60-second test steered Arjuna through combat using movement, defence and attacks while sweeping the view at 180 degrees per second. The five-second Adaptive tests used a shorter movement and strike sequence. Treat them as spot checks.

| Preset | Act | Seconds | Intervals | FPS | Median ms | p95 ms | p99 ms | Worst ms | Over 33 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Performance | First Morning | 60 | 8614 | 142.1 | 7 | 10.2 | 13.1 | 19.9 | 0 |
| Performance | Fourteenth Night | 60 | 8911 | 142.6 | 6.5 | 8.3 | 10.5 | 2647.4 | 2 |
| Performance | Field of Mourning | 60 | 9191 | 152.1 | 6 | 11 | 17.4 | 36.3 | 2 |
| Repeat | Fourteenth Night | 60 | 9312 | 153.3 | 6.6 | 8.5 | 11.6 | 24.1 | 0 |
| Repeat | Field of Mourning | 60 | 8962 | 146.5 | 6.7 | 9.6 | 15.1 | 29 | 0 |
| Adaptive | First Morning | 5 | 749 | 137.3 | 7.1 | 9.1 | 12.9 | 15 | 0 |
| Adaptive | Fourteenth Night | 5 | 501 | 85 | 7.7 | 22.2 | 63.5 | 107.5 | 19 |
| Adaptive | Field of Mourning | 5 | 450 | 76.4 | 11.9 | 17.8 | 22.2 | 25.6 | 0 |

The first night run recorded a 2.65-second pause. The worker logged sleep transitions during testing. Both affected acts were repeated in new browser processes with temporary power assertions. macOS still logged a transition during the retries, so the cause is uncertain. The original results remain in the table.

Throughput includes the final synchronous GPU readback. The interval counts and percentiles measure animation callbacks after the first interval, excluding the explicit readbacks. Headless Chrome ran uncapped with vsync disabled. It mixed all 16 decoded audio assets to a silent output. Physical presentation, input latency and speaker playback require a separate check on an unlocked system.

The test requires p99 ≤ 8.33 ms for Performance and ≤ 16.67 ms for Adaptive, p95 ≤ 1.35 × median, zero frames above 33 ms, continued play and no shader growth. All runs stayed in play with 78 prewarmed shaders. The estimated texture and render target budgets were 205.46 MiB for Performance and 214.75 MiB for Adaptive. These estimates exclude other GPU allocations. The three cold runs per preset and act are still outstanding.

[Original Performance report](benchmarks/ZFUT2MAE/benchmark-fast-uncapped-monitor-sweep.json) · [Night repeat](benchmarks/ZFUT2MAE/benchmark-fast-uncapped-monitor-sweep-phase=1.json) · [Mourning repeat](benchmarks/ZFUT2MAE/benchmark-fast-uncapped-monitor-sweep-phase=2.json) · [Adaptive report](benchmarks/ZFUT2MAE/benchmark-auto-uncapped-monitor-sweep.json)

### Verification and follow-up

- The simulation passed 12 defensive clears. Eleven of the 12 runs without guarding lost. The 4,608 pose samples measured a maximum joint step of 13.774°, with planted ankles between −1 and +11 mm.
- Chrome checked four fighters and three acts. The local desktop run exported a separate 7680 × 4320 JPEG. Touch emulation covered 873 × 412 and 412 × 873, including rotation, controls and menus. The public runs produced 13 desktop and nine images in each phone orientation. All 31 passed the build stamp and digest checks.
- The next GPU investigation should separate vertex work, shadows and pixel shading with per-pass timings. At one camera angle Arjuna used 112,976 triangles and the guards approached one million. Prioritize an intermediate champion mesh, cheaper mid-distance fighters and a measured shadow budget before reducing image resolution. Check frame presentation on a 120 Hz screen with the browser's normal scheduler.

```sh
node tools/check.mjs bench fast monitor uncapped sweep minute speakerless
node tools/check.mjs bench fast monitor uncapped sweep minute phase=1 speakerless
node tools/check.mjs bench fast monitor uncapped sweep minute phase=2 speakerless
node tools/check.mjs bench auto monitor uncapped sweep speakerless
```

## Council pass on 16 December 2026

The 16 December release used bundle `main-7QKEURR7.js`. The M1 Pro worker passed the road and material checks on XOG5AFXN and the initial render, mobile and tiled photo checks on V4F6KZFZ. Its SSH tunnel went offline during development. The following figures are from a **local M4 Pro** with Chrome 159.0.8154.107 and ANGLE Metal. Final qualification on the M1 Pro remains open.

During play the output follows the display up to 3840 × 2160. Performance caps the long edge at 1920 on desktop and uses four MSAA samples on the test device. Adaptive resolved 2176 × 1224 scene samples to a 2560 × 1440 canvas here. The P key renders a separate 7680 × 4320 still as sixteen overlapping tiles. The live game no longer allocates an 8K history.

### Moving camera

A 2560 × 1440 viewport, five seconds per act, uncapped headless Chrome and a 180-degree turn each second. Throughput includes a synchronous trailing GPU readback. Frame intervals exclude the single leading interval and the time spent on explicit readbacks. The raw reports retain the long animation frame observations around each run. The high throughput cannot establish input latency or the rate presented by a physical display.

| Preset | Act | FPS | Median ms | p95 ms | p99 ms | Worst ms | p95 ≤ 1.35 × median |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Performance | First Morning | 249.7 | 4.1 | 5.4 | 6.9 | 9.2 | Pass |
| Performance | Fourteenth Night | 255.1 | 4.0 | 5.5 | 7.1 | 12.4 | Miss |
| Performance | Field of Mourning | 287.3 | 3.2 | 4.9 | 6.5 | 8.1 | Miss |
| Adaptive | First Morning | 195.3 | 4.9 | 7.0 | 8.9 | 12.8 | Miss |
| Adaptive | Fourteenth Night | 212.6 | 4.4 | 6.7 | 7.9 | 10.2 | Miss |
| Adaptive | Field of Mourning | 243.2 | 4.1 | 6.4 | 7.4 | 10.3 | Miss |

[Performance data](benchmarks/7QKEURR7/performance.json) · [Adaptive data](benchmarks/7QKEURR7/adaptive.json)

The short windows passed their respective p99 budgets of 8.33 ms and 16.67 ms. Frame pacing missed the target in five of six windows. The last readback took 256–396 ms. Follow up with presented-frame timing and a controlled hardware input test. Three experimental limits on frames in flight made intervals less regular, so the release retains normal browser scheduling.

### Sustained combat

[One minute of Performance on the First Morning](benchmarks/7QKEURR7/minute.json) averaged **207.5 FPS** with **10.4 ms p99** and a 4.6 ms median. The p95 interval was 7.5 ms and the longest in-window interval was 17.9 ms. It failed both the 8.33 ms tail budget and the consistency gate. The simulation ended the run in play with 14 parries, 14 victories and 80 health. The long-frame observer reported a 480 ms event around the run, including readback boundaries. The last explicit readback alone took 349 ms. Do not infer a hitch-free session or low input latency from the interval counter.

The player was driven by ordinary movement, attack, guard and evade inputs. The test rotated the camera independently. There were no overrides to damage, health or enemy behaviour. It sampled the busy opening on the Performance preset, with 1920 × 1080 output in a 2560 × 1440 viewport.

### Evidence and remaining checks

- Both desktop and phone-sized Chrome passed entry, four fighter previews, combat, save, resume, settings and credit checks. Captures include the bundle name in each JPEG and a manifest with SHA-256 digests. In the three desktop act captures, fewer than 0.003% of pixels had all channels at or above 250. Mobile checks use touch emulation.
- The rules simulation covered 3,552 pose samples. At both 30 and 60 simulation steps per second the defensive bot cleared 12 of 12 fighter and act combinations. An attack-only bot lost ten. These are deterministic regression checks. Human difficulty and physical controllers still need playtesting.
- All 76 programs were ready by the title. ASTC material data occupied 64.34 MiB. Estimated texture and render attachment storage was 204.43 MiB for Performance and 210.54 MiB for Adaptive. These estimates exclude geometry, driver, browser and compositor allocations. Measure the complete allocation on target hardware.
- Run `node tools/sweeps.mjs` on the M1 Pro with exclusive GPU access. It opens a new Chrome process for each of three one-minute rotations per preset and act, for eighteen windows. It enforces play state, frame tails, jitter, stalls, shader count and estimated texture storage. Physical presentation and total GPU usage require separate measurements.
- Quantitative visual review remains open for moving silhouettes against a supersampled reference, ground and dropped prop tolerances, shadow length, colour separation and close-up animation transitions. Confirm spatial balance by ear with headphones as well as automated mix checks.

## Earlier release on the M1 Pro

The figures below describe the previous renderer. The output modes and material sizes changed in the council pass.

Release check on 16 December 2026 · Chrome 159.0.8154.59 · Apple M1 Pro, 32 GB · ANGLE Metal · 2560 × 1440 browser viewport · bundle `main-3RZIRP4J.js`.

Fidelity averaged **62.1–69.6 FPS at reconstructed 8K** in three short tests. Performance averaged **226.6–297.4 FPS at 1080p**. Native 8K at 120 FPS remains an unmet target. Even on Performance, the first phase’s 99th percentile exceeded the 8.33 ms frame budget.

### What the earlier numbers mean

The live worker preview ran separately from automated Chrome. The measurements used fresh headless profiles with the frame cap and vertical synchronization disabled. Every capture started after at least 3.1 seconds of warm-up and covered five seconds of moving and striking as Arjuna on the local game. The test drains GPU work with a one-pixel read at both ends of each window. Throughput is the frame count divided by elapsed time including the ending drain. The percentiles describe animation callback spacing. These figures cannot establish physical display presentation, controller latency or sustained session performance.

| Preset | Phase | Throughput in FPS | Median ms | p95 ms | p99 ms | Worst ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Fidelity | First Morning | 62.1 | 15.5 | 32.3 | 46.0 | 112.5 |
| Fidelity | Fourteenth Night | 64.3 | 14.8 | 33.3 | 35.2 | 63.2 |
| Fidelity | Field of Mourning | 69.6 | 13.7 | 29.2 | 44.2 | 55.9 |
| Adaptive | First Morning | 72.8 | 12.4 | 27.8 | 37.2 | 100.6 |
| Adaptive | Fourteenth Night | 94.9 | 9.7 | 20.4 | 26.0 | 44.5 |
| Adaptive | Field of Mourning | 104.0 | 9.5 | 18.5 | 22.6 | 41.4 |
| Performance | First Morning | 226.6 | 4.2 | 8.0 | 10.6 | 13.6 |
| Performance | Fourteenth Night | 267.3 | 3.9 | 6.7 | 8.3 | 14.0 |
| Performance | Field of Mourning | 297.4 | 3.0 | 5.6 | 7.8 | 17.3 |

Fidelity kept a 7680 × 4320 reconstruction grid and four 8192 × 8192 material maps. Each frame used 3328 × 1872 fresh scene samples. The resolve uses a cheaper path for motion, and an opaque canvas avoids unnecessary alpha compositing. There were five intervals longer than 50 ms across the three phases. The worst reached 112.5 ms on the first morning.

Adaptive finished each phase at 2560 × 1440 fresh samples and loaded two 8192 × 8192 material maps. At the end of the first phase the reconstruction grid was 7680 × 4320. At the end of the other phases it was 3840 × 2160 on a 7680 × 4320 canvas. Performance rendered directly at 1920 × 1080 using the lighter materials.

The native still exporter produced a 7680 × 4320 JPEG. That separate rendering path can spend longer on a single frame. The local video test captured actual 1920 × 1080 gameplay at 30 FPS with stereo audio. Neither capture is a frame-rate benchmark.

[Raw fidelity results](benchmarks/benchmark-ultra-uncapped-monitor.json) · [Raw adaptive results](benchmarks/benchmark-auto-uncapped-monitor.json) · [Raw performance results](benchmarks/benchmark-fast-uncapped-monitor.json)

## Next production work

1. **Measure the physical display.** Record several complete playthroughs at the intended refresh rate, including cold loads, switches, large camera turns and close groups. Capture frame presentation, GPU memory pressure and input latency. Aim for 99% of frames below 8.33 ms at 120 Hz or 16.67 ms at 60 Hz.
2. **Reduce the first-morning spikes.** Profile the shadow pass and the busiest groups. Trace the variation between camera headings, check shader reflection and compare wider formation updates against the current prewarmed, compressed build. Track each change against the same camera path and a fixed image comparison.
3. **Improve the closest five metres.** Commission original scanned faces, hair, hands and tailored clothing with appropriate permissions. Create unique high-resolution champions and distinct supporting casts. Improve the layered hair cards and roots, measure skin response under neutral light and check cloth collision in motion. The present faces and clothing still read as stylized.
4. **Make movement convincing.** Record and retarget original staged performances. Calibrate changes of direction, carrying and ground contact against those performances. Give opposing champions their own cues, reactions and recoveries. Playtest the current guard and rally timing on physical gamepads.
5. **Make the wider battle more responsive.** Connect each division’s morale to the visible movement of its ranks. Expand companion and rescue decisions in the one mission. The current front uses simulated pairs, a small set of personal opponents and much larger represented formations.
6. **Complete the sound and source review.** Record a spatial crowd, distinct voices and quieter mourning ambience. Listen on speakers and headphones. Have advisers check names, timelines, clothing and the treatment of the dead before representing the work as historically reviewed.
