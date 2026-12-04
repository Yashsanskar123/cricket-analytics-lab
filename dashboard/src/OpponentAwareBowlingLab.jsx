import React, { useMemo, useState } from "react";

const PHASES = ["Powerplay", "Middle", "Death"];
const phaseForOver = over => over <= 6 ? "Powerplay" : over <= 15 ? "Middle" : "Death";
const n = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const fmt = (value, digits = 1) => value == null || !Number.isFinite(Number(value)) ? "—" : Number(value).toFixed(digits);
const whole = value => n(value).toLocaleString("en-IN");
const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));

function rankPercentile(values, value, higherIsBetter = true) {
  const clean = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!clean.length || !Number.isFinite(value)) return 50;
  const first = clean.findIndex(x => x === value);
  const last = clean.lastIndexOf(value);
  const pct = clean.length === 1 ? 50 : ((first + last) / 2) / (clean.length - 1) * 100;
  return higherIsBetter ? pct : 100 - pct;
}

function aggregatePhaseRows(rows, batterId, bowlerId, phase) {
  const found = rows.filter(row => row.batter_id === batterId && row.bowler_id === bowlerId && row.phase === phase);
  if (!found.length) return null;
  return found.reduce((out, row) => {
    out.balls += n(row.balls); out.runs += n(row.runs); out.dismissals += n(row.dismissals);
    out.dots += n(row.dot_balls); out.fours += n(row.fours); out.sixes += n(row.sixes);
    return out;
  }, { balls: 0, runs: 0, dismissals: 0, dots: 0, fours: 0, sixes: 0 });
}

function matchupEvidence(batterId, bowler, phase, careerRows, phaseRows) {
  const career = careerRows.find(row => row.batter_id === batterId && row.bowler_id === bowler.id) || null;
  const phaseStats = aggregatePhaseRows(phaseRows, batterId, bowler.id, phase);
  const chosen = phaseStats && phaseStats.balls >= 12 ? phaseStats : career;
  if (!chosen || n(chosen.balls) < 1) return { available: false, balls: 0, source: "No direct matchup record" };
  const balls = n(chosen.balls);
  const runs = n(chosen.runs);
  const dismissals = n(chosen.dismissals);
  const dots = n(chosen.dot_balls ?? chosen.dots);
  return {
    available: true,
    balls,
    runs,
    dismissals,
    strikeRate: balls ? runs / balls * 100 : null,
    dotPct: balls ? dots / balls * 100 : null,
    dismissalRate: balls ? dismissals / balls * 100 : 0,
    source: phaseStats && phaseStats.balls >= 12 ? `${phase} matchup` : "Career matchup",
    reliability: clamp(balls / 48, 0.2, 1),
  };
}

function phaseBowlingValue(player, phase) {
  const stats = player.phases?.[phase]?.bowling;
  if (!stats || n(stats.balls) < 12) return null;
  return { economy: n(stats.economy), wicketsRate: n(stats.wickets) / Math.max(1, n(stats.balls)) * 24, dotPct: n(stats.dot_pct), balls: n(stats.balls) };
}

function rankOptions(batterId, phase, bowlingOptions, careerRows, phaseRows) {
  const raw = bowlingOptions.map(player => {
    const matchup = matchupEvidence(batterId, player, phase, careerRows, phaseRows);
    const phaseStats = phaseBowlingValue(player, phase);
    return { player, matchup, phaseStats };
  });
  const sr = raw.map(x => x.matchup.available ? x.matchup.strikeRate : NaN);
  const dismissal = raw.map(x => x.matchup.available ? x.matchup.dismissalRate : NaN);
  const dots = raw.map(x => x.matchup.available ? x.matchup.dotPct : NaN);
  const economies = raw.map(x => x.phaseStats ? x.phaseStats.economy : NaN);
  const wicketRates = raw.map(x => x.phaseStats ? x.phaseStats.wicketsRate : NaN);
  const phaseDots = raw.map(x => x.phaseStats ? x.phaseStats.dotPct : NaN);
  return raw.map(item => {
    const m = item.matchup;
    let matchupScore = 50;
    if (m.available) {
      const evidenceScore = 0.42 * rankPercentile(sr, m.strikeRate, false)
        + 0.38 * rankPercentile(dismissal, m.dismissalRate, true)
        + 0.20 * rankPercentile(dots, m.dotPct, true);
      matchupScore = 50 + (evidenceScore - 50) * m.reliability;
    }
    let phaseScore = n(item.player._bowlScore ?? 50);
    if (item.phaseStats) {
      phaseScore = 0.5 * rankPercentile(economies, item.phaseStats.economy, false)
        + 0.3 * rankPercentile(wicketRates, item.phaseStats.wicketsRate, true)
        + 0.2 * rankPercentile(phaseDots, item.phaseStats.dotPct, true);
    }
    const score = m.available ? 0.78 * matchupScore + 0.22 * phaseScore : phaseScore;
    return { ...item, score, confidence: m.available ? (m.balls >= 48 ? "Higher" : m.balls >= 20 ? "Moderate" : "Low") : item.phaseStats ? "Phase fallback" : "Low" };
  }).sort((a, b) => b.score - a.score);
}

function makeLegalPlan(overs, opponentXI, bowlingOptions, careerRows, phaseRows) {
  if (bowlingOptions.length < 5) return { feasible: false, rows: [], message: `Only ${bowlingOptions.length} selected players have recorded bowling deliveries. At least five are required to allocate 20 overs under the four-over cap.` };
  const counts = new Array(bowlingOptions.length).fill(0);
  const sequence = [];
  const failed = new Set();
  const search = over => {
    if (over === overs) return true;
    const previous = sequence.length ? sequence[sequence.length - 1].bowlerId : "";
    const key = `${over}|${previous}|${counts.join(",")}`;
    if (failed.has(key)) return false;
    const phase = phaseForOver(over + 1);
    const batter = opponentXI[Math.min(opponentXI.length - 1, Math.floor(over / 2))] || opponentXI[0];
    const ranked = batter ? rankOptions(batter.id, phase, bowlingOptions, careerRows, phaseRows) : [];
    const legal = ranked.map(item => ({ ...item, index: bowlingOptions.findIndex(player => player.id === item.player.id) }))
      .filter(item => item.player.id !== previous && counts[item.index] < 4);
    for (const item of legal) {
      counts[item.index] += 1;
      const remaining = overs - over - 1;
      const capacity = counts.reduce((sum, used) => sum + (4 - used), 0);
      if (capacity >= remaining) {
        sequence.push({ over: over + 1, phase, batterId: batter?.id || "", bowlerId: item.player.id });
        if (search(over + 1)) return true;
        sequence.pop();
      }
      counts[item.index] -= 1;
    }
    failed.add(key);
    return false;
  };
  if (!search(0)) return { feasible: false, rows: [], message: "No legal 20-over allocation could be found. Add another recorded bowling option or revise the XI." };
  return { feasible: true, rows: sequence };
}

export default function OpponentAwareBowlingLab({ ownXI = [], opponentRosters = [], careerMatchups = [], phaseMatchups = [], season }) {
  const [opponentTeam, setOpponentTeam] = useState("");
  const [opponentSeason, setOpponentSeason] = useState(String(season || ""));
  const [opponentIds, setOpponentIds] = useState([]);
  const [selectedBatter, setSelectedBatter] = useState("");
  const [currentPhase, setCurrentPhase] = useState("Middle");
  const [plan, setPlan] = useState([]);
  const [planReady, setPlanReady] = useState(false);

  const seasons = useMemo(() => [...new Set(opponentRosters.map(row => String(row.season)))].sort((a, b) => Number(b) - Number(a)), [opponentRosters]);
  const teams = useMemo(() => [...new Set(opponentRosters.filter(row => String(row.season) === opponentSeason).map(row => row.team))].sort(), [opponentRosters, opponentSeason]);
  const opponentRoster = useMemo(() => opponentRosters.find(row => String(row.season) === opponentSeason && row.team === opponentTeam)?.roster || [], [opponentRosters, opponentSeason, opponentTeam]);
  const opponentXI = useMemo(() => opponentIds.map(id => opponentRoster.find(player => player.id === id)).filter(Boolean), [opponentIds, opponentRoster]);
  const batters = useMemo(() => opponentXI.filter(player => n(player.batting?.balls) > 0), [opponentXI]);
  const bowlingOptions = useMemo(() => ownXI.filter(player => n(player.bowling?.balls) > 0), [ownXI]);

  React.useEffect(() => {
    if (!teams.includes(opponentTeam)) setOpponentTeam(teams[0] || "");
  }, [teams, opponentTeam]);
  React.useEffect(() => {
    setOpponentIds([]); setSelectedBatter(""); setPlan([]); setPlanReady(false);
  }, [opponentSeason, opponentTeam]);
  React.useEffect(() => {
    if (selectedBatter && !batters.some(player => player.id === selectedBatter)) setSelectedBatter("");
  }, [batters, selectedBatter]);

  const currentRankings = useMemo(() => selectedBatter ? rankOptions(selectedBatter, currentPhase, bowlingOptions, careerMatchups, phaseMatchups) : [], [selectedBatter, bowlingOptions, careerMatchups, phaseMatchups]);
  const toggleOpponent = id => setOpponentIds(previous => {
    if (previous.includes(id)) return previous.filter(value => value !== id);
    if (previous.length >= 11) return previous;
    return [...previous, id];
  });

  const generatePlan = () => {
    const result = makeLegalPlan(20, opponentXI, bowlingOptions, careerMatchups, phaseMatchups);
    setPlan(result.feasible ? result.rows : []);
    setPlanReady(true);
  };

  const editedPlan = useMemo(() => {
    if (!plan.length) return { legal: false, counts: new Map(), errors: [] };
    const counts = new Map(bowlingOptions.map(player => [player.id, 0]));
    const errors = [];
    plan.forEach((row, index) => {
      const bowler = bowlingOptions.find(player => player.id === row.bowlerId);
      if (!bowler) { errors.push(`Over ${row.over}: selected bowler is unavailable.`); return; }
      counts.set(bowler.id, (counts.get(bowler.id) || 0) + 1);
      if (index > 0 && plan[index - 1].bowlerId === row.bowlerId) errors.push(`Over ${row.over}: consecutive overs by the same bowler are not allowed.`);
      if (counts.get(bowler.id) > 4) errors.push(`${bowler.name}: maximum four overs exceeded.`);
    });
    return { legal: errors.length === 0 && plan.length === 20, counts, errors };
  }, [plan, bowlingOptions]);

  const updateOver = (over, field, value) => setPlan(previous => {
    if (field !== "batterId") return previous.map(row => row.over === over ? { ...row, [field]: value } : row);
    const index = previous.findIndex(row => row.over === over);
    if (index < 0) return previous;
    const next = [...previous];
    const phase = phaseForOver(over);
    const used = new Map(bowlingOptions.map(player => [player.id, 0]));
    next.slice(0, index).forEach(row => used.set(row.bowlerId, (used.get(row.bowlerId) || 0) + 1));
    const prior = index > 0 ? next[index - 1].bowlerId : "";
    const ranked = rankOptions(value, phase, bowlingOptions, careerMatchups, phaseMatchups);
    const bestLegal = ranked.find(item => item.player.id !== prior && (used.get(item.player.id) || 0) < 4);
    next[index] = { ...next[index], batterId: value, ...(bestLegal ? { bowlerId: bestLegal.player.id } : {}) };
    return next;
  });
  const getOptionsForOver = index => {
    const previousBowler = index > 0 ? plan[index - 1]?.bowlerId : "";
    const usedBefore = new Map(bowlingOptions.map(player => [player.id, 0]));
    plan.slice(0, index).forEach(row => usedBefore.set(row.bowlerId, (usedBefore.get(row.bowlerId) || 0) + 1));
    const legal = bowlingOptions.filter(player => player.id !== previousBowler && (usedBefore.get(player.id) || 0) < 4);
    const current = bowlingOptions.find(player => player.id === plan[index]?.bowlerId);
    return current && !legal.some(player => player.id === current.id) ? [...legal, current] : legal;
  };

  return <div className="xiop-wrap">
    <div className="xiop-intro"><div><span className="xiop-eyebrow">OPPONENT-AWARE TACTICAL ENGINE</span><h3>Plan against their batters, not just the phase.</h3><p>Historical batter-vs-bowler evidence from Player Intelligence is combined with phase bowling performance and legal over constraints. This is a manual pre-match / scenario planner, not a live match feed.</p></div><div className="xiop-source">SOURCE <b>Player Intelligence · Matchup Intelligence 2.0</b></div></div>

    <section className="xiop-panel">
      <div className="xiop-panel-head"><div><span>01 / OPPOSITION SETUP</span><h4>Select the opposition batting XI</h4><p>Choose a historical franchise-season pool, then manually select up to 11 expected batters. This is not a current squad or confirmed playing XI feed.</p></div><strong>{opponentIds.length}/11</strong></div>
      <div className="xiop-controls"><label>Opposition season<select value={opponentSeason} onChange={event => setOpponentSeason(event.target.value)}>{seasons.map(value => <option key={value} value={value}>{value}</option>)}</select></label><label>Opposition franchise<select value={opponentTeam} onChange={event => setOpponentTeam(event.target.value)}>{teams.map(value => <option key={value} value={value}>{value}</option>)}</select></label></div>
      {opponentRoster.length ? <div className="xiop-roster-grid">{[...opponentRoster].sort((a, b) => n(b.batting?.balls) - n(a.batting?.balls)).map(player => <label key={player.id} className={`xiop-roster-player ${opponentIds.includes(player.id) ? "selected" : ""}`}><input type="checkbox" checked={opponentIds.includes(player.id)} disabled={!opponentIds.includes(player.id) && opponentIds.length >= 11} onChange={() => toggleOpponent(player.id)}/><span><b>{player.name}</b><small>{whole(player.batting?.balls)} balls · {whole(player.batting?.runs)} runs</small></span></label>)}</div> : <div className="xiop-empty">No historical opposition roster exists for this franchise-season.</div>}
      <div className="xiop-selected"><b>Selected opposition XI</b><span>{opponentXI.map(player => player.name).join(" · ") || "Select players above"}</span></div>
    </section>

    <section className="xiop-panel">
      <div className="xiop-panel-head"><div><span>02 / MATCHUP INTELLIGENCE</span><h4>Find our best bowler against a specific batter</h4><p>Top options are ranked using direct matchup strike rate, dismissal rate and dot-ball rate, with phase suitability as supporting evidence.</p></div></div>
      {!ownXI.length ? <div className="xiop-empty">Select or generate an XI in the Playing XI Optimizer first.</div> : !bowlingOptions.length ? <div className="xiop-empty">No selected player has recorded bowling deliveries in this franchise-season.</div> : <>
        <div className="xiop-controls"><label>Opposition batter<select value={selectedBatter} onChange={event => setSelectedBatter(event.target.value)}><option value="">Select a batter</option>{batters.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><label>Bowling phase<select value={currentPhase} onChange={event => setCurrentPhase(event.target.value)}>{PHASES.map(phase => <option key={phase} value={phase}>{phase}</option>)}</select></label></div>
        {selectedBatter && currentRankings.length ? <div className="xiop-rankings">{currentRankings.slice(0, 3).map((item, index) => <article className="xiop-rank-card" key={item.player.id}><div className="xiop-rank-head"><span>#{index + 1} RECOMMENDED OPTION</span><b>{item.player.name}</b><em>{item.confidence}</em></div><div className="xiop-rank-metrics"><div><small>Matchup balls</small><b>{whole(item.matchup.balls)}</b></div><div><small>Runs conceded</small><b>{item.matchup.available ? whole(item.matchup.runs) : "—"}</b></div><div><small>Dismissals</small><b>{item.matchup.available ? whole(item.matchup.dismissals) : "—"}</b></div><div><small>Batter SR</small><b>{item.matchup.available ? fmt(item.matchup.strikeRate, 1) : "—"}</b></div><div><small>Dot %</small><b>{item.matchup.available ? `${fmt(item.matchup.dotPct, 1)}%` : "—"}</b></div><div><small>Phase sample</small><b>{item.phaseStats ? `${whole(item.phaseStats.balls)} balls` : "No sample"}</b></div></div><p>{item.matchup.available ? `${item.matchup.source} · ${item.matchup.balls} balls. ` : "No direct historical matchup row. "}{item.phaseStats ? `${item.phaseStats.balls} balls in ${currentPhase} support phase suitability.` : "Phase evidence is unavailable; overall bowling profile is used as fallback."}</p></article>)}</div> : <div className="xiop-empty">Select an opposition batter to rank the available bowlers. If no direct matchup exists, the engine transparently falls back to phase and overall bowling evidence.</div>}
      </>}
    </section>

    <section className="xiop-panel">
      <div className="xiop-panel-head"><div><span>03 / 20-OVER TACTICAL PLAN</span><h4>Generate a matchup-aware bowling allocation</h4><p>The first pass simulates batting-order progression across overs. Edit the batter and bowler for every over; all edits are checked against the four-over cap and no-consecutive-over rule.</p></div></div>
      <div className="xiop-plan-actions"><button type="button" className="tt-primary-action" onClick={generatePlan} disabled={opponentXI.length !== 11 || bowlingOptions.length < 5}>Generate 20-over plan</button><span>{opponentXI.length !== 11 ? "Select 11 opposition batters to enable the plan." : `${bowlingOptions.length} bowling options available.`}</span></div>
      {planReady && !plan.length ? <div className="xiop-empty">A legal plan could not be generated. Ensure the XI has at least five recorded bowling options and enough capacity for 20 overs.</div> : null}
      {plan.length > 0 && <>
        <div className={`xiop-validation ${editedPlan.legal ? "valid" : "invalid"}`}>{editedPlan.legal ? "Legal allocation · 20 overs · no consecutive overs · maximum 4 per bowler" : editedPlan.errors.join(" ")}</div>
        <div className="xiop-allocation-summary">{bowlingOptions.map(player => <span key={player.id}>{player.name} <b>{editedPlan.counts.get(player.id) || 0}/4</b></span>)}</div>
        <div className="xiop-over-list">{plan.map((row, index) => {
          const phase = phaseForOver(row.over);
          const batter = opponentXI.find(player => player.id === row.batterId);
          const options = getOptionsForOver(index);
          const ranking = batter ? rankOptions(batter.id, phase, bowlingOptions, careerMatchups, phaseMatchups) : [];
          const top = ranking.filter(item => options.some(option => option.id === item.player.id)).slice(0, 3);
          return <div className="xiop-over-row" key={row.over}><div className="xiop-over-number"><b>{String(row.over).padStart(2, "0")}</b><small>{phase}</small></div><label><span>Facing batter</span><select value={row.batterId} onChange={event => updateOver(row.over, "batterId", event.target.value)}>{opponentXI.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><label><span>Bowler · captain edit</span><select value={row.bowlerId} onChange={event => updateOver(row.over, "bowlerId", event.target.value)}>{options.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><div className="xiop-over-reason"><small>Top available matchup options</small><b>{top.map(item => item.player.name).join(" · ") || "No supported recommendation"}</b></div></div>;
        })}</div>
        <div className="xiop-footnote">The batting-order progression is a scenario assumption, not a live innings state. Matchup evidence is historical association, not a guarantee of dismissal. Low-sample records are reliability-shrunk; absent direct matchup evidence falls back to phase and overall bowling data.</div>
      </>}
    </section>
    <div className="xiop-footnote">Historical records are drawn from the existing Player Intelligence export. Team-season rosters represent players observed in historical IPL XIs, not official registrations. No nationality, current availability, injury, contract or live match state is inferred.</div>
  </div>;
}
