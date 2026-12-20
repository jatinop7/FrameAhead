# FrameAhead

**An on-device predictive performance engine designed for integration with iQOO Ultra Game Mode**

Team Triverse · iQOO Builders Cup · Open Innovation

[Website](https://frameahead.nuvorix.in/) · [Play Gate Rush](https://frameahead.nuvorix.in/play/) · [Explore the engine](engine.md) · [Run the benchmark](benchmark.md)

The Android launcher and Gate Rush are available today. Our [iQOO integration proposal](iqoo-integration.md) explains what a device maker could support, how to test available Android modes and where game developer participation remains essential.

## The idea in one turn

Imagine driving toward a fork. You have one second to choose between Azure City, Sol Canyon and Violet Ridge. The game can keep the current district in memory and prepare just **one** more. Which one should it load?

Waiting until you turn can leave you staring at an unfinished scene. Loading every possible district would exceed the budget. Even a correct guess can hurt gameplay if preparing the next district makes the current frame run late.

FrameAhead makes two decisions together. **What will the player probably need next? Can the phone afford to prepare it now?** It uses player movement, recent frame times and available Android thermal signals. The game retains control of its assets and rendering.

![Gate Rush at Azure City with the three loading strategies](gate-rush.png)

## How one prediction becomes a load

1. **Read the turn.** One second before the gate, the game samples the racer's position, sideways speed and time remaining.
2. **Rank the destinations.** Suppose the model gives Azure City 78%, Sol Canyon 15% and Violet Ridge 7%. These are illustrative probabilities. Azure City gets first priority.
3. **Check the cost.** If the texture is missing and there is room to work, a background worker prepares it. If frames are running late, the game can wait and try again closer to the gate. A heat warning blocks optional work.
4. **Follow the player.** If the player switches to Violet Ridge at the last moment, the game loads Violet Ridge at the gate if necessary. A prediction never changes where the player goes.
5. **Learn from the outcome.** After a manual crossing, the model compares the actual lane with the prediction made before the turn. The report records whether the texture was ready and how long the player waited.

A correct prediction and a ready texture are different outcomes. A correct guess can arrive too late. A wrong guess can still leave the right texture available from an earlier visit. We measure both.

## Four components, one game loop

### LaunchIQ · Prepare the first scene

While the player is in the menu, LaunchIQ picks one starting district to prepare. Each manual start discounts older counts by 5% and adds a vote for the chosen district. This lets a change in habit gradually replace an old preference.

Gate Rush measures time from tapping **Start run** to submitting the first gameplay draw. Android process startup, authentication and matchmaking fall outside that interval.

### HyperLoad · Predict the next district

A new profile can make a useful guess immediately by projecting motion up to 380 milliseconds ahead. A three-class softmax model then learns corrections from the player's completed turns. Its seven inputs per lane give it 21 weights in total.

For example, a player might repeatedly drift left before returning to the centre. HyperLoad can learn how often that early movement actually ends in a left turn. It trains on the movement recorded at decision time, before the outcome was known.

### ZeroStutter · Protect the current frame

At 60 Hz, a frame has roughly 16.7 milliseconds. ZeroStutter uses an online logistic model to estimate the risk that the next interval will exceed 20.83 milliseconds. It considers recent slow frames, short- and long-term timing trends and available thermal status.

A hitch can pause optional loading. Sustained pressure reduces scene detail. Once timing stabilises, the game gradually restores detail to avoid rapid changes in visual quality.

### ThermalMind · Respect the phone's limits

The Android app reads system thermal status and, on supported devices, the operating system's 30-second thermal forecast. Under pressure, FrameAhead can hold optional loads and cap visual detail. Required assets still load when needed. In a browser, thermal data is marked unavailable.

HyperLoad and ZeroStutter are the two learned models. LaunchIQ uses recency-weighted counts, and ThermalMind applies rules to Android's signals. All decisions run locally. The Android app requests no internet permission, and players can reset their saved profile.

## What we built

**Gate Rush** is a playable WebGL hover racer with six gates and three districts. Each district uses a locally generated 1024 × 512 RGBA texture. Each texture occupies 2 MiB, so the active district and one spare have a combined logical budget of 4 MiB. GPU copies, temporary buffers and other application memory are separate. The game adds no artificial loading delays.

| Part | Where to look |
| --- | --- |
| Prediction, learning and frame decisions | [JavaScript engine](../web/engine.js) |
| Texture generation and two-slot cache | [Asset streaming](../web/stream.js) |
| Race controls and visual detail | [Game loop](../web/app.js) and [WebGL renderer](../web/renderer.js) |
| Replay and measurement | [Benchmark code](../web/lab.js) |
| Android 10+ WebView and platform signals | [Android app](../android/app) |

## What the prototype showed

Choose **Benchmark → Run benchmark** to replay the same six turns under three loading policies. Each pass starts with an empty district cache and uses the same memory budget and frame controls. Gate four includes a deliberate late change of direction. The replay leaves the saved player profile unchanged.

The following numbers come from **one early desktop browser replay on 15 December 2026**, at 840 × 390 with software rendering, starting in Violet Ridge. They illustrate how to read the experiment.

| Measure | On demand | Heading | FrameAhead |
| --- | ---: | ---: | ---: |
| Total wait for missing textures | 65.8 ms | 43.4 ms | 15.2 ms |
| Gates with texture ready | 2/6 | 3/6 | 5/6 |
| Correct destination predictions | — | 3/6 | 5/6 |
| Peak logical texture cache | 4 MiB | 4 MiB | 4 MiB |
| Average FPS | 26.70 | 25.71 | 26.10 |
| 95th percentile frame interval | 48.5 ms | 48.6 ms | 48.6 ms |

FrameAhead cut the total texture wait by **50.6 ms across six gates** compared with on-demand loading in this replay. Average FPS and the 95th percentile frame interval showed no clear improvement. The wait measurement excludes GPU upload and presentation.

The profile had **zero learned gates**. The heading baseline projected movement for 120 ms, while FrameAhead could project up to 380 ms. This run therefore cannot tell us how much personalisation helps. It also gives no evidence about battery life, phone temperature or launch speed in a commercial game.

## From prototype to a game SDK

The reusable idea is to give a game's asset loader a ranked recommendation and a reason to delay optional work. In a larger game, the candidates might be nearby map regions, texture levels or shader variants. The game developer defines what is safe to prepare, how much memory it can use and which work is essential.

### Next milestones

1. **Isolate the learning benefit.** Compare fresh and trained profiles on unseen routes with identical motion horizons. Count unused loads and include runs where the predictor loses.
2. **Test on Android hardware.** Repeat matched runs on iQOO phones across different performance tiers. Report median wait, frame times, detail levels and thermal readings. Test menu warm-up separately.
3. **Integrate a second game.** Use a game we have permission to modify, connect its own asset loader and measure real streaming costs on the same route with FrameAhead enabled and disabled.
4. **Package the integration.** Build a native core and adapters for Unity and Unreal. Explore shader warm-up and power-aware quality settings with partner studios.

For game studios, a potential product is an SDK with integration support and profiling tools. For iQOO, the opportunity is to test how games use available device performance over a full session. Commercial games would need an authorised integration by their developers.

## The pitch

> A player reaches a fork. The phone has room to prepare one destination. FrameAhead learns which way the player is likely to go, checks whether the phone can spare the work, and asks the game to prepare that scene before the turn. In Gate Rush, you can take the same six turns three ways and see exactly where that decision saved time or wasted work. Our goal is to make that decision available to mobile game developers through a small on-device SDK.
