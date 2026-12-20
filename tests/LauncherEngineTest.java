package app.frameahead.demo;

import java.util.List;

/** No Android runtime or external libraries required. */
public final class LauncherEngineTest {
    private static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
    }

    public static void main(String[] args) {
        List<String> eligible = List.of("one", "two");
        check(LauncherEngine.predict("", eligible, 8).isEmpty(), "no invented recommendation");
        String history = LauncherEngine.record("", "one", 7);
        history = LauncherEngine.record(history, "two", 19);
        check(LauncherEngine.predict(history, eligible, 8).equals("one"), "morning weighting");
        check(LauncherEngine.predict(history, eligible, 20).equals("two"), "evening weighting");
        check(LauncherEngine.predict(history, List.of("one"), 20).equals("one"), "hidden game");
        for (int i = 0; i < 40; i++) history = LauncherEngine.record(history, "two", 23);
        check(history.split("\n").length == 32 && !history.contains("one"), "bounded retention");
        check(LauncherEngine.predict(history, List.of("unknown"), 20).isEmpty(), "uninstalled");

        LauncherEngine engine = new LauncherEngine();
        engine.thermal(-1, -1);
        check(engine.canPrepare(0), "unknown signal");
        engine.frame(5, 10, 100);
        check(engine.canPrepare(100), "normal frame");
        engine.frame(20, 10, 130);
        check(!engine.canPrepare(131) && engine.slow() == 1, "large hitch");
        check(engine.canPrepare(900), "idle recovery");
        engine.resetTiming();
        for (int i = 0; i < 8; i++) engine.frame(14, 10, 1000 + i);
        check(!engine.canPrepare(1010), "sustained rendering pressure");
        engine.thermal(0, 0.86);
        check(!engine.canPrepare(9999), "forecast outlasts frame hold");
        engine.thermal(3, 0.2);
        check(!engine.canPrepare(9999), "current heat overrides forecast");
        engine.thermal(0, Double.NaN);
        check(engine.canPrepare(9999), "thermal recovery");
        System.out.println("Launcher engine checks passed.");
    }
}
