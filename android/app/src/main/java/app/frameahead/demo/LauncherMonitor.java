package app.frameahead.demo;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Display;
import android.view.FrameMetrics;
import android.view.View;
import android.view.Window;
import android.widget.TextView;

import java.util.Locale;
import java.util.concurrent.ExecutorService;

/** Foreground only. Frame callbacks govern speculative work, never required loads. */
final class LauncherMonitor {
    private final Activity host;
    private final ExecutorService worker;
    private final Runnable updateIcons;
    private final FrameAheadDevice device;
    private final LauncherEngine engine = new LauncherEngine();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Window.OnFrameMetricsAvailableListener listener = this::frame;
    private final Runnable prepare = this::prepare;
    private boolean active, loading, failed;
    private double forecast = -1;
    private int status = -1;

    LauncherMonitor(Activity host, ExecutorService worker, FrameAheadDevice device, Runnable updateIcons) {
        this.host = host;
        this.worker = worker;
        this.device = device;
        this.updateIcons = updateIcons;
    }

    private TextView label(int id) { return host.findViewById(id); }
    private long now() { return SystemClock.uptimeMillis(); }
    boolean canPrepare() { return active && engine.canPrepare(now()); }

    void start() {
        if (active) return;
        active = true;
        failed = false;
        engine.resetTiming();
        host.getWindow().addOnFrameMetricsAvailableListener(listener, main);
        label(R.id.zeroStutter).setText(R.string.frame_watch);
        sample();
    }

    void stop() {
        if (!active) return;
        active = false;
        main.removeCallbacks(prepare);
        host.getWindow().removeOnFrameMetricsAvailableListener(listener);
    }

    void sample() {
        if (!active) return;
        status = device.thermalStatus();
        forecast = device.thermalForecast();
        engine.thermal(status, forecast);
        String[] levels = host.getResources().getStringArray(R.array.heat);
        String reading = status >= 0 && status < levels.length ? levels[status] :
                host.getString(R.string.thermal_unknown);
        label(R.id.thermalMind).setText(engine.heatHold() ? host.getString(R.string.heat_hold) : reading);
        label(R.id.thermalMind).setTextColor(engine.heatHold() ? 0xffffb071 : host.getColor(R.color.muted));
        schedule(0);
    }

    private void frame(Window window, FrameMetrics frame, int dropped) {
        if (!active || frame.getMetric(FrameMetrics.FIRST_DRAW_FRAME) == 1) return;
        long budget = Build.VERSION.SDK_INT >= 31 ? frame.getMetric(FrameMetrics.DEADLINE) : -1;
        if (budget <= 0) {
            Display display = window.getDecorView().getDisplay();
            float hz = display == null ? 60 : display.getRefreshRate();
            budget = (long) (1_000_000_000.0 / (hz > 0 ? hz : 60));
        }
        long time = now();
        boolean held = engine.frameHold(time);
        engine.frame(frame.getMetric(FrameMetrics.TOTAL_DURATION), budget, time);
        if (engine.frameHold(time)) {
            if (!held) label(R.id.zeroStutter).setText(R.string.frame_hold);
            schedule(LauncherEngine.HOLD_MS);
        }
    }

    private void schedule(long ms) {
        String statusText = cacheStatus();
        TextView preload = label(R.id.hyperLoad);
        if (!statusText.contentEquals(preload.getText())) preload.setText(statusText);
        main.removeCallbacks(prepare);
        main.postDelayed(prepare, ms);
    }

    private String cacheStatus() {
        if (GameAssets.count() == GameAssets.total()) return host.getString(R.string.cache_ready);
        if (failed) return host.getString(R.string.cache_on_demand);
        return host.getString(canPrepare() ? R.string.cache_loading : R.string.cache_paused);
    }

    private void prepare() {
        if (!active) return;
        if (engine.frameHold(now())) {
            schedule(LauncherEngine.HOLD_MS);
            return;
        }
        TextView timing = label(R.id.zeroStutter);
        if (!host.getString(R.string.frame_watch).contentEquals(timing.getText())) {
            timing.setText(R.string.frame_watch);
        }
        int count = GameAssets.count();
        if (!canPrepare()) return;
        updateIcons.run();
        if (loading || failed || count >= GameAssets.total()) return;
        loading = true;
        worker.execute(() -> {
            boolean success = GameAssets.prepareOne(host.getAssets());
            main.post(() -> {
                loading = false;
                if (!active) return;
                failed = !success && GameAssets.count() == count;
                schedule(40);
            });
        });
    }

    void open(Runnable launch) {
        if (active) sample();
        if (!active || !engine.heatHold()) {
            launch.run();
            return;
        }
        new AlertDialog.Builder(host).setTitle(R.string.thermalMind_name)
                .setMessage(R.string.thermal_advice)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(R.string.open_anyway, (d, which) -> launch.run()).show();
    }

    void details(Runnable reset) {
        String estimate = forecast < 0 ? host.getString(R.string.thermal_unknown)
                : String.format(Locale.ROOT, "%.2f", forecast);
        String message = host.getString(R.string.engine_info, label(R.id.launchIQ).getText(),
                cacheStatus(),
                engine.slow(), engine.frames(), label(R.id.thermalMind).getText(), estimate);
        AlertDialog dialog = new AlertDialog.Builder(host).setTitle(R.string.engine_panel)
                .setMessage(message).setPositiveButton(android.R.string.ok, null)
                .setNeutralButton(R.string.reset_history, (d, which) -> reset.run()).create();
        dialog.getWindow().setBackgroundDrawableResource(R.drawable.panel);
        dialog.show();
    }
}
