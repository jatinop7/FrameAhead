package app.frameahead.demo;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** The web app can read thermal signals and create a new JSON report, nothing more. */
public final class FrameAheadDevice {
    private final PowerManager power;
    private final ContentResolver files;

    FrameAheadDevice(Context context) {
        power = context.getSystemService(PowerManager.class);
        files = context.getContentResolver();
    }

    @JavascriptInterface
    public int thermalStatus() {
        try {
            return power == null ? -1 : power.getCurrentThermalStatus();
        } catch (RuntimeException unavailable) {
            return -1;
        }
    }

    // The launcher and WebView share one sampling interval across activity transitions.
    private static long nextReading;
    private static double cachedForecast = -1;
    @JavascriptInterface
    public double thermalForecast() {
        if (power == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return -1;
        synchronized (FrameAheadDevice.class) {
            long now = SystemClock.elapsedRealtime();
            if (now >= nextReading) {
                nextReading = now + 12000;
                try {
                    float reading = power.getThermalHeadroom(30);
                    cachedForecast = Float.isFinite(reading) && reading >= 0 ? reading : -1;
                } catch (RuntimeException unavailable) {
                    cachedForecast = -1;
                }
            }
            return cachedForecast;
        }
    }

    @JavascriptInterface
    public boolean saveReport(String json) {
        if (json == null || json.isEmpty() || json.length() > 4 * 1024 * 1024) return false;
        Uri pending = null;
        try {
            JSONTokener input = new JSONTokener(json);
            Object value = input.nextValue();
            if (!(value instanceof JSONObject || value instanceof JSONArray)
                    || input.nextClean() != 0) return false;

            String timestamp = new SimpleDateFormat("yyyyMMdd-HHmmss-SSS", Locale.ROOT)
                    .format(new Date());
            ContentValues info = new ContentValues();
            info.put(MediaStore.MediaColumns.DISPLAY_NAME, "FrameAhead-" + timestamp + ".json");
            info.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
            info.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            info.put(MediaStore.MediaColumns.IS_PENDING, 1);
            pending = files.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, info);
            if (pending == null) return false;
            try (OutputStream output = files.openOutputStream(pending, "w")) {
                if (output == null) return false;
                output.write(json.getBytes(StandardCharsets.UTF_8));
            }
            info.clear();
            info.put(MediaStore.MediaColumns.IS_PENDING, 0);
            if (files.update(pending, info, null, null) != 1) return false;
            pending = null;
            return true;
        } catch (JSONException | IOException | RuntimeException failed) {
            return false;
        } finally {
            if (pending != null) {
                try {
                    files.delete(pending, null, null);
                } catch (RuntimeException ignored) {
                    // The provider also expires unpublished entries automatically.
                }
            }
        }
    }
}
