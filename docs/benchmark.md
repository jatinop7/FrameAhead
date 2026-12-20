# How to benchmark FrameAhead

The question is whether a game can have more of its next textures ready at a gate while paying an acceptable cost in frame time and unused work. The built-in replay isolates that decision. It does not isolate every component of the engine.

## One repeatable experiment

1. Use one device, orientation, display refresh rate, starting district and power mode throughout. Note the Android version, WebView version and whether the phone is charging. Let the device cool between batches.
2. For a fresh profile, use **Engine guide → Reset learning**. To test a trained profile, finish several manual runs and record the learned gate count. Keep the two cases separate.
3. Choose **Benchmark → Run benchmark**. Leave the race visible and avoid pausing. Select **Export JSON** after it finishes. On Android the file goes to Downloads.
4. Run at least three complete batches without reloading the page. The first policy rotates each time. Collect more batches when the differences are small. Skip interrupted runs and repeat them.
5. Compare paired measurements within each batch. Report the median paired difference, range and number of runs. Include results where the predictor loses. Check quality levels and thermal signals before attributing changes in FPS to prefetching.

## What the driver does

The three policies start from the selected district and follow the same six crossings. Two turns are in progress when the prediction is made. Gate four changes direction after the decision. The replay samples the steering curve at exactly one second before the crossing, independent of the render frame rate. Manual runs use the first observed frame within that window.

Each pass starts with a fresh logical cache and resets the short-term frame model. The learned lane model is copied from the same saved profile. The replay never trains on its own answers. Repeated passes reuse the browser process, worker and renderer, so OS, GPU and runtime caches can be warm.

Each district gets a deterministic 1024 × 512 RGBA texture. A worker generates pixel data and WebGL uploads it directly from ImageData. If a worker is unavailable the game builds the texture on the main thread. The cache pins the active district and keeps one spare slot. A wrong prediction may consume work and evict a useful spare. The renderer separately caches GPU textures. No artificial sleep is added to any policy.

Reports include the renderer. Android WebViews based on Chromium 70–89 use the lighter Canvas2D track and a smaller render target to avoid stalls in older WebGL implementations. Other Android WebViews use WebGL without multisampling. Compare results only on the same device, renderer and WebView version. The four-component breakdown uses a 0.40 slow-frame risk threshold and counts moderate or higher thermal pressure from current status or forecast.

When frame pressure blocks ordinary prefetching, the game can delay the request until the final half second. This fallback requires a background worker, a frame interval under 80 ms and no reported heat warning. A required load always goes ahead at the gate.

## Reading a report

The JSON root includes the run type, platform, viewport, date, learned gate count and an array of runs. Temperatures are never invented. A thermal value of `-1` means the signal was unavailable.

| Field | Units and interpretation |
| --- | --- |
| `gateWaitMs` | Total elapsed wait for missing textures across the six gates. A ready texture contributes zero. This excludes GPU upload and presentation. |
| `readyGates` | Number of crossings with an existing, finished texture. Reusing a previously visited district counts as ready. |
| `p95Ms` | Nearest-rank 95th percentile of requestAnimationFrame intervals during play. Includes gaps due to waiting for assets. |
| `fps` | 1000 divided by the mean recorded frame interval in milliseconds. It is a browser timing estimate, not an OS compositor counter. |
| `longFrames` | Intervals above 20.83 ms, using the fixed 60 Hz laboratory target. |
| `correctPredictions` | Correct destination guesses, including guesses where loading was held. A correct prediction can still arrive too late. |
| `unusedPrefetches` | Speculative cache entries evicted or left unused at the end of a pass, including a missed menu warm-up in manual mode. |
| `peakAtlasMiB` | Peak logical slot count times 2 MiB. This excludes in-flight buffers, GPU copies, JS heap, Android and process overhead. |
| `qualityFrames` | Draw counts at low, medium and high detail, in that order. |
| `maxThermalStatus` | Highest raw Android thermal status observed in the run. |
| `maxForecast` | Highest available Android 30-second thermal headroom forecast, a dimensionless signal. Higher values indicate more pressure. |
| `gates` | Per-gate inputs, chosen and predicted lanes, actual wait, request timing, readiness and thermal signals. |

**Example interpretation.** If waiting drops and P95 rises, work may have shifted into the race. Check the frame counts, quality levels and wasted requests. A faster texture path alone does not establish smoother gameplay.

## LaunchIQ is a separate measurement

Choose the same district for several manual starts. Compare `startToFirstDrawMs` and `launchWasReady` across FrameAhead and on-demand starts. Record how long you leave the menu open. Try changing district at the last moment to capture the cost of an incorrect warm-up.

The timer begins when you tap **Start run** and ends as the first gameplay draw returns. It excludes earlier menu work and does not wait for display presentation. To evaluate process cold starts, run a separate [Android startup benchmark](https://developer.android.com/topic/performance/issues/launch-time) and mark the first interactive game frame.

## What still needs device testing

The browser has no Android thermal data. On a supported device the native host reads current thermal status about once per second and requests a 30-second system forecast at least 12 seconds apart. At a forecast of 0.85 or higher, the adapter raises caution even if the reported status lags. Raw status and forecast stay separate in the report.

The three-way replay shares the thermal and frame controls. To establish their independent effect, run separate matched trials with a fixed detail tier and adaptive detail, always retaining the platform's thermal protections. Use Android profiling tools for process memory, energy consumption and presentation time. Replace the procedural texture provider with your game's representative assets before estimating production benefits.
