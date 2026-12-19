# FrameAhead

**An on-device performance engine for Android games, with a playable WebGL benchmark.**

A hover racer is one second from a fork. There are three destinations and room for one extra texture. Which one should the game prepare? FrameAhead learns from steering, watches frame timing and uses Android thermal signals to decide whether to start the work.

![Gate Rush running in a browser, showing the three loading strategies and the Azure City track](docs/gate-rush.png)

**[Play Gate Rush on GitHub Pages](https://jatinop7.github.io/FrameAhead/)** · [Project overview](docs/project-overview.md) · [Compare loading strategies](#compare-loading-strategies) · [Integrate the engine](docs/engine.md) · [Benchmark protocol](docs/benchmark.md) · [Tests](#tests)

## Run the demo

**Online** — [Open the playable demo](https://jatinop7.github.io/FrameAhead/) and choose **Start run** or **Benchmark**. The browser keeps its own learning history on this device.

**Desktop** — Open [`web/index.html`](web/index.html) from a local checkout in a WebGL-enabled browser. The game needs no package install or server. To use a local web server instead, run `python -m http.server 8080 --bind 127.0.0.1 --directory web` from the project root and visit [localhost:8080](http://localhost:8080).

**Android** — Build the [Android app](#build-for-android) for Android 10 or later. It packages the same game in a hardware-accelerated WebView and adds native thermal readings and JSON export to Downloads. The app requests no network permission.

### Play Gate Rush

1. Choose a starting district with the arrows, select **FrameAhead**, then press **Start run**.
2. Steer through six gold rings. Tap a lane, press **1 / 2 / 3**, or use **← / →** or **A / D**. The gold underline marks the target. Your lane when the timer expires chooses the next district, even if you miss.
3. Watch **Next load** during the final second. Try changing direction at the last moment. The results show how many guesses were right and how many textures were already available.
4. Press **Space** or the pause button to pause. **Engine guide → Reset learning** clears local preferences.

A manual run lasts about 27 seconds. The browser displays **N/A** for thermal data. Use an Android device for thermal tests.

## Four decisions in one loop

| Component | Decision | Implementation |
| --- | --- | --- |
| **LaunchIQ** | What should be ready when the player taps Start? | A decaying count of past starts picks one district to warm in the menu. |
| **HyperLoad** | Which district will the player enter? | A three-class softmax model learns corrections to a motion forecast from completed gates. |
| **ZeroStutter** | Is the next frame likely to be slow? | Online logistic prediction uses recent frame intervals and their trend. Sustained pressure reduces scene detail. |
| **ThermalMind** | Is there room for optional work? | Android thermal status and, when supported, a 30-second system forecast constrain detail and prefetching. |

The two learned models run locally in [`engine.js`](web/engine.js). They start from motion and timing estimates and learn during play. LaunchIQ uses frequency counts. ThermalMind uses the operating system's forecast. No model download, cloud service or API key is involved.

## Compare loading strategies

Click **Benchmark → Run benchmark** for a roughly 45-second replay. All three passes follow the same path, including a late turn at gate four. They start with empty district caches, share the same two-slot budget and use the same frame and thermal controls.

| Policy | When it prepares a texture |
| --- | --- |
| On demand | At the gate, if missing |
| Heading | Up to one second early, using a 120 ms motion projection |
| FrameAhead | Up to one second early, using the learned lane probabilities |

Read **Wait ms** alongside **Ready**, **P95 ms** and **FPS**. A lower wait can come with more wasted work. Use **Export JSON** to inspect individual gates, held requests, unused preloads and quality levels. The test leaves your saved model unchanged.

**Scope.** This is a prototype for games that integrate the engine. The demo generates actual district textures locally and measures the waits for those textures. LaunchIQ measures the path from tapping Start to submitting the first gameplay draw. Device-wide acceleration, other installed games, Android process startup and online matchmaking are outside this demo. The [measurement guide](docs/benchmark.md) explains how to test on hardware before reporting a performance gain.

## Build for Android

Open the [`android/`](android/) directory in Android Studio, keeping [`web/`](web/) beside it. Use JDK 17 or later with Android SDK Platform 36 and Build Tools 35.0.0. The first Gradle sync needs access to the build dependencies.

From the repository root on Windows:

```powershell
Set-Location android
.\gradlew.bat :app:assembleDebug
```

On macOS or Linux:

```sh
cd android
sh gradlew :app:assembleDebug
```

The debug build lands at `android/app/build/outputs/apk/debug/app-debug.apk`. Run it from Android Studio or install the debug APK on a test device. Android 11 or later and device support are required for the thermal forecast. Keep Android System WebView updated.

## Use the engine in another game

Load [`web/engine.js`](web/engine.js) as a classic script. Supply your own position, velocity, time to the fork and asset loader. Here the three destinations are numbered from left to right.

```js
const engine = new FrameAhead.Engine();
const sample = [-0.35, -1.4, 1.0];  // position, units/s, seconds to gate
const probabilities = engine.predict(...sample);
const next = probabilities.indexOf(Math.max(...probabilities));
const control = engine.frame(16.7, -1); // frame interval in ms, unknown thermal status

if (control.allowPrefetch) console.log("Prepare district", next);

// Once the player actually crosses, train on the earlier sample.
engine.observe(...sample, 0);
```

See [the integration guide](docs/engine.md) for persistence, feature ranges, risk estimates and recovery thresholds. The included adapter targets JavaScript games. A Unity project would need a C# port or bridge and its own asset provider.

## Tests

With Node.js 22 or later, run the dependency-free unit tests from the repository root.

```sh
node --test tests/engine.test.js tests/lab.test.js
```

The optional end-to-end check drives Chromium through a manual run, benchmark, JSON export and reload. It uses software rendering, so treat its timings as functional test data.

```sh
python -m pip install playwright==1.58.0
python -m playwright install chromium
python tests/browser_smoke.py
```

[GitHub Actions](.github/workflows/checks.yml) runs these checks and builds a debug APK on pushes and pull requests.

## Update the hosted demo

GitHub Pages serves the root of the `gh-pages` branch. After committing changes to `web/` on `main`, run `git subtree push --prefix=web origin gh-pages` from the repository root to publish them. The Android sources and test files stay on `main`.

## Project map

| Path | Purpose |
| --- | --- |
| [`web/engine.js`](web/engine.js) | Prediction, learning, frame control and snapshots |
| [`web/stream.js`](web/stream.js) | Worker, texture generation and two-slot cache |
| [`web/lab.js`](web/lab.js) | Replay driver, thermal adapter and measurement functions |
| [`web/app.js`](web/app.js) | Gameplay, menus, scheduling and JSON export |
| [`web/renderer.js`](web/renderer.js) | WebGL shaders, geometry and GPU textures |
| [`android/app/`](android/app/) | Android host, local asset handling and native bridge |
| [`tests/`](tests/) | Engine, cache, thermal, replay and browser checks |

## Data and credits

The game stores lane weights, a label count and launch preferences locally. It keeps the most recent report in memory until reload. Exported reports include timing, thermal and movement samples. Resetting the model leaves any files you already exported in place.

The renderer uses procedural geometry and textures. The Android wrapper includes the Gradle launch scripts and wrapper JAR with the upstream [license](android/gradle/wrapper/LICENSE.txt) and [notices](android/gradle/wrapper/NOTICE.txt). Android thermal behaviour follows the [Android Thermal API guide](https://developer.android.com/games/optimize/adpf/thermal).
