package app.frameahead.demo;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.drawable.Drawable;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Only launcher activities in this user's profile. Store overrides, never a full app inventory. */
final class GameLibrary {
    private final SharedPreferences prefs;
    private final PackageManager packages;
    private final String self;
    private final Set<String> added;
    private final Set<String> hidden;

    GameLibrary(Context context) {
        prefs = context.getSharedPreferences("library", Context.MODE_PRIVATE);
        packages = context.getPackageManager();
        self = context.getPackageName();
        added = new HashSet<>(prefs.getStringSet("added", Collections.emptySet()));
        hidden = new HashSet<>(prefs.getStringSet("hidden", Collections.emptySet()));
    }

    static final class Entry {
        final ComponentName launcher;
        final String id;
        final String title;
        final boolean detected;

        @SuppressWarnings("deprecation")
        Entry(ActivityInfo info, String title) {
            launcher = new ComponentName(info.packageName, info.name);
            id = info.packageName;
            this.title = title;
            ApplicationInfo app = info.applicationInfo;
            // Some distribution channels omit category metadata.
            detected = app.category == ApplicationInfo.CATEGORY_GAME
                    || (app.flags & ApplicationInfo.FLAG_IS_GAME) != 0
                    || id.equals("com.pubg.imobile") || id.equals("com.dts.freefireth")
                    || id.equals("com.dts.freefiremax");
        }
    }

    // Called on the scanner thread. ResolveInfo ordering preserves Android's preferred launcher.
    List<Entry> scan() {
        Intent intent = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<Entry> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (ResolveInfo match : packages.queryIntentActivities(intent, 0)) {
            ActivityInfo info = match.activityInfo;
            if (info == null || !info.exported || !info.enabled || info.applicationInfo == null
                    || !info.applicationInfo.enabled || self.equals(info.packageName)
                    || (info.applicationInfo.flags & ApplicationInfo.FLAG_SUSPENDED) != 0
                    || !seen.add(info.packageName)) continue;
            String title = info.packageName;
            try {
                String label = match.loadLabel(packages).toString().replaceAll("[\\p{Cntrl}]+", " ").trim();
                if (!label.isEmpty()) title = label;
            } catch (RuntimeException ignored) { /* The package may be updating. */ }
            result.add(new Entry(info, title));
        }
        Collator collator = Collator.getInstance();
        result.sort((a, b) -> collator.compare(a.title, b.title));
        return result;
    }

    Drawable icon(Entry entry) {
        try {
            return packages.getActivityIcon(entry.launcher);
        } catch (PackageManager.NameNotFoundException | RuntimeException missing) {
            return packages.getDefaultActivityIcon();
        }
    }

    boolean enabled() { return prefs.getBoolean("mode", false); }
    void enable(boolean value) { prefs.edit().putBoolean("mode", value).apply(); }
    String last() { return prefs.getString("last", ""); }
    private String history() { return prefs.getString("history", ""); }
    private int hour() { return Calendar.getInstance().get(Calendar.HOUR_OF_DAY); }
    void opened(Entry e) {
        prefs.edit().putString("last", e.id)
                .putString("history", LauncherEngine.record(history(), e.id, hour())).apply();
    }

    String predicted(List<Entry> entries) {
        List<String> visible = new ArrayList<>();
        for (Entry e : entries) if (visible(e)) visible.add(e.id);
        return LauncherEngine.predict(history(), visible, hour());
    }

    void resetHistory() { prefs.edit().remove("history").remove("last").apply(); }

    boolean visible(Entry e) {
        return added.contains(e.id) || (e.detected && !hidden.contains(e.id));
    }

    void save(List<Entry> choices, Set<String> checked) {
        for (Entry e : choices) {
            added.remove(e.id);
            hidden.remove(e.id);
            if (checked.contains(e.id) && !e.detected) added.add(e.id);
            if (!checked.contains(e.id) && e.detected) hidden.add(e.id);
        }
        prefs.edit().putStringSet("added", new HashSet<>(added))
                .putStringSet("hidden", new HashSet<>(hidden)).apply();
    }
}
