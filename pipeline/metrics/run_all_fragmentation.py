"""Generate 2017–2025 annual fragmentation summaries for the local website."""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = Path(__file__).with_name("fragmentation_metrics.py")
AREAS = ROOT / "langur-data-light" / "data" / "study_areas" / "habitat_areas.geojson"
OUTPUT = ROOT / "web" / "public" / "data"
LOGS = ROOT / "pipeline" / "metrics" / "outputs" / "fragmentation-logs"


def valid(path: Path, year: int) -> bool:
    try:
        rows = json.loads(path.read_text(encoding="utf-8"))
        return (len(rows) == 40 and len({row["study_area"] for row in rows}) == 8
                and all(row["year_start"] == year and row["year_end"] == year
                        and row["source_script"] == f"fragmentation_metrics_{year}"
                        for row in rows))
    except (OSError, ValueError, KeyError, TypeError):
        return False


def main() -> int:
    LOGS.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    failures = []
    for year in range(2017, 2026):
        target = OUTPUT / f"fragmentation_{year}.json"
        if valid(target, year):
            print(f"{year}: existing output", flush=True)
            continue
        raster = ROOT / "data" / "raster_trial_v3" / f"class_{year}_mosaic.vrt"
        if not raster.is_file() or not AREAS.is_file():
            failures.append(year)
            print(f"{year}: missing input", flush=True)
            continue
        print(f"{year}: running", flush=True)
        with (LOGS / f"{year}.log").open("w", encoding="utf-8") as log:
            result = subprocess.run(
                [sys.executable, str(SCRIPT), "--raster", str(raster), "--year", str(year),
                 "--areas", str(AREAS), "--out", str(OUTPUT / f"fragmentation_{year}.csv")],
                cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=False,
            )
        if result.returncode or not valid(target, year):
            failures.append(year)
            print(f"{year}: FAILED (see local log)", flush=True)
        else:
            print(f"{year}: ready", flush=True)
    print(f"Annual fragmentation: {9 - len(failures)}/9 valid; failures: {failures}")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
