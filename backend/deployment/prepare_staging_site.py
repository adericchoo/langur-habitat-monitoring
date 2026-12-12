"""Copy only reviewed compiled web shell files into a staging directory.

The staging allowlist remains a check against accidentally including restricted
geometry or local rasters in a future build configuration.
"""

from pathlib import Path
import shutil


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "web" / "dist"
TARGET = ROOT / "backend" / "deployment" / "staging-site"


def main() -> None:
    index = SOURCE / "index.html"
    assets = SOURCE / "assets"
    if not index.is_file() or not assets.is_dir():
        raise SystemExit("Build the website first: cd web; npm.cmd run build")

    TARGET.mkdir(parents=True, exist_ok=True)
    # Replace only the two paths this script owns. Do not erase other work.
    old_assets = TARGET / "assets"
    if old_assets.exists():
        shutil.rmtree(old_assets)
    shutil.copytree(assets, old_assets)
    shutil.copy2(index, TARGET / "index.html")

    allowed = {"index.html", "assets"}
    unexpected = {path.name for path in TARGET.iterdir()} - allowed
    if unexpected:
        raise SystemExit(f"Unexpected staging content: {sorted(unexpected)}")
    files = [path for path in TARGET.rglob("*") if path.is_file()]
    print(f"Staging web shell: {TARGET}")
    print(f"Files: {len(files)}; bytes: {sum(path.stat().st_size for path in files)}")
    print("Excluded: basemap, rasters, data, dev, and all local inputs")


if __name__ == "__main__":
    main()
