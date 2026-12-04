import React, { useMemo, useState } from "react";
import OpponentAwareBowlingLab from "./OpponentAwareBowlingLab";

const PHASES = ["Powerplay", "Middle", "Death"];
const PHASE_OVERS = { Powerplay: [1, 6], Middle: [7, 15], Death: [16, 20] };
const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const fmt = (v, d = 1) => v == null || !Number.isFinite(Number(v)) ? "—" : Number(v).toFixed(d);
const whole = v => num(v).toLocaleString("en-IN");
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

function percentileMap(players, getter, invert = false) {
  const rows = players.map(p => ({ id: p.id, value: getter(p) })).filter(x => x.value != null && Number.isFinite(Number(x.value)));
  const sorted = [...rows].sort((a, b) => a.value - b.value);
  const out = new Map();
  rows.forEach(row => {
    const first = sorted.findIndex(x => x.value === row.value);
    const last = sorted.map(x => x.value).lastIndexOf(row.value);
    const pct = sorted.length <= 1 ? 50 : ((first + last) / 2) / (sorted.length - 1) * 100;
    out.set(row.id, invert ? 100 - pct : pct);
  });
  return out;
}

function buildPlayerScores(roster) {
  const batting = {
    average: percentileMap(roster, p => p.batting?.average, false),
    strike: percentileMap(roster, p => p.batting?.strike_rate, false),
    runs: percentileMap(roster, p => p.batting?.runs, false),
    workload: percentileMap(roster, p => p.batting?.balls, false),
  };
  const bowling = {
    economy: percentileMap(roster, p => p.bowling?.economy, true),
    wickets: percentileMap(roster, p => p.bowling?.wickets_per_4, false),
    dots: percentileMap(roster, p => p.bowling?.dot_pct, false),
    workload: percentileMap(roster, p => p.bowling?.balls, false),
  };
  return roster.map(p => {
    const batMetrics = [
      [batting.average, 0.30], [batting.strike, 0.30], [batting.runs, 0.20], [batting.workload, 0.20],
    ].filter(([map]) => map.has(p.id));
    const bowlMetrics = [
      [bowling.economy, 0.40], [bowling.wickets, 0.30], [bowling.dots, 0.15], [bowling.workload, 0.15],
    ].filter(([map]) => map.has(p.id));
    const weighted = pairs => pairs.length ? pairs.reduce((s, [map, w]) => s + map.get(p.id) * w, 0) / pairs.reduce((s, [, w]) => s + w, 0) : null;
    return { ...p, _batScore: weighted(batMetrics), _bowlScore: weighted(bowlMetrics) };
  });
}

function lineupFor(scored, batWeight, bowlWeight) {
  const batEligible = scored.filter(p => num(p.batting?.balls) > 0 && p._batScore != null).sort((a, b) => b._batScore - a._batScore);
  const bowlEligible = scored.filter(p => num(p.bowling?.balls) > 0 && p._bowlScore != null).sort((a, b) => b._bowlScore - a._bowlScore);
  const selected = [];
  const add = p => { if (p && !selected.some(x => x.id === p.id) && selected.length < 11) selected.push(p); };
  const battingSlots = batWeight >= 0.7 ? 7 : batWeight <= 0.4 ? 5 : 6;
  const bowlingSlots = bowlWeight >= 0.6 ? 6 : 5;
  batEligible.slice(0, battingSlots).forEach(add);
  bowlEligible.slice(0, bowlingSlots).forEach(add);
  const overall = [...scored].sort((a, b) => {
    const phaseA = playerPhaseCoverage(a).length / 3;
    const phaseB = playerPhaseCoverage(b).length / 3;
    const sa = (a._batScore ?? 0) * batWeight + (a._bowlScore ?? 0) * bowlWeight + phaseA * bowlWeight * 8;
    const sb = (b._batScore ?? 0) * batWeight + (b._bowlScore ?? 0) * bowlWeight + phaseB * bowlWeight * 8;
    return sb - sa;
  });
  overall.forEach(add);
  return selected.slice(0, 11);
}

function lineupMetrics(players, matchups) {
  const batting = players.filter(p => num(p.batting?.balls) > 0);
  const bowling = players.filter(p => num(p.bowling?.balls) > 0);
  const runs = batting.reduce((s, p) => s + num(p.batting.runs), 0);
  const batBalls = batting.reduce((s, p) => s + num(p.batting.balls), 0);
  const dismissals = batting.reduce((s, p) => s + num(p.batting.dismissals), 0);
  const bowlRuns = bowling.reduce((s, p) => s + num(p.bowling.runs_conceded), 0);
  const bowlBalls = bowling.reduce((s, p) => s + num(p.bowling.balls), 0);
  const wickets = bowling.reduce((s, p) => s + num(p.bowling.wickets), 0);
  const batIds = new Set(batting.map(p => p.id));
  const bowlIds = new Set(bowling.map(p => p.id));
  const matchupRows = matchups.filter(m => batIds.has(m.batter_id) && bowlIds.has(m.bowler_id));
  const roleCount = players.filter(p => p.role === "All-rounder").length;
  return {
    battingPlayers: batting.length,
    bowlingPlayers: bowling.length,
    allRounders: roleCount,
    runs,
    batBalls,
    teamAverage: dismissals ? runs / dismissals : null,
    strikeRate: batBalls ? runs / batBalls * 100 : null,
    bowlRuns,
    bowlBalls,
    economy: bowlBalls ? bowlRuns / (bowlBalls / 6) : null,
    wickets,
    phaseCoverage: bowling.reduce((s, p) => s + PHASES.filter(ph => num(p.phases?.[ph]?.bowling?.balls) >= 12).length, 0),
    matchupPairs: matchupRows.length,
    matchupBalls: matchupRows.reduce((s, m) => s + num(m.balls), 0),
  };
}

function phaseBowlingScore(player, phase, options) {
  const stats = player.phases?.[phase]?.bowling;
  if (!stats || num(stats.balls) < 12) return { score: player._bowlScore ?? 50, supported: false, balls: num(stats?.balls) };
  const econ = options.map(p => p.phases?.[phase]?.bowling).filter(s => s && num(s.balls) >= 12 && Number.isFinite(Number(s.economy))).map(s => num(s.economy));
  const wkts = options.map(p => p.phases?.[phase]?.bowling).filter(s => s && num(s.balls) >= 12).map(s => num(s.wickets) / Math.max(1, num(s.balls)) * 24);
  const dots = options.map(p => p.phases?.[phase]?.bowling).filter(s => s && num(s.balls) >= 12 && Number.isFinite(Number(s.dot_pct))).map(s => num(s.dot_pct));
  const rank = (arr, value, invert = false) => {
    if (!arr.length) return 50;
    const sorted = [...arr].sort((a, b) => a - b);
    const i = sorted.findIndex(x => x === value), j = sorted.map(x => x).lastIndexOf(value);
    const pct = sorted.length === 1 ? 50 : ((i + j) / 2) / (sorted.length - 1) * 100;
    return invert ? 100 - pct : pct;
  };
  const raw = 0.50 * rank(econ, num(stats.economy), true)
    + 0.30 * rank(wkts, num(stats.wickets) / Math.max(1, num(stats.balls)) * 24)
    + 0.20 * rank(dots, num(stats.dot_pct));
  const reliability = clamp(num(stats.balls) / 48, 0.25, 1);
  return { score: 50 + (raw - 50) * reliability, supported: true, balls: num(stats.balls) };
}

function makeOverPlan(players) {
  const options = players.filter(p => num(p.bowling?.balls) > 0);
  if (options.length < 5) return { feasible: false, options, rows: [], message: `Only ${options.length} selected players have recorded bowling deliveries. A 20-over allocation needs at least five bowlers under the four-over cap.` };
  const counts = new Array(options.length).fill(0);
  const sequence = [];
  const failedStates = new Set();
  const search = over => {
    if (over === 20) return true;
    const previous = sequence.length ? sequence[sequence.length - 1] : -1;
    const stateKey = `${over}|${previous}|${counts.join(",")}`;
    if (failedStates.has(stateKey)) return false;
    const phase = over < 6 ? "Powerplay" : over < 15 ? "Middle" : "Death";
    const remainingOvers = 19 - over;
    const ranked = options.map((player, index) => {
      const phaseScore = phaseBowlingScore(player, phase, options);
      const used = counts[index];
      const score = phaseScore.score * 0.78 + (player._bowlScore ?? 50) * 0.22 - used * 2.2;
      return { player, index, phaseScore, score };
    }).filter(item => item.index !== previous && counts[item.index] < 4)
      .sort((a, b) => b.score - a.score);
    for (const item of ranked) {
      counts[item.index] += 1;
      const remainingCapacity = counts.reduce((sum, used) => sum + (4 - used), 0);
      if (remainingCapacity >= remainingOvers) {
        sequence.push(item);
        if (search(over + 1)) return true;
        sequence.pop();
      }
      counts[item.index] -= 1;
    }
    failedStates.add(stateKey);
    return false;
  };
  if (!search(0)) return { feasible: false, options, rows: [], message: "No legal 20-over allocation could be found for this selection. Add another recorded bowling option or revise the XI." };
  const rows = sequence.map((item, index) => ({
    over: index + 1,
    phase: index < 6 ? "Powerplay" : index < 15 ? "Middle" : "Death",
    player: item.player,
    phaseScore: item.phaseScore,
  }));
  const allocationCounts = new Map(options.map(p => [p.id, 0]));
  rows.forEach(row => allocationCounts.set(row.player.id, allocationCounts.get(row.player.id) + 1));
  return { feasible: true, options, rows, counts: allocationCounts };
}

function bestBattingOrder(players) {
  return [...players].filter(p => num(p.batting?.balls) > 0).sort((a, b) => {
    const ap = Number.isFinite(Number(a.batting?.avg_position)) ? num(a.batting.avg_position) : 99;
    const bp = Number.isFinite(Number(b.batting?.avg_position)) ? num(b.batting.avg_position) : 99;
    if (ap !== bp) return ap - bp;
    return num(b.batting?.innings) - num(a.batting?.innings);
  });
}

function playerPhaseCoverage(player) {
  return PHASES.filter(phase => num(player.phases?.[phase]?.bowling?.balls) >= 12);
}

function buildXIIntelligence(players, scored, batWeight, bowlWeight) {
  const batting = players.filter(p => num(p.batting?.balls) > 0);
  const bowling = players.filter(p => num(p.bowling?.balls) > 0);
  const dual = players.filter(p => num(p.batting?.balls) > 0 && num(p.bowling?.balls) > 0);
  const batOnly = players.filter(p => num(p.batting?.balls) > 0 && !(num(p.bowling?.balls) > 0));
  const bowlOnly = players.filter(p => num(p.bowling?.balls) > 0 && !(num(p.batting?.balls) > 0));
  const phaseCounts = Object.fromEntries(PHASES.map(phase => [phase, bowling.filter(p => num(p.phases?.[phase]?.bowling?.balls) >= 12).length]));
  const positionCounts = {
    top: batting.filter(p => num(p.batting?.avg_position) >= 1 && num(p.batting?.avg_position) <= 3).length,
    middle: batting.filter(p => num(p.batting?.avg_position) > 3 && num(p.batting?.avg_position) <= 6).length,
    lower: batting.filter(p => num(p.batting?.avg_position) > 6).length,
    unknown: batting.filter(p => !(num(p.batting?.avg_position) > 0)).length,
  };
  const totalRuns = batting.reduce((sum, p) => sum + num(p.batting?.runs), 0);
  const topRuns = [...batting].sort((a,b) => num(b.batting?.runs)-num(a.batting?.runs)).slice(0,3).reduce((sum,p)=>sum+num(p.batting?.runs),0);
  const totalWickets = bowling.reduce((sum,p)=>sum+num(p.bowling?.wickets),0);
  const topWickets = [...bowling].sort((a,b)=>num(b.bowling?.wickets)-num(a.bowling?.wickets)).slice(0,3).reduce((sum,p)=>sum+num(p.bowling?.wickets),0);
  const weightedScore = p => (p._batScore ?? 0) * batWeight + (p._bowlScore ?? 0) * bowlWeight;
  const selectedIds = new Set(players.map(p=>p.id));
  const alternatives = scored.filter(p=>!selectedIds.has(p.id)).map(p=>({ ...p, _combinedScore: weightedScore(p), _phaseCount: playerPhaseCoverage(p).length }))
    .sort((a,b)=>b._combinedScore-a._combinedScore).slice(0,5);
  const batRank = [...scored].filter(p=>p._batScore != null).sort((a,b)=>b._batScore-a._batScore);
  const bowlRank = [...scored].filter(p=>p._bowlScore != null).sort((a,b)=>b._bowlScore-a._bowlScore);
  const reasons = players.map(p => {
    const tags=[];
    const br=batRank.findIndex(x=>x.id===p.id)+1;
    const wr=bowlRank.findIndex(x=>x.id===p.id)+1;
    if (br>0 && br<=7) tags.push(`Batting rank #${br}`);
    if (wr>0 && wr<=6) tags.push(`Bowling rank #${wr}`);
    const phases=playerPhaseCoverage(p);
    if (phases.length) tags.push(`${phases.length} phase${phases.length>1?'s':''} supported`);
    if (!tags.length) tags.push('Selected through blended profile / remaining XI capacity');
    return {id:p.id, tags};
  });
  return {
    battingCount:batting.length,bowlingCount:bowling.length,dualCount:dual.length,batOnlyCount:batOnly.length,bowlOnlyCount:bowlOnly.length,
    phaseCounts,positionCounts,runConcentration:totalRuns?topRuns/totalRuns*100:null,wicketConcentration:totalWickets?topWickets/totalWickets*100:null,
    alternatives,reasons,
  };
}

function Metric({ label, value, note }) {
  return <div className="tt-stat"><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>;
}
function MiniPanel({ title, children, note }) {
  return <section className="tt-panel"><div className="tt-panel-head"><div><h2>{title}</h2>{note && <p>{note}</p>}</div></div>{children}</section>;
}

export default function SquadOptimisationLab({ roster = [], matchups = [], xi = [], onApplyXI, season, team, opponentRosters = [], careerMatchups = [], phaseMatchups = [] }) {
  const [minimumBatters, setMinimumBatters] = useState(6);
  const [minimumBowlers, setMinimumBowlers] = useState(5);
  const [chosenModel, setChosenModel] = useState("balanced");
  const [customBatWeight, setCustomBatWeight] = useState(0.55);
  const [nationalities, setNationalities] = useState({});
  const [impactPlayerId, setImpactPlayerId] = useState("");
  const [replacedPlayerId, setReplacedPlayerId] = useState("");
  const scored = useMemo(() => buildPlayerScores(roster), [roster]);
  const models = [
    { id: "balanced", label: "Balanced", bat: 0.55, bowl: 0.45, desc: "Balances batting contribution, bowling quality and squad coverage." },
    { id: "batting", label: "Batting-heavy", bat: 0.72, bowl: 0.28, desc: "Prioritises batting depth while retaining recorded bowling options." },
    { id: "bowling", label: "Bowling-heavy", bat: 0.35, bowl: 0.65, desc: "Prioritises bowling quality while retaining batting coverage." },
    { id: "custom", label: "Custom", bat: customBatWeight, bowl: 1 - customBatWeight, desc: "Your chosen batting/bowling weighting." },
  ];
  const candidates = useMemo(() => models.map(model => {
    const players = lineupFor(scored, model.bat, model.bowl);
    const metrics = lineupMetrics(players, matchups);
    const batCount = players.filter(p => num(p.batting?.balls) > 0).length;
    const bowlCount = players.filter(p => num(p.bowling?.balls) > 0).length;
    const warnings = [];
    if (players.length < 11) warnings.push(`Only ${players.length} distinct players could be selected from this recorded pool.`);
    if (batCount < minimumBatters) warnings.push(`Batting depth constraint not met (${batCount}/${minimumBatters}).`);
    if (bowlCount < minimumBowlers) warnings.push(`Bowling depth constraint not met (${bowlCount}/${minimumBowlers}).`);
    if (!metrics.allRounders) warnings.push("No workload-classified all-rounder in this XI.");
    const overseasCount = players.filter(p => nationalities[p.id] === "overseas").length;
    const unknownCount = players.filter(p => !nationalities[p.id] || nationalities[p.id] === "unknown").length;
    if (overseasCount > 4) warnings.push(`IPL overseas limit exceeded (${overseasCount}/4).`);
    if (unknownCount) warnings.push(`${unknownCount} player nationality classification(s) unknown; IPL compliance remains unverified until classified.`);
    return { ...model, players, metrics, warnings, overseasCount, unknownCount, feasible: players.length === 11 && batCount >= minimumBatters && bowlCount >= minimumBowlers && overseasCount <= 4 };
  }), [scored, matchups, minimumBatters, minimumBowlers, nationalities, customBatWeight]);
  const active = candidates.find(x => x.id === chosenModel) || candidates[0];
  const activeIntelligence = useMemo(() => buildXIIntelligence(active?.players || [], scored, active?.bat ?? 0.55, active?.bowl ?? 0.45), [active, scored]);
  const currentPlayers = useMemo(() => xi.map(id => roster.find(p => p.id === id)).filter(Boolean), [xi, roster]);
  const currentMetrics = useMemo(() => lineupMetrics(currentPlayers, matchups), [currentPlayers, matchups]);
  const order = useMemo(() => bestBattingOrder(active?.players || []), [active]);
  const apply = () => { if (active?.feasible) onApplyXI?.(active.players.map(p => p.id)); };

  return <div className="tt-optimiser">
    <div className="tt-optimiser-intro"><div><div className="tt-eyebrow">RULE-BASED DECISION SUPPORT</div><h2>Build and compare a stronger combination.</h2><p>Generate alternative historical-evidence-based XIs, inspect the trade-offs, and build an opponent-aware 20-over bowling plan. These are analytical suggestions, not match outcome predictions.</p></div><div className="tt-optimiser-context"><b>{team}</b><span>Season {season}</span></div></div>

    <MiniPanel title="1. Set team-composition constraints" note="Constraints use recorded batting and bowling participation, not inferred current availability.">
      <div className="tt-optimiser-controls">
        <label>Minimum batting contributors<select value={minimumBatters} onChange={e => setMinimumBatters(Number(e.target.value))}>{[5,6,7,8,9,10,11].map(v => <option key={v} value={v}>{v} players</option>)}</select></label>
        <label>Minimum bowling options<select value={minimumBowlers} onChange={e => setMinimumBowlers(Number(e.target.value))}>{[4,5,6,7,8,9,10,11].map(v => <option key={v} value={v}>{v} players</option>)}</select></label>
      </div>
      <div className="tt-inline-note">A candidate is marked constraint-compliant only when it contains 11 players and meets both selected participation thresholds. An all-rounder is surfaced as a balance signal, not forced as a hard constraint.</div>
    </MiniPanel>

    <MiniPanel title="2. Compare four XI profiles" note="Player scores are percentile-based within this franchise-season pool. Missing statistics are excluded from that player's score.">
      <div className="tt-candidate-tabs">{candidates.map(c => <button key={c.id} className={chosenModel === c.id ? "active" : ""} onClick={() => setChosenModel(c.id)}>{c.label}</button>)}</div>
      {chosenModel === "custom" && <label className="xiop-custom-weight">Batting weight <input type="range" min="20" max="80" step="5" value={Math.round(customBatWeight * 100)} onChange={event => setCustomBatWeight(Number(event.target.value) / 100)}/> <b>{Math.round(customBatWeight * 100)}% batting / {100 - Math.round(customBatWeight * 100)}% bowling</b></label>}
      <div className="tt-candidate-heading"><div><h3>{active.label}</h3><p>{active.desc}</p></div><span className={`tt-candidate-status ${active.feasible && active.unknownCount === 0 ? "good" : "warn"}`}>{!active.feasible ? "Review constraints" : active.unknownCount ? "Nationality unverified" : "Constraints met"}</span></div>
      <div className="tt-kpis tt-optimiser-kpis">
        <Metric label="Batting contributors" value={`${active.metrics.battingPlayers}/11`} note="Recorded batting balls"/>
        <Metric label="Bowling options" value={`${active.metrics.bowlingPlayers}/11`} note="Recorded bowling balls"/>
        <Metric label="All-rounders" value={active.metrics.allRounders} note="Career workload label"/>
        <Metric label="Phase coverage" value={`${active.metrics.phaseCoverage}/33`} note="3 phases per bowling option"/>
        <Metric label="Matchup pairs" value={whole(active.metrics.matchupPairs)} note={`${whole(active.metrics.matchupBalls)} career balls`}/>
      </div>
      <div className="tt-table-wrap"><table className="tt-table"><thead><tr><th>#</th><th>Player</th><th>Role</th><th>Runs</th><th>Bat SR</th><th>Wickets</th><th>Economy</th><th>Bat score</th><th>Bowl score</th></tr></thead><tbody>{active.players.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td><b>{p.name}</b></td><td>{p.role}</td><td>{whole(p.batting?.runs)}</td><td>{fmt(p.batting?.strike_rate, 1)}</td><td>{whole(p.bowling?.wickets)}</td><td>{fmt(p.bowling?.economy, 2)}</td><td>{p._batScore == null ? "—" : fmt(p._batScore, 0)}</td><td>{p._bowlScore == null ? "—" : fmt(p._bowlScore, 0)}</td></tr>)}</tbody></table></div>
      {active.warnings.length > 0 && <ul className="tt-check-list">{active.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
      <div className="tt-optimiser-actions"><button className="tt-primary-action" onClick={apply} disabled={!active.feasible}>Apply this XI to Playing XI Builder</button><span>Applying replaces the current manual XI selection.</span></div>
    </MiniPanel>

    <MiniPanel title="3. XI balance & selection intelligence" note="An evidence audit of the selected combination. Role groups are based on recorded batting/bowling participation; phase support requires at least 12 legal balls in that phase.">
      <div className="tt-kpis tt-optimiser-kpis tt-xi-intel-kpis">
        <Metric label="Dual-skill players" value={activeIntelligence.dualCount} note="Recorded batting + bowling"/>
        <Metric label="Bat-only" value={activeIntelligence.batOnlyCount} note="No recorded bowling balls"/>
        <Metric label="Bowl-only" value={activeIntelligence.bowlOnlyCount} note="No recorded batting balls"/>
        <Metric label="Top-three run share" value={activeIntelligence.runConcentration == null ? "—" : `${fmt(activeIntelligence.runConcentration,0)}%`} note="Selected XI historical runs"/>
        <Metric label="Top-three wicket share" value={activeIntelligence.wicketConcentration == null ? "—" : `${fmt(activeIntelligence.wicketConcentration,0)}%`} note="Selected XI historical wickets"/>
      </div>
      <div className="tt-xi-intel-grid">
        <div className="tt-xi-intel-card">
          <h3>Batting-position coverage</h3>
          <div className="tt-xi-intel-rows">
            <div><span>Top order · avg pos 1–3</span><b>{activeIntelligence.positionCounts.top}</b></div>
            <div><span>Middle order · avg pos 3–6</span><b>{activeIntelligence.positionCounts.middle}</b></div>
            <div><span>Lower order · avg pos above 6</span><b>{activeIntelligence.positionCounts.lower}</b></div>
            <div><span>Position not recorded</span><b>{activeIntelligence.positionCounts.unknown}</b></div>
          </div>
          <p>Historical average positions describe where players have appeared; they do not establish an ideal batting order.</p>
        </div>
        <div className="tt-xi-intel-card">
          <h3>Bowling phase coverage</h3>
          <div className="tt-xi-intel-rows">
            {PHASES.map(phase => <div key={phase}><span>{phase}</span><b>{activeIntelligence.phaseCounts[phase]} qualifying options</b></div>)}
          </div>
          {PHASES.some(phase => activeIntelligence.phaseCounts[phase] < 2) && <div className="tt-xi-intel-alert">At least one phase has fewer than two bowlers with the minimum recorded sample. Treat that phase as a potential coverage gap.</div>}
          <p>Phase support is a historical sample indicator, not proof of current bowling suitability or availability.</p>
        </div>
      </div>
      <div className="tt-xi-intel-subhead"><h3>Why these players made the XI</h3><span>Evidence tags, not subjective role labels</span></div>
      <div className="tt-xi-reason-grid">
        {active.players.map(player => {
          const reason = activeIntelligence.reasons.find(item=>item.id===player.id);
          return <div className="tt-xi-reason" key={player.id}><b>{player.name}</b><span>{(reason?.tags || []).join(" · ")}</span></div>;
        })}
      </div>
      {activeIntelligence.alternatives.length > 0 && <>
        <div className="tt-xi-intel-subhead"><h3>Closest alternatives outside the XI</h3><span>Blended score plus phase coverage tie-break</span></div>
        <div className="tt-table-wrap"><table className="tt-table"><thead><tr><th>Player</th><th>Bat score</th><th>Bowl score</th><th>Supported phases</th><th>Selection context</th></tr></thead><tbody>
          {activeIntelligence.alternatives.map(player => <tr key={player.id}><td><b>{player.name}</b></td><td>{player._batScore == null ? "—" : fmt(player._batScore,0)}</td><td>{player._bowlScore == null ? "—" : fmt(player._bowlScore,0)}</td><td>{player._phaseCount}/3</td><td>Outside XI after 11-player capacity and profile constraints</td></tr>)}
        </tbody></table></div>
      </>}
      <div className="tt-inline-note">Phase 4C improves the final XI fill ranking by adding a small phase-versatility preference to the existing batting/bowling blend. The original batting and bowling percentile scores and minimum contributor constraints remain in place. No synthetic overall “team strength” score is introduced.</div>
    </MiniPanel>

    <MiniPanel title="4. IPL overseas verification & Impact Player scenario" note="Nationality is not present in the historical export. Classify it manually; unknown values are never guessed. The impact-player tool is a planning scenario, not official team-sheet validation.">
      <div className="tt-table-wrap"><table className="tt-table"><thead><tr><th>Selected player</th><th>Nationality classification</th><th>Evidence status</th></tr></thead><tbody>{active.players.map(player => <tr key={player.id}><td><b>{player.name}</b></td><td><select className="xiop-nationality-select" value={nationalities[player.id] || "unknown"} onChange={event => setNationalities(previous => ({ ...previous, [player.id]: event.target.value }))}><option value="unknown">Unknown / not verified</option><option value="indian">Indian</option><option value="overseas">Overseas</option></select></td><td>{!nationalities[player.id] || nationalities[player.id] === "unknown" ? "Unverified" : nationalities[player.id] === "overseas" ? "Overseas" : "Indian"}</td></tr>)}</tbody></table></div>
      <div className="tt-inline-note">Known overseas players: {active.overseasCount}/4 · Unverified nationality: {active.unknownCount}. A candidate with more than four known overseas players cannot be applied. An XI with unknown classifications can be applied for analysis but is not labelled IPL-compliant.</div>
      <div className="tt-optimiser-controls"><label>Optional Impact Player<select value={impactPlayerId} onChange={event => setImpactPlayerId(event.target.value)}><option value="">No Impact Player</option>{roster.filter(player => !active.players.some(selected => selected.id === player.id)).map(player => { const resulting = active.players.filter(selected => selected.id !== replacedPlayerId).concat(player); const overseas = resulting.filter(selected => nationalities[selected.id] === "overseas").length; return <option key={player.id} value={player.id} disabled={Boolean(replacedPlayerId && overseas > 4)}>{player.name}{replacedPlayerId && overseas > 4 ? " · exceeds overseas limit" : ""}</option>; })}</select></label><label>Player replaced<select value={replacedPlayerId} onChange={event => setReplacedPlayerId(event.target.value)}><option value="">Select replacement slot</option>{active.players.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label></div>
      {impactPlayerId && replacedPlayerId && (() => { const incoming = roster.find(player => player.id === impactPlayerId); const outgoing = active.players.find(player => player.id === replacedPlayerId); const resulting = active.players.filter(player => player.id !== replacedPlayerId).concat(incoming || []); const overseas = resulting.filter(player => nationalities[player.id] === "overseas").length; const unknown = resulting.filter(player => !nationalities[player.id] || nationalities[player.id] === "unknown").length; return <div className="tt-inline-note">Impact scenario: {outgoing?.name} out, {incoming?.name} in. Resulting known overseas count: {overseas}/4. {overseas > 4 ? "This scenario exceeds the four-overseas limit." : unknown ? `${unknown} nationality classification(s) remain unknown; compliance is unverified.` : "Known nationality count is within the four-overseas limit. Confirm season-specific IPL substitution rules separately."}</div>; })()}
    </MiniPanel>

    <MiniPanel title="5. Current XI vs suggested XI" note="Aggregate sums describe the selected historical team-season records; they are not projected match totals.">
      <div className="tt-compare-grid">
        <div><h3>Current manual XI</h3><p>{currentPlayers.length} selected players</p><div className="tt-compare-metrics"><Metric label="Runs" value={whole(currentMetrics.runs)}/><Metric label="Bat SR" value={fmt(currentMetrics.strikeRate, 1)}/><Metric label="Wickets" value={whole(currentMetrics.wickets)}/><Metric label="Economy" value={fmt(currentMetrics.economy, 2)}/><Metric label="Bowling options" value={currentMetrics.bowlingPlayers}/><Metric label="Matchup pairs" value={whole(currentMetrics.matchupPairs)}/></div></div>
        <div><h3>{active.label}</h3><p>{active.players.length} selected players</p><div className="tt-compare-metrics"><Metric label="Runs" value={whole(active.metrics.runs)}/><Metric label="Bat SR" value={fmt(active.metrics.strikeRate, 1)}/><Metric label="Wickets" value={whole(active.metrics.wickets)}/><Metric label="Economy" value={fmt(active.metrics.economy, 2)}/><Metric label="Bowling options" value={active.metrics.bowlingPlayers}/><Metric label="Matchup pairs" value={whole(active.metrics.matchupPairs)}/></div></div>
      </div>
      <div className="tt-inline-note">These summaries are descriptive aggregates from each player's franchise-season output. Do not interpret their sum as a simultaneous innings, a forecast, or proof that one XI will win more matches.</div>
    </MiniPanel>

    <MiniPanel title="6. Suggested batting order" note="Ordered primarily by historical average batting position in this franchise-season, with innings count as a tie-breaker.">
      {order.length ? <div className="tt-order-list">{order.map((p, i) => <div className="tt-order-row" key={p.id}><strong className="tt-order-number">{i + 1}</strong><div className="tt-order-name"><b>{p.name}</b><span className="tt-role">{p.role}</span></div><span className="tt-order-stat">Avg position <b>{fmt(p.batting?.avg_position, 1)}</b></span><span className="tt-order-stat">Innings <b>{whole(p.batting?.innings)}</b></span><span className="tt-order-stat">SR <b>{fmt(p.batting?.strike_rate, 1)}</b></span></div>)}</div> : <div className="tt-empty">No batting records are available for this candidate.</div>}
      <div className="tt-inline-note">No left-right combination claim is made because batter handedness is not present in the supplied export. This is a historical-position ordering aid, not an optimised run-maximising sequence.</div>
    </MiniPanel>

    <MiniPanel title="7. Opponent-aware bowling strategy" note="This is the tactical decision layer inside Playing XI Optimizer. It reuses Player Intelligence matchup records; it does not create another matchup dataset.">
      <OpponentAwareBowlingLab ownXI={active?.players || []} opponentRosters={opponentRosters} careerMatchups={careerMatchups} phaseMatchups={phaseMatchups} season={season}/>
    </MiniPanel>

    <MiniPanel title="8. Methodology and interpretation" note="Read these before treating any candidate as a recommendation.">
      <ul className="tt-check-list">
        <li>Batting score: within-roster percentile blend of average (30%), strike rate (30%), runs (20%) and balls faced (20%).</li>
        <li>Bowling score: within-roster percentile blend of inverse economy (40%), wickets per four overs (30%), dot percentage (15%) and balls bowled (15%).</li>
        <li>Balanced, Batting-heavy, Bowling-heavy and Custom profiles use different batting/bowling score weights. Each candidate first secures its batting and bowling contributor slots, then fills remaining places by its weighted score with a small preference for recorded coverage across Powerplay, Middle and Death.</li>
        <li>Team-season aggregates, phase coverage and matchup-pair counts are descriptive. They are not expected runs, win probability, player availability or causal team chemistry.</li>
        <li>Roles are workload-inferred. The recorded pool is historical players observed in playing XIs, not official franchise registration.</li>
      </ul>
    </MiniPanel>
  </div>;
}
