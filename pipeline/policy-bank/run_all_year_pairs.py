"""Run and audit every 2017–2025 policy comparison locally.

Outputs and logs may derive from sensitive partner data. Keep this run local.
Resume is the default: existing valid pair outputs are skipped.
"""

import argparse
import json
import subprocess
import sys
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = Path(__file__).with_name("run_year_pair.py")
OUTPUT = ROOT / "web" / "public" / "dev"
LOGS = ROOT / "pipeline" / "policy-bank" / "outputs" / "batch-logs"


def valid(path: Path, early: int, late: int) -> bool:
    try:
        result = json.loads(path.read_text(encoding="utf-8"))
        return bool(result.get("briefs")) and isinstance(result.get("provenance"), dict)
    except (OSError, ValueError, TypeError):
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="Recompute existing pair outputs")
    args = parser.parse_args()
    LOGS.mkdir(parents=True, exist_ok=True)
    failures = []
    for index, (early, late) in enumerate(combinations(range(2017, 2026), 2), 1):
        target = OUTPUT / f"policy-briefs-{early}-{late}.json"
        if not args.force and valid(target, early, late):
            print(f"[{index}/36] {early}-{late}: existing output", flush=True)
            continue
        print(f"[{index}/36] {early}-{late}: running", flush=True)
        with (LOGS / f"{early}-{late}.log").open("w", encoding="utf-8") as log:
            outcome = subprocess.run(
                [sys.executable, str(RUNNER), str(early), str(late)],
                cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, check=False,
            )
        if outcome.returncode or not valid(target, early, late):
            failures.append(f"{early}-{late}")
            print(f"[{index}/36] {early}-{late}: FAILED (see local log)", flush=True)
        else:
            print(f"[{index}/36] {early}-{late}: ready", flush=True)
    print(f"Batch complete: {36 - len(failures)}/36 valid outputs; failures: {', '.join(failures) or 'none'}")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
