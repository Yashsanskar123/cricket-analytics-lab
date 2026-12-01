import React, { useEffect, useMemo, useState } from "react";
import { predictFirstInningsFromState } from "./firstInningsForecast.js";
import "./first-innings-forecast.css";

const DEFAULT_STATE = {
  over: 10,
  runs: 92,
  wickets: 2,
  boundaries: 12,
  runsLast5: 54,
  wicketsLast5: 1,
  runsLast3: 24,
  powerplayRuns: 50,
  powerplayWickets: 1,
  venue: "Wankhede Stadium",
};

function NumberField({ label, value, onChange, min = 0, max, disabled = false, help }) {
  return (
    <label className={`fif-field ${disabled ? "is-disabled" : ""}`}>
      <span className="fif-field-label">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step="1"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
      {help && <small>{help}</small>}
    </label>
  );
}

export default function FirstInningsForecastWorkbench() {
  const [artifact, setArtifact] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(DEFAULT_STATE);
  const [result, setResult] = useState(null);
  const [predictionError, setPredictionError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/data/first_innings_forecast.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Forecast artifact request failed (${response.status}).`);
        return response.json();
      })
      .then((json) => {
        if (!active) return;
        setArtifact(json);
        setLoadError("");
        const venues = (json.context?.venues || []).map((v) => v.venue);
        setForm((current) => ({
          ...current,
          venue: venues.includes(current.venue) ? current.venue : (venues[0] || "Unknown"),
        }));
      })
      .catch((error) => {
        if (active) setLoadError(error.message || "Could not load forecast artifact.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const venues = useMemo(
    () => (artifact?.context?.venues || []).map((v) => v.venue).sort((a, b) => a.localeCompare(b)),
    [artifact]
  );

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setResult(null);
    setPredictionError("");
  };

  const submit = (event) => {
    event.preventDefault();
    try {
      const required = ["over", "runs", "wickets", "boundaries"];
      if (Number(form.over) > 5) required.push("runsLast5", "wicketsLast5");
      if (Number(form.over) > 3) required.push("runsLast3");
      if (Number(form.over) > 6) required.push("powerplayRuns", "powerplayWickets");
      const blank = required.find((key) => String(form[key]).trim() === "");
      if (blank) throw new Error(`Enter a value for ${blank}.`);
      const prediction = predictFirstInningsFromState({
        ...form,
        over: Number(form.over),
        runs: Number(form.runs),
        wickets: Number(form.wickets),
        boundaries: Number(form.boundaries),
        runsLast5: Number(form.runsLast5),
        wicketsLast5: Number(form.wicketsLast5),
        runsLast3: Number(form.runsLast3),
        powerplayRuns: Number(form.powerplayRuns),
        powerplayWickets: Number(form.powerplayWickets),
      }, artifact);
      setResult(prediction);
      setPredictionError("");
    } catch (error) {
      setResult(null);
      setPredictionError(error.message || "Prediction could not be calculated.");
    }
  };

  const over = Number(form.over);
  const needsLast5 = over > 5;
  const needsLast3 = over > 3;
  const needsPowerplay = over > 6;

  return (
    <section className="fif-shell">
      <div className="fif-topline">
        <div className="fif-heading">
          <div className="fif-kicker"><span className="fif-live-dot" /> NOTEBOOK 03 <span className="fif-kicker-sep">/</span> FIRST-INNINGS INTELLIGENCE</div>
          <h3>Innings Forecast <span>Workbench</span></h3>
          <p>Model-driven final-score projection using the current innings state, recent scoring form and historical venue context.</p>
        </div>
        <span className={`fif-status ${artifact ? "is-ready" : "is-waiting"}`}>
          <span className="fif-status-dot" /> {loading ? "Loading model" : artifact ? "MODEL ONLINE" : "MODEL OFFLINE"}
        </span>
      </div>

      {loading && <div className="fif-message">Loading the trained Notebook 03 model artifact…</div>}
      {!loading && loadError && (
        <div className="fif-message is-error">
          <b>Forecast model not connected.</b>
          <span>{loadError}</span>
          <span>Run Notebook 03 v4's final export cell and place <code>first_innings_forecast.json</code> in <code>dashboard/public/data/</code>.</span>
        </div>
      )}

      {artifact && (
        <form onSubmit={submit} className="fif-workspace">
          <div className="fif-statebar">
            <div className="fif-state-score">
              <span className="fif-mini-label">LIVE INNINGS STATE</span>
              <strong>{form.runs || 0}<i>/</i>{form.wickets || 0}</strong>
              <span>after {form.over || 0} overs <b>·</b> {Math.max(0, 20 - Number(form.over || 0))} overs remaining</span>
            </div>
            <div className="fif-state-metrics">
              <div><small>Current run rate</small><b>{Number(form.over) > 0 ? (Number(form.runs || 0) / Number(form.over)).toFixed(2) : "—"}</b></div>
              <div><small>Wickets left</small><b>{Math.max(0, 10 - Number(form.wickets || 0))}</b></div>
              <div><small>Boundaries</small><b>{form.boundaries || 0}</b></div>
            </div>
          </div>

          <div className="fif-input-heading">
            <div><span className="fif-section-index">01</span><div><h4>Match situation</h4><p>Enter the score at the end of a completed over.</p></div></div>
            <span className="fif-section-note">REQUIRED MATCH STATE</span>
          </div>
          <div className="fif-form-grid fif-primary-grid">
            <NumberField label="Overs completed" value={form.over} min={1} max={19} onChange={(v) => update("over", v)} help="Forecast checkpoints: overs 1–19." />
            <NumberField label="Current runs" value={form.runs} min={0} onChange={(v) => update("runs", v)} />
            <NumberField label="Wickets lost" value={form.wickets} min={0} max={9} onChange={(v) => update("wickets", v)} help="A completed innings cannot be all out." />
            <NumberField label="Boundaries so far" value={form.boundaries} min={0} max={Math.floor(Number(form.runs) / 4)} onChange={(v) => update("boundaries", v)} help="Cumulative fours and sixes." />
          </div>

          <div className="fif-input-heading fif-secondary-heading">
            <div><span className="fif-section-index">02</span><div><h4>Scoring form & conditions</h4><p>Recent momentum and innings context used by the trained model.</p></div></div>
            <span className="fif-section-note">ROLLING FEATURES</span>
          </div>
          <div className="fif-form-grid fif-context-grid">
            <NumberField label="Runs · last 5 overs" value={form.runsLast5} min={0} max={Number(form.runs)} disabled={!needsLast5} onChange={(v) => update("runsLast5", v)} help={needsLast5 ? "Previous five completed overs." : "Not required at this checkpoint."} />
            <NumberField label="Wickets · last 5 overs" value={form.wicketsLast5} min={0} max={Number(form.wickets)} disabled={!needsLast5} onChange={(v) => update("wicketsLast5", v)} help={needsLast5 ? "Wickets lost in the previous five." : "Not required at this checkpoint."} />
            <NumberField label="Runs · last 3 overs" value={form.runsLast3} min={0} max={Number(form.runs)} disabled={!needsLast3} onChange={(v) => update("runsLast3", v)} help={needsLast3 ? "Previous three completed overs." : "Not required at this checkpoint."} />
            <label className="fif-field">
              <span className="fif-field-label">Venue</span>
              <select value={form.venue} onChange={(event) => update("venue", event.target.value)}>
                {venues.map((venue) => <option key={venue} value={venue}>{venue}</option>)}
                {!venues.length && <option value="Unknown">Unknown venue</option>}
              </select>
              <small>Historical venue context from Notebook 03.</small>
            </label>
            <NumberField label="Powerplay runs · overs 1–6" value={form.powerplayRuns} min={0} max={Number(form.runs)} disabled={!needsPowerplay} onChange={(v) => update("powerplayRuns", v)} help={needsPowerplay ? "Actual cumulative powerplay runs." : "Not required at this checkpoint."} />
            <NumberField label="Powerplay wickets" value={form.powerplayWickets} min={0} max={Number(form.wickets)} disabled={!needsPowerplay} onChange={(v) => update("powerplayWickets", v)} help={needsPowerplay ? "Wickets lost during overs 1–6." : "Not required at this checkpoint."} />
          </div>

          <div className="fif-actions">
            <button type="submit" className="fif-submit"><span>Run forecast</span><b>→</b></button>
            <div className="fif-model-meta"><span className="fif-model-pulse" /> <span>Champion model</span><b>{artifact.model?.name || "Notebook 03"}</b></div>
          </div>
        </form>
      )}

      {predictionError && <div className="fif-message is-error">{predictionError}</div>}

      {result && (
        <div className="fif-result">
          <div className="fif-result-header"><div><span className="fif-mini-label">03 / MODEL OUTPUT</span><h4>First-innings projection</h4></div><span className="fif-result-venue">{result.venue}</span></div>
          <div className="fif-result-grid">
            <div className="fif-projection-card">
              <span className="fif-mini-label">EXPECTED FINAL SCORE</span>
              <div className="fif-score">{Math.round(result.predictedFinal)} <small>RUNS</small></div>
              <div className="fif-score-sub">Projected from {result.currentScore} at the end of over {result.over}</div>
            </div>
            <div className="fif-range-card">
              <span className="fif-mini-label">NOMINAL 80% PREDICTION RANGE</span>
              <strong>{Math.round(result.lower)} <i>—</i> {Math.round(result.upper)}</strong>
              <div className="fif-range-track"><span /></div>
              <small>Historical residual calibration · not a guarantee</small>
            </div>
          </div>
          <div className="fif-result-foot">
            <div><span>Model</span><b>{result.modelName}</b></div>
            <div><span>Training data cutoff</span><b>{result.dataCutoff}</b></div>
            <div><span>Forecast checkpoint</span><b>Over {result.over}</b></div>
          </div>
          <div className="fif-explain"><b>Reading this forecast</b><p>The point estimate is the model's expected final total. The range reflects historical model errors at the corresponding over checkpoint. It generally narrows as more innings information becomes available.</p></div>
        </div>
      )}

      {artifact && (
        <details className="fif-method">
          <summary><span>Model provenance & limitations</span><b>＋</b></summary>
          <div className="fif-method-content">
            <p><b>Training coverage:</b> {artifact.training?.matches?.toLocaleString()} matches and {artifact.training?.snapshots?.toLocaleString()} over-level snapshots; seasons {artifact.training?.first_season}–{artifact.training?.last_season}.</p>
            <p><b>Feature groups:</b> match state, recent run/wicket form, boundaries, powerplay state, innings phase, league scoring environment and historical venue effect.</p>
            <p><b>Scope:</b> first-innings final totals at completed-over checkpoints only. This is not a next-ball, player-output or chase prediction. The 2026 evaluation was previously inspected in v3; corrected v4 2026 results are retrospective, not an untouched holdout.</p>
          </div>
        </details>
      )}
    </section>
  );
}
