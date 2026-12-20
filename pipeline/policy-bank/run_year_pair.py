"""Run the local hotspot -> priority -> policy pipeline for one annual pair.

Requires a permitted Python environment with the dependencies from
pipeline/priority-scoring/requirements.txt and pipeline/policy-bank/requirements.txt.
The partner pack and intermediate hotspot tables contain sensitive records;
keep them local and access controlled.

Usage from the repository root:
  python pipeline/policy-bank/run_year_pair.py 2018 2025
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "DL records" / "DL records"
RASTERS = ROOT / "data" / "raster_trial_v3"
SCORER = ROOT / "pipeline" / "priority-scoring"
POLICY = ROOT / "pipeline" / "policy-bank"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=int)
    parser.add_argument("current", type=int)
    parser.add_argument("--raster-dir", type=Path, default=RASTERS)
    parser.add_argument("--work-root", type=Path, default=POLICY / "outputs")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "web" / "public" / "dev")
    args = parser.parse_args()
    if not 2017 <= args.baseline < args.current <= 2025:
        parser.error("Expected two distinct years between 2017 and 2025, baseline first")

    early = args.raster_dir / f"class_{args.baseline}_mosaic.vrt"
    late = args.raster_dir / f"class_{args.current}_mosaic.vrt"
    required = [early, late, PACK / "Current DL areas.shp",
                PACK / "Protected areas in historical range.shp"]
    missing = [str(path) for path in required if not path.is_file()]
    if missing:
        parser.error("Missing local input files: " + ", ".join(missing))

    work = args.work_root / f"{args.baseline}-{args.current}"
    work.mkdir(parents=True, exist_ok=True)
    inputs = work / "hotspots-scoring-input.csv"
    priority = work / "priority-areas.csv"
    scored = work / "hotspots-scored.csv"
    matched = work / "policy"

    subprocess.run([sys.executable, str(SCORER / "build_hotspots.py"),
                    "--class-early", str(early), "--class-late", str(late),
                    "--year-early", str(args.baseline), "--year-late", str(args.current),
                    "--class-schema", "six-class", "--pack", str(PACK),
                    "--out", str(inputs)], check=True)
    subprocess.run([sys.executable, str(SCORER / "score_priority.py"),
                    str(inputs), str(priority),
                    str(SCORER / "priority_config.yaml"), str(scored)],
                   check=True, cwd=str(SCORER))
    subprocess.run([sys.executable, str(POLICY / "policy_bank.py"),
                    "--scored", str(scored), "--inputs", str(inputs),
                    "--out", str(matched)], check=True, cwd=str(POLICY))

    source = matched / "policy-briefs.json"
    result = json.loads(source.read_text(encoding="utf-8"))
    if not result.get("briefs"):
        raise RuntimeError("Policy bank produced no briefs; review the intermediate output")
    target = args.output_dir / f"policy-briefs-{args.baseline}-{args.current}.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Local policy result ready: {target}")
    print("Review hotspot counts and policy conditions with SVW before client use.")


if __name__ == "__main__":
    main()
