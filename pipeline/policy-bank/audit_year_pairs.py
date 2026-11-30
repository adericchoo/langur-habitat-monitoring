"""Check local pair outputs against their scored inputs without exposing records."""

import csv
import hashlib
import json
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "pipeline" / "policy-bank" / "outputs"
PUBLIC = ROOT / "web" / "public" / "dev"
UI_IDS = {"pu-luong-karst": "pu-luong", "tam-diep-forest-nb": "tam-diep"}


def main() -> int:
    failed = []
    totals = []
    config = ROOT / "pipeline" / "priority-scoring" / "priority_config.yaml"
    expected_hash = "sha256:" + hashlib.sha256(config.read_bytes()).hexdigest()[:8]
    bank_config = ROOT / "pipeline" / "policy-bank" / "policy_config.yaml"
    bank_hash = "sha256:" + hashlib.sha256(bank_config.read_bytes()).hexdigest()[:8]
    for early, late in combinations(range(2017, 2026), 2):
        key = f"{early}-{late}"
        try:
            with (WORK / key / "hotspots-scored.csv").open(newline="", encoding="utf-8") as file:
                rows = list(csv.DictReader(file))
            policy = json.loads((PUBLIC / f"policy-briefs-{key}.json").read_text(encoding="utf-8"))
            risk = json.loads((PUBLIC / f"risk-summary-{key}.json").read_text(encoding="utf-8"))
            assert rows and policy["briefs"] and risk["sites"]
            assert risk["baseline"] == early and risk["current"] == late
            assert all(row["hotspot_id"].startswith(f"HS-{key}-") for row in rows)
            assert all(row["scoring_config_hash"] == expected_hash for row in rows)
            assert risk["config_hash"] == expected_hash
            assert policy["provenance"]["config_hash"] == bank_hash
            assert all(0 <= float(row["priority"]) <= 100 for row in rows if row["priority"])
            assert len(risk["sites"]) <= len({row["site_id"] for row in rows})
            assert all(0 <= site["priority"] <= 100 for site in risk["sites"])
            assert all(0 <= site["classifier_confidence"] <= 100 and site["confidence_pixels"] > 0
                       for site in risk["sites"])
            assert len({site["id"] for site in risk["sites"]}) == len(risk["sites"])
            for site in risk["sites"]:
                source_id = next((key for key in {row["site_id"] for row in rows}
                                  if UI_IDS.get(key, key) == site["id"]), None)
                assert source_id is not None
                site_rows = [row for row in rows if row["site_id"] == source_id]
                assert site["patch_count"] == len(site_rows)
                assert site["priority"] == max(float(row["priority"]) for row in site_rows if row["priority"])
            for brief in policy["briefs"]:
                site_rows = [row for row in rows if row["site_id"] == brief["site_id"]]
                assert brief["patches"]["count"] == len(site_rows)
                assert brief["top_priority"] == max(float(row["priority"]) for row in site_rows if row["priority"])
            # Pair-specific outputs contain no explicit GeoJSON geometry or coordinates.
            assert "coordinates" not in json.dumps(policy).lower()
            assert "coordinates" not in json.dumps(risk).lower()
            totals.append((key, len(rows), len(policy["briefs"]), len(risk["sites"])))
        except (OSError, ValueError, KeyError, AssertionError) as exc:
            failed.append((key, str(exc) or "check failed"))
    for key, count, briefed, sites in totals:
        print(f"{key}: {count} scored rows, {briefed} briefs, {sites} site summaries")
    print(f"Audit: {len(totals)}/36 pairs; failures: {failed}")
    return bool(failed)


if __name__ == "__main__":
    raise SystemExit(main())
