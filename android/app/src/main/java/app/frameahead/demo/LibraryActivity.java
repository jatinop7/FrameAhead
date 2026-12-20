package app.frameahead.demo;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Insets;
import android.graphics.drawable.Drawable;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.BaseAdapter;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import app.frameahead.demo.GameLibrary.Entry;

public final class LibraryActivity extends Activity {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private GameLibrary library;
    private FrameAheadDevice device;
    private LauncherMonitor monitor;
    private boolean forward = true;
    private boolean foreground;
    private Switch mode;
    private LinearLayout games;
    private List<Entry> apps = Collections.emptyList();
    private int generation;
    private AlertDialog picker;
    private final BroadcastReceiver changes = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (mode.isChecked() && !intent.getBooleanExtra(Intent.EXTRA_REPLACING, false)) refresh();
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.library);
        findViewById(R.id.panel).setClipToOutline(true);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            findViewById(R.id.root).setOnApplyWindowInsetsListener((v, window) -> {
                Insets bars = window.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return window;
            });
        }
        library = new GameLibrary(this);
        device = new FrameAheadDevice(getApplicationContext());
        mode = findViewById(R.id.mode);
        games = findViewById(R.id.games);
        monitor = new LauncherMonitor(this, worker, device, this::loadNearby);
        findViewById(R.id.root).setOnScrollChangeListener((view, x, y, oldX, oldY) -> {
            forward = y >= oldY;
            loadNearby();
        });
        findViewById(R.id.engine).setOnClickListener(v -> monitor.details(() -> {
            library.resetHistory();
            display();
        }));
        mode.setChecked(library.enabled());
        mode.setOnCheckedChangeListener((button, enabled) -> {
            library.enable(enabled);
            refresh();
        });
        findViewById(R.id.banner).setOnClickListener(v -> mode.toggle());
        findViewById(R.id.modeLabel).setOnClickListener(v -> mode.toggle());
        findViewById(R.id.info).setOnClickListener(v -> new AlertDialog.Builder(this)
                .setTitle(R.string.about_title).setMessage(R.string.about_body)
                .setPositiveButton(android.R.string.ok, null).show());
        findViewById(R.id.manage).setOnClickListener(v -> manage());
        View gateRush = findViewById(R.id.gateRush);
        ImageView logo = gateRush.findViewById(R.id.icon);
        logo.setImageResource(R.drawable.ic_racer);
        int inset = Math.round(8 * getResources().getDisplayMetrics().density);
        logo.setPadding(inset, inset, inset, inset);
        logo.setBackgroundResource(R.drawable.badge);
        text(gateRush, R.id.title).setText(R.string.gate_rush);
        text(gateRush, R.id.subtitle).setText(R.string.gate_rush_subtitle);
        gateRush.setOnClickListener(v -> monitor.open(() -> startActivity(new Intent(this, MainActivity.class))));
    }

    private static TextView text(View parent, int id) { return parent.findViewById(id); }
    private TextView label(int id) { return findViewById(id); }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        IntentFilter filter = new IntentFilter();
        filter.addAction(Intent.ACTION_PACKAGE_ADDED);
        filter.addAction(Intent.ACTION_PACKAGE_REMOVED);
        filter.addAction(Intent.ACTION_PACKAGE_REPLACED);
        filter.addDataScheme("package");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(changes, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(changes, filter);
        readings.run();
        refresh();
    }

    @Override protected void onPause() {
        foreground = false;
        monitor.stop();
        unregisterReceiver(changes);
        mode.removeCallbacks(readings);
        super.onPause();
    }

    private final Runnable readings = new Runnable() {
        @Override public void run() {
            BatteryManager battery = getSystemService(BatteryManager.class);
            int level = battery == null ? -1 : battery.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
            label(R.id.battery).setText(level >= 0 && level <= 100
                    ? getString(R.string.battery, level) : getString(R.string.battery_na));
            int status = device.thermalStatus();
            String[] values = getResources().getStringArray(R.array.heat);
            String heat = status >= 0 && status < values.length ? values[status] : "—";
            label(R.id.thermal).setText(getString(R.string.thermal) + " " + heat);
            label(R.id.thermal).setTextColor(status >= 2 ? 0xffffaf78 : getColor(R.color.paper));
            monitor.sample();
            mode.postDelayed(this, 5000);
        }
    };

    private void refresh() {
        int request = ++generation;
        boolean active = mode.isChecked();
        findViewById(R.id.engine).setVisibility(active ? View.VISIBLE : View.GONE);
        if (active && foreground) monitor.start();
        else monitor.stop();
        findViewById(R.id.banner).setActivated(active);
        label(R.id.modeLabel).setText(active ? R.string.on_label : R.string.off_label);
        label(R.id.modeLabel).setTextColor(getColor(active ? R.color.aqua : R.color.paper));
        if (!active) {
            GameAssets.clear();
            label(R.id.launchIQ).setText(R.string.learning);
            apps = Collections.emptyList();
            games.removeAllViews();
            findViewById(R.id.heading).setVisibility(View.GONE);
            empty(R.string.off_title, R.string.off_body, R.string.turn_on, v -> mode.setChecked(true));
            return;
        }
        if (apps.isEmpty()) {
            label(R.id.launchIQ).setText(R.string.learning);
            findViewById(R.id.heading).setVisibility(View.GONE);
            empty(R.string.scan, 0, 0, null);
        }
        worker.execute(() -> {
            List<Entry> scanned;
            try {
                scanned = library.scan();
            } catch (RuntimeException failure) {
                runOnUiThread(() -> {
                    if (request != generation) return;
                    games.removeAllViews();
                    apps = Collections.emptyList();
                    findViewById(R.id.heading).setVisibility(View.GONE);
                    empty(R.string.scan_error, 0, R.string.retry, v -> refresh());
                });
                return;
            }
            runOnUiThread(() -> {
                if (request != generation) return;
                apps = scanned;
                display();
            });
        });
    }

    private void empty(int title, int body, int action, View.OnClickListener listener) {
        findViewById(R.id.empty).setVisibility(View.VISIBLE);
        label(R.id.emptyTitle).setText(title);
        label(R.id.emptyBody).setVisibility(body == 0 ? View.GONE : View.VISIBLE);
        if (body != 0) label(R.id.emptyBody).setText(body);
        label(R.id.action).setVisibility(action == 0 ? View.GONE : View.VISIBLE);
        if (action != 0) label(R.id.action).setText(action);
        label(R.id.action).setOnClickListener(listener);
    }

    private void display() {
        games.removeAllViews();
        String last = library.last();
        String pick = library.predicted(apps);
        label(R.id.launchIQ).setText(R.string.learning);
        for (Entry entry : apps) {
            if (!library.visible(entry)) continue;
            boolean recent = last.equals(entry.id);
            boolean suggested = pick.equals(entry.id);
            if (suggested) label(R.id.launchIQ).setText(entry.title);
            View row = getLayoutInflater().inflate(R.layout.game, games, false);
            text(row, R.id.title).setText(entry.title);
            TextView subtitle = text(row, R.id.subtitle);
            if (recent || suggested) {
                subtitle.setText(suggested ? (recent ? R.string.suggested_last : R.string.suggested)
                        : R.string.last_opened);
                subtitle.setTextColor(getColor(R.color.aqua));
            } else subtitle.setVisibility(View.GONE);
            row.setTag(entry);
            ((ImageView) row.findViewById(R.id.icon)).setImageResource(R.drawable.ic_pad);
            row.setContentDescription(getString(R.string.play, entry.title));
            row.setOnClickListener(v -> monitor.open(() -> launch(entry)));
            games.addView(row, suggested || (recent && pick.isEmpty()) ? 0 : -1);
        }
        int count = games.getChildCount();
        findViewById(R.id.heading).setVisibility(count > 0 ? View.VISIBLE : View.GONE);
        label(R.id.count).setText(Integer.toString(count));
        if (count == 0) empty(R.string.empty_title, R.string.empty_body, R.string.add_games, v -> manage());
        else {
            findViewById(R.id.empty).setVisibility(View.GONE);
            games.post(this::loadNearby);
        }
    }

    // Bind visible icons first. Look one screen ahead only when frame and thermal budgets allow.
    private void loadNearby() {
        if (!foreground || !mode.isChecked() || games.getChildCount() == 0) return;
        View root = findViewById(R.id.root);
        int start = root.getScrollY() - games.getTop();
        int height = root.getHeight() - root.getPaddingTop() - root.getPaddingBottom();
        int end = start + height;
        for (int pass = 0; pass < 2; pass++) {
            if (pass == 1 && !monitor.canPrepare()) return;
            int offset = pass == 0 ? 0 : (forward ? height : -height);
            for (int i = 0; i < games.getChildCount(); i++) {
                View row = games.getChildAt(i);
                if (row.getTop() < end + offset && row.getBottom() > start + offset) {
                    bindIcon(row, (Entry) row.getTag());
                }
            }
        }
    }

    private void bindIcon(View row, Entry entry) {
        ImageView icon = row.findViewById(R.id.icon);
        if (icon.getTag() == entry) return;
        icon.setTag(entry);
        icon.setImageResource(R.drawable.ic_pad);
        worker.execute(() -> {
            Drawable loaded = library.icon(entry);
            runOnUiThread(() -> {
                if (!isDestroyed() && icon.getTag() == entry) icon.setImageDrawable(loaded);
            });
        });
    }

    private void launch(Entry entry) {
        if (!mode.isChecked()) return;
        try {
            startActivity(Intent.makeMainActivity(entry.launcher)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
            library.opened(entry);
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            Toast.makeText(this, R.string.open_error, Toast.LENGTH_SHORT).show();
            refresh();
        }
    }

    private void manage() {
        if (picker != null || !mode.isChecked()) return;
        List<Entry> choices = apps;
        List<Entry> filtered = new ArrayList<>(choices);
        Set<String> checked = new HashSet<>();
        for (Entry e : choices) if (library.visible(e)) checked.add(e.id);
        View content = getLayoutInflater().inflate(R.layout.picker, null);
        EditText query = content.findViewById(R.id.query);
        ListView list = content.findViewById(R.id.choices);
        list.setEmptyView(content.findViewById(R.id.noMatches));
        BaseAdapter adapter = new BaseAdapter() {
            @Override public int getCount() { return filtered.size(); }
            @Override public Entry getItem(int position) { return filtered.get(position); }
            @Override public long getItemId(int position) { return position; }
            @Override public View getView(int position, View row, ViewGroup parent) {
                if (row == null) row = getLayoutInflater().inflate(R.layout.choice, parent, false);
                Entry item = getItem(position);
                text(row, R.id.title).setText(item.title);
                text(row, R.id.subtitle).setText(item.id);
                CheckBox box = row.findViewById(R.id.selected);
                box.setChecked(checked.contains(item.id));
                bindIcon(row, item);
                return row;
            }
        };
        list.setAdapter(adapter);
        list.setOnItemClickListener((parent, row, index, id) -> {
            String key = filtered.get(index).id;
            if (!checked.add(key)) checked.remove(key);
            ((CheckBox) row.findViewById(R.id.selected)).setChecked(checked.contains(key));
        });
        query.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {}
            @Override public void afterTextChanged(Editable s) {
                String q = s.toString().trim().toLowerCase(Locale.ROOT);
                filtered.clear();
                for (Entry item : choices) {
                    if (item.title.toLowerCase(Locale.ROOT).contains(q)
                            || item.id.toLowerCase(Locale.ROOT).contains(q)) filtered.add(item);
                }
                adapter.notifyDataSetChanged();
                list.setSelection(0);
            }
        });
        picker = new AlertDialog.Builder(this).setTitle(R.string.pick_title).setView(content)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(R.string.save, (dialog, which) -> {
                    library.save(choices, checked);
                    display();
                }).create();
        picker.setOnDismissListener(dialog -> picker = null);
        picker.getWindow().setBackgroundDrawableResource(R.drawable.panel);
        picker.show();
    }

    @Override protected void onDestroy() {
        ++generation;
        if (picker != null) picker.dismiss();
        worker.shutdownNow();
        super.onDestroy();
    }
}
