#!/usr/bin/env python3
"""Player Impact Batch 02: context-adjusted batting and bowling contributions.

Uses leave-one-match-out historical baselines to avoid a match contributing to its
own expected-performance benchmark. These are descriptive, context-adjusted
contributions, not causal attribution or win-probability added.
"""
from __future__ import annotations
import argparse, json, sys, yaml
from collections import Counter, defaultdict
from itertools import groupby
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# Reuse the validated Batch 01 parser without modifying it.
from player_impact_pipeline import build as build_batch01, get_innings, iter_deliveries, parse_delivery, phase_for_legal_ball

MIN_GROUP_BALLS = 30
PHASES = ("powerplay", "middle", "death")

# ---- Batch 02.1 policy constants (documented in the exported methodology block) ----
# Eligibility never removes a record; it only labels whether a metric rests on enough balls to compare players.
ELIGIBILITY = {
    "match":  {"batting_balls": 10,  "bowling_legal_balls": 12},
    "phase":  {"batting_balls": 10,  "bowling_legal_balls": 12},
    "season": {"batting_balls": 100, "bowling_legal_balls": 120},
}
MIN_BASELINE_COVERAGE = 0.90   # share of a record's balls that must have a baseline for it to be comparison-eligible
ROUND_TOL = 0.0005             # half a unit in the 3rd decimal: the rounding error of one stored value


def wickets_band(w):
    return "0-2" if w <= 2 else "3-5" if w <= 5 else "6+"

def rr_band(rr):
    return "lt5" if rr < 5 else "5to8" if rr < 8 else "8plus"

def req_band(rr):
    if rr is None: return "na"
    return "lt8" if rr < 8 else "8to12" if rr < 12 else "12plus"

def make_context(inn, phase, wickets, runs, legal_balls, target):
    overs = legal_balls / 6
    current_rr = (runs / overs) if overs > 0 else 0.0
    required_rr = None
    if target is not None and legal_balls < 120:
        balls_left = max(1, 120 - legal_balls)
        required_rr = max(0, target - runs) * 6 / balls_left
    return {
        "innings": inn, "phase": phase, "wickets_band": wickets_band(wickets),
        "run_rate_band": rr_band(current_rr), "required_rate_band": req_band(required_rr),
    }

def context_key(c, level):
    if level == 0:
        return (c["innings"], c["phase"], c["wickets_band"], c["run_rate_band"], c["required_rate_band"])
    if level == 1:
        return (c["innings"], c["phase"], c["wickets_band"], c["run_rate_band"])
    if level == 2:
        return (c["innings"], c["phase"], c["wickets_band"])
    if level == 3:
        return (c["innings"], c["phase"])
    if level == 4:
        return (c["phase"],)
    return ("all",)


def extract_delivery_rows(raw_dir: Path, parsed_matches: list[dict], progress_every=50):
    """Second pass extracts pre-delivery state while preserving Batch 01 parsing."""
    by_id = {m["match_id"]: m for m in parsed_matches}
    paths = sorted(raw_dir.glob("*.yaml"))
    rows = []
    for idx, path in enumerate(paths, 1):
        if path.stem not in by_id:
            continue
        with path.open("r", encoding="utf-8") as f:
            doc = yaml.safe_load(f) or {}
        info = doc.get("info") or {}
        registry = (info.get("registry") or {}).get("people") or {}
        innings_list = get_innings(doc)
        match = by_id[path.stem]
        # Only innings represented in Batch 01 output are used.
        target = None
        if len(innings_list) >= 2:
            first_team = innings_list[0].get("team")
            first_runs = next((x["runs"] for x in match["innings"] if x["team"] == first_team), None)
            if first_runs is not None:
                target = first_runs + 1
        for inn_no, innings in enumerate(innings_list[:2], 1):
            legal_before = score = wickets = 0
            inn_target = target if inn_no == 2 else None
            for raw in iter_deliveries(innings):
                d = parse_delivery(raw, registry)
                phase = phase_for_legal_ball(legal_before)
                if phase not in PHASES:
                    phase = "death"
                ctx = make_context(inn_no, phase, wickets, score, legal_before, inn_target)
                bowler_runs = max(0, d["total"] - d["byes"] - d["legbyes"] - d["penalty"])
                credited_wickets = d["bowler_wickets"]
                rows.append({
                    "match_id": path.stem, "season": match["season"], "date": str(match["date"])[:10], "innings": inn_no,
                    "phase": phase, "batter_id": d["batter"], "bowler_id": d["bowler"],
                    "batter_runs": d["batter_runs"], "batter_ball": d["wides"] == 0,
                    "bowler_runs": bowler_runs, "legal_ball": d["legal"],
                    "bowler_wickets": credited_wickets,
                    "dot_ball": d["total"] == 0 and d["legal"],
                    "context": ctx,
                })
                score += d["total"]
                wickets += len(d["dismissals"])
                if d["legal"]:
                    legal_before += 1
        if progress_every and idx % progress_every == 0:
            print(f"[deliveries] scanned {idx:,}/{len(paths):,} YAML files; extracted {len(rows):,} deliveries", flush=True)
    return rows


def delivery_metric_values(r):
    """The four baseline metrics for one delivery: (eligible, numerator value, denominator)."""
    return [
        (r["batter_ball"], r["batter_runs"], 1.0),
        # Include wides/no-balls in bowler runs conceded, but use legal balls as denominator.
        (True, r["bowler_runs"], 1.0 if r["legal_ball"] else 0.0),
        (r["legal_ball"], r["bowler_wickets"], 1.0),
        (r["legal_ball"], 1.0 if r["dot_ball"] else 0.0, 1.0),
    ]


def new_baselines():
    return [[defaultdict(lambda: [0.0, 0.0]) for _ in range(6)] for _ in range(4)]


def add_delivery(grouped, r):
    """Add one delivery to a (cumulative) baseline table."""
    c = r["context"]
    for metric_idx, (eligible, value, denom) in enumerate(delivery_metric_values(r)):
        if not eligible: continue
        for level in range(6):
            total = grouped[metric_idx][level][context_key(c, level)]
            total[0] += value; total[1] += denom


def aggregate_baselines(deliveries):
    """Accumulate separate metric totals by match for leave-one-match-out rates."""
    grouped = new_baselines()
    per_match = defaultdict(lambda: [[defaultdict(lambda: [0.0, 0.0]) for _ in range(6)] for _ in range(4)])
    for r in deliveries:
        c = r["context"]
        for metric_idx, (eligible, value, denom) in enumerate(delivery_metric_values(r)):
            if not eligible: continue
            for level in range(6):
                key = context_key(c, level)
                own = per_match[r["match_id"]][metric_idx][level][key]
                total = grouped[metric_idx][level][key]
                own[0] += value; own[1] += denom
                total[0] += value; total[1] += denom
    return grouped, per_match


def expected_rate(context, match_id, metric_idx, grouped, per_match):
    """Find most specific sufficiently populated baseline excluding this match."""
    for level in range(6):
        key = context_key(context, level)
        total = grouped[metric_idx][level].get(key)
        own = per_match[match_id][metric_idx][level].get(key, [0.0, 0.0])
        if not total: continue
        numerator = total[0] - own[0]
        denominator = total[1] - own[1]
        if denominator >= MIN_GROUP_BALLS:
            return numerator / denominator, level, denominator
    return None, None, 0


def expected_rate_prior(context, metric_idx, cum):
    """Chronological baseline: same most-specific-first fallback, but `cum` holds ONLY matches played on earlier dates."""
    for level in range(6):
        total = cum[metric_idx][level].get(context_key(context, level))
        if not total: continue
        if total[1] >= MIN_GROUP_BALLS:
            return total[0] / total[1], level, total[1]
    return None, None, 0


def new_phase_entry():
    return {
        "batting_runs": 0, "batting_balls": 0, "batting_expected_runs": 0.0,
        "bowling_runs_conceded": 0, "bowling_legal_balls": 0,
        "bowling_expected_runs": 0.0, "bowling_wickets": 0,
        "bowling_expected_wickets": 0.0, "bowling_dots": 0, "bowling_expected_dots": 0.0,
        # Batch 02.1 diagnostics: how many lookups found a baseline, and how specific (0 = most specific) it was.
        "batting_balls_with_baseline": 0, "batting_baseline_level_sum": 0, "batting_baseline_obs_min": None,
        "bowling_legal_balls_with_baseline": 0, "bowling_baseline_level_sum": 0, "bowling_baseline_obs_min": None,
    }


def _note_baseline(p, kind, level, n):
    p["batting_balls_with_baseline" if kind == "batting" else "bowling_legal_balls_with_baseline"] += 1
    p[kind + "_baseline_level_sum"] += level
    cur = p[kind + "_baseline_obs_min"]
    p[kind + "_baseline_obs_min"] = n if cur is None else min(cur, n)


def _accumulate(deliveries, by_player_match, phase, expect, orphans=None):
    """Add deliveries to per-(match, player, phase) totals.  `expect(delivery, metric_idx)` returns (rate, level, n)
    and decides which baseline is used (retrospective leave-one-match-out, or chronological)."""
    for r in deliveries:
        # Batter contribution: wides are not balls faced; batter runs are still zero on wides.
        pid = r["batter_id"]
        if pid is not None and r["batter_ball"]:
            row = by_player_match.get((r["match_id"], pid))
            if row is not None:
                p = phase[(r["match_id"], pid, r["phase"])]
                p["batting_runs"] += r["batter_runs"]; p["batting_balls"] += 1
                rate, level, n = expect(r, 0)
                if rate is not None:
                    p["batting_expected_runs"] += rate
                    _note_baseline(p, "batting", level, n)
            elif orphans is not None:
                orphans["batter_balls"] += 1; orphans["matches"].add(r["match_id"]); orphans["players"][pid] += 1
        # Bowler is charged for wides/no-balls, but expected rate is per legal ball.
        pid = r["bowler_id"]
        if pid is not None:
            row = by_player_match.get((r["match_id"], pid))
            if row is not None:
                p = phase[(r["match_id"], pid, r["phase"])]
                p["bowling_runs_conceded"] += r["bowler_runs"]
                if r["legal_ball"]:
                    p["bowling_legal_balls"] += 1
                    rate, level, n = expect(r, 1)
                    if rate is not None:
                        p["bowling_expected_runs"] += rate
                        _note_baseline(p, "bowling", level, n)
            elif orphans is not None and r["legal_ball"]:
                orphans["bowler_legal_balls"] += 1; orphans["matches"].add(r["match_id"]); orphans["players"][pid] += 1
        if r["bowler_id"] is not None:
            row = by_player_match.get((r["match_id"], r["bowler_id"]))
            if row is not None:
                p = phase[(r["match_id"], r["bowler_id"], r["phase"])]
                p["bowling_wickets"] += r["bowler_wickets"]
                if r["legal_ball"]:
                    p["bowling_dots"] += int(r["dot_ball"])
                    wr, _, _ = expect(r, 2)
                    dr, _, _ = expect(r, 3)
                    if wr is not None: p["bowling_expected_wickets"] += wr
                    if dr is not None: p["bowling_expected_dots"] += dr


def chronological_phase(by_player_match, deliveries):
    """Chronological baseline pass.  Matches are processed one calendar date at a time; every delivery is scored
    against a table built ONLY from matches on strictly earlier dates, and a date's matches are added to the table
    after that date has been scored.  Matches on the same date therefore never inform each other."""
    if any(not r.get("date") for r in deliveries):
        raise ValueError("The chronological baseline needs a `date` on every delivery row.")
    cum = new_baselines()
    phase = defaultdict(new_phase_entry)
    ordered = sorted(deliveries, key=lambda r: (str(r["date"])[:10], r["match_id"]))   # sort is stable: delivery order kept
    for _, grp in groupby(ordered, key=lambda r: str(r["date"])[:10]):
        grp = list(grp)
        _accumulate(grp, by_player_match, phase, lambda r, m: expected_rate_prior(r["context"], m, cum))
        for r in grp:
            add_delivery(cum, r)
    return phase


def _merge_phases(phase):
    """Sum phase entries into one entry per (match, player); *_obs_min keys take the minimum."""
    out = {}
    for (mid, pid, _), v in phase.items():
        a = out.setdefault((mid, pid), defaultdict(float))
        for k, val in v.items():
            if k.endswith("_obs_min"):
                if val is not None:
                    a[k] = val if k not in a else min(a[k], val)
            else:
                a[k] += val
    return out


# ------------------------------------------------------------------ eligibility, combined contribution, coverage reasons
def eligibility(balls, counted, threshold):
    """(eligible, reason).  `counted` = balls that actually carry a baseline.  The record is never dropped."""
    if balls == 0: return False, "no_balls"
    if counted == 0: return False, "no_baseline"
    if counted < threshold: return False, "below_min_sample"
    if counted / balls < MIN_BASELINE_COVERAGE: return False, "baseline_coverage_low"
    return True, "eligible"


def _write_eligibility(row, level, pre, bat_balls, bat_counted, bowl_balls, bowl_counted):
    t = ELIGIBILITY[level]
    row[pre + "batting_eligible"], row[pre + "batting_eligibility"] = eligibility(bat_balls, bat_counted, t["batting_balls"])
    row[pre + "bowling_eligible"], row[pre + "bowling_eligibility"] = eligibility(bowl_balls, bowl_counted, t["bowling_legal_balls"])


def combined_runs(bat_value, bowl_value):
    """Batting runs above expected + bowling runs saved.  Both are in runs and come from different deliveries (the
    player's own balls faced vs the player's own balls bowled), so nothing is counted twice.  Wickets and dot balls are
    NOT added: dots are already inside runs saved and wickets are a different unit."""
    parts = [v for v in (bat_value, bowl_value) if v is not None]
    comp = "both" if len(parts) == 2 else "batting" if bat_value is not None else "bowling" if bowl_value is not None else "none"
    return (round(sum(parts), 3) if parts else None), comp


def coverage_reason(row, bat_n, bowl_n, retro_covered=None):
    """Why a player-match record has (or lacks) impact.  bat_n / bowl_n = balls that found a baseline."""
    balls, legal = row.get("batting_balls", 0), row.get("bowling_legal_balls", 0)
    if bat_n + bowl_n > 0:
        return "covered" if (bat_n == balls and bowl_n == legal) else "covered_partial_baseline"
    if balls == 0 and legal == 0:
        bi, wi = row.get("batting_innings"), row.get("bowling_innings")
        if not bi and not wi: return "unused_xi_player"
        if bi and not wi: return "batted_no_balls_faced"
        if wi and not bi: return "bowled_no_legal_balls"
        return "batted_no_balls_faced_and_bowled_no_legal_balls"
    if retro_covered: return "no_prior_baseline_sample"     # chronological only: later data had a baseline, earlier data did not
    return "no_baseline_sample"


# ------------------------------------------------------------------ per-record writers
def _diag_fields(out, a, pre, none_when_empty):
    bn, wn = int(a["batting_balls_with_baseline"]), int(a["bowling_legal_balls_with_baseline"])
    bl, wl = int(a["batting_baseline_level_sum"]), int(a["bowling_baseline_level_sum"])
    bo, wo = a.get("batting_baseline_obs_min"), a.get("bowling_baseline_obs_min")
    out[pre + "batting_balls_with_baseline"] = bn
    out[pre + "bowling_legal_balls_with_baseline"] = wn
    out[pre + "batting_baseline_level_sum"] = bl
    out[pre + "bowling_baseline_level_sum"] = wl
    out[pre + "batting_baseline_obs_min"] = int(bo) if bn and bo is not None else None
    out[pre + "bowling_baseline_obs_min"] = int(wo) if wn and wo is not None else None
    out[pre + "batting_baseline_specificity"] = round(bl / bn, 2) if bn else None
    out[pre + "bowling_baseline_specificity"] = round(wl / wn, 2) if wn else None
    if none_when_empty:                       # keys that the retrospective player-match rows already carry keep their old values
        obs = [x for x in (out[pre + "batting_baseline_obs_min"], out[pre + "bowling_baseline_obs_min"]) if x is not None]
        out[pre + "baseline_specificity"] = round((bl + wl) / (bn + wn), 2) if bn + wn else None
        out[pre + "baseline_observations_min"] = min(obs) if obs else None
        out[pre + "impact_data_coverage"] = (bn + wn) > 0
    return bn, wn


def _write_retro(row, a):
    """Retrospective (leave-one-match-out) fields.  The first block is the Batch 02 logic, unchanged."""
    balls = row.get("batting_balls", 0)
    legal = row.get("bowling_legal_balls", 0)
    row["batting_expected_runs"] = round(a["batting_expected_runs"], 3)
    row["batting_runs_above_expected"] = round(row.get("batting_runs", 0) - a["batting_expected_runs"], 3)
    row["batting_impact_per_100_balls"] = round(row["batting_runs_above_expected"] * 100 / balls, 3) if balls else None
    row["bowling_expected_runs_conceded"] = round(a["bowling_expected_runs"], 3)
    row["bowling_runs_saved"] = round(a["bowling_expected_runs"] - row.get("bowling_runs_conceded", 0), 3)
    row["expected_bowler_wickets"] = round(a["bowling_expected_wickets"], 4)
    row["bowling_wickets_above_expected"] = round(row.get("bowling_wickets", 0) - a["bowling_expected_wickets"], 4)
    row["expected_dot_balls"] = round(a["bowling_expected_dots"], 3)
    row["bowling_dot_balls_above_expected"] = round(row.get("bowling_dots", 0) - a["bowling_expected_dots"], 3)
    row["bowling_impact_per_24_balls"] = round(row["bowling_runs_saved"] * 24 / legal, 3) if legal else None
    bn, wn = int(a["batting_balls_with_baseline"]), int(a["bowling_legal_balls_with_baseline"])
    lv = int(a["batting_baseline_level_sum"] + a["bowling_baseline_level_sum"])
    obs = [x for x in (a.get("batting_baseline_obs_min"), a.get("bowling_baseline_obs_min")) if x is not None]
    row["baseline_specificity"] = round(lv / (bn + wn), 2) if bn + wn else None
    row["baseline_observations_min"] = int(min(obs)) if obs else 0
    row["impact_data_coverage"] = (bn + wn) > 0
    return bn, wn


def _write_chrono(row, a):
    """Chronological fields.  Impact is only computed where EVERY ball of that kind found a prior baseline; otherwise it is
    None (never 0), so a missing baseline cannot masquerade as 'exactly as expected'."""
    pre = "chrono_"
    balls, legal = row.get("batting_balls", 0), row.get("bowling_legal_balls", 0)
    bn, wn = _diag_fields(row, a, pre, True)
    bat_full, bowl_full = balls > 0 and bn == balls, legal > 0 and wn == legal
    row[pre + "batting_balls_evaluated"] = balls if bat_full else 0
    row[pre + "bowling_legal_balls_evaluated"] = legal if bowl_full else 0
    row[pre + "batting_expected_runs"] = round(a["batting_expected_runs"], 3) if bn else None
    above = round(row.get("batting_runs", 0) - a["batting_expected_runs"], 3) if bat_full else None
    row[pre + "batting_runs_above_expected"] = above
    row[pre + "batting_impact_per_100_balls"] = round(above * 100 / balls, 3) if bat_full else None
    row[pre + "bowling_expected_runs_conceded"] = round(a["bowling_expected_runs"], 3) if wn else None
    saved = round(a["bowling_expected_runs"] - row.get("bowling_runs_conceded", 0), 3) if bowl_full else None
    row[pre + "bowling_runs_saved"] = saved
    row[pre + "expected_bowler_wickets"] = round(a["bowling_expected_wickets"], 4) if wn else None
    row[pre + "bowling_wickets_above_expected"] = round(row.get("bowling_wickets", 0) - a["bowling_expected_wickets"], 4) if bowl_full else None
    row[pre + "expected_dot_balls"] = round(a["bowling_expected_dots"], 3) if wn else None
    row[pre + "bowling_dot_balls_above_expected"] = round(row.get("bowling_dots", 0) - a["bowling_expected_dots"], 3) if bowl_full else None
    row[pre + "bowling_impact_per_24_balls"] = round(saved * 24 / legal, 3) if bowl_full else None
    return bn, wn


def enrich_player_rows(player_rows, deliveries, grouped, per_match, audit=None, chrono=True):
    """Adds impact fields to every player-match row (in place) and returns the player-phase rows.
    Batch 02 keys keep their exact values; Batch 02.1 adds diagnostics, chronological fields, eligibility, the combined
    contribution and a coverage reason.  `audit`, if given, receives deliveries that have no player-match row."""
    by_player_match = {(r["match_id"], r["player_id"]): r for r in player_rows}
    orphans = {"batter_balls": 0, "bowler_legal_balls": 0, "matches": set(), "players": Counter()}
    phase = defaultdict(new_phase_entry)
    _accumulate(deliveries, by_player_match, phase,
                lambda r, m: expected_rate(r["context"], r["match_id"], m, grouped, per_match), orphans)
    cphase = chronological_phase(by_player_match, deliveries) if chrono else None
    merged = _merge_phases(phase)
    cmerged = _merge_phases(cphase) if cphase is not None else None
    for key, row in by_player_match.items():
        a = merged.get(key) or defaultdict(float)
        bn, wn = _write_retro(row, a)
        _diag_fields(row, a, "", False)
        _write_eligibility(row, "match", "", row.get("batting_balls", 0), bn, row.get("bowling_legal_balls", 0), wn)
        row["combined_runs_impact"], row["combined_runs_impact_components"] = combined_runs(
            row["batting_runs_above_expected"] if bn else None, row["bowling_runs_saved"] if wn else None)
        row["impact_coverage_reason"] = coverage_reason(row, bn, wn)
        if cmerged is not None:
            ca = cmerged.get(key) or defaultdict(float)
            cbn, cwn = _write_chrono(row, ca)
            _write_eligibility(row, "match", "chrono_", row.get("batting_balls", 0), row["chrono_batting_balls_evaluated"],
                               row.get("bowling_legal_balls", 0), row["chrono_bowling_legal_balls_evaluated"])
            row["chrono_combined_runs_impact"], row["chrono_combined_runs_impact_components"] = combined_runs(
                row["chrono_batting_runs_above_expected"], row["chrono_bowling_runs_saved"])
            row["chrono_impact_coverage_reason"] = coverage_reason(row, cbn, cwn, row["impact_data_coverage"])
    if audit is not None:
        audit.update(orphans)
    phase_rows = []
    for (match_id, pid, ph), v in phase.items():
        out = {"match_id": match_id, "player_id": pid, "phase": ph, **v,
               "batting_runs_above_expected": round(v["batting_runs"] - v["batting_expected_runs"], 3),
               "bowling_runs_saved": round(v["bowling_expected_runs"] - v["bowling_runs_conceded"], 3),
               "bowling_wickets_above_expected": round(v["bowling_wickets"] - v["bowling_expected_wickets"], 4),
               "bowling_dot_balls_above_expected": round(v["bowling_dots"] - v["bowling_expected_dots"], 3)}
        bn, wn = _diag_fields(out, v, "", True)
        _write_eligibility(out, "phase", "", v["batting_balls"], bn, v["bowling_legal_balls"], wn)
        out["combined_runs_impact"], out["combined_runs_impact_components"] = combined_runs(
            out["batting_runs_above_expected"] if bn else None, out["bowling_runs_saved"] if wn else None)
        if cphase is not None:
            cv = cphase[(match_id, pid, ph)]
            _write_chrono(out, cv)
            _write_eligibility(out, "phase", "chrono_", v["batting_balls"], out["chrono_batting_balls_evaluated"],
                               v["bowling_legal_balls"], out["chrono_bowling_legal_balls_evaluated"])
            out["chrono_combined_runs_impact"], out["chrono_combined_runs_impact_components"] = combined_runs(
                out["chrono_batting_runs_above_expected"], out["chrono_bowling_runs_saved"])
        phase_rows.append(out)
    return phase_rows


# ------------------------------------------------------------------ season aggregation
def _sum_present(rows, key):
    vals = [x[key] for x in rows if x.get(key) is not None]
    return sum(vals) if vals else None


def _season_diag(rows, pre):
    g = lambda k: [x.get(pre + k) for x in rows]
    bn, wn = int(sum(v or 0 for v in g("batting_balls_with_baseline"))), int(sum(v or 0 for v in g("bowling_legal_balls_with_baseline")))
    bl, wl = int(sum(v or 0 for v in g("batting_baseline_level_sum"))), int(sum(v or 0 for v in g("bowling_baseline_level_sum")))
    bo, wo = [v for v in g("batting_baseline_obs_min") if v is not None], [v for v in g("bowling_baseline_obs_min") if v is not None]
    return {
        pre + "batting_balls_with_baseline": bn, pre + "bowling_legal_balls_with_baseline": wn,
        pre + "batting_baseline_level_sum": bl, pre + "bowling_baseline_level_sum": wl,
        pre + "batting_baseline_obs_min": min(bo) if bo else None, pre + "bowling_baseline_obs_min": min(wo) if wo else None,
        pre + "batting_baseline_specificity": round(bl / bn, 2) if bn else None,
        pre + "bowling_baseline_specificity": round(wl / wn, 2) if wn else None,
        pre + "baseline_specificity": round((bl + wl) / (bn + wn), 2) if bn + wn else None,
        pre + "baseline_observations_min": min(bo + wo) if bo + wo else None,
    }


def aggregate_seasons(player_rows):
    groups = defaultdict(list)
    for r in player_rows: groups[(r["player_id"], r["season"], r["team"])].append(r)
    out = []
    for (pid, season, team), rows in groups.items():
        sumf = lambda k: sum(float(x.get(k) or 0) for x in rows)
        bat_runs = sumf("batting_runs"); bat_exp = sumf("batting_expected_runs"); bat_balls = sumf("batting_balls")
        bowl_runs = sumf("bowling_runs_conceded"); bowl_exp = sumf("bowling_expected_runs_conceded"); bowl_balls = sumf("bowling_legal_balls")
        rec = {"player_id": pid, "player": rows[0].get("player"), "season": season, "team": team,
            "matches": len(rows), "batting_innings": sum(bool(x.get("batting_innings")) for x in rows),
            "batting_runs": int(bat_runs), "batting_balls": int(bat_balls), "batting_expected_runs": round(bat_exp, 3),
            "batting_runs_above_expected": round(bat_runs - bat_exp, 3),
            "batting_impact_per_100_balls": round((bat_runs - bat_exp) * 100 / bat_balls, 3) if bat_balls else None,
            "bowling_innings": sum(bool(x.get("bowling_innings")) for x in rows),
            "bowling_legal_balls": int(bowl_balls), "bowling_runs_conceded": int(bowl_runs),
            "bowling_expected_runs_conceded": round(bowl_exp, 3), "bowling_runs_saved": round(bowl_exp - bowl_runs, 3),
            "bowling_wickets": sumf("bowling_wickets"), "expected_bowler_wickets": round(sumf("expected_bowler_wickets"), 4),
            "bowling_wickets_above_expected": round(sumf("bowling_wickets_above_expected"), 4),
            "bowling_dots": sumf("bowling_dots"), "expected_dot_balls": round(sumf("expected_dot_balls"), 3),
            "bowling_dot_balls_above_expected": round(sumf("bowling_dot_balls_above_expected"), 3),
            "impact_matches_with_baseline": sum(bool(x.get("impact_data_coverage")) for x in rows)}
        # ---- Batch 02.1 additions
        rec["matches_without_impact_events"] = sum(not x.get("impact_data_coverage") for x in rows)
        rec.update(_season_diag(rows, ""))
        _write_eligibility(rec, "season", "", rec["batting_balls"], rec["batting_balls_with_baseline"],
                           rec["bowling_legal_balls"], rec["bowling_legal_balls_with_baseline"])
        rec["combined_runs_impact"], rec["combined_runs_impact_components"] = combined_runs(
            rec["batting_runs_above_expected"] if rec["batting_balls_with_baseline"] else None,
            rec["bowling_runs_saved"] if rec["bowling_legal_balls_with_baseline"] else None)
        if rows and "chrono_batting_balls_evaluated" in rows[0]:
            c = "chrono_"
            rec.update(_season_diag(rows, c))
            rec[c + "batting_balls_evaluated"] = int(sumf(c + "batting_balls_evaluated"))
            rec[c + "bowling_legal_balls_evaluated"] = int(sumf(c + "bowling_legal_balls_evaluated"))
            rec[c + "matches_evaluated"] = sum((x.get(c + "batting_balls_evaluated") or 0) + (x.get(c + "bowling_legal_balls_evaluated") or 0) > 0 for x in rows)
            for k, nd in (("batting_expected_runs", 3), ("bowling_expected_runs_conceded", 3), ("expected_bowler_wickets", 4), ("expected_dot_balls", 3),
                          ("batting_runs_above_expected", 3), ("bowling_runs_saved", 3), ("bowling_wickets_above_expected", 4),
                          ("bowling_dot_balls_above_expected", 3)):
                s = _sum_present(rows, c + k)
                rec[c + k] = round(s, nd) if s is not None else None
            eb, el = rec[c + "batting_balls_evaluated"], rec[c + "bowling_legal_balls_evaluated"]
            rec[c + "batting_impact_per_100_balls"] = round(rec[c + "batting_runs_above_expected"] * 100 / eb, 3) if eb and rec[c + "batting_runs_above_expected"] is not None else None
            rec[c + "bowling_impact_per_24_balls"] = round(rec[c + "bowling_runs_saved"] * 24 / el, 3) if el and rec[c + "bowling_runs_saved"] is not None else None
            _write_eligibility(rec, "season", c, rec["batting_balls"], eb, rec["bowling_legal_balls"], el)
            rec[c + "combined_runs_impact"], rec[c + "combined_runs_impact_components"] = combined_runs(
                rec[c + "batting_runs_above_expected"] if eb else None, rec[c + "bowling_runs_saved"] if el else None)
        out.append(rec)
    return out


# ------------------------------------------------------------------ coverage audit and reconciliation
STRUCTURAL_REASONS = {"unused_xi_player", "batted_no_balls_faced", "bowled_no_legal_balls",
                      "batted_no_balls_faced_and_bowled_no_legal_balls"}


def build_coverage_audit(player_rows, orphans=None, sample_size=10):
    """Explain every player-match record without impact.  Nothing here changes any impact value."""
    def summarise(field):
        counts = Counter(r.get(field) for r in player_rows if field in r)
        samples = defaultdict(list)
        for r in player_rows:
            reason = r.get(field)
            if reason not in (None, "covered") and len(samples[reason]) < sample_size:
                samples[reason].append({"match_id": r["match_id"], "player_id": r["player_id"], "player": r.get("player")})
        unexplained = {k: v for k, v in counts.items() if k not in STRUCTURAL_REASONS | {"covered", "covered_partial_baseline"}}
        return {"counts": dict(counts), "samples": dict(samples), "needs_investigation": unexplained}
    audit = {
        "player_match_rows": len(player_rows),
        "retrospective": summarise("impact_coverage_reason"),
        "chronological": summarise("chrono_impact_coverage_reason"),
        "reason_definitions": {
            "covered": "every ball faced and every legal ball bowled found a baseline",
            "covered_partial_baseline": "impact exists but some balls had no baseline (existing impact_data_coverage is True)",
            "unused_xi_player": "in the playing XI but neither batted nor bowled: there is nothing to measure, not a data fault",
            "batted_no_balls_faced": "has a batting record but faced no ball that counts (for example only wides, or run out without facing)",
            "bowled_no_legal_balls": "bowled only wides / no-balls, so there is no legal-ball rate to compare",
            "batted_no_balls_faced_and_bowled_no_legal_balls": "both of the above",
            "no_baseline_sample": "had balls to measure but no context group reached the minimum observations",
            "no_prior_baseline_sample": "chronological only: had balls to measure, but no earlier match supplied enough observations",
        },
    }
    if orphans is not None:
        audit["deliveries_without_player_row"] = {
            "batter_balls": orphans["batter_balls"], "bowler_legal_balls": orphans["bowler_legal_balls"],
            "matches_affected": len(orphans["matches"]),
            "top_player_ids": [{"player_id": p, "deliveries": n} for p, n in orphans["players"].most_common(10)],
            "meaning": "balls bowled or faced by someone who is not in that match's playing-XI list (for example a substitute); "
                       "they are outside player_matches altogether, so they cannot appear as uncovered rows",
        }
    return audit


def _compare(name, pairs, tol, samples):
    """pairs: iterable of (key, reference, value).  Returns one check record."""
    compared = mism = 0; worst = 0.0
    for key, ref, val in pairs:
        compared += 1
        diff = abs((ref or 0) - (val or 0))
        t = tol(key) if callable(tol) else tol
        worst = max(worst, diff)
        if diff > t + 1e-9:
            mism += 1
            if len(samples) < 12:
                samples.append({"check": name, "key": list(key) if isinstance(key, tuple) else key, "reference": ref, "value": val,
                                "abs_diff": round(diff, 6), "tolerance": t})
    return {"name": name, "compared": compared, "mismatches": mism, "max_abs_diff": round(worst, 6), "passed": mism == 0}


def reconcile(player_rows, phase_rows, season_rows):
    """Cross-checks between the three output tables.  Integer counts must match exactly; stored decimals may differ by the
    rounding that was applied when they were written (0.0005 per rounded term):
      phase -> match   expected values   <= 0.0005                      (match value = round(sum of unrounded phase values))
                       chrono expected   <= 0.0005 * (phases + 1)        (chrono phase values are stored rounded)
                       above/saved       <= 0.0005 * (phases + 1)        (each phase rounded, then summed, vs one rounding)
      match -> season  expected values   <= 0.0005 + 1e-9               (season = round(sum of rounded match values))
                       above/saved       <= 0.001 * matches + 0.0005     (match values rounded twice, season once)"""
    checks, samples = [], []
    by_pm = defaultdict(list)
    for x in phase_rows: by_pm[(x["match_id"], x["player_id"])].append(x)
    ints = ["batting_runs", "batting_balls", "bowling_runs_conceded", "bowling_legal_balls", "bowling_wickets", "bowling_dots"]
    for f in ints:
        checks.append(_compare(f"phase->match {f}", (((r["match_id"], r["player_id"]), r.get(f, 0), sum(x[f] for x in by_pm.get((r["match_id"], r["player_id"]), []))) for r in player_rows), 0, samples))
    expected_map = [("batting_expected_runs", "batting_expected_runs", 3), ("bowling_expected_runs_conceded", "bowling_expected_runs", 3),
                    ("expected_bowler_wickets", "bowling_expected_wickets", 4), ("expected_dot_balls", "bowling_expected_dots", 3)]
    for rf, pf, nd in expected_map:
        checks.append(_compare(f"phase->match {rf}", (((r["match_id"], r["player_id"]), r.get(rf), sum(x[pf] for x in by_pm.get((r["match_id"], r["player_id"]), []))) for r in player_rows), 0.5 * 10 ** -nd, samples))
    for f, nd in (("batting_runs_above_expected", 3), ("bowling_runs_saved", 3), ("bowling_wickets_above_expected", 4), ("bowling_dot_balls_above_expected", 3)):
        checks.append(_compare(f"phase->match {f}", (((r["match_id"], r["player_id"]), r.get(f), sum(x[f] for x in by_pm.get((r["match_id"], r["player_id"]), []))) for r in player_rows),
                               lambda k, nd=nd: 0.5 * 10 ** -nd * (len(by_pm.get(k, [])) + 1), samples))
    if player_rows and "chrono_batting_expected_runs" in player_rows[0]:
        # chrono phase values are stored rounded, so summing k rounded phases can differ from one rounding by 0.0005 * (k + 1)
        for rf in ("chrono_batting_expected_runs", "chrono_bowling_expected_runs_conceded"):
            rows_with = [r for r in player_rows if r.get(rf) is not None]
            checks.append(_compare(f"phase->match {rf}", (((r["match_id"], r["player_id"]), r[rf], sum(x.get(rf) or 0 for x in by_pm.get((r["match_id"], r["player_id"]), []))) for r in rows_with),
                                   lambda k: ROUND_TOL * (len(by_pm.get(k, [])) + 1), samples))
    # ---- match -> season
    by_season = defaultdict(list)
    for r in player_rows: by_season[(r["player_id"], r["season"], r["team"])].append(r)
    seasons = {(s["player_id"], s["season"], s["team"]): s for s in season_rows}
    checks.append(_compare("match->season every player-match row is in exactly one season row",
                           [("rows", len(player_rows), sum(s["matches"] for s in season_rows)), ("groups", len(by_season), len(seasons))], 0, samples))
    pairs = lambda f, agg: ((k, agg([x.get(f) or 0 for x in rows]), seasons[k][f]) for k, rows in by_season.items() if k in seasons)
    for f in ["batting_runs", "batting_balls", "bowling_runs_conceded", "bowling_wickets", "bowling_dots"]:
        checks.append(_compare(f"match->season {f}", pairs(f, sum), 0, samples))
    checks.append(_compare("match->season bowling_legal_balls", ((k, sum(x.get("bowling_legal_balls", 0) for x in rows), seasons[k]["bowling_legal_balls"]) for k, rows in by_season.items() if k in seasons), 0, samples))
    checks.append(_compare("match->season batting_innings", ((k, sum(bool(x.get("batting_innings")) for x in rows), seasons[k]["batting_innings"]) for k, rows in by_season.items() if k in seasons), 0, samples))
    for rf, sf, nd in (("batting_expected_runs", "batting_expected_runs", 3), ("bowling_expected_runs_conceded", "bowling_expected_runs_conceded", 3)):
        checks.append(_compare(f"match->season {sf}", pairs(rf, sum), ROUND_TOL + 1e-9, samples))
    for f in ("batting_runs_above_expected", "bowling_runs_saved"):
        checks.append(_compare(f"match->season {f}", ((k, sum((x.get(f) or 0) for x in rows), seasons[k][f] or 0) for k, rows in by_season.items() if k in seasons),
                               lambda k: 0.001 * len(by_season[k]) + 0.0005, samples))
    return {"passed": all(c["passed"] for c in checks), "checks": checks, "mismatch_samples": samples,
            "tolerance_rules": reconcile.__doc__.strip()}


def build_v2(raw_dir: Path, progress_every=50, base_json: Path | None = None):
    if base_json and base_json.exists():
        print(f"[1/4] Loading validated Batch 01 export: {base_json}", flush=True)
        base=json.loads(base_json.read_text(encoding="utf-8"))
        if base.get("meta", {}).get("errors", 0) != 0:
            raise ValueError("Batch 01 export contains parsing errors; regenerate and validate it first.")
    else:
        print("[1/4] Running validated Batch 01 extraction...", flush=True)
        base=build_batch01(raw_dir)
        print(f"[1/4] Batch 01 parsed {base['meta']['parsed_matches']:,} matches; errors={base['meta']['errors']}", flush=True)
    raw_count = len(list(raw_dir.glob("*.yaml")))
    if base.get("meta", {}).get("raw_files") != raw_count:
        raise ValueError(f"Batch 01 export/raw data mismatch: export has {base.get('meta', {}).get('raw_files')} files, current raw folder has {raw_count}.")
    if base.get("meta", {}).get("parsed_matches") != len(base.get("matches", [])):
        raise ValueError("Batch 01 export is incomplete: parsed_matches does not match the matches array length.")
    print("[2/4] Extracting ball-by-ball pre-delivery context...", flush=True)
    deliveries=extract_delivery_rows(raw_dir,base["matches"],progress_every)
    print(f"[2/4] Extracted {len(deliveries):,} deliveries",flush=True)
    print("[3/4] Building leave-one-match-out expected-performance baselines...",flush=True)
    grouped,per_match=aggregate_baselines(deliveries)
    orphans={}
    phase_rows=enrich_player_rows(base["player_matches"],deliveries,grouped,per_match,audit=orphans)
    season_rows=aggregate_seasons(base["player_matches"])
    coverage_audit=build_coverage_audit(base["player_matches"],orphans)
    reconciliation=reconcile(base["player_matches"],phase_rows,season_rows)
    print("[4/4] Aggregated player-match, phase and player-season impact...",flush=True)
    covered = sum(bool(r.get("impact_data_coverage")) for r in base["player_matches"])
    chrono_covered = sum(bool(r.get("chrono_impact_data_coverage")) for r in base["player_matches"])
    base["meta"].update({"pipeline_version":"2.1","delivery_rows":len(deliveries),
        "player_season_rows":len(season_rows),"player_phase_rows":len(phase_rows),
        "impact_coverage_player_match_rows":covered,
        "impact_coverage_pct":round(covered * 100 / len(base["player_matches"]), 2) if base["player_matches"] else 0.0,
        "baseline_method":"Leave-one-match-out historical context baselines; hierarchical fallback",
        "baseline_min_observations":MIN_GROUP_BALLS,
        "chrono_impact_coverage_player_match_rows":chrono_covered,
        "chrono_impact_coverage_pct":round(chrono_covered * 100 / len(base["player_matches"]), 2) if base["player_matches"] else 0.0,
        "reconciliation_passed":reconciliation["passed"],
        "interpretation":"Context-adjusted descriptive contribution; not causal attribution, player skill certainty, or win-probability added."})
    base["player_phase_impact"]=phase_rows
    base["player_seasons"]=season_rows
    base["coverage_audit"]=coverage_audit
    base["reconciliation"]=reconciliation
    base["methodology"]={
        "batting_runs_above_expected":"Batter runs minus the sum of historical expected batter runs per ball faced, matched by innings, phase, wickets, current run-rate band and chase required-rate band where sample size permits.",
        "bowling_runs_saved":"Historical expected bowler runs per legal ball multiplied by legal balls, minus actual bowler-charged runs.",
        "bowling_wickets_above_expected":"Actual bowler-credited wickets minus historical expected bowler wickets for the same delivery contexts.",
        "bowling_dot_balls_above_expected":"Actual legal dot balls minus expected legal dot balls from historical context baseline.",
        "leakage_control":"Each match is excluded from its own expected-performance baseline.",
        "fallback":"If the most specific context has fewer than 30 observations, broader context groups are tried; baseline_specificity indicates average fallback level (0 is most specific).",
        "baseline_modes":{
            "retrospective":"Fields without a prefix. Reference data = every OTHER match in the dataset, past AND future (leave-one-match-out). Descriptive and retrospective only: later seasons inform earlier ones, and scoring rates drift across seasons, so it is not a chronological evaluation.",
            "chronological":"Fields prefixed chrono_. Reference data = matches on strictly earlier dates only (same-day matches never inform each other). Early matches have little or no prior data: impact is then null, never zero."},
        "leakage_control_scope":"The existing leakage_control statement only covers a match contributing to its own baseline. It does NOT prevent future matches from entering the retrospective baseline; use the chrono_ fields for chronological evaluation.",
        "baseline_specificity_note":"Average fallback level over every batting ball and bowling legal ball that found a baseline (batting and bowling lookups are pooled; the wicket and dot-ball lookups are not counted). Per-discipline values are in batting_baseline_specificity and bowling_baseline_specificity.",
        "uncovered_rows_note":"Existing impact fields hold 0.0 for records with nothing to measure (they are NOT 'exactly as expected'). Filter on impact_data_coverage, or use impact_coverage_reason, before averaging. The chrono_ fields use null instead.",
        "eligibility_policy":{"thresholds":ELIGIBILITY,"min_baseline_coverage":MIN_BASELINE_COVERAGE,
            "meaning":"*_eligible is True when the balls that carry a baseline reach the threshold and cover at least min_baseline_coverage of the record's balls. Records are never removed; raw metrics stay available.",
            "reasons":["eligible","no_balls","no_baseline","below_min_sample","baseline_coverage_low"]},
        "combined_runs_impact":"batting_runs_above_expected + bowling_runs_saved, each only when that discipline has a baseline. Different deliveries are involved (own balls faced vs own balls bowled), so nothing is counted twice. Wickets and dot balls are deliberately excluded (dots are already inside runs saved; wickets are another unit). combined_runs_impact_components says which parts were present.",
        "reconciliation":"See the reconciliation block: phase totals vs player-match totals and player-match totals vs player-season totals, with the rounding tolerance used.",
        "limitations":["No fielding run-saving attribution.","No batter-vs-bowler matchup skill model.","No win-probability added or causal attribution.","Cricsheet delivery data does not include ball tracking, pitch conditions, contracts, injuries or auction prices."]}
    return base


def main():
    p=argparse.ArgumentParser(description="Build Player Impact Batch 02 batting and bowling contributions")
    p.add_argument("--raw",type=Path,default=Path("data/raw"))
    p.add_argument("--out",type=Path,default=Path("dashboard/public/data/player_impact_v2.json"))
    p.add_argument("--progress-every",type=int,default=50)
    p.add_argument("--strict",action="store_true",help="exit with code 2 if any reconciliation check fails")
    p.add_argument("--base-json",type=Path,default=Path("dashboard/public/data/player_impact.json"),
                   help="Validated Batch 01 export to reuse; avoids reparsing YAML for match/player tables")
    args=p.parse_args()
    payload=build_v2(args.raw,args.progress_every,args.base_json)
    args.out.parent.mkdir(parents=True,exist_ok=True)
    temp=args.out.with_suffix(args.out.suffix+".tmp")
    temp.write_text(json.dumps(payload,ensure_ascii=False),encoding="utf-8")
    temp.replace(args.out)
    print(json.dumps(payload["meta"],indent=2),flush=True)
    print("Coverage reasons (retrospective):",json.dumps(payload["coverage_audit"]["retrospective"]["counts"]),flush=True)
    print("Coverage reasons (chronological):",json.dumps(payload["coverage_audit"]["chronological"]["counts"]),flush=True)
    bad=[c for c in payload["reconciliation"]["checks"] if not c["passed"]]
    print(f"Reconciliation: {len(payload['reconciliation']['checks'])-len(bad)}/{len(payload['reconciliation']['checks'])} checks passed",flush=True)
    for c in bad: print("  FAILED:",c["name"],c["mismatches"],"mismatches, max diff",c["max_abs_diff"],flush=True)
    print(f"Exported: {args.out}",flush=True)
    if args.strict and bad: sys.exit(2)

if __name__=="__main__": main()
