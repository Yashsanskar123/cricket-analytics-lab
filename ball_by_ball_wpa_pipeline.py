"""Ball-by-ball T20 win probability and WPA modelling pipeline.

Built as an independent extension of notebooks 04 and 06. It does not modify them.
Supports standard, completed two-innings 20-over matches; excludes DLS/shortened,
tied and no-result matches in v1 so labels and transitions are unambiguous.
"""
from __future__ import annotations
import json, re, warnings, pickle
from pathlib import Path
from typing import Dict, Iterable, List, Tuple

import numpy as np
import pandas as pd
import yaml
from sklearn.base import clone
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier, HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, brier_score_loss, roc_auc_score, accuracy_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

EPS = 1e-5
TOTAL_BALLS = 120
NOT_A_WICKET = {"retired hurt", "retired not out"}
FEATURES = [
    "innings", "legal_balls", "balls_remaining", "over_number", "ball_in_over", "phase",
    "runs", "wickets", "wickets_in_hand", "current_run_rate", "projected_total",
    "runs_last6", "runs_last12", "runs_last18", "wickets_last6", "wickets_last12",
    "dots_last6", "boundaries_last12", "run_rate_last6", "run_rate_last12",
    "league_recent", "venue_effect", "chase_rate_recent",
    "target", "runs_needed", "required_run_rate", "rrr_minus_crr", "need_per_wicket",
    "powerplay_runs", "powerplay_wickets", "target_vs_league",
]

VENUE_ALIASES = {
    "feroz shah kotla": "Arun Jaitley Stadium", "sardar patel stadium": "Narendra Modi Stadium",
    "sheikh zayed stadium": "Zayed Cricket Stadium",
    "punjab cricket association stadium": "Punjab Cricket Association IS Bindra Stadium",
    "punjab cricket association is bindra stadium": "Punjab Cricket Association IS Bindra Stadium",
    "subrata roy sahara stadium": "Maharashtra Cricket Association Stadium",
}
BOWLER_WICKET_KINDS = {"bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket"}


def standardize_venue(v):
    if not isinstance(v, str): return "Unknown"
    s = re.sub(r"\s+", " ", v.split(",")[0].replace(".", " ")).strip()
    return VENUE_ALIASES.get(s.lower(), s)


def iter_raw_deliveries(innings_data):
    if "deliveries" in innings_data:
        for entry in innings_data["deliveries"]:
            if isinstance(entry, dict) and entry: yield next(iter(entry.values()))
    elif "overs" in innings_data:
        for over in innings_data["overs"]:
            for d in over.get("deliveries", []): yield d
    else: raise ValueError(f"Unknown innings layout: {list(innings_data)}")


def get_innings(match):
    out = []
    for entry in match.get("innings", []):
        if "team" in entry:
            if not entry.get("super_over"): out.append(entry)
        else:
            name, data = next(iter(entry.items()))
            if name in ("1st innings", "2nd innings"): out.append(data)
    return out[:2]


def parse_delivery(d):
    runs, extras = d.get("runs") or {}, d.get("extras") or {}
    wk = d.get("wickets")
    if wk is None:
        w = d.get("wicket"); wk = [w] if isinstance(w, dict) else []
    wk = [w for w in wk if w.get("kind") not in NOT_A_WICKET]
    batter_runs = int(runs.get("batter", runs.get("batsman", 0)) or 0)
    wides, noballs = int(extras.get("wides", 0) or 0), int(extras.get("noballs", 0) or 0)
    total = int(runs.get("total", 0) or 0)
    return {
        "total": total, "batter_runs": batter_runs, "wides": wides, "noballs": noballs,
        "legal": wides == 0 and noballs == 0,
        "wickets": len(wk), "bowler_wickets": sum(w.get("kind") in BOWLER_WICKET_KINDS for w in wk),
        "batter": d.get("batter", d.get("batsman")), "bowler": d.get("bowler"),
        "dismissed": [w.get("player_out") for w in wk if w.get("player_out")],
        "boundary": batter_runs in (4, 6) and wides == 0,
        "dot": total == 0,
    }


def parse_match_file(path: Path):
    with path.open("r", encoding="utf-8") as f: raw = yaml.safe_load(f)
    info = raw["info"]; outcome = info.get("outcome") or {}
    inns = get_innings(raw)
    if len(inns) != 2: return None, "not exactly two real innings"
    parsed = [[parse_delivery(d) for d in iter_raw_deliveries(inn)] for inn in inns]
    teams = [inn.get("team") for inn in inns]
    if not all(teams): return None, "missing team name"
    # Require standard, complete 20-over first innings. Chase may finish early.
    first_legal = sum(d["legal"] for d in parsed[0]); first_wkts = sum(d["wickets"] for d in parsed[0])
    second_legal = sum(d["legal"] for d in parsed[1]); second_wkts = sum(d["wickets"] for d in parsed[1])
    # Exclude anomalous innings exceeding the standard T20 limit.
    if first_legal > 120:
        return None, "first innings exceeds 120 legal deliveries"

    if second_legal > 120:
        return None, "second innings exceeds 120 legal deliveries"
    first_runs = sum(d["total"] for d in parsed[0]); second_runs = sum(d["total"] for d in parsed[1])
    if int(info.get("overs", 20)) != 20: return None, "not scheduled for 20 overs"
    if outcome.get("method") is not None: return None, "rain-adjusted / revised target"
    if first_legal < 120 and first_wkts < 10: return None, "first innings curtailed"
    winner = outcome.get("winner")
    if outcome.get("result") in ("tie", "no result") or winner not in teams: return None, "tie / no result / unclear winner"
    if second_runs == first_runs: return None, "tied scoreboard"
    chase_won_by_score = second_runs > first_runs
    if chase_won_by_score != (winner == teams[1]): return None, "score/result label mismatch"
    date = pd.to_datetime(str(info["dates"][0]), errors="coerce")
    if pd.isna(date): return None, "invalid date"
    return {
        "match_id": path.stem, "date": date, "season": int(date.year), "venue": standardize_venue(info.get("venue")),
        "team1": teams[0], "team2": teams[1], "winner": winner, "team1_win": int(winner == teams[0]),
        "first_runs": first_runs, "second_runs": second_runs, "target": first_runs + 1,
        "innings": parsed,
    }, "ok"


def load_matches(raw_dir):
    matches, exclusions, errors = [], [], []
    paths = sorted(Path(raw_dir).glob("*.yaml")) + sorted(Path(raw_dir).glob("*.yml"))
    for path in paths:
        try:
            m, status = parse_match_file(path)
            if m is None: exclusions.append({"match_id": path.stem, "reason": status})
            else: matches.append(m)
        except Exception as exc: errors.append({"file": path.name, "error": repr(exc)})
    return matches, pd.DataFrame(exclusions), pd.DataFrame(errors)


def add_prior_context(matches: List[dict], league_window=60, chase_window=100, venue_shrink=5.0):
    """Context uses only matches with strictly earlier dates; same-day games share context."""
    ordered = sorted(matches, key=lambda m: (m["date"], m["match_id"]))
    history = []
    for m in ordered:
        prior = [x for x in history if x["date"] < m["date"]]
        recent = prior[-league_window:]
        m["league_recent"] = float(np.mean([x["first_runs"] for x in recent])) if len(recent) >= 5 else 160.0
        recent_chase = prior[-chase_window:]
        m["chase_rate_recent"] = float(np.mean([x["team2_win"] for x in recent_chase])) if len(recent_chase) >= 20 else 0.5
        venue_prior = [x for x in prior if x["venue"] == m["venue"]]
        excess = [x["first_runs"] - x["league_recent"] for x in venue_prior]
        m["venue_effect"] = float(sum(excess) / (len(excess) + venue_shrink))
        history.append({**m, "team2_win": 1 - m["team1_win"]})
    return ordered


def _snapshot(deliveries, idx, innings, target, ctx):
    """State after idx deliveries (idx=0 means innings start), using only observed deliveries."""
    hist = deliveries[:idx]
    runs = sum(d["total"] for d in hist); wkts = min(10, sum(d["wickets"] for d in hist))
    legal = sum(d["legal"] for d in hist); balls_left = max(0, TOTAL_BALLS - legal)
    def tail(n): return hist[-n:] if hist else []
    last6, last12, last18 = tail(6), tail(12), tail(18)
    r6, r12, r18 = sum(d["total"] for d in last6), sum(d["total"] for d in last12), sum(d["total"] for d in last18)
    w6, w12 = sum(d["wickets"] for d in last6), sum(d["wickets"] for d in last12)
    crr = runs / (legal / 6) if legal else 0.0
    over = legal // 6
    phase = 0 if legal < 36 else (1 if legal < 90 else 2)
    pp = hist[:min(len(hist), 36)]
    need = max(0, target - runs) if innings == 2 else np.nan
    rrr = (need / (balls_left / 6)) if innings == 2 and balls_left > 0 else (0.0 if innings == 2 else np.nan)
    return {
        "innings": innings, "legal_balls": legal, "balls_remaining": balls_left,
        "over_number": min(20, over + 1), "ball_in_over": legal % 6,
        "phase": phase, "runs": runs, "wickets": wkts, "wickets_in_hand": 10 - wkts,
        "current_run_rate": crr, "projected_total": runs + crr * (balls_left / 6),
        "runs_last6": r6, "runs_last12": r12, "runs_last18": r18,
        "wickets_last6": w6, "wickets_last12": w12,
        "dots_last6": sum(d["dot"] for d in last6), "boundaries_last12": sum(d["boundary"] for d in last12),
        "run_rate_last6": r6 / (sum(d["legal"] for d in last6) / 6) if sum(d["legal"] for d in last6) else 0.0,
        "run_rate_last12": r12 / (sum(d["legal"] for d in last12) / 6) if sum(d["legal"] for d in last12) else 0.0,
        "league_recent": ctx["league_recent"], "venue_effect": ctx["venue_effect"],
        "chase_rate_recent": ctx["chase_rate_recent"],
        "target": target if innings == 2 else np.nan, "runs_needed": need, "required_run_rate": rrr,
        "rrr_minus_crr": rrr - crr if innings == 2 else np.nan,
        "need_per_wicket": need / max(10 - wkts, 1) if innings == 2 else np.nan,
        "powerplay_runs": sum(d["total"] for d in pp), "powerplay_wickets": sum(d["wickets"] for d in pp),
        "target_vs_league": (target - ctx["league_recent"]) if innings == 2 else np.nan,
    }


def build_state_data(matches):
    """Create one state row before and after each delivery; label is innings batting-side win."""
    rows = []
    for m in matches:
        for inn_no, deliveries in enumerate(m["innings"], start=1):
            # State 0 (innings start) plus state after every delivery.
            for idx in range(len(deliveries) + 1):
                state = _snapshot(deliveries, idx, inn_no, m["target"], m)
                # Label always means the team batting this innings eventually wins.
                y = m["team1_win"] if inn_no == 1 else 1 - m["team1_win"]
                rows.append({**state, "match_id": m["match_id"], "date": m["date"], "season": m["season"],
                             "venue": m["venue"], "team1": m["team1"], "team2": m["team2"],
                             "batting_team": m["team1"] if inn_no == 1 else m["team2"],
                             "bowling_team": m["team2"] if inn_no == 1 else m["team1"],
                             "state_index": idx, "y": int(y)})
    df = pd.DataFrame(rows)
    # State feature matrix: fill inapplicable innings-specific values with explicit neutral values.
    for c in ("target", "runs_needed", "required_run_rate", "rrr_minus_crr", "need_per_wicket", "target_vs_league"):
        df[c] = df[c].fillna(0.0)
    return df


def make_model_candidates():
    candidates = {
        "logistic_regression": make_pipeline(SimpleImputer(strategy="median"), StandardScaler(), LogisticRegression(C=0.5, max_iter=2500)),
        "random_forest": make_pipeline(SimpleImputer(strategy="median"), RandomForestClassifier(n_estimators=350, min_samples_leaf=20, max_features=0.8, class_weight=None, n_jobs=-1, random_state=42)),
        "extra_trees": make_pipeline(SimpleImputer(strategy="median"), ExtraTreesClassifier(n_estimators=400, min_samples_leaf=20, max_features=0.8, class_weight=None, n_jobs=-1, random_state=42)),
        "hist_gradient_boosting": make_pipeline(SimpleImputer(strategy="median"), HistGradientBoostingClassifier(max_iter=250, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=80, l2_regularization=1.0, random_state=42)),
    }
    try:
        from xgboost import XGBClassifier
        candidates["xgboost"] = make_pipeline(SimpleImputer(strategy="median"), XGBClassifier(n_estimators=450, max_depth=4, learning_rate=0.035, subsample=0.85, colsample_bytree=0.85, reg_lambda=2.0, objective="binary:logistic", eval_metric="logloss", n_jobs=-1, random_state=42))
    except Exception:
        pass
    return candidates


def _safe_auc(y, p):
    return float(roc_auc_score(y, p)) if len(np.unique(y)) == 2 else np.nan


def _metrics(y, p):
    p = np.clip(np.asarray(p, float), EPS, 1-EPS); y = np.asarray(y, int)
    return {"log_loss": float(log_loss(y, p, labels=[0,1])), "brier": float(brier_score_loss(y,p)),
            "accuracy": float(accuracy_score(y, p >= .5)), "roc_auc": _safe_auc(y,p)}


def _match_balanced_logloss(frame, p):
    z = frame[["match_id", "y"]].copy(); z["loss"] = -(z.y*np.log(np.clip(p,EPS,1-EPS))+(1-z.y)*np.log(np.clip(1-p,EPS,1-EPS)))
    return float(z.groupby("match_id").loss.mean().mean())


def rolling_origin_evaluation(df, feature_cols=FEATURES, validation_years=None, holdout_start=None):
    years = sorted(df.season.unique())
    if holdout_start is None: holdout_start = max(years)
    if validation_years is None: validation_years = [y for y in years if y < holdout_start][-5:]
    dev = df[df.season < holdout_start].copy(); holdout = df[df.season >= holdout_start].copy()
    candidates = make_model_candidates(); results=[]; pred_rows=[]
    for inn in (1,2):
        d = dev[dev.innings == inn]
        for val_year in validation_years:
            tr = d[d.season < val_year]; va = d[d.season == val_year]
            if tr.empty or va.empty or tr.y.nunique()<2 or va.y.nunique()<2: continue
            # Keep complete matches on one side; assert it explicitly.
            assert not (set(tr.match_id) & set(va.match_id))
            for name, proto in candidates.items():
                model = clone(proto); model.fit(tr[feature_cols], tr.y)
                p = model.predict_proba(va[feature_cols])[:,1]
                met = _metrics(va.y, p); met["match_balanced_log_loss"] = _match_balanced_logloss(va,p)
                results.append({"innings":inn,"validation_season":int(val_year),"model":name,**met,"n_matches":va.match_id.nunique(),"n_states":len(va)})
                pred_rows.append(pd.DataFrame({"match_id":va.match_id.values,"season":va.season.values,"innings":inn,"y":va.y.values,"p":p,"model":name,"validation_season":val_year}))
    res = pd.DataFrame(results); preds = pd.concat(pred_rows,ignore_index=True) if pred_rows else pd.DataFrame()
    # Selection is per innings, by pooled match-balanced log loss; simpler model wins exact ties.
    ranking = (res.groupby(["innings","model"]).agg(match_balanced_log_loss=("match_balanced_log_loss","mean"),
                log_loss=("log_loss","mean"),brier=("brier","mean"),roc_auc=("roc_auc","mean"),
                folds=("validation_season","nunique")).reset_index().sort_values(["innings","match_balanced_log_loss","log_loss"]))
    return res, ranking, preds, dev, holdout


def train_champions(df, ranking, holdout_start):
    """Fit selected champion on all pre-holdout data; holdout remains evaluation-only."""
    models={}; train=df[df.season < holdout_start].copy(); hold=df[df.season >= holdout_start].copy()
    candidates=make_model_candidates(); hold_metrics=[]; hold_preds=[]
    for inn in (1,2):
        winner = ranking[ranking.innings==inn].iloc[0]
        name=winner.model; model=clone(candidates[name]); tr=train[train.innings==inn]; te=hold[hold.innings==inn]
        if tr.empty: continue
        model.fit(tr[FEATURES],tr.y); models[inn]=model
        if not te.empty:
            p=model.predict_proba(te[FEATURES])[:,1]
            hold_metrics.append({"innings":inn,"model":name,**_metrics(te.y,p),"match_balanced_log_loss":_match_balanced_logloss(te,p),"n_matches":te.match_id.nunique(),"n_states":len(te)})
            hold_preds.append(pd.DataFrame({"match_id":te.match_id.values,"season":te.season.values,"innings":inn,"y":te.y.values,"p":p}))
    return models,pd.DataFrame(hold_metrics),(pd.concat(hold_preds,ignore_index=True) if hold_preds else pd.DataFrame())


def calibration_table(y,p,bins=10):
    t=pd.DataFrame({"y":np.asarray(y),"p":np.asarray(p)})
    t["bin"]=pd.cut(t.p,np.linspace(0,1,bins+1),include_lowest=True)
    return t.groupby("bin",observed=True).agg(n=("y","size"),mean_predicted=("p","mean"),observed_win_rate=("y","mean")).reset_index()


def build_delivery_wpa(matches, models, output_dir):
    """Score every before/after state. WPA is batting-side probability delta.

    Terminal chase states are forced to 1 (target reached) or 0 (all out/120 legal balls).
    First-innings states remain probabilistic; innings-break jump is not assigned to a player.
    """
    out=[]
    for m in matches:
        match_frames=[]
        for inn_no, deliveries in enumerate(m["innings"],start=1):
            model=models[inn_no]; states=[]
            for idx in range(len(deliveries)+1):
                s=_snapshot(deliveries,idx,inn_no,m["target"],m)
                x=pd.DataFrame([{k:(0.0 if pd.isna(v) else v) for k,v in s.items()}],columns=FEATURES)
                p=float(model.predict_proba(x)[:,1][0])
                if inn_no == 2:
                    reached = s["runs"] >= m["target"]
                    all_out = s["wickets"] >= 10
                    overs_done = s["legal_balls"] >= 120
                    innings_finished = idx == len(deliveries)

                    if reached:
                        p = 1.0
                    elif all_out or overs_done:
                        p = 0.0
                    elif innings_finished:
                        p = float(m["winner"] == m["team2"])
                states.append((s,p))
            for idx,d in enumerate(deliveries, start=1):
                before,p0=states[idx-1]; after,p1=states[idx]
                delta=float(p1-p0)
                out.append({"match_id":m["match_id"],"date":str(m["date"].date()),"season":m["season"],
                    "innings":inn_no,"delivery_index":idx,"legal_balls_before":before["legal_balls"],
                    "over":int(before["legal_balls"]//6+1),"ball_in_over":int(before["legal_balls"]%6+1),
                    "batting_team":m["team1"] if inn_no==1 else m["team2"],
                    "bowling_team":m["team2"] if inn_no==1 else m["team1"],
                    "batter":d["batter"],"bowler":d["bowler"],"runs_off_bat":d["batter_runs"],
                    "total_runs":d["total"],"wickets":d["wickets"],"bowler_wickets":d["bowler_wickets"],
                    "legal_delivery":d["legal"],"dismissed_players":";".join(d["dismissed"]),
                    "batting_win_prob_before":p0,"batting_win_prob_after":p1,"batting_wpa":delta,
                    "team1_win_prob_before":p0 if inn_no==1 else 1-p0,
                    "team1_win_prob_after":p1 if inn_no==1 else 1-p1,
                    "team1_wpa":delta if inn_no==1 else -delta,
                    "terminal_state":bool(inn_no==2 and (after["runs"]>=m["target"] or after["wickets"]>=10 or after["legal_balls"]>=120 or idx == len(deliveries)))})
        # Add a match/innings summary marker is intentionally left to UI using innings boundaries.
    df=pd.DataFrame(out)
    Path(output_dir).mkdir(parents=True,exist_ok=True)
    df.to_csv(Path(output_dir)/"ball_by_ball_wpa.csv",index=False)
    return df


def save_artifacts(models, metadata, output_dir):
    out=Path(output_dir); out.mkdir(parents=True,exist_ok=True)
    with (out/"ball_by_ball_wpa_models.pkl").open("wb") as f: pickle.dump(models,f)
    (out/"ball_by_ball_wpa_metadata.json").write_text(json.dumps(metadata,indent=2,default=str),encoding="utf-8")


def run_training(raw_dir, output_dir, holdout_start=None):
    output=Path(output_dir); output.mkdir(parents=True,exist_ok=True)
    matches, exclusions, errors=load_matches(raw_dir)
    if not matches: raise RuntimeError("No eligible matches found. Check RAW_DATA_DIR and Cricsheet YAML files.")
    matches=add_prior_context(matches)
    states=build_state_data(matches)
    years=sorted(states.season.unique()); holdout_start=holdout_start or (2026 if 2026 in years else max(years))
    validation_years=[y for y in years if y<holdout_start][-5:]
    cv,ranking,preds,dev,hold=rolling_origin_evaluation(states,validation_years=validation_years,holdout_start=holdout_start)
    if ranking.empty: raise RuntimeError("Not enough seasons/matches for chronological validation. Need at least two seasons with both outcome classes.")
    models,hold_metrics,hold_preds=train_champions(states,ranking,holdout_start)
    wpa=build_delivery_wpa(matches,models,output)
    exclusions.to_csv(output/"wpa_exclusions.csv",index=False); errors.to_csv(output/"wpa_parse_errors.csv",index=False)
    states.to_csv(output/"wpa_training_states.csv.gz",index=False,compression="gzip")
    cv.to_csv(output/"wpa_validation_metrics_by_fold.csv",index=False)
    ranking.to_csv(output/"wpa_model_ranking.csv",index=False)
    hold_metrics.to_csv(output/"wpa_holdout_metrics.csv",index=False)
    if not preds.empty: preds.to_csv(output/"wpa_validation_predictions.csv.gz",index=False,compression="gzip")
    if not hold_preds.empty: hold_preds.to_csv(output/"wpa_holdout_predictions.csv.gz",index=False,compression="gzip")
    calibration={}
    if not hold_preds.empty:
        for inn,g in hold_preds.groupby("innings"):
            calibration[str(inn)]=calibration_table(g.y,g.p).to_dict(orient="records")
    selected_models = {
        str(int(innings)): model
        for innings, model in ranking.groupby("innings").first()["model"].items()
    }
    metadata={"model_purpose":"delivery-state batting-side win probability; WPA is post-minus-pre probability",
      "training_matches":len(matches),"training_states":len(states),"seasons":years,"holdout_start":holdout_start,
      "validation_years":validation_years,"selected_models":selected_models,
      "feature_columns":FEATURES,"limitations":["v1 supports standard completed 20-over matches only","DLS/revised targets, shortened first innings, ties and no-results excluded",
      "first-innings probabilities are direct state classifiers inspired by notebook 06; they do not know the eventual target",
      "second-innings probabilities are chase-state classifiers inspired by notebook 04","first-to-second innings transition is not attributed to a player",
      "player attribution is descriptive role attribution, not causal fielding attribution","probability estimates require calibration review before production"]}
    save_artifacts(models,metadata,output)
    (output/"wpa_calibration_holdout.json").write_text(json.dumps(calibration,indent=2,default=str),encoding="utf-8")
    summary={"matches_eligible":len(matches),"states":len(states),"deliveries_scored":len(wpa),"seasons":years,
      "validation_years":validation_years,"holdout_start":holdout_start,"selected_models":metadata["selected_models"],
      "holdout_metrics":hold_metrics.to_dict(orient="records"),"excluded_matches":len(exclusions),"parse_errors":len(errors)}
    (output/"wpa_run_summary.json").write_text(json.dumps(summary,indent=2,default=str),encoding="utf-8")
    return summary,cv,ranking,hold_metrics,wpa


def score_new_state(state: dict, innings: int, models_path):
    """Small inference helper; state must contain every FEATURES field or missing values are imputed."""
    with Path(models_path).open("rb") as f: models=pickle.load(f)
    x=pd.DataFrame([{k:state.get(k,np.nan) for k in FEATURES}],columns=FEATURES)
    return float(models[innings].predict_proba(x)[0,1])
