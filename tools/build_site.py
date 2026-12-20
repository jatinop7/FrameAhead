"""Build a static GitHub Pages tree without changing the game assets in the APK."""
import argparse
import hashlib
from pathlib import Path
import shutil
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
APK_NAME = "FrameAhead-1.4.apk"


def build(dest, apk):
    if dest.exists() and any(dest.iterdir()):
        raise SystemExit("Choose a new or empty output directory.")
    if dest == ROOT or ROOT in dest.parents and ROOT / "build" not in dest.parents:
        raise SystemExit("Build outside the repository or under build/.")
    with ZipFile(apk) as archive:
        if "AndroidManifest.xml" not in archive.namelist() or archive.testzip():
            raise SystemExit("Invalid Android package.")
        for source in (ROOT / "web").iterdir():
            if source.is_file() and archive.read("assets/" + source.name) != source.read_bytes():
                raise SystemExit(f"Rebuild the APK first. Different game file: {source.name}")
    shutil.copytree(ROOT / "site", dest, dirs_exist_ok=True)
    shutil.copytree(ROOT / "web", dest / "play")
    (dest / ".nojekyll").touch()
    game = dest / "play/index.html"
    page = game.read_text(encoding="utf-8")
    page = page.replace('<div class="brand">', '<a class="brand" href="../" style="color:inherit;text-decoration:none" aria-label="Back to FrameAhead">')
    page = page.replace('FrameAhead</div>', 'FrameAhead</a>')
    game.write_text(page, encoding="utf-8")
    downloads = dest / "downloads"
    downloads.mkdir()
    shutil.copyfile(apk, downloads / APK_NAME)
    digest = hashlib.sha256(apk.read_bytes()).hexdigest()
    (downloads / "SHA256.txt").write_text(f"{digest}  {APK_NAME}\n", encoding="ascii")
    print(f"{dest} · {APK_NAME} · SHA-256 {digest}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dest", type=Path)
    parser.add_argument("apk", type=Path)
    args = parser.parse_args()
    build(args.dest.resolve(), args.apk.resolve())
