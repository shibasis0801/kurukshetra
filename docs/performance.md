# Kurukshetra on the M1 Pro

Release check on 16 December 2026 · Chrome 159.0.8154.59 · Apple M1 Pro, 32 GB · ANGLE Metal · 2560 × 1440 viewport · bundle `main-4USZHN73.js`.

## What the numbers mean

The live worker preview ran separately from automated Chrome. The measurements used a fresh headless profile with the frame cap and vertical synchronization disabled. Each capture started after a warm-up of at least 3.1 seconds. It covers five seconds of moving and striking as Arjuna on the local build. The test drains GPU work with a one-pixel read at both ends of each window. Throughput below is the frame count divided by elapsed time including the ending drain. The percentiles describe animation callback spacing. Neither measures what the monitor physically presented or end-to-end controller latency.

| Preset | Phase | Throughput in FPS | Median ms | p95 ms | p99 ms | Worst ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Adaptive | First Morning | 88.9 | 9.6 | 21.3 | 29.5 | 86.6 |
| Adaptive | Fourteenth Night | 99.2 | 9.2 | 17.9 | 25.0 | 30.6 |
| Adaptive | Field of Mourning | 102.1 | 8.6 | 17.2 | 29.3 | 32.7 |
| Performance | First Morning | 255.7 | 3.2 | 7.1 | 10.2 | 19.5 |
| Performance | Fourteenth Night | 287.5 | 3.0 | 5.9 | 8.0 | 11.5 |
| Performance | Field of Mourning | 305.3 | 2.9 | 5.6 | 7.9 | 10.7 |

Adaptive switched to a 3840 × 2160 temporal reconstruction grid with 2560 × 1440 fresh samples and a 7680 × 4320 canvas. It loaded two 8192 × 8192 material maps. The heavier first phase had two frame intervals above 50 ms. Performance rendered at 1920 × 1080, using lighter maps without temporal reconstruction. Earlier uncapped 1080p runs on this worker ranged from 137 to 170 FPS. Background work, GPU queue depth, capture mode and thermal conditions can substantially affect results.

A native JPEG export measured 7680 × 4320. A separate Fidelity smoke test loaded all four 8192 × 8192 maps and rendered three phases to a 7680 × 4320 canvas. Fidelity uses lower-resolution scene samples and temporal reconstruction during motion. Native 8K at a sustained 120 FPS remains an unmet target.

[Raw adaptive results](benchmarks/benchmark-auto-uncapped-monitor.json) · [Raw performance results](benchmarks/benchmark-fast-uncapped-monitor.json)

## Next production work

1. **Measure the physical display.** Record several complete playthroughs at the intended refresh rate, including cold loads, switches, large camera turns and close groups. Capture frame presentation, GPU memory pressure and input latency. Aim for 99% of frames below 8.33 ms at 120 Hz or 16.67 ms at 60 Hz.
2. **Reduce the first-morning spikes.** Profile the shadow pass and the busiest groups. Prewarm the nearest detail levels, upload compressed material mipmaps at controlled intervals and stagger distant formation changes. Track each change against the same camera path and a fixed image comparison.
3. **Improve the closest five metres.** Commission original scanned faces, hair, hands and tailored clothing with appropriate permissions. Create unique high-resolution champions and distinct supporting casts. Add skin shading, woven material response, cloth collision and contact shadows. The present art still reads as stylized.
4. **Make movement convincing.** Record and retarget original staged performances. Blend changes of direction, carrying and ground contact. Give opposing champions their own cues, reactions and recoveries. Playtest the current guard and rally timing on physical gamepads.
5. **Make the wider battle more responsive.** Connect each division’s morale to the visible movement of its ranks. Expand companion and rescue decisions in the one mission. The current front uses simulated pairs, a small set of personal opponents and much larger represented formations.
6. **Complete the sound and source review.** Record a spatial crowd, distinct voices and quieter mourning ambience. Listen on speakers and headphones. Have advisers check names, timelines, clothing and the treatment of the dead before representing the work as historically reviewed.
