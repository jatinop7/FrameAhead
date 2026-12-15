# FrameAhead engine

Load `web/engine.js` as a classic script before the game. It exposes
`window.FrameAhead.Engine` and exports the same API through CommonJS. No package
installation, network calls, storage permissions or sensor access are required.

## Host integration

```js
const engine = new FrameAhead.Engine(savedObjectOrNull);
const priority = engine.launchOrder();

// Capture one decision while the destination is still unknown.
const sample = [x, velocity, secondsToFork];
const probabilities = engine.predict(...sample);

// Save the original probabilities for evaluation. Train after the player commits.
engine.observe(...sample, actualLane);
if (firstDistrictOfRun) engine.recordLaunch(actualLane);
const saved = JSON.stringify(engine.snapshot());
```

Pass the parsed JSON object to the next constructor. A snapshot stores a version,
the accepted label count (`samples`), 21 lane weights and three decayed start counts.
The host decides where to save it. To erase the profile, remove the saved value
and create a fresh engine. `resetRuntime()` clears timing history, timing weights,
thermal timers and quality controls while preserving the player's profile.

### Predicting a destination

Lane IDs 0, 1 and 2 correspond to left, centre and right. Their horizontal
coordinates are −1, 0 and +1. Velocity uses those units per second. Remaining time
is in seconds. The result is a three-element probability vector in lane ID order.

The cold model projects horizontal motion for up to 380 ms. Greater time to the
fork broadens the prior. Each lane adds a learned score based on position,
absolute position, velocity, projected position, time horizon, a position by
horizon interaction and a bias. Softmax normalises the three scores. Each
`observe` takes one normalised cross-entropy gradient step with weak weight decay.
Use the state captured at prediction time. Training on the final position would
leak the answer. Skip training when a run is interrupted before the fork.

Start priority is separate. `recordLaunch` discounts previous counts by 5% and
credits the first district actually entered. Ties favour centre, left, then right.
Never count a speculative load as a choice.

### Adjusting frame work

Call `engine.frame(dtMs, thermalStatus)` once per rendered frame with the actual
interval in milliseconds, before any simulation time clamp. Use −1 for missing
telemetry. On Android pass the numeric OS thermal status when available.

| Result | Interpretation |
| --- | --- |
| `quality` | 2 high, 1 medium, 0 low. The host chooses the render settings. |
| `allowPrefetch` | Gate optional work only. Essential loads must still run. |
| `risk` | Model estimate in [0, 1] for the next frame interval exceeding 20.83 ms, 125% of the 60 Hz budget. |
| `thermal` | Unavailable for missing data, Nominal for 0, Rising for 1–2, Severe for 3 and Critical for 4–6. |

An online logistic model corrects a starting score from fast and slow moving
averages of frame load, their difference, recent slow intervals and available OS
thermal status. Each interval labels the preceding forecast. Invalid intervals
and gaps over 250 ms break this sequence, so background pauses do not train the
model. This also means sustained rates below 4 fps fall outside its timing range.
The risk score has no device-specific calibration guarantee. The engine never
infers an OS thermal status from a slow frame.

A single major hitch can pause prefetching. Sustained risk lowers quality.
Thermal status 1 for 800 ms or status 2 immediately caps quality at medium and
blocks prefetching. Status 3 or above immediately forces low. After pressure
subsides, prefetch can resume after 350 ms of stable frames and quality can
rise one step per 1.5 seconds of stability.

## Verification

Run `node --test tests/engine.test.js` from the project root. These tests use
synthetic inputs. For device evaluation, compare recorded pre-decision predictions
with actual choices, report sample count and compare matched runs with adaptation
on and off. Measure wait times, unused asset loads and frame intervals in the host.
The engine alone cannot establish a speedup or battery benefit.
