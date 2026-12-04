"""Build the small tactical matchup index from Player Intelligence's canonical export.

Usage from the dashboard project root:
    python scripts/build_tactical_matchups.py

This script does not recalculate matchup statistics. It projects the already-computed
career_matchups and phase_matchups arrays into a smaller browser-facing artifact.
"""
from __future__ import annotations
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public" / "data" / "player_intelligence.json"
OUTPUT = ROOT / "public" / "data" / "player_matchups_tactical.json"
CAREER_FIELDS = ("batter_id", "batter", "bowler_id", "bowler", "balls", "runs", "dismissals", "strike_rate", "dot_pct", "dot_balls")
PHASE_FIELDS = CAREER_FIELDS + ("phase",)


def project(rows, fields):
    return [{key: row.get(key) for key in fields if key in row} for row in rows]


def main():
    if not SOURCE.exists():
        raise SystemExit(f"Missing source export: {SOURCE}")
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    payload = {
        "meta": {
            "source_export": "player_intelligence.json",
            "generated_from": source.get("meta", {}).get("generated"),
            "source": source.get("meta", {}).get("source", "Cricsheet YAML ball-by-ball"),
            "note": "Pre-aggregated Player Intelligence matchup rows; no matchup statistics are recalculated here.",
        },
        "career_matchups": project(source.get("career_matchups", []), CAREER_FIELDS),
        "phase_matchups": project(source.get("phase_matchups", []), PHASE_FIELDS),
    }
    OUTPUT.write_text(json.dumps(payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size:,} bytes)")
    print(f"Career rows: {len(payload['career_matchups']):,}; phase rows: {len(payload['phase_matchups']):,}")


if __name__ == "__main__":
    main()
