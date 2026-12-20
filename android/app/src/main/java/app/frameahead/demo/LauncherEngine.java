package app.frameahead.demo;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Pure, local decisions. All timings belong to the FrameAhead window. */
final class LauncherEngine {
    static final int HISTORY = 32;
    static final long HOLD_MS = 750;
    private long deferUntil;
    private double load, misses;
    private int frames, slow;
    private boolean heat;

    // Newest first. The same six-hour part of day carries extra weight.
    // A package ID cannot contain ':' or a newline.
    static String record(String history, String id, int hour) {
        StringBuilder updated = new StringBuilder(id).append(':').append(hour / 6);
        int count = 1;
        for (String value : history.split("\n")) {
            if (count >= HISTORY) break;
            if (!value.isEmpty()) {
                updated.append('\n').append(value);
                count++;
            }
        }
        return updated.toString();
    }

    static String predict(String history, List<String> eligible, int hour) {
        Map<String, Double> scores = new HashMap<>();
        double weight = 1, best = 0;
        String winner = "";
        for (String value : history.split("\n")) {
            int split = value.indexOf(':');
            if (split <= 0) continue;
            String id = value.substring(0, split);
            boolean similar = value.substring(split + 1).equals(Integer.toString(hour / 6));
            if (eligible.contains(id)) {
                double score = scores.getOrDefault(id, 0.0) + weight * (similar ? 2.0 : 1.0);
                scores.put(id, score);
                if (score > best) {
                    winner = id;
                    best = score;
                }
            }
            weight *= 0.90;
        }
        return winner;
    }

    void resetTiming() {
        load = misses = 0;
        frames = slow = 0;
        deferUntil = 0;
    }

    // Decaying load and missed deadlines predict when optional work should yield.
    // An idle launcher produces no frames, so a hold also has a wall-clock expiry.
    void frame(long durationNs, long budgetNs, long now) {
        if (durationNs <= 0 || budgetNs <= 0) return;
        double ratio = (double) durationNs / budgetNs;
        frames++;
        boolean late = ratio > 1.25;
        if (late) slow++;
        load += 0.18 * (Math.min(2, ratio) - load);
        misses += 0.20 * ((late ? 1 : 0) - misses);
        if (ratio >= 2 || load + misses >= 1.18) deferUntil = now + HOLD_MS;
    }

    static boolean hot(int status, double forecast) {
        return status >= 2 || (Double.isFinite(forecast) && forecast >= 0.85);
    }

    void thermal(int status, double forecast) { heat = hot(status, forecast); }
    boolean heatHold() { return heat; }
    boolean frameHold(long now) { return now < deferUntil; }
    boolean canPrepare(long now) { return !heat && !frameHold(now); }
    int frames() { return frames; }
    int slow() { return slow; }
}
