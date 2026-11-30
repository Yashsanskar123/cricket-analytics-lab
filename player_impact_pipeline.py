#!/usr/bin/env python3
"""Build auditable player-match and Playing-XI impact foundations from Cricsheet YAML.

This is descriptive evidence, not a causal player-value model. It deliberately does
not calculate win probability or ball-by-ball momentum.
"""
from __future__ import annotations

import argparse
import json
import re
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import yaml

NOT_A_WICKET = {"retired hurt", "retired not out", "obstructing the field"}
BOWLER_WICKET_KINDS = {
    "bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket"
}
PHASES = ((1, 6, "powerplay"), (7, 15, "middle"), (16, 10_000, "death"))


def as_int(value: Any) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def get_innings(match: dict) -> list[dict]:
    """Support the legacy Cricsheet layout used by Notebook 05 and current layout."""
    result = []
    for entry in match.get("innings", []) or []:
        if "team" in entry:
            if not entry.get("super_over"):
                result.append(entry)
        elif isinstance(entry, dict) and entry:
            name, payload = next(iter(entry.items()))
            if name in ("1st innings", "2nd innings") and isinstance(payload, dict):
                result.append(payload)
    return result


def iter_deliveries(innings: dict):
    if "deliveries" in innings:
        for entry in innings.get("deliveries", []) or []:
            if isinstance(entry, dict) and entry:
                yield next(iter(entry.values()))
    elif "overs" in innings:
        for over in innings.get("overs", []) or []:
            yield from over.get("deliveries", []) or []
    else:
        raise ValueError(f"Unknown innings layout: {list(innings)}")


def phase_for_legal_ball(legal_balls_before: int) -> str:
    over_number = legal_balls_before // 6 + 1
    for low, high, label in PHASES:
        if low <= over_number <= high:
            return label
    return "extra"


def parse_delivery(delivery: dict, registry: dict) -> dict:
    runs = delivery.get("runs") or {}
    extras = delivery.get("extras") or {}
    wickets = delivery.get("wickets")
    if wickets is None:
        wicket = delivery.get("wicket")
        wickets = [wicket] if isinstance(wicket, dict) else []
    wickets = [w for w in wickets if w.get("kind") not in NOT_A_WICKET]

    def pid(name):
        if name is None:
            return None
        return registry.get(name, name)

    batter_runs = as_int(runs.get("batter", runs.get("batsman", 0)))
    total = as_int(runs.get("total"))
    wides = as_int(extras.get("wides"))
    noballs = as_int(extras.get("noballs"))
    return {
        "batter": pid(delivery.get("batter", delivery.get("batsman"))),
        "bowler": pid(delivery.get("bowler")),
        "total": total,
        "batter_runs": batter_runs,
        "wides": wides,
        "noballs": noballs,
        "byes": as_int(extras.get("byes")),
        "legbyes": as_int(extras.get("legbyes")),
        "penalty": as_int(extras.get("penalty")),
        "dismissals": [
            {"player_out": pid(w.get("player_out")), "kind": w.get("kind")}
            for w in wickets if w.get("player_out")
        ],
        "bowler_wickets": sum(w.get("kind") in BOWLER_WICKET_KINDS for w in wickets),
        "legal": wides == 0 and noballs == 0,
    }


def empty_batting():
    return {
        "runs": 0, "balls": 0, "fours": 0, "sixes": 0, "dots": 0,
        "dismissals": 0, "dismissal_kinds": []
    }


def empty_bowling():
    return {
        "legal_balls": 0, "runs_conceded": 0, "wickets": 0,
        "dots": 0, "fours_conceded": 0, "sixes_conceded": 0
    }


def safe_rate(numerator: int, denominator: int, multiplier: float = 1.0):
    return round(numerator * multiplier / denominator, 3) if denominator else None


def build_innings(innings: dict, registry: dict, innings_number: int,
                  match_id: str, date_text: str, season: int, venue: str | None):
    team = innings.get("team")
    batting, bowling = defaultdict(empty_batting), defaultdict(empty_bowling)
    legal_balls = total_runs = wickets_lost = 0
    phase_totals = {
        label: {"runs": 0, "wickets": 0, "legal_balls": 0}
        for _, _, label in PHASES
    }
    dismissed = []
    for raw in iter_deliveries(innings):
        d = parse_delivery(raw, registry)
        phase = phase_for_legal_ball(legal_balls)
        b = batting[d["batter"]]
        # A wide is not a ball faced; a no-ball is a ball faced in standard scorecard convention.
        if d["wides"] == 0:
            b["balls"] += 1
        b["runs"] += d["batter_runs"]
        if d["batter_runs"] == 4 and d["wides"] == 0:
            b["fours"] += 1
        elif d["batter_runs"] == 6 and d["wides"] == 0:
            b["sixes"] += 1
        if d["total"] == 0:
            b["dots"] += 1

        bowler_runs = d["total"] - d["byes"] - d["legbyes"] - d["penalty"]
        bw = bowling[d["bowler"]]
        bw["runs_conceded"] += max(0, bowler_runs)
        bw["wickets"] += d["bowler_wickets"]
        if d["legal"]:
            bw["legal_balls"] += 1
        if d["total"] == 0 and d["legal"]:
            bw["dots"] += 1
        if d["batter_runs"] == 4 and d["wides"] == 0:
            bw["fours_conceded"] += 1
        elif d["batter_runs"] == 6 and d["wides"] == 0:
            bw["sixes_conceded"] += 1

        total_runs += d["total"]
        phase_totals[phase]["runs"] += d["total"]
        phase_totals[phase]["wickets"] += len(d["dismissals"])
        if d["legal"]:
            legal_balls += 1
            phase_totals[phase]["legal_balls"] += 1
        wickets_lost += len(d["dismissals"])
        for dismissal in d["dismissals"]:
            dismissed.append(dismissal)
            if dismissal["player_out"] in batting:
                batting[dismissal["player_out"]]["dismissals"] += 1
                batting[dismissal["player_out"]]["dismissal_kinds"].append(dismissal["kind"])

    bat_rows = []
    for player, s in batting.items():
        bat_rows.append({
            "player_id": player, **s,
            "strike_rate": safe_rate(s["runs"], s["balls"], 100),
            "boundary_runs": s["fours"] * 4 + s["sixes"] * 6,
        })
    bowl_rows = []
    for player, s in bowling.items():
        overs = f'{s["legal_balls"] // 6}.{s["legal_balls"] % 6}'
        bowl_rows.append({
            "player_id": player, **s, "overs": overs,
            "economy": safe_rate(s["runs_conceded"], s["legal_balls"], 6),
            "dot_ball_pct": safe_rate(s["dots"], s["legal_balls"], 100),
        })
    return {
        "match_id": match_id, "date": date_text, "season": season, "venue": venue,
        "innings": innings_number, "team": team, "runs": total_runs,
        "wickets": wickets_lost, "legal_balls": legal_balls,
        "run_rate": safe_rate(total_runs, legal_balls, 6),
        "batting": bat_rows, "bowling": bowl_rows,
        "phase_totals": phase_totals,
        "dismissals": dismissed,
    }


def parse_match(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        match = yaml.safe_load(handle)
    info = match.get("info") or {}
    registry = (info.get("registry") or {}).get("people") or {}
    inverse_registry = {v: k for k, v in registry.items()}
    dates = info.get("dates") or []
    if not dates:
        raise ValueError("Missing info.dates")
    date_text = str(dates[0])
    parsed_date = date.fromisoformat(date_text[:10])
    season = parsed_date.year
    venue = info.get("venue")
    outcome = info.get("outcome") or {}
    winner = outcome.get("winner")
    xIs = {
        team: [registry.get(player, player) for player in players]
        for team, players in (info.get("players") or {}).items()
    }
    innings_data = get_innings(match)
    innings = [
        build_innings(item, registry, i + 1, path.stem, date_text, season, venue)
        for i, item in enumerate(innings_data[:2])
    ]
    teams = list(xIs)
    if not teams:
        teams = list(dict.fromkeys(i["team"] for i in innings if i["team"]))
    team_rows = []
    player_rows = []
    for team in teams:
        team_innings = next((i for i in innings if i["team"] == team), None)
        opponent = next((t for t in teams if t != team), None)
        won = winner == team if winner else None
        team_rows.append({
            "match_id": path.stem, "date": date_text, "season": season,
            "venue": venue, "team": team, "opponent": opponent,
            "winner": winner, "team_result": (
                "win" if won else "loss" if winner and not won else "unknown"
            ),
            "team_runs": team_innings["runs"] if team_innings else None,
            "team_wickets_lost": team_innings["wickets"] if team_innings else None,
            "team_legal_balls": team_innings["legal_balls"] if team_innings else None,
            "playing_xi": xIs.get(team, []),
            "xi_size": len(xIs.get(team, [])),
        })
        bat_innings = next((i for i in innings if i["team"] == team), None)
        bowl_innings = next((i for i in innings if i["team"] != team), None)
        bat_map = {r["player_id"]: r for r in (bat_innings or {}).get("batting", [])}
        bowl_map = {r["player_id"]: r for r in (bowl_innings or {}).get("bowling", [])}
        for player_id in xIs.get(team, []):
            bat = bat_map.get(player_id, {})
            bowl = bowl_map.get(player_id, {})
            player_rows.append({
                "match_id": path.stem, "date": date_text, "season": season,
                "venue": venue, "team": team, "opponent": opponent,
                "player_id": player_id, "player": inverse_registry.get(player_id, player_id),
                "in_playing_xi": True, "team_result": team_rows[-1]["team_result"],
                "team_won": won,
                "batting_innings": bool(bat),
                "batting_runs": bat.get("runs", 0),
                "batting_balls": bat.get("balls", 0),
                "batting_strike_rate": bat.get("strike_rate"),
                "batting_fours": bat.get("fours", 0),
                "batting_sixes": bat.get("sixes", 0),
                "batting_dots": bat.get("dots", 0),
                "dismissals": bat.get("dismissals", 0),
                "dismissal_kinds": bat.get("dismissal_kinds", []),
                "bowling_innings": bool(bowl),
                "bowling_legal_balls": bowl.get("legal_balls", 0),
                "bowling_runs_conceded": bowl.get("runs_conceded", 0),
                "bowling_wickets": bowl.get("wickets", 0),
                "bowling_economy": bowl.get("economy"),
                "bowling_dots": bowl.get("dots", 0),
                "bowling_dot_ball_pct": bowl.get("dot_ball_pct"),
                "bowling_fours_conceded": bowl.get("fours_conceded", 0),
                "bowling_sixes_conceded": bowl.get("sixes_conceded", 0),
            })
    return {"match_id": path.stem, "date": date_text, "season": season,
            "venue": venue, "winner": winner, "innings": innings,
            "team_rows": team_rows, "player_rows": player_rows}


def build(raw_dir: Path) -> dict:
    paths = sorted(raw_dir.glob("*.yaml"))
    if not paths:
        raise FileNotFoundError(f"No .yaml files found in {raw_dir}")
    matches, errors = [], []
    for path in paths:
        try:
            matches.append(parse_match(path))
        except Exception as exc:
            errors.append({"file": path.name, "error": str(exc)})
    all_players = [row for m in matches for row in m["player_rows"]]
    all_teams = [row for m in matches for row in m["team_rows"]]
    seasons = [m["season"] for m in matches]
    return {
        "meta": {
            "notebook": "player_impact",
            "generated": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
            "source": "Cricsheet YAML",
            "raw_files": len(paths), "parsed_matches": len(matches),
            "player_match_rows": len(all_players), "team_match_rows": len(all_teams),
            "first_season": min(seasons) if seasons else None,
            "last_season": max(seasons) if seasons else None,
            "errors": len(errors),
            "interpretation": "Descriptive contribution and XI participation; not causal attribution."
        },
        "matches": matches,
        "player_matches": all_players,
        "team_matches": all_teams,
        "errors": errors,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw", type=Path, default=Path("data/raw"))
    parser.add_argument("--out", type=Path, default=Path("dashboard/public/data/player_impact.json"))
    args = parser.parse_args()
    payload = build(args.raw)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(payload["meta"], indent=2))
    print(f"Exported: {args.out}")


if __name__ == "__main__":
    main()
