# Kurukshetra on the M1 Pro

Release check on 16 December 2026 · Chrome 159.0.8154.59 · Apple M1 Pro, 32 GB · ANGLE Metal · 2560 × 1440 browser viewport · bundle `main-3RZIRP4J.js`.

Fidelity averaged **62.1–69.6 FPS at reconstructed 8K** in three short tests. Performance averaged **226.6–297.4 FPS at 1080p**. Native 8K at 120 FPS remains an unmet target. Even on Performance, the first phase’s 99th percentile exceeded the 8.33 ms frame budget.

## What the numbers mean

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
2. **Reduce the first-morning spikes.** Profile the shadow pass and the busiest groups. Prewarm the nearest detail levels, upload compressed material mipmaps at controlled intervals and stagger distant formation changes. Track each change against the same camera path and a fixed image comparison.
3. **Improve the closest five metres.** Commission original scanned faces, hair, hands and tailored clothing with appropriate permissions. Create unique high-resolution champions and distinct supporting casts. Replace the current procedural hair with layered hair cards, measure skin response under neutral light and check cloth collision in motion. The present faces and clothing still read as stylized.
4. **Make movement convincing.** Record and retarget original staged performances. Calibrate changes of direction, carrying and ground contact against those performances. Give opposing champions their own cues, reactions and recoveries. Playtest the current guard and rally timing on physical gamepads.
5. **Make the wider battle more responsive.** Connect each division’s morale to the visible movement of its ranks. Expand companion and rescue decisions in the one mission. The current front uses simulated pairs, a small set of personal opponents and much larger represented formations.
6. **Complete the sound and source review.** Record a spatial crowd, distinct voices and quieter mourning ambience. Listen on speakers and headphones. Have advisers check names, timelines, clothing and the treatment of the dead before representing the work as historically reviewed.
