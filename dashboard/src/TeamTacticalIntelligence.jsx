import React, { useEffect, useMemo, useState } from "react";
import "./team-tactical.css";
import SquadOptimisationLab from "./SquadOptimisationLab";

const n = v => Number(v || 0);
const f = (v, d = 1) => v == null || !Number.isFinite(Number(v)) ? "—" : Number(v).toFixed(d);
const whole = v => n(v).toLocaleString("en-IN");
const PHASES = ["Powerplay", "Middle", "Death"];
const ROLES = ["Batter", "Bowler", "All-rounder", "Other"];

function phaseValue(p, phase, discipline) {
  const s = p?.phases?.[phase]?.[discipline];
  if (!s) return null;
  if (discipline === "batting") return s.balls >= 12 ? { value: s.strike_rate, label: `${f(s.strike_rate, 1)} SR`, sample: `${whole(s.balls)} balls` } : null;
  return s.balls >= 12 ? { value: s.economy, label: `${f(s.economy, 2)} econ`, sample: `${whole(s.balls)} balls · ${whole(s.wickets)} wkts` } : null;
}
function Stat({ label, value, note }) { return <div className="tt-stat"><span>{label}</span><b>{value}</b>{note && <small>{note}</small>}</div>; }
function Panel({ title, sub, right, children }) { return <section className="tt-panel"><div className="tt-panel-head"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{right}</div>{children}</section>; }
function RolePill({ role }) { return <span className={`tt-role tt-role-${String(role || "other").toLowerCase().replace(/[^a-z]+/g, "-")}`}>{role || "Other"}</span>; }

function squadDepthMetrics(roster) {
  const batting = roster.filter(p => n(p.batting?.balls) > 0);
  const bowling = roster.filter(p => n(p.bowling?.balls) > 0);
  const byRuns = [...batting].sort((a, b) => n(b.batting?.runs) - n(a.batting?.runs));
  const byWickets = [...bowling].sort((a, b) => n(b.bowling?.wickets) - n(a.bowling?.wickets));
  const totalRuns = batting.reduce((sum, p) => sum + n(p.batting?.runs), 0);
  const totalWickets = bowling.reduce((sum, p) => sum + n(p.bowling?.wickets), 0);
  const positioned = batting.filter(p => Number.isFinite(Number(p.batting?.avg_position)) && n(p.batting?.avg_position) > 0);
  const positionGroups = [
    { label: "Top order", range: "Average position 1–3", players: positioned.filter(p => n(p.batting.avg_position) <= 3) },
    { label: "Middle order", range: "Average position 3–6", players: positioned.filter(p => n(p.batting.avg_position) > 3 && n(p.batting.avg_position) <= 6) },
    { label: "Lower order", range: "Average position above 6", players: positioned.filter(p => n(p.batting.avg_position) > 6) },
  ];
  const phaseCoverage = PHASES.map(phase => {
    const eligible = bowling
      .filter(p => n(p.phases?.[phase]?.bowling?.balls) >= 12)
      .sort((a, b) => n(a.phases?.[phase]?.bowling?.economy) - n(b.phases?.[phase]?.bowling?.economy));
    return { phase, players: eligible, count: eligible.length };
  });
  return {
    batting, bowling, byRuns, byWickets, totalRuns, totalWickets, positionGroups, phaseCoverage,
    runConcentration: totalRuns ? byRuns.slice(0, 3).reduce((s, p) => s + n(p.batting?.runs), 0) / totalRuns * 100 : null,
    wicketConcentration: totalWickets ? byWickets.slice(0, 3).reduce((s, p) => s + n(p.bowling?.wickets), 0) / totalWickets * 100 : null,
  };
}

function SquadDepthPanel({ roster, season, team }) {
  const metrics = useMemo(() => squadDepthMetrics(roster), [roster]);
  const topBatters = metrics.byRuns.slice(0, 5);
  const topBowlers = metrics.byWickets.slice(0, 5);
  return <>
    <div className="tt-kpis tt-depth-kpis">
      <Stat label="Batting contributors" value={whole(metrics.batting.length)} note="Recorded batting balls in this team-season"/>
      <Stat label="Bowling options" value={whole(metrics.bowling.length)} note="Recorded legal bowling balls"/>
      <Stat label="Position coverage" value={whole(metrics.positionGroups.reduce((s, g) => s + g.players.length, 0))} note="Players with a usable average position"/>
      <Stat label="Phase coverage" value={whole(metrics.phaseCoverage.reduce((s, p) => s + p.count, 0))} note="Player-phase samples of 12+ balls"/>
    </div>

    <div className="tt-depth-grid">
      <Panel title="Batting order depth" sub="Players grouped by their historical average batting position in this franchise-season. This is descriptive position history, not a recommended order.">
        <div className="tt-depth-position-grid">
          {metrics.positionGroups.map(group => <div className="tt-depth-position" key={group.label}>
            <span>{group.label}</span><b>{group.players.length}</b><small>{group.range}</small>
            <div className="tt-depth-name-list">{group.players.slice().sort((a,b)=>n(a.batting.avg_position)-n(b.batting.avg_position)).slice(0,5).map(p=><span key={p.id}>{p.name}</span>)}</div>
          </div>)}
        </div>
        {!metrics.positionGroups.some(g => g.players.length) && <div className="tt-empty">Average batting-position data is not available for this recorded pool.</div>}
      </Panel>

      <Panel title="Bowling phase coverage" sub="A player is counted for a phase when the existing phase record contains at least 12 legal balls.">
        <div className="tt-phase-coverage-list">
          {metrics.phaseCoverage.map(item => <div className="tt-phase-coverage-row" key={item.phase}>
            <div className="tt-phase-coverage-head"><b>{item.phase}</b><strong>{item.count} players</strong></div>
            <div className="tt-phase-coverage-bar"><span style={{width:`${metrics.bowling.length ? item.count / metrics.bowling.length * 100 : 0}%`}}/></div>
            <div className="tt-depth-name-list">{item.players.slice(0,4).map(p=><span key={p.id}>{p.name} <small>{f(p.phases?.[item.phase]?.bowling?.economy,2)} econ · {whole(p.phases?.[item.phase]?.bowling?.balls)} balls</small></span>)}</div>
            {item.count < 2 && <small className="tt-depth-warning">Limited recorded phase coverage in this team-season.</small>}
          </div>)}
        </div>
      </Panel>
    </div>

    <div className="tt-depth-grid">
      <Panel title="Batting contribution leaders" sub="Ranked by recorded runs in the selected franchise-season.">
        <div className="tt-table-wrap"><table className="tt-table"><thead><tr><th>Player</th><th>Inns</th><th>Runs</th><th>Average</th><th>SR</th><th>Avg pos.</th></tr></thead><tbody>
          {topBatters.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{whole(p.batting?.innings)}</td><td>{whole(p.batting?.runs)}</td><td>{f(p.batting?.average,2)}</td><td>{f(p.batting?.strike_rate,1)}</td><td>{f(p.batting?.avg_position,1)}</td></tr>)}
          {!topBatters.length && <tr><td colSpan="6">No batting records in this pool.</td></tr>}
        </tbody></table></div>
        <div className="tt-depth-concentration"><span>Top three run share</span><b>{metrics.runConcentration == null ? "—" : `${f(metrics.runConcentration,1)}%`}</b><small>Share of all recorded runs from the three highest run contributors</small></div>
      </Panel>

      <Panel title="Bowling contribution leaders" sub="Ranked by recorded wickets in the selected franchise-season.">
        <div className="tt-table-wrap"><table className="tt-table"><thead><tr><th>Player</th><th>Overs</th><th>Wkts</th><th>Economy</th><th>Dot %</th></tr></thead><tbody>
          {topBowlers.map(p=><tr key={p.id}><td><b>{p.name}</b></td><td>{f(n(p.bowling?.balls)/6,1)}</td><td>{whole(p.bowling?.wickets)}</td><td>{f(p.bowling?.economy,2)}</td><td>{f(p.bowling?.dot_pct,1)}</td></tr>)}
          {!topBowlers.length && <tr><td colSpan="5">No bowling records in this pool.</td></tr>}
        </tbody></table></div>
        <div className="tt-depth-concentration"><span>Top three wicket share</span><b>{metrics.wicketConcentration == null ? "—" : `${f(metrics.wicketConcentration,1)}%`}</b><small>Share of all recorded wickets from the three highest wicket-takers</small></div>
      </Panel>
    </div>
    <div className="tt-inline-note">Scope: {team}, {season}. All figures are historical team-season aggregates from the existing tactical roster export. Batting-position groups use average position, and phase coverage uses the same 12-ball minimum already applied by Player Detail. These indicators describe recorded usage; they do not establish current availability, role suitability, or future performance.</div>
  </>;
}

export default function TeamTacticalIntelligence() {
  const [data, setData] = useState(null);
  const [playerIntelligence, setPlayerIntelligence] = useState(null);
  const [error, setError] = useState("");
  const [season, setSeason] = useState("");
  const [team, setTeam] = useState("");
  const [tab, setTab] = useState("squad");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [xi, setXi] = useState([]);
  const [batOrder, setBatOrder] = useState([]);
  const [selectedPlayer, setSelectedPlayer] = useState("");

  useEffect(() => {
    let live = true;
    Promise.all([
      fetch(`/data/team_tactical.json?v=1`, { cache: "no-store" }).then(r => { if (!r.ok) throw new Error(`team_tactical.json · HTTP ${r.status}`); return r.json(); }),
      fetch(`/data/player_matchups_tactical.json?v=1`, { cache: "no-store" }).then(r => { if (!r.ok) throw new Error(`player_matchups_tactical.json · HTTP ${r.status}`); return r.json(); })
    ])
      .then(([json, playerJson]) => { if (!live) return; setData(json); setPlayerIntelligence(playerJson); const latest = Math.max(...json.rosters.map(x => x.season)); setSeason(String(latest)); const first = json.rosters.find(x => x.season === latest); if (first) setTeam(first.team); })
      .catch(e => live && setError(e.message || "Unable to load tactical intelligence exports"));
    return () => { live = false; };
  }, []);

  const seasons = useMemo(() => [...new Set((data?.rosters || []).map(x => x.season))].sort((a,b) => b-a), [data]);
  const teams = useMemo(() => [...new Set((data?.rosters || []).filter(x => String(x.season) === season).map(x => x.team))].sort(), [data, season]);
  const squad = useMemo(() => data?.rosters?.find(x => String(x.season) === season && x.team === team) || null, [data, season, team]);
  const roster = squad?.roster || [];
  const byId = useMemo(() => new Map(roster.map(p => [p.id, p])), [roster]);
  const selected = xi.map(id => byId.get(id)).filter(Boolean);
  const filtered = roster.filter(p => (roleFilter === "All" || p.role === roleFilter) && `${p.name} ${p.role}`.toLowerCase().includes(query.toLowerCase()));
  const roleCounts = ROLES.map(role => ({ role, count: roster.filter(p => p.role === role).length }));
  const selectedRoles = ROLES.map(role => ({ role, count: selected.filter(p => p.role === role).length }));
  const bowlingOptions = selected.filter(p => p.bowling.balls > 0).sort((a,b) => n(a.bowling.economy)-n(b.bowling.economy));

  useEffect(() => {
    if (!teams.includes(team)) setTeam(teams[0] || "");
  }, [teams, team]);
  useEffect(() => {
    setXi([]); setBatOrder([]); setSelectedPlayer("");
  }, [season, team]);
  useEffect(() => { setBatOrder(prev => [...prev.filter(id => xi.includes(id)), ...xi.filter(id => !prev.includes(id))]); }, [xi]);

  const addToXI = id => { if (xi.includes(id)) { setXi(xi.filter(x => x !== id)); return; } if (xi.length >= 11) return; setXi([...xi, id]); };
  const moveOrder = (id, delta) => setBatOrder(prev => { const i = prev.indexOf(id), j = i + delta; if (i < 0 || j < 0 || j >= prev.length) return prev; const next = [...prev]; [next[i], next[j]] = [next[j], next[i]]; return next; });
  const openPlayer = p => { setSelectedPlayer(p.id); setTab("squad"); };

  if (error) return <div className="tt-shell"><div className="tt-empty"><b>Team & Tactical could not load</b><p>{error}</p><code>public/data/team_tactical.json</code></div></div>;
  if (!data || !playerIntelligence || !squad) return <div className="tt-shell"><div className="tt-loading">Loading historical squad intelligence…</div></div>;

  const tabs = [{id:"squad",label:"Squad overview"},{id:"xi",label:"Playing XI builder"},{id:"batting",label:"Batting order"},{id:"optimise",label:"Playing XI Optimizer"}];
  return <div className="tt-shell">
    <div className="tt-hero"><div><div className="tt-eyebrow">TEAM & TACTICAL / HISTORICAL SQUAD INTELLIGENCE</div><h1>Build the <em>match plan.</em></h1><p>Explore recorded squad depth, assemble a hypothetical XI and inspect historical phase and matchup evidence.</p></div><div className="tt-context"><label>Season<select value={season} onChange={e=>setSeason(e.target.value)}>{seasons.map(s=><option key={s} value={s}>{s}</option>)}</select></label><label>Franchise<select value={team} onChange={e=>setTeam(e.target.value)}>{teams.map(t=><option key={t}>{t}</option>)}</select></label></div></div>
    <div className="tt-notice"><b>Historical dataset</b><span>Players are those recorded in this franchise's Cricsheet playing XIs for {season}. This is not a current squad, availability list or official roster.</span></div>
    <nav className="tt-tabs">{tabs.map(t=><button key={t.id} className={tab===t.id?"active":""} onClick={()=>setTab(t.id)}>{t.label}</button>)}</nav>

    {tab === "squad" && <>
      <div className="tt-kpis"><Stat label="Recorded players" value={whole(roster.length)} note="Distinct XI appearances"/><Stat label="Batters" value={roleCounts[0].count}/><Stat label="Bowlers" value={roleCounts[1].count}/><Stat label="All-rounders" value={roleCounts[2].count}/><Stat label="Other / unclassified" value={roleCounts[3].count}/></div>
      <Panel title="Squad composition" sub="Career-workload role labels attached to each recorded player; not official squad registration.">
        <div className="tt-role-bars">{roleCounts.map(r=><div key={r.role}><div><span>{r.role}</span><b>{r.count}</b></div><i><span style={{width:`${roster.length ? r.count/roster.length*100 : 0}%`}}/></i></div>)}</div>
        {squad.role_coverage_gaps?.length>0 && <div className="tt-inline-note">Role coverage flags in the export: {squad.role_coverage_gaps.join(", ")}. Treat these as classification gaps, not a confirmed recruitment need.</div>}
      </Panel>
      <SquadDepthPanel roster={roster} season={season} team={team}/>
      <Panel title="Recorded player pool" sub={`${roster.length} players · select a player for season-level batting, bowling and phase evidence`} right={<div className="tt-controls"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search player…"/><select value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option>All</option>{ROLES.map(r=><option key={r}>{r}</option>)}</select></div>}>
        <div className="tt-player-grid">{filtered.map(p=><button key={p.id} className={`tt-player-card ${selectedPlayer===p.id?"selected":""}`} onClick={()=>openPlayer(p)}><div className="tt-player-top"><b>{p.name}</b><RolePill role={p.role}/></div><div className="tt-player-mini"><span>{p.batting.innings} batting inns</span><span>{p.bowling.wickets} wkts</span></div><div className="tt-player-metrics"><span><small>Runs</small><b>{whole(p.batting.runs)}</b></span><span><small>Bat SR</small><b>{f(p.batting.strike_rate,1)}</b></span><span><small>Economy</small><b>{f(p.bowling.economy,2)}</b></span></div></button>)}</div>
        {!filtered.length && <div className="tt-empty">No players match this search.</div>}
      </Panel>
      {selectedPlayer && byId.has(selectedPlayer) && <PlayerDetail player={byId.get(selectedPlayer)}/>}
    </>}

    {tab === "xi" && <>
      <div className="tt-kpis"><Stat label="Selected XI" value={`${xi.length}/11`} note="Manual selection"/><Stat label="Batters" value={selectedRoles[0].count}/><Stat label="Bowlers" value={selectedRoles[1].count}/><Stat label="All-rounders" value={selectedRoles[2].count}/><Stat label="Other" value={selectedRoles[3].count}/></div>
      <Panel title="Select your eleven" sub="Choose any 11 players from the recorded season pool. The app does not auto-pick a winning XI.">
        <div className="tt-xi-layout"><div className="tt-roster-select">{roster.map(p=><label key={p.id} className={`tt-roster-row ${xi.includes(p.id)?"chosen":""}`}><input type="checkbox" checked={xi.includes(p.id)} disabled={!xi.includes(p.id)&&xi.length>=11} onChange={()=>addToXI(p.id)}/><span><b>{p.name}</b><small>{p.batting.innings} batting inns · {p.bowling.wickets} wickets</small></span><RolePill role={p.role}/></label>)}</div><div className="tt-xi-summary"><div className="tt-summary-head"><span>YOUR XI</span><b>{xi.length}/11</b></div>{selected.length?selected.map((p,i)=><div className="tt-xi-person" key={p.id}><span>{String(i+1).padStart(2,"0")}</span><b>{p.name}</b><RolePill role={p.role}/><button onClick={()=>addToXI(p.id)} aria-label={`Remove ${p.name}`}>×</button></div>):<div className="tt-empty">Your selected players will appear here.</div>}<button className="tt-clear" onClick={()=>setXi([])} disabled={!xi.length}>Clear selection</button></div></div>
      </Panel>
      <BalanceSummary selected={selected}/>
    </>}

    {tab === "batting" && <>
      <Panel title="Batting order editor" sub="Set the order manually. Use the arrows to move players; historical average position and season output remain visible.">
        {selected.length<2 ? <div className="tt-empty">Select at least two players in the Playing XI builder to arrange a batting order.</div> : <div className="tt-order-list">{batOrder.map((id,i)=>{const p=byId.get(id);if(!p)return null;return <div className="tt-order-row" key={id}><strong className="tt-order-number">{i+1}</strong><div className="tt-order-name"><b>{p.name}</b><RolePill role={p.role}/></div><span className="tt-order-stat">Avg position <b>{f(p.batting.avg_position,1)}</b></span><span className="tt-order-stat">Runs <b>{whole(p.batting.runs)}</b></span><span className="tt-order-stat">SR <b>{f(p.batting.strike_rate,1)}</b></span><div className="tt-order-actions"><button onClick={()=>moveOrder(id,-1)} disabled={i===0}>↑</button><button onClick={()=>moveOrder(id,1)} disabled={i===batOrder.length-1}>↓</button></div></div>})}</div>}
      </Panel>
      <div className="tt-inline-note">Average position is inferred from historical innings in this selected team-season. It is context, not a batting-order recommendation.</div>
    </>}

    {tab === "optimise" && <SquadOptimisationLab roster={roster} matchups={playerIntelligence?.career_matchups || []} xi={xi} onApplyXI={setXi} season={season} team={team} opponentRosters={data.rosters || []} careerMatchups={playerIntelligence?.career_matchups || []} phaseMatchups={playerIntelligence?.phase_matchups || []}/> }
    <div className="tt-footnote">Source: Cricsheet-derived historical IPL player innings and playing-XI records. Role labels are inferred from career workload. No current contracts, injuries, availability, verified nationality, auction value or live feeds are represented. Matchup and phase samples are historical and descriptive.</div>
  </div>;
}

function PlayerDetail({ player: p }) {
  return <Panel title={`${p.name} · ${p.role}`} sub="Selected team-season output and phase evidence"><div className="tt-detail-stats"><Stat label="Batting innings" value={whole(p.batting.innings)}/><Stat label="Runs" value={whole(p.batting.runs)}/><Stat label="Average" value={f(p.batting.average,2)}/><Stat label="Strike rate" value={f(p.batting.strike_rate,1)}/><Stat label="Bowling wickets" value={whole(p.bowling.wickets)}/><Stat label="Economy" value={f(p.bowling.economy,2)}/></div><div className="tt-phase-evidence-grid">{PHASES.map(phase=><div className="tt-phase-evidence-card" key={phase}><b>{phase}</b><span>Batting</span><strong>{phaseValue(p,phase,"batting")?.label || "—"}</strong><small>{phaseValue(p,phase,"batting")?.sample || "No qualifying phase sample"}</small><span>Bowling</span><strong>{phaseValue(p,phase,"bowling")?.label || "—"}</strong><small>{phaseValue(p,phase,"bowling")?.sample || "No qualifying phase sample"}</small></div>)}</div></Panel>;
}

function BalanceSummary({ selected }) {
  const counts = Object.fromEntries(ROLES.map(r=>[r,selected.filter(p=>p.role===r).length]));
  const bat = selected.filter(p=>p.batting.innings>0).length;
  const bowl = selected.filter(p=>p.bowling.balls>0).length;
  const notes=[];
  if(selected.length!==11) notes.push(`Select ${11-selected.length} more player${11-selected.length===1?"":"s"} to complete the XI.`);
  if(counts.Bowler+counts["All-rounder"]<5) notes.push("Fewer than five selected players carry a Bowler or All-rounder role label; check bowling depth.");
  if(counts.Batter<3) notes.push("Fewer than three players carry a Batter role label; inspect batting coverage.");
  if(!counts["All-rounder"]) notes.push("No All-rounder role label in the XI.");
  if(selected.length===11&&!notes.length) notes.push("The selected XI passes these simple role-coverage checks. This is not a winning-XI prediction.");
  return <Panel title="XI balance checks" sub="Transparent role-count rules only; not a trained optimiser or win-probability model."><div className="tt-balance-grid"><Stat label="Batting records" value={`${bat}/11`} note="At least one team-season batting innings"/><Stat label="Bowling records" value={`${bowl}/11`} note="At least one team-season bowling ball"/><Stat label="Bowler + all-rounder" value={counts.Bowler+counts["All-rounder"]}/><Stat label="Other / unclassified" value={counts.Other}/></div><ul className="tt-check-list">{notes.map((x,i)=><li key={i}>{x}</li>)}</ul></Panel>;
}
