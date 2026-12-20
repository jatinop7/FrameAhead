package app.frameahead.demo;

import android.content.res.AssetManager;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/** Optional cache for the built-in game's startup files. Network and other apps are never read. */
final class GameAssets {
    private static final int LIMIT = 192 * 1024;
    private static final String[] FILES = {"index.html", "style.css", "engine.js",
            "stream.js", "lab.js", "renderer.js", "app.js"};
    private static final Map<String, byte[]> ready = new HashMap<>();
    private static int bytes, epoch;

    static synchronized int count() { return ready.size(); }
    static int total() { return FILES.length; }
    static synchronized void clear() {
        epoch++;
        ready.clear();
        bytes = 0;
    }

    // Read one file off the UI thread, then let the caller recheck frame and heat budgets.
    static boolean prepareOne(AssetManager assets) {
        int index, generation, available;
        synchronized (GameAssets.class) {
            index = ready.size();
            if (index >= FILES.length) return false;
            generation = epoch;
            available = LIMIT - bytes;
        }
        String name = FILES[index];
        try (InputStream input = assets.open(name, AssetManager.ACCESS_STREAMING)) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] block = new byte[4096];
            int n;
            while ((n = input.read(block)) != -1) {
                if (output.size() + n > available) return false;
                output.write(block, 0, n);
            }
            synchronized (GameAssets.class) {
                if (generation != epoch || ready.containsKey(name)) return false;
                ready.put(name, output.toByteArray());
                bytes += output.size();
            }
            return true;
        } catch (IOException unavailable) {
            return false; // WebView can still request the file directly.
        }
    }

    static InputStream open(AssetManager assets, String name) throws IOException {
        synchronized (GameAssets.class) {
            byte[] cached = ready.get(name);
            if (cached != null) return new ByteArrayInputStream(cached);
        }
        return assets.open(name, AssetManager.ACCESS_STREAMING);
    }
}
