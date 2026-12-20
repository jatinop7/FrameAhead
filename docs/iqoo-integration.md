# FrameAhead for iQOO Ultra Game Mode

Team Triverse · Independent integration proposal · iQOO Builders Cup

FrameAhead predicts when a phone can afford optional work. We propose testing those decisions inside iQOO Ultra Game Mode, where the device maker could apply supported performance settings. The current APK is an independent launcher and racing benchmark. No iQOO partnership or system integration is in place.

## What works without root?

| Component | Current Android launcher | With device maker support | With game integration |
| --- | --- | --- | --- |
| LaunchIQ | Ranks titles by recent choices and time of day | Suggest a supported profile for the predicted title | Prepare a likely starting scene |
| HyperLoad | Prepares library icons and Gate Rush files | Schedule optional system work when resources permit | Rank and stream actual map textures |
| ZeroStutter | Defers work when launcher frames run late | Use permitted system timing data to recommend a supported frame cap | Adapt scene detail to predicted slow frames |
| ThermalMind | Checks heat and available forecasts before launch | Reassess device policy during extended play | Scale back optional work inside the renderer |

Gate Rush implements the game-side column. BGMI and Free Fire launch through Android. Their private asset loaders and graphics controls remain with their publishers.

## What ADB and Shizuku can test

[Shizuku running through wireless debugging](https://shizuku.rikka.app/guide/setup/) provides limited shell privileges. Neither that connection nor ADB gives FrameAhead a supported interface to read player movement or request another game's private textures. Android enforces [application isolation](https://source.android.com/docs/security/app-sandbox).

For an optional read-only check on your own authorised test phone, run `adb shell cmd game help`. If the phone advertises [list-modes](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android15-release/services/core/java/com/android/server/app/GameManagerShellCommand.java), use the command for the installed version.

```sh
adb shell cmd game list-modes com.pubg.imobile
adb shell cmd game list-modes com.dts.freefireth
adb shell cmd game list-modes com.dts.freefiremax
```

An unsupported command or absent package gives no evidence about performance. A listed mode is a capability, not a measured benefit. The APK does not need debugging permissions or change game settings.

## Proposed device trial

1. Select supported titles on an iQOO test phone. Record OS version, refresh rate, charging state and starting thermal status. Keep the same route or reproducible game sequence across trials.
2. Start with recommendations only. Read [Android thermal status and headroom](https://developer.android.com/games/optimize/adpf/thermal) where available. Treat missing signals as unknown. Compare predictions against measured frame times on the test device.
3. With iQOO approval and player opt-in, trial supported [Android Game Mode interventions](https://developer.android.com/games/optimize/adpf/gamemode/gamemode-interventions) such as frame caps or backbuffer scaling. Honour game opt-outs and thermal protections. Restore the prior user setting on exit.
4. Alternate baseline and intervention order. Report median frame time, P95, missed frames, visual quality, power and time under thermal pressure across matched sessions. Publish regressions and unsupported combinations too.

A lower frame cap may improve consistency at the expense of peak FPS. The [Gate Rush results](project-overview.md) measure texture waiting in a controlled replay. They cannot establish the outcome of this device trial.
