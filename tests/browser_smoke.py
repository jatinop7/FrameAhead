"""Opt-in end-to-end check. Run 'python tests/browser_smoke.py' with Playwright."""
import json
import os
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "web" / "index.html").as_uri()


def exercise(page, output):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(URL)
    page.locator("#playRun").click()
    page.keyboard.press("ArrowRight")
    page.wait_for_function("document.getElementById('fps').textContent !== '—'")
    page.locator("#pause").click()
    page.locator("#resume").click()
    page.locator("#pause").click()
    page.locator("#quit").click()
    page.locator("#help").click()
    page.locator("#reset").click()
    page.locator("#clear").click()

    page.locator("#benchmark").click()
    page.locator("#begin").click()
    page.locator("#export").wait_for(timeout=180_000)
    with page.expect_download() as download:
        page.locator("#export").click()
    download.value.save_as(output)
    report = json.loads(output.read_text(encoding="utf-8"))
    assert report["kind"] == "benchmark"
    assert report["renderer"] == "WebGL"
    assert report["learnedGates"] == 0
    assert [r["policy"] for r in report["runs"]] == ["demand", "heading", "ml"]
    for run in report["runs"]:
        assert len(run["gates"]) == run["score"] == 6
        assert run["frames"] > 0 and run["p95Ms"] > 0
        assert run["peakAtlasMiB"] == 4 and not run["interrupted"]
        assert run["maxThermalStatus"] == -1
        assert run["thermalFrames"] == 0 and 0 <= run["riskFrames"] <= run["frames"]
        assert [g["lane"] for g in run["gates"]] == [2, 0, 1, 2, 1, 0]
        print(run["policy"], run["readyGates"], "ready,", run["gateWaitMs"], "ms of asset wait")

    page.locator("#exit").click()
    page.locator("#playRun").click()
    for i in range(6):
        page.locator("#gateNo").filter(has_text=f"Gate 0{i+1}").wait_for(timeout=20000)
        page.locator("button.target").click()
    page.locator("#export").wait_for(timeout=20000)
    assert page.locator("#panel h2").text_content() == "6 of 6 rings"
    page.locator("#componentReport summary").click()
    breakdown = page.locator("#componentReport").inner_text()
    for name in ("LaunchIQ", "HyperLoad", "ZeroStutter", "ThermalMind"):
        assert name in breakdown
    assert "No thermal signal available" in breakdown
    page.reload()
    assert page.locator("#experience").text_content() == "6 learned gates"
    assert not errors, errors


def check_legacy(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""window.FrameAheadDevice = {
        thermalStatus: () => 0, thermalForecast: () => 0.9
    }""")
    page.goto(URL)
    assert "Lite" in page.locator("#platform").text_content()
    assert "Thermal hold" in page.locator("#ready").text_content()
    page.locator("#playRun").click()
    page.wait_for_function("document.getElementById('fps').textContent !== '—'")
    assert page.locator("#quality").text_content() in ("Low", "Medium")
    assert page.evaluate("!!document.getElementById('world').getContext('2d')")
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(
            executable_path=os.environ.get("CHROME_BIN") or None,
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
        )
        try:
            exercise(browser.new_page(viewport={"width": 840, "height": 390}),
                     Path(tmp) / "test-report.json")
            check_legacy(browser.new_page(viewport={"width": 840, "height": 390},
                                          user_agent="Android Chrome/83.0.4103.106"))
        finally:
            browser.close()
        print("FrameAhead browser checks passed.")
