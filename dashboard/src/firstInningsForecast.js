// Exact browser-side inference for Notebook 03 v4 deployment artifact.
// No model approximation: Ridge uses the exported sklearn imputer/scaler/coefficients;
// the final-over Par branch uses the exported training lookup table.
export function standardizeForecastVenue(value, aliases = {}) {
  if (typeof value !== "string" || !value.trim()) return "Unknown";
  const raw = value.split(",")[0].replace(/\./g, " ").replace(/\s+/g, " ").trim();
  const key = raw.toLowerCase();
  return aliases[key] || raw;
}

function finiteNumber(value, name, { min = -Infinity, max = Infinity } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${name} must be a number between ${min} and ${max}.`);
  }
  return n;
}

function venueContext(venue, context) {
  const normalized = standardizeForecastVenue(venue, context.venue_aliases || {});
  const row = (context.venues || []).find((v) => v.venue === normalized);
  const n = row ? Number(row.matches) : 0;
  const excessSum = row ? Number(row.excess_sum) : 0;
  const finalScoreSum = row ? Number(row.final_score_sum) : 0;
  const shrink = Number(context.venue_shrink ?? 5);
  const league = Number(context.league_recent);
  return {
    venue: normalized,
    league_recent: league,
    venue_n: n,
    venue_effect: excessSum / (n + shrink),
    venue_prior: (finalScoreSum + shrink * league) / (n + shrink),
  };
}

function makeFeatures(state, context) {
  const over = finiteNumber(state.over, "Completed overs", { min: 1, max: 19 });
  if (!Number.isInteger(over)) throw new Error("Completed overs must be a whole number from 1 to 19.");
  const runs = finiteNumber(state.runs, "Current runs", { min: 0 });
  const wickets = finiteNumber(state.wickets, "Wickets lost", { min: 0, max: 9 });
  const boundaries = finiteNumber(state.boundaries, "Cumulative boundaries", { min: 0, max: Math.floor(runs / 4) });
  if (![runs, wickets, boundaries].every(Number.isInteger)) {
    throw new Error("Runs, wickets and boundaries must be whole numbers.");
  }

  const runsLast5 = over <= 5 ? runs : finiteNumber(state.runsLast5, "Runs in last five overs", { min: 0, max: runs });
  const wicketsLast5 = over <= 5 ? wickets : finiteNumber(state.wicketsLast5, "Wickets in last five overs", { min: 0, max: wickets });
  const runsLast3 = over <= 3 ? runs : finiteNumber(state.runsLast3, "Runs in last three overs", { min: 0, max: runs });
  const powerplayRuns = over <= 6 ? runs : finiteNumber(state.powerplayRuns, "Powerplay runs", { min: 0, max: runs });
  const powerplayWickets = over <= 6 ? wickets : finiteNumber(state.powerplayWickets, "Powerplay wickets", { min: 0, max: wickets });
  [runsLast5, wicketsLast5, runsLast3, powerplayRuns, powerplayWickets].forEach((v) => {
    if (!Number.isFinite(v) || !Number.isInteger(v)) throw new Error("Rolling and powerplay inputs must be whole numbers.");
  });

  const ctx = venueContext(state.venue, context);
  const oversLeft = 20 - over;
  const wicketsInHand = 10 - wickets;
  const runRate = runs / over;
  const rrLast5 = runsLast5 / Math.min(over, 5);
  const rrLast3 = runsLast3 / Math.min(over, 3);
  const phase = over <= 6 ? 0 : over <= 15 ? 1 : 2;
  const crrRemaining = runRate * oversLeft;

  return {
    over, overs_left: oversLeft, runs, wickets, wickets_in_hand: wicketsInHand,
    run_rate: runRate, runs_last5: runsLast5, wkts_last5: wicketsLast5,
    rr_last5: rrLast5, boundaries, venue_effect: ctx.venue_effect,
    venue_n: ctx.venue_n, league_recent: ctx.league_recent,
    pp_runs: powerplayRuns, pp_wkts: powerplayWickets, rr_last3: rrLast3,
    phase, hand_x_rr: wicketsInHand * runs / over,
    crr_remaining: crrRemaining, form_remaining: rrLast5 * oversLeft,
    form3_remaining: rrLast3 * oversLeft,
    league_remaining: ctx.league_recent / 20 * oversLeft,
    venue_remaining: ctx.venue_effect / 20 * oversLeft,
    hand_x_left: wicketsInHand * oversLeft,
    hand_x_crr_rem: wicketsInHand * crrRemaining / 10,
    phase_mid: phase === 1 ? 1 : 0,
    phase_death: phase === 2 ? 1 : 0,
    venue_name: ctx.venue,
  };
}

function ridgeRemaining(features, ridge) {
  const order = ridge.feature_order || [];
  if (!order.length || order.length !== ridge.coefficients.length) {
    throw new Error("Forecast artifact has an invalid Ridge feature definition.");
  }
  let prediction = Number(ridge.intercept);
  for (let i = 0; i < order.length; i += 1) {
    const key = order[i];
    const raw = features[key];
    const median = Number(ridge.imputer_median[i]);
    const mean = Number(ridge.scaler_mean[i]);
    const scale = Number(ridge.scaler_scale[i]);
    const coefficient = Number(ridge.coefficients[i]);
    const value = Number.isFinite(raw) ? raw : median;
    if (![median, mean, scale, coefficient].every(Number.isFinite) || scale === 0) {
      throw new Error(`Invalid Ridge artifact values for feature ${key}.`);
    }
    prediction += ((value - mean) / scale) * coefficient;
  }
  return prediction;
}

function parRemaining(over, wickets, par) {
  const wicketBucket = Math.min(6, wickets);
  const exact = par.by_over_wickets?.[`${over}|${wicketBucket}`];
  const fallback = par.by_over?.[String(over)];
  const value = exact ?? fallback;
  if (!Number.isFinite(Number(value))) {
    throw new Error(`No trained Par-table value exists for over ${over}, wicket bucket ${wicketBucket}.`);
  }
  return Number(value);
}

export function predictFirstInningsFromState(state, artifact) {
  if (!artifact || artifact.schema_version !== 1 ||
      artifact.artifact_type !== "cricket_analytics_lab_first_innings_forecast") {
    throw new Error("Forecast artifact is missing or has an unsupported schema. Run Notebook 03 v4 export first.");
  }
  const features = makeFeatures(state, artifact.context || {});
  const point = artifact.model?.point;
  if (!point) throw new Error("Forecast artifact does not contain a point model.");

  let remaining;
  if (point.kind === "stagewise_ridge_par") {
    remaining = features.over > Number(point.stage_cut)
      ? parRemaining(features.over, features.wickets, point.par)
      : ridgeRemaining(features, point.ridge);
  } else if (point.kind === "ridge") {
    remaining = ridgeRemaining(features, point.ridge);
  } else if (point.kind === "par") {
    remaining = parRemaining(features.over, features.wickets, point.par);
  } else {
    throw new Error(`Unsupported exported model kind: ${point.kind}`);
  }

  const predictedFinal = features.runs + remaining;
  const interval = artifact.model.interval;
  const q = interval?.quantiles?.[String(features.over)];
  if (!q || !Number.isFinite(Number(q.q10)) || !Number.isFinite(Number(q.q90))) {
    throw new Error(`Prediction interval is unavailable for over ${features.over}.`);
  }
  const scale = Number(interval.scale);
  const lower = predictedFinal + scale * Number(q.q10);
  const upper = predictedFinal + scale * Number(q.q90);
  if (![predictedFinal, lower, upper].every(Number.isFinite) || lower > upper) {
    throw new Error("The model returned an invalid prediction range. Check the exported artifact.");
  }

  return {
    over: features.over,
    currentScore: `${features.runs}/${features.wickets}`,
    predictedFinal,
    lower,
    upper,
    modelName: artifact.model.name,
    venue: features.venue_name,
    dataCutoff: artifact.context.data_cutoff,
    note: "Forecast at the end of the selected completed over. It is a model estimate, not a live ball feed.",
    features,
  };
}
