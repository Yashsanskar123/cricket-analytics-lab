from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from player_impact_v2_pipeline import aggregate_baselines, expected_rate, make_context


def delivery(match_id, batter_runs=0, bowler_runs=0, wickets=0, dot=False):
    return {
        "match_id": match_id,
        "context": make_context(1, "powerplay", 0, 0, 0, None),
        "batter_ball": True,
        "batter_runs": batter_runs,
        "legal_ball": True,
        "bowler_runs": bowler_runs,
        "bowler_wickets": wickets,
        "dot_ball": dot,
    }


def test_leave_one_match_out_batting_baseline():
    rows = [delivery("A", batter_runs=4, bowler_runs=1) for _ in range(40)]
    rows += [delivery("B", batter_runs=2, bowler_runs=3) for _ in range(40)]
    grouped, per_match = aggregate_baselines(rows)
    context = rows[0]["context"]
    rate_a, level_a, n_a = expected_rate(context, "A", 0, grouped, per_match)
    rate_b, level_b, n_b = expected_rate(context, "B", 0, grouped, per_match)
    assert rate_a == 2.0
    assert rate_b == 4.0
    assert n_a == 40 and n_b == 40
    assert level_a == 0 and level_b == 0


def test_bowling_baseline_is_separate_from_batting_baseline():
    rows = [delivery("A", batter_runs=4, bowler_runs=1) for _ in range(40)]
    rows += [delivery("B", batter_runs=2, bowler_runs=3) for _ in range(40)]
    grouped, per_match = aggregate_baselines(rows)
    context = rows[0]["context"]
    bat_rate, _, _ = expected_rate(context, "A", 0, grouped, per_match)
    bowl_rate, _, _ = expected_rate(context, "A", 1, grouped, per_match)
    assert bat_rate == 2.0
    assert bowl_rate == 3.0
    assert bat_rate != bowl_rate


def test_insufficient_leave_one_match_out_sample_returns_none():
    rows = [delivery("A", batter_runs=1) for _ in range(20)]
    grouped, per_match = aggregate_baselines(rows)
    rate, level, observations = expected_rate(rows[0]["context"], "A", 0, grouped, per_match)
    assert rate is None
    assert level is None
    assert observations == 0


def test_context_bands_are_deterministic():
    c = make_context(2, "death", 7, 120, 90, 180)
    assert c["innings"] == 2
    assert c["phase"] == "death"
    assert c["wickets_band"] == "6+"
    assert c["run_rate_band"] == "8plus"
    assert c["required_rate_band"] == "12plus"


# =====================================================================================================================
# Batch 02.1 tests: coverage audit, chronological baseline, diagnostics, eligibility, combined contribution, reconciliation
# =====================================================================================================================
import copy
import pytest
import player_impact_v2_pipeline as v2
from player_impact_v2_pipeline import (
    aggregate_seasons, build_coverage_audit, chronological_phase, combined_runs, coverage_reason, eligibility,
    enrich_player_rows, expected_rate_prior, new_baselines, add_delivery, reconcile,
)

CTX = make_context(1, "powerplay", 0, 0, 0, None)


def dlv(match, date, batter, bowler, runs=1, bowler_runs=None, legal=True, batter_ball=True, wk=0, ctx=CTX):
    """One delivery row, shaped like extract_delivery_rows output."""
    br = runs if bowler_runs is None else bowler_runs
    return {"match_id": match, "season": int(date[:4]), "date": date, "innings": ctx["innings"], "phase": ctx["phase"],
            "batter_id": batter, "bowler_id": bowler, "batter_runs": runs, "batter_ball": batter_ball,
            "bowler_runs": br, "legal_ball": legal, "bowler_wickets": wk,
            "dot_ball": runs == 0 and br == 0 and legal, "context": ctx}


def player_rows_from(deliveries):
    """Player-match rows built the way Batch 01 builds them (totals come from the deliveries themselves)."""
    rows = {}
    def row(m, d, pid):
        if (m, pid) not in rows:
            rows[(m, pid)] = {"match_id": m, "date": d, "season": int(d[:4]), "player_id": pid, "player": pid, "team": "T",
                              "batting_innings": False, "batting_runs": 0, "batting_balls": 0, "bowling_innings": False,
                              "bowling_legal_balls": 0, "bowling_runs_conceded": 0, "bowling_wickets": 0, "bowling_dots": 0}
        return rows[(m, pid)]
    for r in deliveries:
        b = row(r["match_id"], r["date"], r["batter_id"]); b["batting_innings"] = True
        b["batting_runs"] += r["batter_runs"]; b["batting_balls"] += int(r["batter_ball"])
        w = row(r["match_id"], r["date"], r["bowler_id"]); w["bowling_innings"] = True
        w["bowling_runs_conceded"] += r["bowler_runs"]; w["bowling_wickets"] += r["bowler_wickets"]
        w["bowling_legal_balls"] += int(r["legal_ball"]); w["bowling_dots"] += int(r["legal_ball"] and r["dot_ball"])
    return list(rows.values())


def run(deliveries, extra_rows=(), drop=()):
    rows = [r for r in player_rows_from(deliveries) if r["player_id"] not in drop] + list(extra_rows)
    grouped, per_match = aggregate_baselines(deliveries)
    audit = {}
    phase = enrich_player_rows(rows, deliveries, grouped, per_match, audit=audit)
    return rows, phase, aggregate_seasons(rows), audit


def get(rows, match, pid):
    return next(r for r in rows if r["match_id"] == match and r["player_id"] == pid)


def bench(match="M3", date="2012-04-01", pid="bench"):
    """A player in the XI who never batted or bowled."""
    return {"match_id": match, "date": date, "season": int(date[:4]), "player_id": pid, "player": pid, "team": "T",
            "batting_innings": False, "batting_runs": 0, "batting_balls": 0, "bowling_innings": False,
            "bowling_legal_balls": 0, "bowling_runs_conceded": 0, "bowling_wickets": 0, "bowling_dots": 0}


def scenario():
    """Two donor matches fix the baseline at 2.0 runs per ball (both batting and bowling); M3 holds every player type."""
    ds = [dlv("M1", "2010-04-01", "d1", "w1", runs=1) for _ in range(40)]
    ds += [dlv("M2", "2011-04-01", "d2", "w2", runs=3) for _ in range(40)]
    ds += [dlv("M3", "2012-04-01", "bat1", "bowl1", runs=3) for _ in range(12)]     # bat1 batting-only, bowl1 bowling-only
    ds += [dlv("M3", "2012-04-01", "ar", "oppB", runs=4) for _ in range(12)]        # the all-rounder bats ...
    ds += [dlv("M3", "2012-04-01", "oppX", "ar", runs=1) for _ in range(12)]        # ... and bowls
    ds += [dlv("M3", "2012-04-01", "zb", "wideB", runs=0, bowler_runs=1, legal=False, batter_ball=False) for _ in range(2)]
    return ds


# ---------------------------------------------------------------- player types
def test_batting_only_player():
    rows, phase, seasons, _ = run(scenario())
    r = get(rows, "M3", "bat1")
    assert r["batting_balls"] == 12 and r["bowling_legal_balls"] == 0
    assert r["batting_expected_runs"] == 24.0 and r["batting_runs_above_expected"] == 12.0      # 36 runs - 12 balls x 2.0
    assert r["batting_balls_with_baseline"] == 12 and r["bowling_legal_balls_with_baseline"] == 0
    assert r["impact_coverage_reason"] == "covered"
    assert r["combined_runs_impact"] == 12.0 and r["combined_runs_impact_components"] == "batting"
    assert r["batting_eligible"] is True and r["bowling_eligible"] is False and r["bowling_eligibility"] == "no_balls"


def test_bowling_only_player():
    rows, *_ = run(scenario())
    r = get(rows, "M3", "bowl1")
    assert r["bowling_legal_balls"] == 12 and r["batting_balls"] == 0
    assert r["bowling_expected_runs_conceded"] == 24.0 and r["bowling_runs_saved"] == -12.0     # 12 balls x 2.0 - 36 conceded
    assert r["combined_runs_impact"] == -12.0 and r["combined_runs_impact_components"] == "bowling"
    assert r["bowling_eligible"] is True and r["batting_eligible"] is False and r["batting_eligibility"] == "no_balls"


def test_all_rounder_combines_without_double_counting():
    rows, phase, *_ = run(scenario())
    r = get(rows, "M3", "ar")
    assert r["batting_balls"] == 12 and r["bowling_legal_balls"] == 12          # own batting balls are not also bowling balls
    assert r["batting_runs_above_expected"] == 24.0                              # 48 runs - 24
    assert r["bowling_runs_saved"] == 12.0                                       # 24 - 12 conceded
    assert r["combined_runs_impact"] == 36.0 and r["combined_runs_impact_components"] == "both"
    assert r["combined_runs_impact"] == r["batting_runs_above_expected"] + r["bowling_runs_saved"]
    ph = [x for x in phase if x["match_id"] == "M3" and x["player_id"] == "ar"]
    assert sum(x["combined_runs_impact"] for x in ph) == pytest.approx(r["combined_runs_impact"], abs=1e-9)
    # wickets and dot balls are not part of the combined figure
    assert "wicket" not in r["combined_runs_impact_components"]


def test_unused_xi_player_is_kept_and_explained():
    rows, phase, seasons, _ = run(scenario(), extra_rows=[bench()])
    r = get(rows, "M3", "bench")
    assert r["impact_data_coverage"] is False and r["impact_coverage_reason"] == "unused_xi_player"
    assert r["combined_runs_impact"] is None and r["combined_runs_impact_components"] == "none"
    assert r["batting_eligibility"] == "no_balls" and r["bowling_eligibility"] == "no_balls"
    assert r["batting_runs"] == 0 and r["bowling_legal_balls"] == 0                  # raw metrics still present
    assert len(rows) == len(player_rows_from(scenario())) + 1                       # nothing removed
    assert any(s["player_id"] == "bench" and s["matches"] == 1 and s["matches_without_impact_events"] == 1 for s in seasons)
    assert not [x for x in phase if x["player_id"] == "bench"]                       # no events, so no phase rows


def test_zero_ball_records():
    ds = scenario() + [dlv("M3", "2012-04-01", "oppX", "wideB2", runs=0, bowler_runs=1, legal=False, batter_ball=False)]
    rows, *_ = run(ds)
    zb = get(rows, "M3", "zb")                              # faced only wides: has a batting record, zero balls
    assert zb["batting_innings"] is True and zb["batting_balls"] == 0
    assert zb["impact_coverage_reason"] == "batted_no_balls_faced" and zb["batting_eligibility"] == "no_balls"
    assert zb["batting_runs"] == 0 and "batting_runs_above_expected" in zb          # raw metric present, impact not invented
    assert zb["chrono_batting_runs_above_expected"] is None and zb["chrono_batting_impact_per_100_balls"] is None
    wb = get(rows, "M3", "wideB")                           # bowled only wides: no legal balls
    assert wb["bowling_innings"] is True and wb["bowling_legal_balls"] == 0 and wb["bowling_runs_conceded"] == 2
    assert wb["impact_coverage_reason"] == "bowled_no_legal_balls" and wb["bowling_eligibility"] == "no_balls"
    assert wb["bowling_impact_per_24_balls"] is None


# ---------------------------------------------------------------- missing baselines and small samples
def test_missing_baseline_is_not_invented():
    ds = [dlv("M1", "2010-04-01", "a", "b", runs=2) for _ in range(20)]                    # only 20 balls anywhere: below the 30 minimum
    rows, *_ = run(ds)
    a = get(rows, "M1", "a"); b = get(rows, "M1", "b")
    for r, disc in ((a, "batting"), (b, "bowling")):
        assert r["impact_data_coverage"] is False and r["impact_coverage_reason"] == "no_baseline_sample"
        assert r["chrono_impact_data_coverage"] is False and r["chrono_impact_coverage_reason"] == "no_baseline_sample"
        assert r[disc + "_eligibility"] == "no_baseline" and r[disc + "_eligible"] is False
        assert r["baseline_observations_min"] == 0 and r["baseline_specificity"] is None      # legacy 0 kept, new key is null
    assert a["chrono_batting_expected_runs"] is None and a["chrono_batting_runs_above_expected"] is None
    assert b["chrono_bowling_runs_saved"] is None and a["combined_runs_impact"] is None


def test_insufficient_sample_is_flagged_not_dropped():
    ds = scenario() + [dlv("M3", "2012-04-01", "short", "oppY", runs=1) for _ in range(5)]
    rows, _, seasons, _ = run(ds)
    r = get(rows, "M3", "short")
    assert r["impact_data_coverage"] is True and r["batting_balls_with_baseline"] == 5
    assert r["batting_eligible"] is False and r["batting_eligibility"] == "below_min_sample"
    assert r["batting_runs_above_expected"] == -5.0                                       # raw value is still there: 5 - 5 x 2.0
    s = next(x for x in seasons if x["player_id"] == "short")
    assert s["batting_eligible"] is False and s["batting_eligibility"] == "below_min_sample" and s["batting_balls"] == 5


def test_season_level_eligibility_uses_its_own_threshold():
    ds = [dlv("M1", "2010-04-01", "d1", "w1", runs=1) for _ in range(40)] + [dlv("M2", "2011-04-01", "d2", "w2", runs=3) for _ in range(40)]
    for i in range(9):                                       # 9 x 12 = 108 balls in one season, 12 per match
        ds += [dlv(f"V{i}", f"2012-04-0{i + 1}", "vet", "vb", runs=2) for _ in range(12)]
    rows, _, seasons, _ = run(ds)
    s = next(x for x in seasons if x["player_id"] == "vet")
    assert s["batting_balls"] == 108 and s["batting_balls_with_baseline"] == 108
    assert s["batting_eligible"] is True and get(rows, "V0", "vet")["batting_eligible"] is True
    two = [dlv("M1", "2010-04-01", "d1", "w1", runs=1) for _ in range(40)] + [dlv("M2", "2011-04-01", "d2", "w2", runs=3) for _ in range(40)]
    two += [dlv("V0", "2012-04-01", "vet", "vb", runs=2) for _ in range(12)]
    _, _, s2, _ = run(two)
    assert next(x for x in s2 if x["player_id"] == "vet")["batting_eligibility"] == "below_min_sample"   # 12 balls < 100


def test_eligibility_boundaries():
    assert eligibility(0, 0, 10) == (False, "no_balls")
    assert eligibility(20, 0, 10) == (False, "no_baseline")
    assert eligibility(9, 9, 10) == (False, "below_min_sample")
    assert eligibility(10, 10, 10) == (True, "eligible")                  # exactly at the threshold
    assert eligibility(100, 89, 10) == (False, "baseline_coverage_low")   # 89% < 90%
    assert eligibility(100, 90, 10) == (True, "eligible")


def test_combined_runs_cases():
    assert combined_runs(5.0, -2.0) == (3.0, "both")
    assert combined_runs(5.0, None) == (5.0, "batting")
    assert combined_runs(None, -2.5) == (-2.5, "bowling")
    assert combined_runs(None, None) == (None, "none")
    assert combined_runs(0.0, None) == (0.0, "batting")                   # a real zero is not the same as missing


# ---------------------------------------------------------------- chronological baseline
def chrono_ds(d3_runs=5):
    return ([dlv("M1", "2010-04-01", "a1", "b1", runs=1) for _ in range(40)] +
            [dlv("M2", "2011-04-01", "a2", "b2", runs=3) for _ in range(40)] +
            [dlv("M3", "2012-04-01", "a3", "b3", runs=d3_runs) for _ in range(40)])


def test_chronological_baseline_uses_only_earlier_matches():
    rows, *_ = run(chrono_ds())
    a1, a2, a3 = (get(rows, m, p) for m, p in (("M1", "a1"), ("M2", "a2"), ("M3", "a3")))
    assert a1["chrono_batting_expected_runs"] is None                       # first date: nothing earlier
    assert a1["chrono_impact_coverage_reason"] == "no_prior_baseline_sample" and a1["impact_coverage_reason"] == "covered"
    assert a2["chrono_batting_expected_runs"] == 40.0                       # only M1 (1 run per ball)
    assert a3["chrono_batting_expected_runs"] == 80.0                       # M1 + M2 = 2.0 per ball
    assert a3["chrono_batting_runs_above_expected"] == 120.0                # 200 - 80
    assert get(rows, "M2", "b2")["chrono_bowling_runs_saved"] == -80.0      # 40 expected - 120 conceded
    # the retrospective baseline (leave-one-match-out) borrows from the future
    assert a1["batting_expected_runs"] == 160.0                             # (M2 + M3) 4.0 per ball, both later than M1
    assert a2["batting_expected_runs"] == 120.0                             # (M1 + M3) 3.0 per ball


def test_future_matches_change_retrospective_but_not_chronological():
    base, *_ = run(chrono_ds(d3_runs=5))
    changed, *_ = run(chrono_ds(d3_runs=100))
    a2b, a2c = get(base, "M2", "a2"), get(changed, "M2", "a2")
    assert a2b["chrono_batting_expected_runs"] == a2c["chrono_batting_expected_runs"] == 40.0       # unaffected by a later match
    assert a2b["batting_expected_runs"] != a2c["batting_expected_runs"]                             # retrospective moved
    assert a2c["batting_expected_runs"] == 2020.0                                                   # (40 + 4000) / 80 x 40


def test_same_date_matches_do_not_inform_each_other():
    ds = ([dlv("M1", "2010-04-01", "a1", "b1", runs=1) for _ in range(40)] +
          [dlv("M2a", "2011-04-01", "a2", "b2", runs=3) for _ in range(40)] +
          [dlv("M2b", "2011-04-01", "a2x", "b2x", runs=7) for _ in range(40)])
    rows, *_ = run(ds)
    assert get(rows, "M2a", "a2")["chrono_batting_expected_runs"] == 40.0
    assert get(rows, "M2b", "a2x")["chrono_batting_expected_runs"] == 40.0       # not 3.0 x 40, not 4.0 x 40
    assert get(rows, "M2a", "a2")["batting_expected_runs"] == pytest.approx(4.0 * 40)   # retrospective sees M1 and M2b: (40 + 280) / 80


def test_previous_day_counts_and_prior_threshold_is_respected():
    ds = [dlv("M1", "2010-04-01", "a1", "b1", runs=1) for _ in range(25)] + [dlv("M2", "2010-04-02", "a2", "b2", runs=1) for _ in range(10)]
    rows, *_ = run(ds)
    assert get(rows, "M2", "a2")["chrono_batting_expected_runs"] is None            # 25 prior balls < 30
    ds2 = [dlv("M1", "2010-04-01", "a1", "b1", runs=1) for _ in range(30)] + [dlv("M2", "2010-04-02", "a2", "b2", runs=1) for _ in range(10)]
    rows2, *_ = run(ds2)
    assert get(rows2, "M2", "a2")["chrono_batting_expected_runs"] == 10.0           # exactly 30 prior balls is enough


def test_expected_rate_prior_falls_back_to_broader_context():
    cum = new_baselines()
    broad = make_context(1, "powerplay", 0, 0, 0, None)
    for _ in range(40): add_delivery(cum, dlv("M1", "2010-04-01", "a", "b", runs=2, ctx=broad))
    rare = make_context(1, "powerplay", 7, 0, 0, None)                              # different wickets band: level 0-1 empty
    rate, level, n = expected_rate_prior(rare, 0, cum)
    assert rate == 2.0 and level == 3 and n == 40.0                                  # first populated level is (innings, phase)
    assert expected_rate_prior(rare, 0, new_baselines()) == (None, None, 0)


def test_chronological_pass_requires_dates():
    d = dlv("M1", "2010-04-01", "a", "b"); del d["date"]
    with pytest.raises(ValueError):
        chronological_phase({}, [d])


def test_retrospective_values_still_match_batch02_formula():
    ds = scenario()
    grouped, per_match = aggregate_baselines(ds)
    rows, *_ = run(ds)
    r = get(rows, "M3", "bat1")
    manual = sum(expected_rate(x["context"], x["match_id"], 0, grouped, per_match)[0] for x in ds
                 if x["match_id"] == "M3" and x["batter_id"] == "bat1" and x["batter_ball"])
    assert r["batting_expected_runs"] == round(manual, 3)
    assert r["baseline_specificity"] == 0.0 and r["baseline_observations_min"] == 80


# ---------------------------------------------------------------- diagnostics carried into phase and season rows
def test_diagnostics_reach_phase_and_season_rows():
    rows, phase, seasons, _ = run(scenario())
    ph = next(x for x in phase if x["match_id"] == "M3" and x["player_id"] == "bat1")
    assert ph["batting_balls_with_baseline"] == 12 and ph["batting_baseline_specificity"] == 0.0 and ph["batting_baseline_obs_min"] == 80
    assert ph["baseline_specificity"] == 0.0 and ph["batting_eligible"] is True and ph["bowling_eligibility"] == "no_balls"
    assert ph["chrono_batting_expected_runs"] == 24.0
    s = next(x for x in seasons if x["player_id"] == "bat1")
    assert s["batting_balls_with_baseline"] == 12 and s["batting_baseline_specificity"] == 0.0 and s["baseline_observations_min"] == 80
    assert s["chrono_batting_balls_evaluated"] == 12 and s["chrono_batting_runs_above_expected"] == 12.0
    assert s["combined_runs_impact"] == 12.0


def test_season_specificity_is_weighted_by_balls():
    ds = [dlv("M1", "2010-04-01", "d1", "w1", runs=1) for _ in range(40)] + [dlv("M2", "2011-04-01", "d2", "w2", runs=3) for _ in range(40)]
    ds += [dlv("A", "2012-04-01", "p", "x", runs=2) for _ in range(12)]                                          # level 0 baseline
    far = make_context(2, "death", 7, 120, 90, 180)                                                              # no donor shares this context: falls to level 5
    ds += [dlv("B", "2012-04-02", "p", "y", runs=2, ctx=far) for _ in range(24)]
    rows, _, seasons, _ = run(ds)
    s = next(x for x in seasons if x["player_id"] == "p")
    assert get(rows, "A", "p")["baseline_specificity"] == 0.0 and get(rows, "B", "p")["baseline_specificity"] == 5.0
    assert s["batting_baseline_specificity"] == pytest.approx(round(5 * 24 / 36, 2))        # ball-weighted 3.33, not the 2.5 mean of two rows


# ---------------------------------------------------------------- coverage audit
def test_coverage_audit_accounts_for_every_row():
    ds = scenario() + [dlv("M3", "2012-04-01", "oppX", "lone", runs=0, bowler_runs=1, legal=False, batter_ball=False)]
    rows, _, _, audit = run(ds, extra_rows=[bench()])
    a = build_coverage_audit(rows, audit)
    assert sum(a["retrospective"]["counts"].values()) == len(rows) == a["player_match_rows"]
    assert a["retrospective"]["counts"]["unused_xi_player"] == 1
    assert a["retrospective"]["counts"]["bowled_no_legal_balls"] >= 1 and a["retrospective"]["needs_investigation"] == {}
    assert all(s["player_id"] for lst in a["retrospective"]["samples"].values() for s in lst)
    assert sum(a["chronological"]["counts"].values()) == len(rows)
    assert coverage_reason({"batting_balls": 3, "bowling_legal_balls": 0}, 3, 0) == "covered"
    assert coverage_reason({"batting_balls": 3, "bowling_legal_balls": 0}, 2, 0) == "covered_partial_baseline"


def test_deliveries_without_a_player_row_are_counted_not_hidden():
    ds = scenario() + [dlv("M3", "2012-04-01", "ghost", "bowl1", runs=1) for _ in range(4)]
    rows, _, _, audit = run(ds, drop={"ghost"})
    assert audit["batter_balls"] == 4 and "M3" in audit["matches"] and audit["players"]["ghost"] == 4
    assert build_coverage_audit(rows, audit)["deliveries_without_player_row"]["batter_balls"] == 4


# ---------------------------------------------------------------- reconciliation and rounding tolerances
def fractional(n_matches=6):
    """Baselines of 10/37 runs per ball: expected values are long decimals, so every stored number is rounded."""
    ds = []
    for m, d in (("M1", "2010-04-01"), ("M2", "2011-04-01")):
        ds += [dlv(m, d, "d" + m, "w" + m, runs=1 if i < 10 else 0) for i in range(37)]
    for i in range(n_matches):
        ds += [dlv(f"V{i}", f"2012-04-0{i + 1}", "vet", "vb", runs=(i + j) % 5) for j in range(13)]
        ds += [dlv(f"V{i}", f"2012-04-0{i + 1}", "oth", "vet", runs=(i + j) % 3) for j in range(7)]
    return ds


def test_reconciliation_passes_on_rounded_values():
    rows, phase, seasons, _ = run(fractional())
    r = reconcile(rows, phase, seasons)
    assert r["passed"] is True, [c for c in r["checks"] if not c["passed"]]
    assert {c["name"] for c in r["checks"]} >= {"phase->match batting_runs", "match->season batting_runs", "phase->match batting_expected_runs"}
    assert all(c["compared"] > 0 for c in r["checks"])
    assert any(abs(x["batting_expected_runs"] * 1000 - round(x["batting_expected_runs"] * 1000)) > 1e-6 for x in phase)   # phase values really are unrounded


def test_reconciliation_tolerance_edges():
    rows, phase, seasons, _ = run(fractional())
    ok = reconcile(rows, phase, seasons)
    assert ok["passed"]
    p = copy.deepcopy(phase); p[0]["batting_expected_runs"] += 0.00001                # far inside one rounding step (stored match values are already rounded)
    assert reconcile(rows, p, seasons)["passed"]
    p = copy.deepcopy(phase); p[0]["batting_expected_runs"] += 0.002                  # outside it
    bad = reconcile(rows, p, seasons)
    assert not bad["passed"] and bad["mismatch_samples"][0]["tolerance"] == 0.0005
    p = copy.deepcopy(phase); p[0]["batting_balls"] += 1                              # integers must match exactly
    assert not reconcile(rows, p, seasons)["passed"]
    s = copy.deepcopy(seasons); s[0]["batting_expected_runs"] += 0.00001
    assert reconcile(rows, phase, s)["passed"]
    s = copy.deepcopy(seasons); s[0]["batting_expected_runs"] += 0.002
    assert not reconcile(rows, phase, s)["passed"]
    s = copy.deepcopy(seasons); s[0]["batting_runs"] += 1
    assert not reconcile(rows, phase, s)["passed"]


def test_reconciliation_detects_lost_rows():
    rows, phase, seasons, _ = run(fractional())
    assert not reconcile(rows, phase, seasons[1:])["passed"]                         # a season row went missing
    assert not reconcile(rows, [x for x in phase if x["player_id"] != "vet"], seasons)["passed"]

# ---------------------------------------------------------------- regression: illegal-delivery bowler wicket credit (phase aggregation)
def test_stumping_off_wide_credited_to_bowler_phase():
    # donor matches establish baselines; target has a stumping off a wide (illegal) and a legal bowled wicket
    ctx = make_context(1, "middle", 2, 60, 60, None)
    ds = [dlv("D1", "2010-04-01", "bd1", "bw1", runs=1, ctx=ctx) for _ in range(40)]
    ds += [dlv("D2", "2011-04-01", "bd2", "bw2", runs=1, wk=0, ctx=ctx) for _ in range(40)]
    ds += [dlv("M1", "2012-04-01", "bat", "bowl", runs=0, bowler_runs=0, legal=True, wk=1, ctx=ctx)]                 # legal bowled
    ds += [dlv("M1", "2012-04-01", "bat", "bowl", runs=0, bowler_runs=1, legal=False, batter_ball=False, wk=1, ctx=ctx)]  # stumping off wide
    rows, phase, seasons, _ = run(ds)
    m = get(rows, "M1", "bowl")
    assert m["bowling_wickets"] == 2
    ph = [x for x in phase if x["match_id"] == "M1" and x["player_id"] == "bowl"]
    assert sum(x["bowling_wickets"] for x in ph) == 2
    rec = reconcile(rows, phase, seasons)
    assert rec["passed"], [c for c in rec["checks"] if not c["passed"]]
    bw = next(c for c in rec["checks"] if c["name"] == "phase->match bowling_wickets")
    assert bw["mismatches"] == 0 and bw["max_abs_diff"] == 0


def test_run_out_on_illegal_delivery_not_credited_to_bowler():
    # run out is not a bowler wicket in Batch 01 parsing (bowler_wickets would be 0); illegal delivery must not create credit
    ctx = make_context(1, "middle", 2, 60, 60, None)
    ds = [dlv("D1", "2010-04-01", "bd1", "bw1", runs=1, ctx=ctx) for _ in range(40)]
    ds += [dlv("D2", "2011-04-01", "bd2", "bw2", runs=1, ctx=ctx) for _ in range(40)]
    ds += [dlv("M1", "2012-04-01", "bat", "bowl", runs=0, bowler_runs=1, legal=False, batter_ball=False, wk=0, ctx=ctx)]  # run out off wide: not bowler-credited
    rows, phase, _, _ = run(ds)
    m = get(rows, "M1", "bowl")
    assert m["bowling_wickets"] == 0
    ph = [x for x in phase if x["match_id"] == "M1" and x["player_id"] == "bowl"]
    assert sum(x.get("bowling_wickets", 0) for x in ph) == 0


def test_expected_wickets_and_dots_restricted_to_legal_deliveries():
    # donors: 40 legal balls with 1 wicket every 4 balls -> baseline wicket rate 0.25 per legal ball, dot rate deterministic
    ctx = make_context(1, "powerplay", 0, 0, 0, None)
    ds = [dlv("D1", "2010-04-01", "bd1", "bw1", runs=0, bowler_runs=0, legal=True, wk=1, ctx=ctx) for _ in range(10)]
    ds += [dlv("D1", "2010-04-01", "bd1", "bw1", runs=1, bowler_runs=1, legal=True, wk=0, ctx=ctx) for _ in range(30)]
    ds += [dlv("D2", "2011-04-01", "bd2", "bw2", runs=0, bowler_runs=0, legal=True, wk=1, ctx=ctx) for _ in range(10)]
    ds += [dlv("D2", "2011-04-01", "bd2", "bw2", runs=1, bowler_runs=1, legal=True, wk=0, ctx=ctx) for _ in range(30)]
    # target: 1 legal non-wicket dot ball + 1 illegal stumping off wide (credited wicket, not a legal observation)
    ds += [dlv("M1", "2012-04-01", "bat", "bowl", runs=0, bowler_runs=0, legal=True, wk=0, ctx=ctx)]
    ds += [dlv("M1", "2012-04-01", "bat", "bowl", runs=0, bowler_runs=1, legal=False, batter_ball=False, wk=1, ctx=ctx)]
    rows, phase, _, _ = run(ds)
    m = get(rows, "M1", "bowl")
    ph = next(x for x in phase if x["match_id"] == "M1" and x["player_id"] == "bowl" and x["phase"] == "powerplay")
    # actual wicket from illegal delivery is credited, but only the legal ball forms a baseline observation
    assert m["bowling_wickets"] == 1 and m["bowling_legal_balls"] == 1
    assert ph["bowling_wickets"] == 1 and ph["bowling_legal_balls"] == 1
    assert ph["bowling_legal_balls_with_baseline"] == 1
    assert ph["bowling_dots"] == 1  # only the legal dot ball
    # expected wickets/dots accrue only for the single legal delivery (baseline rate 0.25 wickets, 0.25 dots over donors)
    assert ph["bowling_expected_wickets"] == pytest.approx(0.25)
    assert ph["bowling_expected_dots"] == pytest.approx(0.25)


def test_phase_to_match_bowling_wickets_reconcile_exact_with_illegal_delivery_wicket():
    # multiple phases, one credited wicket on a wide in one phase: phase sum must equal match actual exactly
    pp = make_context(1, "powerplay", 0, 0, 0, None)
    mid = make_context(1, "middle", 2, 60, 60, None)
    ds = [dlv("D1", "2010-04-01", "bd1", "bw1", runs=1, ctx=pp) for _ in range(40)]
    ds += [dlv("D2", "2011-04-01", "bd2", "bw2", runs=1, ctx=pp) for _ in range(40)]
    ds += [dlv("D3", "2010-04-02", "bd3", "bw3", runs=1, ctx=mid) for _ in range(40)]
    ds += [dlv("D4", "2011-04-02", "bd4", "bw4", runs=1, ctx=mid) for _ in range(40)]
    ds += [dlv("M1", "2012-05-01", "bat", "bowl", runs=0, bowler_runs=0, legal=True, wk=1, ctx=pp)]                  # legal wicket, powerplay
    ds += [dlv("M1", "2012-05-01", "bat", "bowl", runs=0, bowler_runs=1, legal=False, batter_ball=False, wk=1, ctx=mid)]  # stumping off wide, middle
    ds += [dlv("M1", "2012-05-01", "bat", "bowl", runs=1, bowler_runs=1, legal=True, wk=0, ctx=mid) for _ in range(5)]
    rows, phase, seasons, _ = run(ds)
    m = get(rows, "M1", "bowl")
    assert m["bowling_wickets"] == 2
    assert sum(x["bowling_wickets"] for x in phase if x["match_id"] == "M1" and x["player_id"] == "bowl") == 2
    rec = reconcile(rows, phase, seasons)
    assert rec["passed"], [c for c in rec["checks"] if not c["passed"]]
    assert next(c for c in rec["checks"] if c["name"] == "phase->match bowling_wickets")["mismatches"] == 0
    assert next(c for c in rec["checks"] if c["name"] == "phase->match bowling_wickets_above_expected")["mismatches"] == 0
