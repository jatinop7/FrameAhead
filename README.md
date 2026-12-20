# FrameAhead

**An on-device predictive performance engine designed for integration with iQOO Ultra Game Mode.**

Team Triverse built FrameAhead for the iQOO Builders Cup. This independent project includes an Android launcher and Gate Rush, a playable benchmark. The proposed iQOO system integration requires device maker support.

**[Project website](https://frameahead.nuvorix.in/)** · [Android preview v1.4](https://frameahead.nuvorix.in/downloads/FrameAhead-1.4.apk) · [Verify SHA-256](https://frameahead.nuvorix.in/downloads/SHA256.txt) · [iQOO proposal and ADB checks](docs/iqoo-integration.md)

## Predict, prepare and adapt on Android

FrameAhead brings four components into one installable APK. LaunchIQ learns recent launch choices, HyperLoad prepares likely resources, ZeroStutter watches frame pressure and ThermalMind accounts for device heat. The app includes a game library and Gate Rush, where the complete engine runs during play.

![FrameAhead Android game library on an emulator with test apps](site/assets/launcher.webp)

**Start here** — [Download the APK](https://frameahead.nuvorix.in/downloads/FrameAhead-1.4.apk), install on Android 10+ and turn on Game Mode. No account or network permission is required.

## Machine learning and the four core components

The included game uses two models that learn locally during play. LaunchIQ uses adaptive frequency ranking, while ThermalMind uses Android signals and control rules. There is no pretrained model download, cloud inference or API key.

### 01. LaunchIQ

**A head start that learns from you.**

The Android launcher ranks games from up to 32 launches. Recent choices count more, and launches in the same six-hour time block get extra weight. The included game uses decaying start counts to choose a district to prepare.

**Gaming example — Your usual evening squad session.** You usually open BGMI or Free Fire in the evening. LaunchIQ can use launches made through FrameAhead to rank that game near the top of your library. In the included game, the same idea prioritises a likely starting district before you press Start.

The current launcher helps you reach your next game. Preparing private game assets or reducing that game’s startup time needs integration and measurement.

- **Model or method** — Recency-weighted frequency ranking.
- **Inputs** — Launch history and time of day.
- **Decision** — Rank the next likely game or starting scene.

An adaptive statistical predictor. The launcher uses a 0.90 recency decay and a 2× time-block weight. The game uses a 0.95 decay for starting-district counts.

### 02. HyperLoad

**Prepare the next moment.**

A three-class softmax model predicts the next district in the included game. It combines a short motion forecast with corrections learned from the player’s completed turns, then prioritises a texture within the cache budget.

**Gaming example — Turning into a new area.** Imagine moving into a new compound in BGMI or rounding a corner in Free Fire when the next area still needs to load. With game integration, HyperLoad could use movement signals to prepare likely upcoming assets. In our included game, it already predicts the next district and requests its texture ahead of the turn.

This is an integration use case for commercial games. A wrong prediction can waste a preload, so essential assets still load on demand.

- **Model or method** — Online multinomial logistic regression with a motion prior.
- **Inputs** — Position, steering velocity and time to the next gate.
- **Decision** — Three destination probabilities for texture preparation.

Seven features feed 21 learned weights. Each observed turn updates the weights using a normalised cross-entropy gradient with gentle decay. The APK launcher separately preloads its own icons and startup resources.

### 03. ZeroStutter

**Give every frame room to breathe.**

Inside the included game, a sigmoid model estimates the risk of a slow next frame. It learns from each subsequent frame interval. Sustained pressure can defer optional loading or reduce scene detail.

**Gaming example — A hitch while you move into cover.** Imagine a brief visual freeze as you turn toward cover during a firefight. In an integrated game, ZeroStutter could defer optional loading when frame pressure rises. Our included game uses frame-risk predictions to decide when to hold that work and adjust detail.

This targets local frame hitches. A hit arriving after you appear behind a wall can involve network delay and server hit registration. FrameAhead does not control those systems or guarantee that the hit will disappear.

- **Model or method** — Online binary logistic regression for frame risk.
- **Inputs** — Smoothed frame load, missed-frame rate, load trend and thermal status.
- **Decision** — Slow-frame risk, prefetch permission and scene detail.

Five learned correction weights adjust a fixed timing estimate. Updates use the previous prediction and the next observed interval. The native launcher uses exponential moving averages and scheduling thresholds for its own window.

### 04. ThermalMind

**Know when to push. Know when to pause.**

ThermalMind reads device thermal status and a 30-second forecast when Android and the device support it. Thermal pressure holds optional work while essential assets can still load on demand.

**Gaming example — Several matches into a warm session.** After several BGMI or Free Fire matches, you return to the launcher with a warm phone. ThermalMind can read supported Android thermal signals and hold FrameAhead’s optional preparation. In the included game, thermal pressure also limits speculative loading and detail.

The proposed iQOO integration would explore supported performance controls during play. Reduced heating, stable FPS and longer sessions are outcomes to validate on hardware, not current guarantees.

- **Model or method** — Android thermal signals with a threshold-based controller.
- **Inputs** — Android thermal status and supported thermal headroom forecasts.
- **Decision** — Pause optional preparation and constrain game detail.

The forecast comes from Android. FrameAhead does not train a separate temperature model. Its native controller holds preparation at moderate thermal status or a forecast value of at least 0.85.

### Why a hit can arrive after reaching cover

Network delay and server hit registration can make a hit appear after you have reached cover on your screen. FrameAhead cannot guarantee that this stops. Its frame scheduling and resource preparation target local rendering and loading work. [Riot Games explains this general multiplayer networking tradeoff](https://www.riotgames.com/en/news/peeking-valorants-netcode). A specific BGMI or Free Fire incident requires evidence from that game and session.

### Where the models run

The online softmax and logistic models live in [`web/engine.js`](web/engine.js), bundled in the Android WebView. HyperLoad’s turn weights and the game’s launch counts can be saved locally. ZeroStutter’s learned frame corrections reset with the runtime. The native [`LauncherEngine.java`](android/app/src/main/java/app/frameahead/demo/LauncherEngine.java) implements launch ranking, moving averages and scheduling rules for the launcher.

These components act on FrameAhead’s own resources and the included game. BGMI and Free Fire launch normally. Their private assets, internal frame timings and graphics settings require game integration.

## Finale roadmap for iQOO Ultra Game Mode

1. **Validate on provided devices.** Install the APK and capture repeatable launch, frame and thermal baselines on physical iQOO hardware.
2. **Identify supported controls.** Work with iQOO engineers to establish which Game Mode interfaces and platform permissions are available.
3. **Build an approved adapter.** Connect predictions to supported performance controls, with player choice and a way to restore previous settings.
4. **Measure the outcome.** Compare loading waits, frame consistency, thermal behaviour and overhead across repeated sessions.

Integration is proposed and requires iQOO support and access. No partnership or integration is confirmed. Device access alone does not enable control of another game’s internal asset streamer. See the [integration proposal](docs/iqoo-integration.md).

## Evidence and current scope

One early desktop replay measured total missing-texture waits of **65.8 ms** for on-demand loading, **43.4 ms** for heading-based loading and **15.2 ms** for FrameAhead. Each strategy used a 4 MiB texture cache. This was an untrained profile in the controlled game. Average FPS showed no clear gain, and these results do not establish improvements in commercial games or on physical iQOO devices. See the [benchmark protocol](docs/benchmark.md) for methodology and reproduction.

## Use Game Mode on Android

1. [Build and install the APK](#build-for-android) on Android 10 or newer. Open **FrameAhead** and turn on **Game Mode**.
2. Tap a game in **My games** to launch it normally. The library refreshes when you return. LaunchIQ moves its next pick to the top and labels your last opened game.
3. Use **Manage** (or **Add games** if the library is empty) to search launcher apps by name or package, select missing titles or hide others, then tap **Save**. Removing a game from the list leaves it installed.
4. Tap **Launcher engine → Details** for current readings and a launch history reset. Tap **Gate Rush** to race or benchmark. Choose **FrameAhead**, finish a run and open **What the four components did** in the results. Gate Rush also works with Game Mode off.

Game Mode uses Android launcher metadata, the legacy game flag and a few known package IDs. Apps hidden by Android or in another profile may be unavailable. The switch, library overrides, last opened package and up to 32 launches (package and six-hour time block) stay on this device. Switching it off hides the library, stops new scans and clears the Gate Rush startup cache. No internet, usage access or overlay permission is required.

| Component | Android launcher | Gate Rush |
| --- | --- | --- |
| LaunchIQ | Ranks visible games by recency, frequency and time of day | Warms the likely starting district |
| HyperLoad | Fetches icons one screen ahead in the direction of scrolling and caches up to 192 KiB of Gate Rush startup files | Predicts the next turn and requests a texture |
| ZeroStutter | Measures this window’s frame durations and defers optional loads after a hitch or sustained pressure | Estimates slow-frame risk and changes detail |
| ThermalMind | Checks Android thermal status and an optional 30-second forecast, pauses optional work and warns before launch under pressure | Limits detail and speculative texture loading |

The launcher uses its own timing rules. The steering and frame prediction models run inside Gate Rush. An external game launches normally. FrameAhead has no access to its private assets, frame timings or graphics settings.

## Play Gate Rush

**Online** — [Play Gate Rush](https://frameahead.nuvorix.in/play/) and choose **Start run** or **Benchmark**. The browser keeps its own learning history on this device.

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

**Scope.** This is a prototype for games that integrate the engine. Gate Rush generates actual district textures locally and measures the waits for those textures. LaunchIQ measures the path from tapping Start to submitting the first gameplay draw. Device-wide acceleration, other installed games, Android process startup and online matchmaking are outside this benchmark. The [measurement guide](docs/benchmark.md) explains how to test on hardware before reporting a performance gain.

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

With JDK 17 or newer, exercise the launcher’s ranking and work scheduling decisions without an Android runtime.

```sh
javac -d android/build/checks android/app/src/main/java/app/frameahead/demo/LauncherEngine.java tests/LauncherEngineTest.java
java -cp android/build/checks app.frameahead.demo.LauncherEngineTest
```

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

## Build the project website

Run `sh gradlew :app:assemblePreview` inside `android/`. The preview disables debugging and uses the local development signing key for testing. From the repository root run the following command with an empty output directory.

```sh
python tools/build_site.py build/pages android/app/build/outputs/apk/preview/app-preview.apk
```

Deploy the contents of `build/pages` to the root of `gh-pages`, preserving `CNAME`. The builder combines the project page in `site/`, Gate Rush at `/play/`, and the APK with its SHA-256 checksum. The site uses local Inter and Exo 2 fonts under the licenses in `site/assets/`. Its cover is original AI-generated concept art. The Android screenshot uses test apps.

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
