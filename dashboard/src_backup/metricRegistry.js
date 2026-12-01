// Source-grounded metric registry generated from the Cricket Analytics Lab Phase 2A inventory.
// Keep unknown/upstream-unverified calculations explicitly marked; do not invent formulas.
export const METRIC_REGISTRY = [
  {
    "id": "match-intelligence-matches",
    "workspace": "Match Intelligence",
    "label": "Matches",
    "meaning": "Number of match-index rows in current filter.",
    "shortDefinition": "Number of match-index rows in current filter.",
    "calculation": "Count of rows; score summaries separately use usable rows.",
    "formula": "Count of rows; score summaries separately use usable rows.",
    "dataSource": "matches.json: rows[], meta.matches; matchdata.js: MD.rows",
    "pipeline": "Notebook 08 export; matchdata.js aggregate()",
    "population": "1,243 rows in supplied matches.json; meta.matches=1,183; date coverage 2008–2026",
    "kind": "observed",
    "kindLabel": "Observed / count",
    "unit": "Observed / count",
    "interpretation": "Do not conflate raw row count with meta.matches or usable matches; export metadata and row count disagree.",
    "limitations": "Do not conflate raw row count with meta.matches or usable matches; export metadata and row count disagree.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-usable-matches",
    "workspace": "Match Intelligence",
    "label": "Usable matches",
    "meaning": "Matches marked usable for score statistics.",
    "shortDefinition": "Matches marked usable for score statistics.",
    "calculation": "Count(rows where usable=true).",
    "formula": "Count(rows where usable=true).",
    "dataSource": "matches.json: rows[].usable",
    "pipeline": "Notebook 08; matchdata.js aggregate()",
    "population": "Subset of 1,243 index rows; current filters",
    "kind": "derived",
    "kindLabel": "Derived / count",
    "unit": "Derived / count",
    "interpretation": "Usable is the product's match eligibility flag; inspect exclusion/status definitions before relabeling.",
    "limitations": "Usable is the product's match eligibility flag; inspect exclusion/status definitions before relabeling.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-average-first-innings-score",
    "workspace": "Match Intelligence",
    "label": "Average first-innings score",
    "meaning": "Mean first-innings runs among usable matches with a non-null first_runs.",
    "shortDefinition": "Mean first-innings runs among usable matches with a non-null first_runs.",
    "calculation": "mean(first_runs for usable rows with first_runs present).",
    "formula": "mean(first_runs for usable rows with first_runs present).",
    "dataSource": "matches.json: rows[].usable, rows[].first_runs",
    "pipeline": "matchdata.js aggregate()",
    "population": "Filtered usable matches; 2008–2026 in index",
    "kind": "derived",
    "kindLabel": "Derived / runs",
    "unit": "Derived / runs",
    "interpretation": "Not all indexed matches contribute.",
    "limitations": "Not all indexed matches contribute.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-average-second-innings-score",
    "workspace": "Match Intelligence",
    "label": "Average second-innings score",
    "meaning": "Mean second-innings runs among usable matches with a non-null second_runs.",
    "shortDefinition": "Mean second-innings runs among usable matches with a non-null second_runs.",
    "calculation": "mean(second_runs for usable rows with second_runs present).",
    "formula": "mean(second_runs for usable rows with second_runs present).",
    "dataSource": "matches.json: rows[].usable, rows[].second_runs",
    "pipeline": "matchdata.js aggregate()",
    "population": "Filtered usable matches",
    "kind": "derived",
    "kindLabel": "Derived / runs",
    "unit": "Derived / runs",
    "interpretation": "Denominator can differ from first-innings average if nulls exist.",
    "limitations": "Denominator can differ from first-innings average if nulls exist.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-chase-success",
    "workspace": "Match Intelligence",
    "label": "Chase success",
    "meaning": "Share of decided usable matches won by the chasing side.",
    "shortDefinition": "Share of decided usable matches won by the chasing side.",
    "calculation": "count(chase_won=1) / count(chase_won in {0,1}).",
    "formula": "count(chase_won=1) / count(chase_won in {0,1}).",
    "dataSource": "matches.json: rows[].chase_won, rows[].usable",
    "pipeline": "matchdata.js aggregate()",
    "population": "Only usable and decided matches; denominator shown as decided count",
    "kind": "derived",
    "kindLabel": "Derived / percentage",
    "unit": "Derived / percentage",
    "interpretation": "Not simply chase wins / all matches; excludes undecided/null outcomes.",
    "limitations": "Not simply chase wins / all matches; excludes undecided/null outcomes.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-teams-venues",
    "workspace": "Match Intelligence",
    "label": "Teams / venues",
    "meaning": "Distinct teams and venues represented in filtered match rows.",
    "shortDefinition": "Distinct teams and venues represented in filtered match rows.",
    "calculation": "count(distinct team1/team2); count(distinct venue).",
    "formula": "count(distinct team1/team2); count(distinct venue).",
    "dataSource": "matches.json: rows[].team1, team2, venue",
    "pipeline": "matchdata.js aggregate()",
    "population": "Current filtered match rows",
    "kind": "derived",
    "kindLabel": "Derived / count",
    "unit": "Derived / count",
    "interpretation": "Distinct values across filtered index, not unique active franchises or grounds.",
    "limitations": "Distinct values across filtered index, not unique active franchises or grounds.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-current-run-rate-crr",
    "workspace": "Match Intelligence",
    "label": "Current run rate (CRR)",
    "meaning": "Runs scored per completed over in selected innings.",
    "shortDefinition": "Runs scored per completed over in selected innings.",
    "calculation": "cumulative runs / completed overs.",
    "formula": "cumulative runs / completed overs.",
    "dataSource": "matches.json progress via matchdata.js: runs, over",
    "pipeline": "Notebook 08 progress export; matchdata.js",
    "population": "Over checkpoints for indexed matches",
    "kind": "derived",
    "kindLabel": "Derived / runs per over",
    "unit": "Derived / runs per over",
    "interpretation": "Over-level value; legal-ball precision depends on progress snapshot granularity.",
    "limitations": "Over-level value; legal-ball precision depends on progress snapshot granularity.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-required-run-rate-rrr",
    "workspace": "Match Intelligence",
    "label": "Required run rate (RRR)",
    "meaning": "Rate required by chasing side to reach target in remaining legal balls.",
    "shortDefinition": "Rate required by chasing side to reach target in remaining legal balls.",
    "calculation": "runs_needed / balls_left * 6; runs_needed=max(0,target-runs); balls_left=(20-over)*6.",
    "formula": "runs_needed / balls_left * 6; runs_needed=max(0,target-runs); balls_left=(20-over)*6.",
    "dataSource": "matches.json: progress; predictions/match target",
    "pipeline": "matchdata.js deriveMatch()",
    "population": "Chase state, target known, overs 0–19",
    "kind": "derived",
    "kindLabel": "Derived / runs per over",
    "unit": "Derived / runs per over",
    "interpretation": "Returns null when no balls remain; assumes 20-over innings.",
    "limitations": "Returns null when no balls remain; assumes 20-over innings.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-runs-needed",
    "workspace": "Match Intelligence",
    "label": "Runs needed",
    "meaning": "Remaining runs to reach target.",
    "shortDefinition": "Remaining runs to reach target.",
    "calculation": "max(0, target - cumulative chase runs).",
    "formula": "max(0, target - cumulative chase runs).",
    "dataSource": "matches.json: progress; match target",
    "pipeline": "matchdata.js deriveMatch()",
    "population": "Chase state only",
    "kind": "derived",
    "kindLabel": "Derived / runs",
    "unit": "Derived / runs",
    "interpretation": "Target uses match index target or first innings total + 1 fallback.",
    "limitations": "Target uses match index target or first innings total + 1 fallback.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-balls-left",
    "workspace": "Match Intelligence",
    "label": "Balls left",
    "meaning": "Legal balls remaining in a standard 20-over chase.",
    "shortDefinition": "Legal balls remaining in a standard 20-over chase.",
    "calculation": "(20 - completed overs) * 6.",
    "formula": "(20 - completed overs) * 6.",
    "dataSource": "matches.json: progress over",
    "pipeline": "matchdata.js deriveMatch()",
    "population": "Chase state",
    "kind": "derived",
    "kindLabel": "Derived / legal balls",
    "unit": "Derived / legal balls",
    "interpretation": "Assumes standard 20-over format; shortened/revised matches are not represented as standard scenario.",
    "limitations": "Assumes standard 20-over format; shortened/revised matches are not represented as standard scenario.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-chase-par-margin",
    "workspace": "Match Intelligence",
    "label": "Chase par / margin",
    "meaning": "Model-defined par score at the selected over/wicket/target state and actual runs relative to it.",
    "shortDefinition": "Model-defined par score at the selected over/wicket/target state and actual runs relative to it.",
    "calculation": "margin = actual cumulative runs - par. Par is Notebook 06's smallest score where chase P(win) >= 0.5 for given target, over and wickets; other state inputs held at steady pace.",
    "formula": "margin = actual cumulative runs - par. Par is Notebook 06's smallest score where chase P(win) >= 0.5 for given target, over and wickets; other state inputs held at steady pace.",
    "dataSource": "predictions.json nb06.matches[].chase[].par; nb06.json par/grid_chase; matchdata.js",
    "pipeline": "Notebook 06; matchdata.js; lib.js parAny()/parAt()",
    "population": "Per-match prediction coverage; Notebook 06 export scope 1,183 matches, 2008–2026",
    "kind": "modelled",
    "kindLabel": "Model-derived + derived",
    "unit": "Model-derived + derived",
    "interpretation": "This is model par, not DLS. Par Explorer can use trained grid or fallback lookup/interpolation; identify which is active.",
    "limitations": "This is model par, not DLS. Par Explorer can use trained grid or fallback lookup/interpolation; identify which is active.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-chase-win-probability-notebook-04",
    "workspace": "Match Intelligence",
    "label": "Chase win probability (Notebook 04)",
    "meaning": "Probability the chasing team wins at the end of a chase over.",
    "shortDefinition": "Probability the chasing team wins at the end of a chase over.",
    "calculation": "Champion model output p_chase for cumulative chase state.",
    "formula": "Champion model output p_chase for cumulative chase state.",
    "dataSource": "predictions.json nb04.matches[].p; nb04.json champion/logloss_by_over/calibration_validation",
    "pipeline": "Notebook 04; matchdata.js; matchviews.jsx",
    "population": "Only rows with available out-of-sample prediction; validation 2021–2025, holdout 2026 per notebook",
    "kind": "modelled",
    "kindLabel": "Model estimate / probability",
    "unit": "Model estimate / probability",
    "interpretation": "Do not label as live odds; static historical predictions. Notebook 04 target is chasing-team win.",
    "limitations": "Do not label as live odds; static historical predictions. Notebook 04 target is chasing-team win.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-start-of-chase-win-probability-notebook-06",
    "workspace": "Match Intelligence",
    "label": "Start-of-chase win probability (Notebook 06)",
    "meaning": "Probability chasing team wins once first-innings target is known, before chase begins.",
    "shortDefinition": "Probability chasing team wins once first-innings target is known, before chase begins.",
    "calculation": "P(chasing team wins) from target minus recent league average (and square), venue effect and recent chase win rate; model output.",
    "formula": "P(chasing team wins) from target minus recent league average (and square), venue effect and recent chase win rate; model output.",
    "dataSource": "nb06.json start_curve, start_of_chase; predictions.json nb06.matches[].p_start",
    "pipeline": "Notebook 06 start-of-chase model",
    "population": "Validation 2021–2025; 2026 holdout; match predictions coverage varies",
    "kind": "modelled",
    "kindLabel": "Model estimate / probability",
    "unit": "Model estimate / probability",
    "interpretation": "Distinct from in-chase Notebook 04 and first-innings integrated win probability.",
    "limitations": "Distinct from in-chase Notebook 04 and first-innings integrated win probability.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-first-innings-win-probability-notebook-06-integrated",
    "workspace": "Match Intelligence",
    "label": "First-innings win probability (Notebook 06 integrated)",
    "meaning": "Probability batting-first team eventually wins while first innings is in progress.",
    "shortDefinition": "Probability batting-first team eventually wins while first innings is in progress.",
    "calculation": "ScoreDist: project final score using Notebook 03 Ridge; form 50 quantiles from errors on two most recent seasons (per over ±1 smoothing); convert each possible total to target=score+1; average 1-P(chase win) from start-of-chase model.",
    "formula": "ScoreDist: project final score using Notebook 03 Ridge; form 50 quantiles from errors on two most recent seasons (per over ±1 smoothing); convert each possible total to target=score+1; average 1-P(chase win) from start-of-chase model.",
    "dataSource": "nb06.json first_innings, grid_first; predictions.json nb06.matches[].first[].p_bat_first",
    "pipeline": "Notebook 06; matchdata.js timeline",
    "population": "Validation 2021–2025; holdout 2026; model rows per over",
    "kind": "modelled",
    "kindLabel": "Model estimate / probability",
    "unit": "Model estimate / probability",
    "interpretation": "This is not Notebook 04 applied before target; it integrates score uncertainty and start-of-chase model.",
    "limitations": "This is not Notebook 04 applied before target; it integrates score uncertainty and start-of-chase model.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-whole-match-win-probability-timeline",
    "workspace": "Match Intelligence",
    "label": "Whole-match win-probability timeline",
    "meaning": "Batting-first team's probability across both innings.",
    "shortDefinition": "Batting-first team's probability across both innings.",
    "calculation": "Concatenate first-innings P(first-batting team wins) with 1 - P(chasing team wins) in chase; innings transition is shown as a break.",
    "formula": "Concatenate first-innings P(first-batting team wins) with 1 - P(chasing team wins) in chase; innings transition is shown as a break.",
    "dataSource": "predictions.json nb06 first + nb04 chase arrays; matchdata.js timeline",
    "pipeline": "Notebook 06 + Notebook 04; matchdata.js",
    "population": "Only matches with available prediction rows",
    "kind": "modelled",
    "kindLabel": "Model estimate / probability",
    "unit": "Model estimate / probability",
    "interpretation": "Avoid connecting across the model handoff as if it were a delivery event.",
    "limitations": "Avoid connecting across the model handoff as if it were a delivery event.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-largest-probability-swing-over-level",
    "workspace": "Match Intelligence",
    "label": "Largest probability swing (over-level)",
    "meaning": "Largest absolute change between consecutive over-level probability points within same innings.",
    "shortDefinition": "Largest absolute change between consecutive over-level probability points within same innings.",
    "calculation": "delta = current team1 probability - previous team1 probability; sort by abs(delta), excluding cross-innings handoff.",
    "formula": "delta = current team1 probability - previous team1 probability; sort by abs(delta), excluding cross-innings handoff.",
    "dataSource": "matchdata.js turningPoints()",
    "pipeline": "matchdata.js; matchviews.jsx",
    "population": "Selected historical match with probability timeline",
    "kind": "derived",
    "kindLabel": "Derived from model estimates / pp",
    "unit": "Derived from model estimates / pp",
    "interpretation": "Over-level, not delivery-level. Team1 means batting-first side.",
    "limitations": "Over-level, not delivery-level. Team1 means batting-first side.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-per-match-log-loss-notebook-04",
    "workspace": "Match Intelligence",
    "label": "Per-match log loss (Notebook 04)",
    "meaning": "Log loss of the chase probability sequence against the final chase result.",
    "shortDefinition": "Log loss of the chase probability sequence against the final chase result.",
    "calculation": "For each row: -(y*ln(p)+(1-y)*ln(1-p)); average over selected over rows 1–19.",
    "formula": "For each row: -(y*ln(p)+(1-y)*ln(1-p)); average over selected over rows 1–19.",
    "dataSource": "matchviews.jsx WinProbMatchView; predictions.json nb04 p",
    "pipeline": "Notebook 04 model; matchviews.jsx",
    "population": "Selected match; rows over 1–19 with p available and binary chase_won",
    "kind": "evaluation",
    "kindLabel": "Evaluation / loss",
    "unit": "Evaluation / loss",
    "interpretation": "This is a per-match mean across correlated over snapshots, not an independent-row evaluation.",
    "limitations": "This is a per-match mean across correlated over snapshots, not an independent-row evaluation.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-per-match-brier-score-notebook-04",
    "workspace": "Match Intelligence",
    "label": "Per-match Brier score (Notebook 04)",
    "meaning": "Mean squared probability error for selected chase match.",
    "shortDefinition": "Mean squared probability error for selected chase match.",
    "calculation": "mean((p - y)^2) across available over rows 1–19.",
    "formula": "mean((p - y)^2) across available over rows 1–19.",
    "dataSource": "matchviews.jsx WinProbMatchView",
    "pipeline": "Notebook 04; matchviews.jsx",
    "population": "Selected match, available chase over rows 1–19",
    "kind": "evaluation",
    "kindLabel": "Evaluation / score",
    "unit": "Evaluation / score",
    "interpretation": "0 is perfect; over snapshots within one match are correlated.",
    "limitations": "0 is perfect; over snapshots within one match are correlated.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-historical-score-engine-projected-final-error",
    "workspace": "Match Intelligence",
    "label": "Historical Score Engine projected final / error",
    "meaning": "Notebook 03 projection for final first-innings total and its signed error.",
    "shortDefinition": "Notebook 03 projection for final first-innings total and its signed error.",
    "calculation": "predicted final = cumulative runs + predicted remaining runs; error shown as projected - actual final.",
    "formula": "predicted final = cumulative runs + predicted remaining runs; error shown as projected - actual final.",
    "dataSource": "predictions.json nb03.matches[].first[].projected_total, lo, hi; matches.json final score",
    "pipeline": "Notebook 03; matchdata.js; matchviews.jsx ScoreMatchView",
    "population": "Per-match out-of-sample projections; supplied nb03 metadata says 1,214 matches, 2008–2026; predictions index meta 1,183",
    "kind": "modelled",
    "kindLabel": "Model estimate / runs; derived error",
    "unit": "Model estimate / runs; derived error",
    "interpretation": "This historical Score Engine is distinct from the user-input First Innings Forecast v4 workbench and Scenario Simulator.",
    "limitations": "This historical Score Engine is distinct from the user-input First Innings Forecast v4 workbench and Scenario Simulator.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-score-engine-80-interval-coverage",
    "workspace": "Match Intelligence",
    "label": "Score Engine 80% interval coverage",
    "meaning": "Whether actual final score falls inside the forecast interval at selected over.",
    "shortDefinition": "Whether actual final score falls inside the forecast interval at selected over.",
    "calculation": "covered = lower <= actual_final <= upper.",
    "formula": "covered = lower <= actual_final <= upper.",
    "dataSource": "predictions.json nb03 interval lo/hi; matches.json first_runs",
    "pipeline": "Notebook 03 interval; matchviews.jsx",
    "population": "Per-match predictions where lower/upper available",
    "kind": "evaluation",
    "kindLabel": "Evaluation / boolean or rate",
    "unit": "Evaluation / boolean or rate",
    "interpretation": "Nominal 80% interval; realized coverage must be evaluated on held-out data, not assumed exactly 80%.",
    "limitations": "Nominal 80% interval; realized coverage must be evaluated on held-out data, not assumed exactly 80%.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-score-engine-mae-rmse-bias",
    "workspace": "Match Intelligence",
    "label": "Score Engine MAE / RMSE / bias",
    "meaning": "Error summaries for historical first-innings forecasts.",
    "shortDefinition": "Error summaries for historical first-innings forecasts.",
    "calculation": "MAE=mean(abs(pred-actual)); RMSE=sqrt(mean((pred-actual)^2)); bias=mean(pred-actual). UI groups by season, over, wickets and phase.",
    "formula": "MAE=mean(abs(pred-actual)); RMSE=sqrt(mean((pred-actual)^2)); bias=mean(pred-actual). UI groups by season, over, wickets and phase.",
    "dataSource": "nb03.json mae_by_over, mae_holdout, compare_*; predictions + matches",
    "pipeline": "Notebook 03; main.jsx ScoreEngine diagnostics",
    "population": "Validation seasons 2021–2025 and 2026 holdout; group denominators in exports",
    "kind": "evaluation",
    "kindLabel": "Evaluation / runs",
    "unit": "Evaluation / runs",
    "interpretation": "Check sign convention: source UI error is predicted minus actual; notebook paired gain is reference error minus challenger error.",
    "limitations": "Check sign convention: source UI error is predicted minus actual; notebook paired gain is reference error minus challenger error.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-scenario-simulator-chase-probability-par",
    "workspace": "Match Intelligence",
    "label": "Scenario Simulator chase probability / par",
    "meaning": "Hypothetical chase estimate for user-entered target, runs, wickets, over and venue effect.",
    "shortDefinition": "Hypothetical chase estimate for user-entered target, runs, wickets, over and venue effect.",
    "calculation": "Uses chaseAny/chaseGridSim; trained grid if available, otherwise fallback interpolation/par mapping in lib.js.",
    "formula": "Uses chaseAny/chaseGridSim; trained grid if available, otherwise fallback interpolation/par mapping in lib.js.",
    "dataSource": "nb06 grid_chase/par/context via lib.js loaded D; user-entered state",
    "pipeline": "main.jsx ScenarioSimulator; lib.js chaseAny(), chaseGridSim(), chaseSim()",
    "population": "Arbitrary user scenarios; not historical observed sample",
    "kind": "simulated",
    "kindLabel": "Simulated",
    "unit": "Simulated",
    "interpretation": "Clearly label Scenario simulation. Fallback approximation is not the trained model; UI/code has explicit fallback path.",
    "limitations": "Clearly label Scenario simulation. Fallback approximation is not the trained model; UI/code has explicit fallback path.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-scenario-simulator-first-innings-projection",
    "workspace": "Match Intelligence",
    "label": "Scenario Simulator first-innings projection",
    "meaning": "Hypothetical first-innings projection for user-entered runs/wickets/over/venue effect.",
    "shortDefinition": "Hypothetical first-innings projection for user-entered runs/wickets/over/venue effect.",
    "calculation": "Uses firstAny/firstGridSim; trained grid if available; fallback estimates from par table/league context in lib.js.",
    "formula": "Uses firstAny/firstGridSim; trained grid if available; fallback estimates from par table/league context in lib.js.",
    "dataSource": "nb06 grid_first/par/context via lib.js; user-entered state",
    "pipeline": "main.jsx ScenarioSimulator; lib.js firstAny(), firstGridSim(), firstSim()",
    "population": "Arbitrary hypothetical state",
    "kind": "simulated",
    "kindLabel": "Simulated",
    "unit": "Simulated",
    "interpretation": "Not the deployed v4 forecast; scenario simulator has its own simulation path and possible fallback.",
    "limitations": "Not the deployed v4 forecast; scenario simulator has its own simulation path and possible fallback.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-first-innings-forecast-v4-point-estimate-and-range",
    "workspace": "Match Intelligence",
    "label": "First Innings Forecast v4 point estimate and range",
    "meaning": "Model-driven final-score projection from a supplied completed-over state.",
    "shortDefinition": "Model-driven final-score projection from a supplied completed-over state.",
    "calculation": "Point = current runs + remaining runs from exported champion (stagewise Ridge/Par or Ridge or Par). Ridge applies exported median imputation, scaling and coefficients. Range = point + scale*q10 and point + scale*q90 for that over.",
    "formula": "Point = current runs + remaining runs from exported champion (stagewise Ridge/Par or Ridge or Par). Ridge applies exported median imputation, scaling and coefficients. Range = point + scale*q10 and point + scale*q90 for that over.",
    "dataSource": "first_innings_forecast.json model.point, model.interval.quantiles, context; browser state fields",
    "pipeline": "Notebook 03 v4 export; firstInningsForecast.js predictFirstInningsFromState()",
    "population": "Artifact generated 2026-11-30; training metadata includes matches/snapshots/season range; over checkpoints 1–19",
    "kind": "modelled",
    "kindLabel": "Model estimate / runs + interval",
    "unit": "Model estimate / runs + interval",
    "interpretation": "User-entered state, not a live feed. Model kind and stage_cut come from artifact. Interval is historical residual calibration; not a guarantee.",
    "limitations": "User-entered state, not a live feed. Model kind and stage_cut come from artifact. Interval is historical residual calibration; not a guarantee.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-current-run-rate-wickets-in-hand-forecast-workbench",
    "workspace": "Match Intelligence",
    "label": "Current run rate / wickets in hand (Forecast Workbench)",
    "meaning": "Derived state features displayed alongside user-entered forecast.",
    "shortDefinition": "Derived state features displayed alongside user-entered forecast.",
    "calculation": "CRR=runs/over; wickets_in_hand=10-wickets.",
    "formula": "CRR=runs/over; wickets_in_hand=10-wickets.",
    "dataSource": "User form state in FirstInningsForecastWorkbench.jsx",
    "pipeline": "FirstInningsForecastWorkbench.jsx; firstInningsForecast.js",
    "population": "User input at completed over 1–19",
    "kind": "derived",
    "kindLabel": "Derived",
    "unit": "Derived",
    "interpretation": "Input validation restricts wickets 0–9 and completed overs 1–19.",
    "limitations": "Input validation restricts wickets 0–9 and completed overs 1–19.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-log-loss",
    "workspace": "Advanced Analytics",
    "label": "Log loss",
    "meaning": "Probability quality measure penalizing confident wrong predictions.",
    "shortDefinition": "Probability quality measure penalizing confident wrong predictions.",
    "calculation": "Mean binary cross-entropy: -[y ln(p)+(1-y)ln(1-p)]. Lower is better; notebook 04 compares over snapshots and WPA match-balanced evaluation uses per-match balancing.",
    "formula": "Mean binary cross-entropy: -[y ln(p)+(1-y)ln(1-p)]. Lower is better; notebook 04 compares over snapshots and WPA match-balanced evaluation uses per-match balancing.",
    "dataSource": "nb04.json logloss_by_over/holdout; nb06 start_of_chase/first_innings; WPA holdout metrics",
    "pipeline": "Notebooks 04, 06, 09",
    "population": "Validation 2021–2025; holdout 2026; scope-specific denominators",
    "kind": "evaluation",
    "kindLabel": "Evaluation / loss",
    "unit": "Evaluation / loss",
    "interpretation": "Notebook 09 explicitly selects using match-balanced log loss so long matches do not dominate.",
    "limitations": "Notebook 09 explicitly selects using match-balanced log loss so long matches do not dominate.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-accuracy",
    "workspace": "Advanced Analytics",
    "label": "Accuracy",
    "meaning": "Share of classified states with correct predicted class at chosen threshold.",
    "shortDefinition": "Share of classified states with correct predicted class at chosen threshold.",
    "calculation": "Correct predictions / evaluated predictions; threshold details in notebook/model code and export.",
    "formula": "Correct predictions / evaluated predictions; threshold details in notebook/model code and export.",
    "dataSource": "nb04.json accuracy_by_over/holdout; nb06 first_innings; WPA holdout metrics",
    "pipeline": "Notebooks 04, 06, 09",
    "population": "Validation/holdout split as above",
    "kind": "evaluation",
    "kindLabel": "Evaluation / percentage",
    "unit": "Evaluation / percentage",
    "interpretation": "Threshold must be stated; accuracy alone ignores probability calibration.",
    "limitations": "Threshold must be stated; accuracy alone ignores probability calibration.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-roc-auc",
    "workspace": "Advanced Analytics",
    "label": "ROC-AUC",
    "meaning": "Ranking ability across classification thresholds.",
    "shortDefinition": "Ranking ability across classification thresholds.",
    "calculation": "Area under ROC curve; exact implementation from sklearn metrics in notebook.",
    "formula": "Area under ROC curve; exact implementation from sklearn metrics in notebook.",
    "dataSource": "nb04.json auc_by_over; WPA holdout metrics",
    "pipeline": "Notebooks 04, 09",
    "population": "Notebook 04 export and WPA holdout",
    "kind": "evaluation",
    "kindLabel": "Evaluation / unitless",
    "unit": "Evaluation / unitless",
    "interpretation": "Not present for every task; do not show when export lacks it.",
    "limitations": "Not present for every task; do not show when export lacks it.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-brier-score",
    "workspace": "Advanced Analytics",
    "label": "Brier score",
    "meaning": "Mean squared probability error.",
    "shortDefinition": "Mean squared probability error.",
    "calculation": "mean((p-y)^2).",
    "formula": "mean((p-y)^2).",
    "dataSource": "WPA holdout metrics; matchviews per-match Brier",
    "pipeline": "Notebooks 04/09; matchviews.jsx",
    "population": "WPA holdout: 2026, innings-specific; per-match view is selected match",
    "kind": "evaluation",
    "kindLabel": "Evaluation / score",
    "unit": "Evaluation / score",
    "interpretation": "Lower is better; distinguish match-balanced vs state-weighted summaries.",
    "limitations": "Lower is better; distinguish match-balanced vs state-weighted summaries.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-expected-calibration-error-ece",
    "workspace": "Advanced Analytics",
    "label": "Expected Calibration Error (ECE)",
    "meaning": "Weighted average gap between predicted and observed win rate across probability bins.",
    "shortDefinition": "Weighted average gap between predicted and observed win rate across probability bins.",
    "calculation": "Group predictions into 10 probability bins; ECE = sum(bin_count/total * abs(mean_prediction - observed_win_rate)).",
    "formula": "Group predictions into 10 probability bins; ECE = sum(bin_count/total * abs(mean_prediction - observed_win_rate)).",
    "dataSource": "nb04.json calibration_validation/holdout; nb06 calibration; WPA calibration holdout",
    "pipeline": "Notebooks 04, 06, 09",
    "population": "Validation 2021–2025 / holdout 2026",
    "kind": "evaluation",
    "kindLabel": "Evaluation / probability points",
    "unit": "Evaluation / probability points",
    "interpretation": "Rows within match are correlated; small apparent differences can be noise. Bin edge conventions should be retained.",
    "limitations": "Rows within match are correlated; small apparent differences can be noise. Bin edge conventions should be retained.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-paired-match-bootstrap-gain-and-ci",
    "workspace": "Advanced Analytics",
    "label": "Paired match-bootstrap gain and CI",
    "meaning": "Difference in loss/error between reference and challenger on same matches.",
    "shortDefinition": "Difference in loss/error between reference and challenger on same matches.",
    "calculation": "Regression: gain=reference error - challenger error; classification: gain=reference log loss - challenger log loss. Resample matches 2,000 times; 95% interval.",
    "formula": "Regression: gain=reference error - challenger error; classification: gain=reference log loss - challenger log loss. Resample matches 2,000 times; 95% interval.",
    "dataSource": "nb03/04/05/06 compare_validation/holdout arrays; nb06 timeline_holdout",
    "pipeline": "Notebooks 03–06",
    "population": "Validation 2021–2025 and untouched 2026 holdout",
    "kind": "evaluation",
    "kindLabel": "Evaluation / gain + CI",
    "unit": "Evaluation / gain + CI",
    "interpretation": "Positive gain means challenger better. CI containing zero is reported as noise; do not resample over rows.",
    "limitations": "Positive gain means challenger better. CI containing zero is reported as noise; do not resample over rows.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-playing-xi-feature-gain",
    "workspace": "Advanced Analytics",
    "label": "Playing-XI feature gain",
    "meaning": "Change in first-innings score error or chase log loss after adding pre-match XI features.",
    "shortDefinition": "Change in first-innings score error or chase log loss after adding pre-match XI features.",
    "calculation": "Compare baseline state-only model against static XI and static XI + remaining-batter features; paired match-bootstrap gains.",
    "formula": "Compare baseline state-only model against static XI and static XI + remaining-batter features; paired match-bootstrap gains.",
    "dataSource": "nb05.json validation_summary, holdout_summary, a/b/c_compare, xi_correlation, xi_spread",
    "pipeline": "Notebook 05",
    "population": "Validation 2021–2025; holdout 2026",
    "kind": "evaluation",
    "kindLabel": "Evaluation / gain; may be null",
    "unit": "Evaluation / gain; may be null",
    "interpretation": "Null/negative findings are results. Notebook tests whether XI features add predictive value; it is not player-level impact.",
    "limitations": "Null/negative findings are results. Notebook tests whether XI features add predictive value; it is not player-level impact.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-first-innings-80-prediction-interval",
    "workspace": "Advanced Analytics",
    "label": "First-innings 80% prediction interval",
    "meaning": "Nominal central interval around predicted final score.",
    "shortDefinition": "Nominal central interval around predicted final score.",
    "calculation": "Rolling-origin residuals from last N prior seasons; per over ±1 over smoothing, q10/q90; lower/upper = point + scale*q10/q90. Scale chosen on validation.",
    "formula": "Rolling-origin residuals from last N prior seasons; per over ±1 over smoothing, q10/q90; lower/upper = point + scale*q10/q90. Scale chosen on validation.",
    "dataSource": "nb03.json interval.grid, coverage_validation, coverage_holdout, by_wickets; forecast artifact interval",
    "pipeline": "Notebook 03 v3/v4",
    "population": "Chronological calibration; 2026 holdout once",
    "kind": "evaluation",
    "kindLabel": "Evaluation / runs interval",
    "unit": "Evaluation / runs interval",
    "interpretation": "Do not call it confidence interval; it is a prediction interval. Holdout must not be used to retune.",
    "limitations": "Do not call it confidence interval; it is a prediction interval. Holdout must not be used to retune.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-runs-scored-balls-faced",
    "workspace": "Player Intelligence",
    "label": "Runs scored / balls faced",
    "meaning": "Career or season batting output.",
    "shortDefinition": "Career or season batting output.",
    "calculation": "Precomputed aggregate in player export; batting average/strike rate are also precomputed. Exact upstream grouping code not included in supplied source set.",
    "formula": "Precomputed aggregate in player export; batting average/strike rate are also precomputed. Exact upstream grouping code not included in supplied source set.",
    "dataSource": "player_intelligence.json players[].batting.runs, balls; season_stats[].batting",
    "pipeline": "Player Intelligence export; PlayerIntelligence.jsx",
    "population": "809 players; 1,243 parsed matches; seasons 2008–2026; generated 2026-11-24",
    "kind": "observed",
    "kindLabel": "Observed / aggregate",
    "unit": "Observed / aggregate",
    "interpretation": "Underlying player-intelligence pipeline source is not in supplied ZIPs; do not invent calculation beyond displayed export fields.",
    "limitations": "Underlying player-intelligence pipeline source is not in supplied ZIPs; do not invent calculation beyond displayed export fields.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-batting-average",
    "workspace": "Player Intelligence",
    "label": "Batting average",
    "meaning": "Runs per dismissal in profile.",
    "shortDefinition": "Runs per dismissal in profile.",
    "calculation": "Exported batting.average; definition stated in UI as runs per dismissal.",
    "formula": "Exported batting.average; definition stated in UI as runs per dismissal.",
    "dataSource": "player_intelligence.json players[].batting.average; season_stats[].batting.average",
    "pipeline": "PlayerIntelligence.jsx profile; upstream export pipeline not supplied",
    "population": "809 player profiles, 2008–2026",
    "kind": "derived",
    "kindLabel": "Derived / runs per dismissal",
    "unit": "Derived / runs per dismissal",
    "interpretation": "Exact dismissal denominator implementation not visible in supplied source.",
    "limitations": "Exact dismissal denominator implementation not visible in supplied source.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-strike-rate",
    "workspace": "Player Intelligence",
    "label": "Strike rate",
    "meaning": "Runs scored per 100 balls faced.",
    "shortDefinition": "Runs scored per 100 balls faced.",
    "calculation": "Exported batting.strike_rate; UI defines runs per 100 balls.",
    "formula": "Exported batting.strike_rate; UI defines runs per 100 balls.",
    "dataSource": "player_intelligence.json players[].batting.strike_rate; season_stats",
    "pipeline": "PlayerIntelligence.jsx",
    "population": "809 players, career and season aggregates",
    "kind": "derived",
    "kindLabel": "Derived / runs per 100 balls",
    "unit": "Derived / runs per 100 balls",
    "interpretation": "Displayed rounded; upstream aggregation source not supplied.",
    "limitations": "Displayed rounded; upstream aggregation source not supplied.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-wickets-economy",
    "workspace": "Player Intelligence",
    "label": "Wickets / economy",
    "meaning": "Bowler-credited wickets and runs conceded per over.",
    "shortDefinition": "Bowler-credited wickets and runs conceded per over.",
    "calculation": "Exported bowling.wickets and bowling.economy; UI identifies wickets as bowler-credited and economy with overs.",
    "formula": "Exported bowling.wickets and bowling.economy; UI identifies wickets as bowler-credited and economy with overs.",
    "dataSource": "player_intelligence.json players[].bowling.wickets, economy, overs; bowling_innings",
    "pipeline": "PlayerIntelligence.jsx",
    "population": "809 players; bowling innings export 14,700 rows",
    "kind": "observed",
    "kindLabel": "Observed/derived",
    "unit": "Observed/derived",
    "interpretation": "Economy formula expected from standard cricket stats but upstream pipeline not supplied; use exported field as source of truth.",
    "limitations": "Economy formula expected from standard cricket stats but upstream pipeline not supplied; use exported field as source of truth.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-peer-percentile",
    "workspace": "Player Intelligence",
    "label": "Peer percentile",
    "meaning": "Player's relative standing among players of same inferred role.",
    "shortDefinition": "Player's relative standing among players of same inferred role.",
    "calculation": "Use exported peer_percentiles object; UI says percentiles are role-relative. Exact percentile rank/tie method not present in supplied source.",
    "formula": "Use exported peer_percentiles object; UI says percentiles are role-relative. Exact percentile rank/tie method not present in supplied source.",
    "dataSource": "player_intelligence.json players[].peer_percentiles",
    "pipeline": "Player Intelligence export; PlayerIntelligence.jsx",
    "population": "Player role inferred from workload; population varies by metric and role",
    "kind": "derived",
    "kindLabel": "Derived / percentile",
    "unit": "Derived / percentile",
    "interpretation": "Do not compare percentiles as absolute cross-role skill; exact cohort eligibility and percentile algorithm require pipeline source.",
    "limitations": "Do not compare percentiles as absolute cross-role skill; exact cohort eligibility and percentile algorithm require pipeline source.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-phase-specialisation",
    "workspace": "Player Intelligence",
    "label": "Phase specialisation",
    "meaning": "Runs/wickets by phase for selected player.",
    "shortDefinition": "Runs/wickets by phase for selected player.",
    "calculation": "Sum or display exported phase_splits grouped by player_id/season/phase; frontend uses phase rows.",
    "formula": "Sum or display exported phase_splits grouped by player_id/season/phase; frontend uses phase rows.",
    "dataSource": "player_intelligence.json phase_splits[].batting, bowling",
    "pipeline": "PlayerIntelligence.jsx",
    "population": "8,868 phase split rows; 809 player profiles",
    "kind": "observed",
    "kindLabel": "Observed/derived aggregate",
    "unit": "Observed/derived aggregate",
    "interpretation": "Phase boundaries / aggregation should be taken from export generator; player pipeline source not supplied.",
    "limitations": "Phase boundaries / aggregation should be taken from export generator; player pipeline source not supplied.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-batter-bowler-matchup-balls-runs-dismissals-sr-average-boundaries-dot",
    "workspace": "Player Intelligence",
    "label": "Batter-bowler matchup: balls, runs, dismissals, SR, average, boundaries, dot %",
    "meaning": "Historical matchup record for ordered batter/bowler identity.",
    "shortDefinition": "Historical matchup record for ordered batter/bowler identity.",
    "calculation": "Use exported matchup fields. SR, average and dot_pct are precomputed in export; frontend displays them. Exact formula implementation not included.",
    "formula": "Use exported matchup fields. SR, average and dot_pct are precomputed in export; frontend displays them. Exact formula implementation not included.",
    "dataSource": "player_intelligence.json career_matchups[], matchups[], phase_matchups[] fields balls,runs,dismissals,strike_rate,average,fours,sixes,dot_pct",
    "pipeline": "Player Intelligence export; PlayerIntelligence.jsx",
    "population": "Career 31,363; season 52,001; phase 66,077 rows",
    "kind": "observed",
    "kindLabel": "Observed/derived aggregate",
    "unit": "Observed/derived aggregate",
    "interpretation": "Keep career/season/phase records distinct; low sample sizes should remain visible.",
    "limitations": "Keep career/season/phase records distinct; low sample sizes should remain visible.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-archetypes-strengths-development-similar-players",
    "workspace": "Player Intelligence",
    "label": "Archetypes / strengths / development / similar players",
    "meaning": "Descriptive scouting signals and similarity results.",
    "shortDefinition": "Descriptive scouting signals and similarity results.",
    "calculation": "Precomputed in player export; no source algorithm or scoring formula included in supplied files.",
    "formula": "Precomputed in player export; no source algorithm or scoring formula included in supplied files.",
    "dataSource": "player_intelligence.json players[].scouting, similar_players, recruitment",
    "pipeline": "Player Intelligence export; PlayerIntelligence.jsx",
    "population": "Player pool 809; inferred role; export generated 2026-11-24",
    "kind": "derived",
    "kindLabel": "Derived / descriptive",
    "unit": "Derived / descriptive",
    "interpretation": "Descriptive, not a prediction or verified talent grade; methodology/source pipeline required before formula claims.",
    "limitations": "Descriptive, not a prediction or verified talent grade; methodology/source pipeline required before formula claims.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-recruitment-replacement-candidates",
    "workspace": "Player Intelligence",
    "label": "Recruitment replacement candidates",
    "meaning": "Closest same-role statistical profiles to a selected target.",
    "shortDefinition": "Closest same-role statistical profiles to a selected target.",
    "calculation": "Candidates and similarity/replacement fields are precomputed in recruitment export; exact distance metric not included.",
    "formula": "Candidates and similarity/replacement fields are precomputed in recruitment export; exact distance metric not included.",
    "dataSource": "player_intelligence.json recruitment.player_recruitment",
    "pipeline": "Player Intelligence export; PlayerIntelligence.jsx",
    "population": "Indexed IPL archive; filters depend on role/season/team selections",
    "kind": "derived",
    "kindLabel": "Derived / ranking",
    "unit": "Derived / ranking",
    "interpretation": "Do not label as predictive fit or transfer probability; underlying ranking algorithm not in supplied source.",
    "limitations": "Do not label as predictive fit or transfer probability; underlying ranking algorithm not in supplied source.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-batting-runs-above-expected",
    "workspace": "Player Intelligence",
    "label": "Batting runs above expected",
    "meaning": "Batter's runs minus historical context expected runs for faced balls.",
    "shortDefinition": "Batter's runs minus historical context expected runs for faced balls.",
    "calculation": "batting_runs_above_expected = batting_runs - batting_expected_runs; expected runs sum per-ball baselines matched by innings, phase, wickets, current run-rate band and chase required-rate band where sample allows.",
    "formula": "batting_runs_above_expected = batting_runs - batting_expected_runs; expected runs sum per-ball baselines matched by innings, phase, wickets, current run-rate band and chase required-rate band where sample allows.",
    "dataSource": "player_impact_v2.json player_matches/player_phase_impact/player_seasons; methodology.batting_runs_above_expected",
    "pipeline": "Player Impact v2 export; pipeline_version 2.1; generating notebook/pipeline not in provided notebooks",
    "population": "27,909 player-match rows; 51,233 phase rows; 3,354 player-season rows; 1,243 matches, 2008–2026; generated 2026-11-24",
    "kind": "derived",
    "kindLabel": "Derived / runs above expected",
    "unit": "Derived / runs above expected",
    "interpretation": "Retrospective baseline is leave-one-match-out using past AND future matches. Use chrono_ fields for chronological evaluation.",
    "limitations": "Retrospective baseline is leave-one-match-out using past AND future matches. Use chrono_ fields for chronological evaluation.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-bowling-runs-saved",
    "workspace": "Player Intelligence",
    "label": "Bowling runs saved",
    "meaning": "Expected bowler runs for legal balls minus actual bowler-charged runs.",
    "shortDefinition": "Expected bowler runs for legal balls minus actual bowler-charged runs.",
    "calculation": "bowling_runs_saved = historical expected bowler runs per legal ball * legal balls - actual bowler-charged runs.",
    "formula": "bowling_runs_saved = historical expected bowler runs per legal ball * legal balls - actual bowler-charged runs.",
    "dataSource": "player_impact_v2.json player_matches/player_phase_impact/player_seasons; methodology.bowling_runs_saved",
    "pipeline": "Player Impact v2 export; pipeline_version 2.1",
    "population": "Same impact export coverage; baseline requires coverage",
    "kind": "derived",
    "kindLabel": "Derived / runs saved",
    "unit": "Derived / runs saved",
    "interpretation": "Retrospective unless chrono_ prefix; no fielding attribution.",
    "limitations": "Retrospective unless chrono_ prefix; no fielding attribution.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-bowling-wickets-above-expected",
    "workspace": "Player Intelligence",
    "label": "Bowling wickets above expected",
    "meaning": "Bowler-credited wickets minus expected wickets in matching delivery contexts.",
    "shortDefinition": "Bowler-credited wickets minus expected wickets in matching delivery contexts.",
    "calculation": "actual bowler wickets - expected bowler wickets.",
    "formula": "actual bowler wickets - expected bowler wickets.",
    "dataSource": "player_impact_v2.json methodology.bowling_wickets_above_expected; fields in player_phase_impact/player_seasons",
    "pipeline": "Player Impact v2",
    "population": "Same as above",
    "kind": "derived",
    "kindLabel": "Derived / wickets above expected",
    "unit": "Derived / wickets above expected",
    "interpretation": "Wicket expectation context-specific; not causal and not WPA.",
    "limitations": "Wicket expectation context-specific; not causal and not WPA.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-bowling-dot-balls-above-expected",
    "workspace": "Player Intelligence",
    "label": "Bowling dot balls above expected",
    "meaning": "Actual legal dot balls minus expected legal dot balls from context baseline.",
    "shortDefinition": "Actual legal dot balls minus expected legal dot balls from context baseline.",
    "calculation": "actual legal dot balls - expected legal dot balls.",
    "formula": "actual legal dot balls - expected legal dot balls.",
    "dataSource": "player_impact_v2.json methodology.bowling_dot_balls_above_expected",
    "pipeline": "Player Impact v2",
    "population": "Same as above",
    "kind": "derived",
    "kindLabel": "Derived / balls above expected",
    "unit": "Derived / balls above expected",
    "interpretation": "Dots are already reflected in runs saved; don't add them into combined runs impact.",
    "limitations": "Dots are already reflected in runs saved; don't add them into combined runs impact.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-combined-runs-impact",
    "workspace": "Player Intelligence",
    "label": "Combined runs impact",
    "meaning": "Combined batting and bowling runs impact where each discipline has a valid baseline.",
    "shortDefinition": "Combined batting and bowling runs impact where each discipline has a valid baseline.",
    "calculation": "batting_runs_above_expected + bowling_runs_saved, only for components with baseline.",
    "formula": "batting_runs_above_expected + bowling_runs_saved, only for components with baseline.",
    "dataSource": "player_impact_v2.json player_matches/player_phase_impact/player_seasons; methodology.combined_runs_impact",
    "pipeline": "Player Impact v2",
    "population": "27,909 player-match rows; eligibility/coverage filters apply",
    "kind": "derived",
    "kindLabel": "Derived / runs",
    "unit": "Derived / runs",
    "interpretation": "Wickets and dots excluded; uncovered retrospective rows may contain 0.0 placeholders, not exactly-as-expected. Filter impact_data_coverage/reason. Chronological fields use null.",
    "limitations": "Wickets and dots excluded; uncovered retrospective rows may contain 0.0 placeholders, not exactly-as-expected. Filter impact_data_coverage/reason. Chronological fields use null.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-chronological-player-impact",
    "workspace": "Player Intelligence",
    "label": "Chronological player impact",
    "meaning": "Impact using only strictly earlier matches as reference baseline.",
    "shortDefinition": "Impact using only strictly earlier matches as reference baseline.",
    "calculation": "Fields prefixed chrono_; same-day matches excluded from one another; impact null when no earlier baseline.",
    "formula": "Fields prefixed chrono_; same-day matches excluded from one another; impact null when no earlier baseline.",
    "dataSource": "player_impact_v2.json chrono_* fields; methodology.baseline_modes.chronological",
    "pipeline": "Player Impact v2",
    "population": "Chronological coverage 26,682 player-match rows / 95.6%; 2008–2026",
    "kind": "derived",
    "kindLabel": "Derived / runs or rates",
    "unit": "Derived / runs or rates",
    "interpretation": "Correct for chronological evaluation; early-season rows may be null. Retrospective fields are not chronology-safe.",
    "limitations": "Correct for chronological evaluation; early-season rows may be null. Retrospective fields are not chronology-safe.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "player-intelligence-impact-eligibility-baseline-coverage",
    "workspace": "Player Intelligence",
    "label": "Impact eligibility / baseline coverage",
    "meaning": "Whether record meets sample and coverage policy.",
    "shortDefinition": "Whether record meets sample and coverage policy.",
    "calculation": "Match/phase thresholds: batting >=10 balls, bowling >=12 legal balls; season thresholds 100 batting balls, 120 bowling legal balls; baseline coverage >=90%.",
    "formula": "Match/phase thresholds: batting >=10 balls, bowling >=12 legal balls; season thresholds 100 batting balls, 120 bowling legal balls; baseline coverage >=90%.",
    "dataSource": "player_impact_v2.json methodology.eligibility_policy; *_eligible, *_eligibility, impact_data_coverage",
    "pipeline": "Player Impact v2",
    "population": "Eligibility retained as flags; records not dropped",
    "kind": "derived",
    "kindLabel": "Quality / eligibility",
    "unit": "Quality / eligibility",
    "interpretation": "Do not average impact values without eligibility/coverage filtering.",
    "limitations": "Do not average impact values without eligibility/coverage filtering.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-partnership-runs",
    "workspace": "Team & Tactical",
    "label": "Partnership runs",
    "meaning": "Team runs scored while a pair was together, including extras.",
    "shortDefinition": "Team runs scored while a pair was together, including extras.",
    "calculation": "Sum team runs during active stand; export explicitly notes includes all team runs/extras.",
    "formula": "Sum team runs during active stand; export explicitly notes includes all team runs/extras.",
    "dataSource": "partnership_intelligence.json partnerships[].runs; meta.notes",
    "pipeline": "Partnership Intelligence export; upstream generator not supplied",
    "population": "16,612 partnership records; 5,406 pairs; 1,243 parsed matches; 2008–2026; generated 2026-11-24",
    "kind": "observed",
    "kindLabel": "Observed / runs",
    "unit": "Observed / runs",
    "interpretation": "All runs while pair active; not just batter runs.",
    "limitations": "All runs while pair active; not just batter runs.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-partnership-balls",
    "workspace": "Team & Tactical",
    "label": "Partnership balls",
    "meaning": "Legal deliveries faced while partnership active.",
    "shortDefinition": "Legal deliveries faced while partnership active.",
    "calculation": "Count legal balls only; wides/no-balls excluded.",
    "formula": "Count legal balls only; wides/no-balls excluded.",
    "dataSource": "partnership_intelligence.json partnerships[].balls; meta.notes",
    "pipeline": "Partnership Intelligence export",
    "population": "16,612 partnerships; 2008–2026",
    "kind": "observed",
    "kindLabel": "Observed / legal balls",
    "unit": "Observed / legal balls",
    "interpretation": "A single over can appear in multiple partnerships due to wicket changes.",
    "limitations": "A single over can appear in multiple partnerships due to wicket changes.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-partnership-run-rate",
    "workspace": "Team & Tactical",
    "label": "Partnership run rate",
    "meaning": "Runs scored per six legal balls while pair together.",
    "shortDefinition": "Runs scored per six legal balls while pair together.",
    "calculation": "runs / legal_balls * 6; example export 19 runs / 10 balls = 11.4.",
    "formula": "runs / legal_balls * 6; example export 19 runs / 10 balls = 11.4.",
    "dataSource": "partnership_intelligence.json partnerships[].run_rate; pairs[].run_rate",
    "pipeline": "Partnership Intelligence export",
    "population": "Partnership, pair and context aggregates",
    "kind": "derived",
    "kindLabel": "Derived / runs per over",
    "unit": "Derived / runs per over",
    "interpretation": "Confirm zero-ball handling in generator; exported field is authoritative.",
    "limitations": "Confirm zero-ball handling in generator; exported field is authoritative.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-average-partnership-runs",
    "workspace": "Team & Tactical",
    "label": "Average partnership runs",
    "meaning": "Mean partnership runs for selected pair/team/venue/wicket context.",
    "shortDefinition": "Mean partnership runs for selected pair/team/venue/wicket context.",
    "calculation": "runs / partnerships (average_runs field); aggregate field precomputed.",
    "formula": "runs / partnerships (average_runs field); aggregate field precomputed.",
    "dataSource": "partnership_intelligence.json pairs[].average_runs; team/venue/wicket intelligence",
    "pipeline": "Partnership Intelligence export",
    "population": "Pairs 5,406; partnerships 16,612",
    "kind": "derived",
    "kindLabel": "Derived / runs per stand",
    "unit": "Derived / runs per stand",
    "interpretation": "For team/opposition summaries, matches and partnerships are separate denominators.",
    "limitations": "For team/opposition summaries, matches and partnerships are separate denominators.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-partnership-batter-contributions-extras",
    "workspace": "Team & Tactical",
    "label": "Partnership batter contributions / extras",
    "meaning": "Individual batter runs, balls and extras during stand.",
    "shortDefinition": "Individual batter runs, balls and extras during stand.",
    "calculation": "Export fields batter1_runs, batter2_runs, batter1_balls, batter2_balls, extras; contribution_pct fields are precomputed.",
    "formula": "Export fields batter1_runs, batter2_runs, batter1_balls, batter2_balls, extras; contribution_pct fields are precomputed.",
    "dataSource": "partnership_intelligence.json partnerships[]",
    "pipeline": "Partnership Intelligence export",
    "population": "16,612 records",
    "kind": "observed",
    "kindLabel": "Observed/derived / runs and percentages",
    "unit": "Observed/derived / runs and percentages",
    "interpretation": "Contribution percentages are of total partnership runs, including extras in denominator; exact rounding done upstream.",
    "limitations": "Contribution percentages are of total partnership runs, including extras in denominator; exact rounding done upstream.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-boundary-runs-boundary-count-dot-ball",
    "workspace": "Team & Tactical",
    "label": "Boundary runs / boundary count / dot-ball %",
    "meaning": "Boundary output and dot-ball frequency within a partnership.",
    "shortDefinition": "Boundary output and dot-ball frequency within a partnership.",
    "calculation": "boundary_runs and boundary_count are exported; dot_ball_pct = dot_balls / deliveries * 100 (example 5/12=41.67).",
    "formula": "boundary_runs and boundary_count are exported; dot_ball_pct = dot_balls / deliveries * 100 (example 5/12=41.67).",
    "dataSource": "partnership_intelligence.json partnerships[].boundary_runs,boundary_count,dot_balls,deliveries,dot_ball_pct",
    "pipeline": "Partnership Intelligence export",
    "population": "16,612 partnership records; phase rows 21,222",
    "kind": "derived",
    "kindLabel": "Derived / runs, count, percentage",
    "unit": "Derived / runs, count, percentage",
    "interpretation": "Dot-ball denominator is deliveries in example (12), not legal balls (10); preserve export definition.",
    "limitations": "Dot-ball denominator is deliveries in example (12), not legal balls (10); preserve export definition.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-partnership-fifties-hundreds-best-median-standard-deviation",
    "workspace": "Team & Tactical",
    "label": "Partnership fifties / hundreds / best / median / standard deviation",
    "meaning": "Distribution and milestones across a pair/context's partnership records.",
    "shortDefinition": "Distribution and milestones across a pair/context's partnership records.",
    "calculation": "Precomputed count of stands >=50 / >=100; best=max; median and population/sample stddev implementation not included in export metadata.",
    "formula": "Precomputed count of stands >=50 / >=100; best=max; median and population/sample stddev implementation not included in export metadata.",
    "dataSource": "partnership_intelligence.json pairs[].fifties,hundreds,best_partnership,median_partnership,partnership_runs_stddev",
    "pipeline": "Partnership Intelligence export",
    "population": "5,406 pairs and context aggregates",
    "kind": "derived",
    "kindLabel": "Derived / count and runs",
    "unit": "Derived / count and runs",
    "interpretation": "Exact inclusion and stddev convention not documented; do not infer population vs sample SD.",
    "limitations": "Exact inclusion and stddev convention not documented; do not infer population vs sample SD.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-partnership-win-rate",
    "workspace": "Team & Tactical",
    "label": "Partnership win rate",
    "meaning": "Win rate among distinct matches represented by team/opposition partnership records.",
    "shortDefinition": "Win rate among distinct matches represented by team/opposition partnership records.",
    "calculation": "Export notes win rate uses distinct matches represented; fields wins and win_rate_pct.",
    "formula": "Export notes win rate uses distinct matches represented; fields wins and win_rate_pct.",
    "dataSource": "partnership_intelligence.json team_intelligence[], team_season_intelligence[], opposition_intelligence[]",
    "pipeline": "Partnership Intelligence export",
    "population": "Team 15; team-season 166; directional opposition 166; distinct match denominator",
    "kind": "derived",
    "kindLabel": "Derived / percentage",
    "unit": "Derived / percentage",
    "interpretation": "Team-opposition summaries directional: team is batting side.",
    "limitations": "Team-opposition summaries directional: team is batting side.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-phase-partnership-runs-average-segment",
    "workspace": "Team & Tactical",
    "label": "Phase partnership runs / average segment",
    "meaning": "Partnership output grouped into Powerplay, Middle and Death phase segments.",
    "shortDefinition": "Partnership output grouped into Powerplay, Middle and Death phase segments.",
    "calculation": "Phase boundaries: overs 1–6, 7–15, 16+; phase records are segments; wicket-phase rows are segments, not unique partnerships.",
    "formula": "Phase boundaries: overs 1–6, 7–15, 16+; phase records are segments; wicket-phase rows are segments, not unique partnerships.",
    "dataSource": "partnership_intelligence.json phase_partnerships[], by_phase[], wicket_phase_intelligence[]",
    "pipeline": "Partnership Intelligence export; PartnershipIntelligence.jsx",
    "population": "21,222 phase partnership rows; by_phase has 3 phases",
    "kind": "observed",
    "kindLabel": "Observed/derived aggregate",
    "unit": "Observed/derived aggregate",
    "interpretation": "One partnership may contribute to multiple phases; phase segment count is not unique stand count.",
    "limitations": "One partnership may contribute to multiple phases; phase segment count is not unique stand count.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "team-tactical-season-partnership-trend",
    "workspace": "Team & Tactical",
    "label": "Season partnership trend",
    "meaning": "Partnership volume and average stand size / run rate by season.",
    "shortDefinition": "Partnership volume and average stand size / run rate by season.",
    "calculation": "Frontend consumes trendRows derived from exported team/pair context; exact aggregation function should be preserved from source component when wiring.",
    "formula": "Frontend consumes trendRows derived from exported team/pair context; exact aggregation function should be preserved from source component when wiring.",
    "dataSource": "partnership_intelligence.json by_phase, team_season_intelligence, pair_contexts; PartnershipIntelligence.jsx trendRows",
    "pipeline": "Partnership Intelligence export + PartnershipIntelligence.jsx",
    "population": "Season coverage 2008–2026",
    "kind": "derived",
    "kindLabel": "Derived aggregate",
    "unit": "Derived aggregate",
    "interpretation": "Trend should not combine unique partnerships with phase segments without explicit denominator.",
    "limitations": "Trend should not combine unique partnerships with phase segments without explicit denominator.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-delivery-batting-wpa",
    "workspace": "Match Intelligence",
    "label": "Delivery batting WPA",
    "meaning": "Change in batting team's model win probability caused by moving from pre-delivery to post-delivery state.",
    "shortDefinition": "Change in batting team's model win probability caused by moving from pre-delivery to post-delivery state.",
    "calculation": "batting_wpa = batting_win_prob_after - batting_win_prob_before.",
    "formula": "batting_wpa = batting_win_prob_after - batting_win_prob_before.",
    "dataSource": "wpa/ball_by_ball_wpa.csv columns batting_win_prob_before, batting_win_prob_after, batting_wpa",
    "pipeline": "Notebook 09; wpaService.js",
    "population": "1,182 eligible matches; 284,311 scored delivery rows; 2008–2026; validation 2021–25; holdout 2026",
    "kind": "modelled",
    "kindLabel": "Model-derived / probability delta",
    "unit": "Model-derived / probability delta",
    "interpretation": "WPA is model-state association, not causal proof. Terminal chase overrides are included in last delivery; innings transition not assigned.",
    "limitations": "WPA is model-state association, not causal proof. Terminal chase overrides are included in last delivery; innings transition not assigned.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-team-1-wpa",
    "workspace": "Match Intelligence",
    "label": "Team 1 WPA",
    "meaning": "Change in batting-first team's probability perspective on each delivery.",
    "shortDefinition": "Change in batting-first team's probability perspective on each delivery.",
    "calculation": "team1_wpa = team1_win_prob_after - team1_win_prob_before; innings 1 equals batting WPA; innings 2 is negative batting WPA.",
    "formula": "team1_wpa = team1_win_prob_after - team1_win_prob_before; innings 1 equals batting WPA; innings 2 is negative batting WPA.",
    "dataSource": "wpa CSV team1_win_prob_before/after, team1_wpa; notebook 09 integrity checks",
    "pipeline": "Notebook 09; wpaService.js",
    "population": "284,311 delivery rows",
    "kind": "modelled",
    "kindLabel": "Model-derived / probability delta",
    "unit": "Model-derived / probability delta",
    "interpretation": "Team 1 is batting-first side; don't flip sign without stating perspective.",
    "limitations": "Team 1 is batting-first side; don't flip sign without stating perspective.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-largest-delivery-probability-swing",
    "workspace": "Match Intelligence",
    "label": "Largest delivery probability swing",
    "meaning": "Largest absolute non-terminal team1 WPA delivery in selected match.",
    "shortDefinition": "Largest absolute non-terminal team1 WPA delivery in selected match.",
    "calculation": "Sort non-terminal deliveries by abs(team1Wpa), take first.",
    "formula": "Sort non-terminal deliveries by abs(team1Wpa), take first.",
    "dataSource": "wpa CSV team1_wpa, terminal_state; MatchImpactLab.jsx",
    "pipeline": "Notebook 09; wpaService.js; MatchImpactLab.jsx",
    "population": "Selected match within WPA coverage",
    "kind": "derived",
    "kindLabel": "Derived from model estimate / pp",
    "unit": "Derived from model estimate / pp",
    "interpretation": "Non-terminal filter excludes forced terminal transitions; swing sign is team1 perspective.",
    "limitations": "Non-terminal filter excludes forced terminal transitions; swing sign is team1 perspective.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-top-batting-contribution",
    "workspace": "Match Intelligence",
    "label": "Top batting contribution",
    "meaning": "Player with highest summed batting WPA in selected match.",
    "shortDefinition": "Player with highest summed batting WPA in selected match.",
    "calculation": "For each batter: sum batting_wpa across deliveries where player is batter.",
    "formula": "For each batter: sum batting_wpa across deliveries where player is batter.",
    "dataSource": "wpa CSV batter, batting_wpa; wpaService.js summarizePlayers()",
    "pipeline": "Notebook 09; wpaService.js",
    "population": "Selected match",
    "kind": "derived",
    "kindLabel": "Derived / probability delta",
    "unit": "Derived / probability delta",
    "interpretation": "Descriptive role attribution; does not prove individual causality.",
    "limitations": "Descriptive role attribution; does not prove individual causality.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-top-bowling-contribution",
    "workspace": "Match Intelligence",
    "label": "Top bowling contribution",
    "meaning": "Player with highest summed bowling WPA in selected match.",
    "shortDefinition": "Player with highest summed bowling WPA in selected match.",
    "calculation": "bowlingWpa = -sum(opponent batting_wpa) across deliveries where player is bowler.",
    "formula": "bowlingWpa = -sum(opponent batting_wpa) across deliveries where player is bowler.",
    "dataSource": "wpa CSV bowler, batting_wpa; wpaService.js summarizePlayers()",
    "pipeline": "Notebook 09; wpaService.js",
    "population": "Selected match",
    "kind": "derived",
    "kindLabel": "Derived / probability delta",
    "unit": "Derived / probability delta",
    "interpretation": "Fielding contribution is not separately attributed; role attribution only.",
    "limitations": "Fielding contribution is not separately attributed; role attribution only.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-total-player-wpa",
    "workspace": "Match Intelligence",
    "label": "Total player WPA",
    "meaning": "Sum of batting and bowling WPA attributed to a player in selected match.",
    "shortDefinition": "Sum of batting and bowling WPA attributed to a player in selected match.",
    "calculation": "totalWpa = battingWpa + bowlingWpa.",
    "formula": "totalWpa = battingWpa + bowlingWpa.",
    "dataSource": "wpaService.js summarizePlayers()",
    "pipeline": "Notebook 09; wpaService.js",
    "population": "Selected match",
    "kind": "derived",
    "kindLabel": "Derived / probability delta",
    "unit": "Derived / probability delta",
    "interpretation": "Player can have both batting and bowling events; this is not a skill rating.",
    "limitations": "Player can have both batting and bowling events; this is not a skill rating.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-match-impact-events",
    "workspace": "Match Intelligence",
    "label": "Match impact events",
    "meaning": "Number of selected non-terminal deliveries with absolute batting WPA >= 0.025.",
    "shortDefinition": "Number of selected non-terminal deliveries with absolute batting WPA >= 0.025.",
    "calculation": "Filter !terminal && abs(battingWpa)>=0.025; sort abs descending; top 12 shown in turning-point list, header KPI counts that truncated list.",
    "formula": "Filter !terminal && abs(battingWpa)>=0.025; sort abs descending; top 12 shown in turning-point list, header KPI counts that truncated list.",
    "dataSource": "wpa CSV batting_wpa, terminal_state; MatchImpactLab.jsx turningPoints useMemo",
    "pipeline": "Notebook 09; MatchImpactLab.jsx",
    "population": "Selected match; UI array capped at 12",
    "kind": "derived",
    "kindLabel": "Derived / count",
    "unit": "Derived / count",
    "interpretation": "Important: displayed count is capped at 12, not necessarily total qualifying deliveries.",
    "limitations": "Important: displayed count is capped at 12, not necessarily total qualifying deliveries.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-delivery-event-filters",
    "workspace": "Match Intelligence",
    "label": "Delivery event filters",
    "meaning": "Delivery explorer subsets by wicket, boundary, swing or dot event.",
    "shortDefinition": "Delivery explorer subsets by wicket, boundary, swing or dot event.",
    "calculation": "Wicket: wickets>0; boundary: runsOffBat>=4; swing: abs(battingWpa)>=0.08; dot: totalRuns===0.",
    "formula": "Wicket: wickets>0; boundary: runsOffBat>=4; swing: abs(battingWpa)>=0.08; dot: totalRuns===0.",
    "dataSource": "wpa CSV wickets,runs_off_bat,batting_wpa,total_runs; wpaService.js",
    "pipeline": "MatchImpactLab.jsx",
    "population": "Selected match delivery rows",
    "kind": "observed",
    "kindLabel": "Observed/derived filter",
    "unit": "Observed/derived filter",
    "interpretation": "Swing threshold is 8 percentage points, distinct from 2.5pp turning-point threshold.",
    "limitations": "Swing threshold is 8 percentage points, distinct from 2.5pp turning-point threshold.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-pressure-sample-required-rate",
    "workspace": "Match Intelligence",
    "label": "Pressure sample / required rate",
    "meaning": "Pressure over map and selected pressure context.",
    "shortDefinition": "Pressure over map and selected pressure context.",
    "calculation": "Pressure deliveries selected using adjustable threshold; map shows average required run rate per over and count flagged. Exact threshold/state predicate is component-local and must be preserved from MatchImpactLab.jsx before extracting.",
    "formula": "Pressure deliveries selected using adjustable threshold; map shows average required run rate per over and count flagged. Exact threshold/state predicate is component-local and must be preserved from MatchImpactLab.jsx before extracting.",
    "dataSource": "wpaService.js enriched deliveries: runsNeeded,target,score,wicketsLost; MatchImpactLab.jsx pressureTimeline/selectedPressure",
    "pipeline": "Notebook 09 + MatchImpactLab.jsx",
    "population": "Selected match, chase deliveries with target/state",
    "kind": "derived",
    "kindLabel": "Derived/contextual",
    "unit": "Derived/contextual",
    "interpretation": "Not a trained pressure index. UI labels it an adjustable pressure sample; runs and bowler wickets are descriptive.",
    "limitations": "Not a trained pressure index. UI labels it an adjustable pressure sample; runs and bowler wickets are descriptive.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-phase-runs-bowling-spell",
    "workspace": "Match Intelligence",
    "label": "Phase runs / bowling spell",
    "meaning": "Observed runs, wickets and delivery stats grouped by innings phase or bowler spell.",
    "shortDefinition": "Observed runs, wickets and delivery stats grouped by innings phase or bowler spell.",
    "calculation": "Derived from selected match's delivery records; exact grouping boundaries and spell splitting are component code, not exported model scores.",
    "formula": "Derived from selected match's delivery records; exact grouping boundaries and spell splitting are component code, not exported model scores.",
    "dataSource": "wpa CSV innings, over, total_runs, wickets, bowler; MatchImpactLab.jsx phaseRows/bowlingSpells",
    "pipeline": "Notebook 09; MatchImpactLab.jsx",
    "population": "Selected match; 284,311 delivery records overall",
    "kind": "observed",
    "kindLabel": "Observed aggregate",
    "unit": "Observed aggregate",
    "interpretation": "WPA is separate from phase runs/spell stats; avoid conflating them.",
    "limitations": "WPA is separate from phase runs/spell stats; avoid conflating them.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "match-intelligence-venue-toss-head-to-head-context",
    "workspace": "Match Intelligence",
    "label": "Venue / toss / head-to-head context",
    "meaning": "Descriptive historical match context for selected venue, toss decision and teams.",
    "shortDefinition": "Descriptive historical match context for selected venue, toss decision and teams.",
    "calculation": "Counts and outcomes from connected match index; H2H win count among historical indexed matches. No causal or predictive formula.",
    "formula": "Counts and outcomes from connected match index; H2H win count among historical indexed matches. No causal or predictive formula.",
    "dataSource": "matches.json rows; MatchImpactLab.jsx matchMeta, venueRows, h2hRows",
    "pipeline": "Notebook 08 export; MatchImpactLab.jsx",
    "population": "Historical matches available for selected venue/teams",
    "kind": "contextual",
    "kindLabel": "Contextual / count",
    "unit": "Contextual / count",
    "interpretation": "Not a forecast, physical pitch measurement, or causal toss effect.",
    "limitations": "Not a forecast, physical pitch measurement, or causal toss effect.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-season-score-and-chase-trends",
    "workspace": "Advanced Analytics",
    "label": "Season score and chase trends",
    "meaning": "Average first/second score, chase win share, run rates and high/low by season.",
    "shortDefinition": "Average first/second score, chase win share, run rates and high/low by season.",
    "calculation": "Precomputed season aggregates in explorer.json; source notebook reuses parser and cleaning; exact denominator details are encoded in export generator.",
    "formula": "Precomputed season aggregates in explorer.json; source notebook reuses parser and cleaning; exact denominator details are encoded in export generator.",
    "dataSource": "explorer.json seasons[].avg_first,avg_second,chase_win,first_rr,second_rr,high,low",
    "pipeline": "Notebook 07",
    "population": "19 seasons, 2008–2026; generated 2026-11-21",
    "kind": "derived",
    "kindLabel": "Derived aggregate",
    "unit": "Derived aggregate",
    "interpretation": "Match inclusion governed by common cleaning/funnel; verify denominator if recomputing.",
    "limitations": "Match inclusion governed by common cleaning/funnel; verify denominator if recomputing.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-venue-scoring-venue-effect",
    "workspace": "Advanced Analytics",
    "label": "Venue scoring / venue effect",
    "meaning": "Venue-level average first innings, chase win share and era-adjusted venue effect.",
    "shortDefinition": "Venue-level average first innings, chase win share and era-adjusted venue effect.",
    "calculation": "Precomputed venue fields; Notebook 03 defines venue effect as sum of past match excess (score minus league_recent at that match time) divided by venue past match count + shrinkage 5.",
    "formula": "Precomputed venue fields; Notebook 03 defines venue effect as sum of past match excess (score minus league_recent at that match time) divided by venue past match count + shrinkage 5.",
    "dataSource": "explorer.json venues[].avg_first,chase_win,venue_effect; forecast context venues",
    "pipeline": "Notebook 03 + Notebook 07",
    "population": "Explorer venues 30; nb06 venues 25; forecast context based on training cutoff",
    "kind": "derived",
    "kindLabel": "Derived/model context",
    "unit": "Derived/model context",
    "interpretation": "Do not treat venue_effect as raw average score difference; shrinkage and chronological prior matter.",
    "limitations": "Do not treat venue_effect as raw average score difference; shrinkage and chronological prior matter.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-score-distribution",
    "workspace": "Advanced Analytics",
    "label": "Score distribution",
    "meaning": "Count of usable first-innings scores within exported score bands.",
    "shortDefinition": "Count of usable first-innings scores within exported score bands.",
    "calculation": "Histogram counts by score bucket; UI match list also bins first_runs by floor(score/10)*10.",
    "formula": "Histogram counts by score bucket; UI match list also bins first_runs by floor(score/10)*10.",
    "dataSource": "explorer.json score_hist[].from,to,matches; matchviews.jsx MatchList",
    "pipeline": "Notebook 07; matchviews.jsx",
    "population": "Exported score bands; filtered match list can recompute 10-run bins",
    "kind": "observed",
    "kindLabel": "Observed aggregate",
    "unit": "Observed aggregate",
    "interpretation": "Different histogram views may use different bin widths; label binning.",
    "limitations": "Different histogram views may use different bin widths; label binning.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-run-wicket-by-over-and-era",
    "workspace": "Advanced Analytics",
    "label": "Run/wicket by over and era",
    "meaning": "Over profile of scoring or wicket outcomes grouped by era and innings role.",
    "shortDefinition": "Over profile of scoring or wicket outcomes grouped by era and innings role.",
    "calculation": "Precomputed over_profile arrays for eras 2008–12, 2013–17, 2018–22, 2023+; exact average/normalization encoded in notebook export.",
    "formula": "Precomputed over_profile arrays for eras 2008–12, 2013–17, 2018–22, 2023+; exact average/normalization encoded in notebook export.",
    "dataSource": "explorer.json over_profile",
    "pipeline": "Notebook 07; main.jsx Explorer",
    "population": "4 eras × 20 overs × innings/metric",
    "kind": "derived",
    "kindLabel": "Derived aggregate",
    "unit": "Derived aggregate",
    "interpretation": "Ensure metric selection and innings selector remain explicit.",
    "limitations": "Ensure metric selection and innings selector remain explicit.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "advanced-analytics-season-over-heatmap",
    "workspace": "Advanced Analytics",
    "label": "Season × over heatmap",
    "meaning": "Runs by over for each season.",
    "shortDefinition": "Runs by over for each season.",
    "calculation": "Uses season_over_heat[].runs_by_over.",
    "formula": "Uses season_over_heat[].runs_by_over.",
    "dataSource": "explorer.json season_over_heat[].runs_by_over",
    "pipeline": "Notebook 07",
    "population": "19 seasons; over 1–20",
    "kind": "observed",
    "kindLabel": "Observed aggregate",
    "unit": "Observed aggregate",
    "interpretation": "Exact value normalization from export; not a prediction.",
    "limitations": "Exact value normalization from export; not a prediction.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "data-platform-match-inclusion-funnel",
    "workspace": "Data & Platform",
    "label": "Match inclusion funnel",
    "meaning": "Counts matches retained/excluded by reason.",
    "shortDefinition": "Counts matches retained/excluded by reason.",
    "calculation": "Counts by status categories: ok, rain-adjusted target, tie/no result, first innings curtailed, missing an innings.",
    "formula": "Counts by status categories: ok, rain-adjusted target, tie/no result, first innings curtailed, missing an innings.",
    "dataSource": "matches.json status_counts, funnel; explorer.json funnel",
    "pipeline": "Notebook 07/08; Connect Data",
    "population": "1,243 indexed YAML records; status groups in export",
    "kind": "derived",
    "kindLabel": "Quality / count",
    "unit": "Quality / count",
    "interpretation": "Funnel reasons should remain explicit; don't silently combine exclusion groups.",
    "limitations": "Funnel reasons should remain explicit; don't silently combine exclusion groups.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "data-platform-wpa-training-holdout-metrics",
    "workspace": "Data & Platform",
    "label": "WPA training/holdout metrics",
    "meaning": "Model quality by innings for WPA champion.",
    "shortDefinition": "Model quality by innings for WPA champion.",
    "calculation": "Holdout exports: innings 1 logistic regression log_loss .6742, Brier .2375, accuracy .6204, ROC-AUC .7031, match-balanced log loss .6710; innings 2 log_loss .3501, Brier .1118, accuracy .8367, ROC-AUC .9498, match-balanced log loss .3376.",
    "formula": "Holdout exports: innings 1 logistic regression log_loss .6742, Brier .2375, accuracy .6204, ROC-AUC .7031, match-balanced log loss .6710; innings 2 log_loss .3501, Brier .1118, accuracy .8367, ROC-AUC .9498, match-balanced log loss .3376.",
    "dataSource": "wpa_run_summary.json holdout_metrics; wpa_holdout_metrics.csv; metadata",
    "pipeline": "Notebook 09",
    "population": "Holdout 2026: 70 matches, 8,853 states innings1; 70 matches, 8,151 states innings2",
    "kind": "evaluation",
    "kindLabel": "Evaluation",
    "unit": "Evaluation",
    "interpretation": "These are supplied artifact values; calibration must be shown alongside. No causal player attribution.",
    "limitations": "These are supplied artifact values; calibration must be shown alongside. No causal player attribution.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "data-platform-player-impact-reconciliation",
    "workspace": "Data & Platform",
    "label": "Player Impact reconciliation",
    "meaning": "Audit that phase totals reconcile to player-match totals and player-match totals to player-season totals.",
    "shortDefinition": "Audit that phase totals reconcile to player-match totals and player-match totals to player-season totals.",
    "calculation": "Use reconciliation.checks and tolerance rules from export; overall reconciliation_passed=true.",
    "formula": "Use reconciliation.checks and tolerance rules from export; overall reconciliation_passed=true.",
    "dataSource": "player_impact_v2.json reconciliation, meta.reconciliation_passed",
    "pipeline": "Player Impact v2 pipeline export",
    "population": "27,909 player-match rows; 51,233 phase rows; 3,354 season rows",
    "kind": "derived",
    "kindLabel": "Quality / audit",
    "unit": "Quality / audit",
    "interpretation": "Keep tolerances and mismatch samples available; do not reduce to a generic green badge.",
    "limitations": "Keep tolerances and mismatch samples available; do not reduce to a generic green badge.",
    "references": [
      "Verified from supplied source"
    ]
  },
  {
    "id": "data-platform-loaded-artifact-status-generated-timestamp",
    "workspace": "Data & Platform",
    "label": "Loaded artifact status / generated timestamp",
    "meaning": "Whether required static JSON/CSV exports loaded and basic schema requirements pass.",
    "shortDefinition": "Whether required static JSON/CSV exports loaded and basic schema requirements pass.",
    "calculation": "Frontend validateExport checks required keys; metadata.generated used for freshness display.",
    "formula": "Frontend validateExport checks required keys; metadata.generated used for freshness display.",
    "dataSource": "data/*.json meta/generated; main.jsx ConnectData REQUIRED/validateExport; wpa status",
    "pipeline": "Static export ingestion + browser/server data store",
    "population": "Current ZIP contains 30 data entries; source app has schema checks",
    "kind": "derived",
    "kindLabel": "Operational / status",
    "unit": "Operational / status",
    "interpretation": "Status means file/schema availability, not independent correctness or freshness.",
    "limitations": "Status means file/schema availability, not independent correctness or freshness.",
    "references": [
      "Verified from supplied source"
    ]
  }
];

const NORMALIZE = (value) => String(value ?? "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const METRIC_ALIASES = {
  "matches": "match-intelligence-matches",
  "usable-matches": "match-intelligence-usable-matches",
  "average-first-innings-score": "match-intelligence-average-first-innings-score",
  "average-second-innings-score": "match-intelligence-average-second-innings-score",
  "chase-success": "match-intelligence-chase-success",
  "teams-venues": "match-intelligence-teams-venues",
  "current-run-rate-crr": "match-intelligence-current-run-rate-crr",
  "required-run-rate-rrr": "match-intelligence-required-run-rate-rrr",
  "runs-needed": "match-intelligence-runs-needed",
  "balls-left": "match-intelligence-balls-left",
  "chase-par-margin": "match-intelligence-chase-par-margin",
  "chase-win-probability-notebook-04": "match-intelligence-chase-win-probability-notebook-04",
  "start-of-chase-win-probability-notebook-06": "match-intelligence-start-of-chase-win-probability-notebook-06",
  "first-innings-win-probability-notebook-06-integrated": "match-intelligence-first-innings-win-probability-notebook-06-integrated",
  "whole-match-win-probability-timeline": "match-intelligence-whole-match-win-probability-timeline",
  "largest-probability-swing-over-level": "match-intelligence-largest-probability-swing-over-level",
  "per-match-log-loss-notebook-04": "match-intelligence-per-match-log-loss-notebook-04",
  "per-match-brier-score-notebook-04": "match-intelligence-per-match-brier-score-notebook-04",
  "historical-score-engine-projected-final-error": "match-intelligence-historical-score-engine-projected-final-error",
  "score-engine-80-interval-coverage": "match-intelligence-score-engine-80-interval-coverage",
  "score-engine-mae-rmse-bias": "match-intelligence-score-engine-mae-rmse-bias",
  "scenario-simulator-chase-probability-par": "match-intelligence-scenario-simulator-chase-probability-par",
  "scenario-simulator-first-innings-projection": "match-intelligence-scenario-simulator-first-innings-projection",
  "first-innings-forecast-v4-point-estimate-and-range": "match-intelligence-first-innings-forecast-v4-point-estimate-and-range",
  "current-run-rate-wickets-in-hand-forecast-workbench": "match-intelligence-current-run-rate-wickets-in-hand-forecast-workbench",
  "log-loss": "advanced-analytics-log-loss",
  "accuracy": "advanced-analytics-accuracy",
  "roc-auc": "advanced-analytics-roc-auc",
  "brier-score": "advanced-analytics-brier-score",
  "expected-calibration-error-ece": "advanced-analytics-expected-calibration-error-ece",
  "paired-match-bootstrap-gain-and-ci": "advanced-analytics-paired-match-bootstrap-gain-and-ci",
  "playing-xi-feature-gain": "advanced-analytics-playing-xi-feature-gain",
  "first-innings-80-prediction-interval": "advanced-analytics-first-innings-80-prediction-interval",
  "runs-scored-balls-faced": "player-intelligence-runs-scored-balls-faced",
  "batting-average": "player-intelligence-batting-average",
  "strike-rate": "player-intelligence-strike-rate",
  "wickets-economy": "player-intelligence-wickets-economy",
  "peer-percentile": "player-intelligence-peer-percentile",
  "phase-specialisation": "player-intelligence-phase-specialisation",
  "batter-bowler-matchup-balls-runs-dismissals-sr-average-boundaries-dot": "player-intelligence-batter-bowler-matchup-balls-runs-dismissals-sr-average-boundaries-dot",
  "archetypes-strengths-development-similar-players": "player-intelligence-archetypes-strengths-development-similar-players",
  "recruitment-replacement-candidates": "player-intelligence-recruitment-replacement-candidates",
  "batting-runs-above-expected": "player-intelligence-batting-runs-above-expected",
  "bowling-runs-saved": "player-intelligence-bowling-runs-saved",
  "bowling-wickets-above-expected": "player-intelligence-bowling-wickets-above-expected",
  "bowling-dot-balls-above-expected": "player-intelligence-bowling-dot-balls-above-expected",
  "combined-runs-impact": "player-intelligence-combined-runs-impact",
  "chronological-player-impact": "player-intelligence-chronological-player-impact",
  "impact-eligibility-baseline-coverage": "player-intelligence-impact-eligibility-baseline-coverage",
  "partnership-runs": "team-tactical-partnership-runs",
  "partnership-balls": "team-tactical-partnership-balls",
  "partnership-run-rate": "team-tactical-partnership-run-rate",
  "average-partnership-runs": "team-tactical-average-partnership-runs",
  "partnership-batter-contributions-extras": "team-tactical-partnership-batter-contributions-extras",
  "boundary-runs-boundary-count-dot-ball": "team-tactical-boundary-runs-boundary-count-dot-ball",
  "partnership-fifties-hundreds-best-median-standard-deviation": "team-tactical-partnership-fifties-hundreds-best-median-standard-deviation",
  "partnership-win-rate": "team-tactical-partnership-win-rate",
  "phase-partnership-runs-average-segment": "team-tactical-phase-partnership-runs-average-segment",
  "season-partnership-trend": "team-tactical-season-partnership-trend",
  "delivery-batting-wpa": "match-intelligence-delivery-batting-wpa",
  "team-1-wpa": "match-intelligence-team-1-wpa",
  "largest-delivery-probability-swing": "match-intelligence-largest-delivery-probability-swing",
  "top-batting-contribution": "match-intelligence-top-batting-contribution",
  "top-bowling-contribution": "match-intelligence-top-bowling-contribution",
  "total-player-wpa": "match-intelligence-total-player-wpa",
  "match-impact-events": "match-intelligence-match-impact-events",
  "delivery-event-filters": "match-intelligence-delivery-event-filters",
  "pressure-sample-required-rate": "match-intelligence-pressure-sample-required-rate",
  "phase-runs-bowling-spell": "match-intelligence-phase-runs-bowling-spell",
  "venue-toss-head-to-head-context": "match-intelligence-venue-toss-head-to-head-context",
  "season-score-and-chase-trends": "advanced-analytics-season-score-and-chase-trends",
  "venue-scoring-venue-effect": "advanced-analytics-venue-scoring-venue-effect",
  "score-distribution": "advanced-analytics-score-distribution",
  "run-wicket-by-over-and-era": "advanced-analytics-run-wicket-by-over-and-era",
  "season-over-heatmap": "advanced-analytics-season-over-heatmap",
  "match-inclusion-funnel": "data-platform-match-inclusion-funnel",
  "wpa-training-holdout-metrics": "data-platform-wpa-training-holdout-metrics",
  "player-impact-reconciliation": "data-platform-player-impact-reconciliation",
  "loaded-artifact-status-generated-timestamp": "data-platform-loaded-artifact-status-generated-timestamp",
  "average-first-innings": "match-intelligence-average-first-innings-score",
  "average-second-innings": "match-intelligence-average-second-innings-score",
  "chase-success-rate": "match-intelligence-chase-success",
  "economy": "player-intelligence-wickets-economy",
  "wickets": "player-intelligence-wickets-economy",
  "partnerships": "team-tactical-partnership-runs",
  "run-rate": "team-tactical-partnership-run-rate",
  "runs": "team-tactical-partnership-runs",
  "balls": "team-tactical-partnership-balls",
  "batting-wpa": "match-intelligence-delivery-batting-wpa",
  "largest-swing": "match-intelligence-largest-delivery-probability-swing",
  "ece": "advanced-analytics-expected-calibration-error-ece",
  "mae": "match-intelligence-score-engine-mae-rmse-bias",
  "rmse": "match-intelligence-score-engine-mae-rmse-bias",
  "runs-scored": "player-intelligence-runs-scored-balls-faced",
  "average-stand": "team-tactical-average-partnership-runs",
  "runs-added-together": "team-tactical-partnership-runs",
  "partnerships-analysed": "team-tactical-partnership-runs",
  "highest-partnership": "team-tactical-partnership-runs",
  "highest-stand": "team-tactical-partnership-runs",
  "boundary-count": "team-tactical-boundary-runs-boundary-count-dot-ball",
  "boundary-runs": "team-tactical-boundary-runs-boundary-count-dot-ball",
  "dot-ball-rate": "team-tactical-boundary-runs-boundary-count-dot-ball",
  "phase-run-rate": "team-tactical-phase-partnership-runs-average-segment",
  "largest-probability-swing": "match-intelligence-largest-delivery-probability-swing",
  "head-to-head-matches": "match-intelligence-venue-toss-head-to-head-context",
  "venue-matches": "match-intelligence-venue-toss-head-to-head-context",
  "80-interval": "match-intelligence-score-engine-80-interval-coverage",
  "predicted-final-score": "match-intelligence-historical-score-engine-projected-final-error",
  "projected-total": "match-intelligence-historical-score-engine-projected-final-error",
  "overall-mae": "match-intelligence-score-engine-mae-rmse-bias",
  "overall-rmse": "match-intelligence-score-engine-mae-rmse-bias",
  "prediction-bias": "match-intelligence-score-engine-mae-rmse-bias",
  "prediction-error": "match-intelligence-historical-score-engine-projected-final-error",
  "current-rate": "match-intelligence-current-run-rate-crr",
  "margin-vs-par": "match-intelligence-chase-par-margin",
  "par-at-this-stage": "match-intelligence-chase-par-margin",
  "2026-chase-win-rate": "match-intelligence-chase-success",
  "validation-log-loss": "advanced-analytics-log-loss",
  "champion-log-loss": "advanced-analytics-log-loss",
  "holdout-ece": "advanced-analytics-expected-calibration-error-ece",
  "validation-ece": "advanced-analytics-expected-calibration-error-ece"
};

const BY_ID = new Map(METRIC_REGISTRY.map((metric) => [metric.id, metric]));

export function getMetricById(id) {
  return id ? BY_ID.get(id) || null : null;
}

export function getMetricByLabel(label) {
  const key = NORMALIZE(label);
  const id = METRIC_ALIASES[key];
  if (id) return getMetricById(id);
  return METRIC_REGISTRY.find((metric) => NORMALIZE(metric.label) === key) || null;
}

export function getMetricsByWorkspace(workspace) {
  return METRIC_REGISTRY.filter((metric) => metric.workspace === workspace);
}
