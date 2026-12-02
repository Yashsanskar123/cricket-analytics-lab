import React, { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, Legend, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, AreaChart, Area, PieChart, Pie, Cell,
} from "recharts";
import "./player-intelligence.css";
import { MetricInfo } from "./MetricProvenance.jsx";

const COLORS = ["#6C63FF", "#19B5A5", "#FF9F43", "#EC6090", "#4D9DE0", "#A78BFA"];
const PHASES = ["Powerplay", "Middle", "Death"];
const fmt = (v, d = 1) => v == null || !Number.isFinite(Number(v)) ? "—" : Number(v).toFixed(d);
const fmtDiff = (a, b, d = 1) => a == null || b == null || !Number.isFinite(Number(a)) || !Number.isFinite(Number(b)) ? "—" : `${Number(a)-Number(b)>0?"+":""}${(Number(a)-Number(b)).toFixed(d)}`;
const num = (v) => Number(v || 0);
const compact = (v) => num(v).toLocaleString("en-IN");
const safePct = (v) => v == null ? "—" : `${fmt(v, 0)}%`;
const initials = (name = "") => name.split(/\s+/).slice(0, 2).map(x => x[0] || "").join("").toUpperCase();
const getStats = (player, season) => {
  if (!player) return { batting: {}, bowling: {}, battingIntel: {}, bowlingIntel: {}, seasons: [] };
  const seasons = player.season_stats || [];
  if (season === "all") return {
    batting: player.batting || {}, bowling: player.bowling || {},
    battingIntel: player.batting_intelligence || {}, bowlingIntel: player.bowling_intelligence || {},
    seasons,
  };
  const row = seasons.find(x => String(x.season) === String(season));
  return {
    batting: row?.batting || {}, bowling: row?.bowling || {},
    battingIntel: row?.batting_intelligence || {}, bowlingIntel: row?.bowling_intelligence || {},
    seasons: row ? [row] : [],
  };
};
const metricLabel = (key) => ({
  "batting.average": "Batting average", "batting.strike_rate": "Strike rate",
  "batting.dot_pct": "Batting dot-ball rate", "batting.boundary_pct": "Boundary rate",
  "bowling.economy": "Bowling economy", "bowling.average": "Bowling average",
  "bowling.strike_rate": "Bowling strike rate", "bowling.dot_pct": "Bowling dot-ball rate",
  bat_average: "Batting average", bat_sr: "Batting strike rate", boundary_pct: "Boundary rate",
  avg_position: "Typical batting position", powerplay_bat_sr: "Powerplay strike rate",
  middle_bat_sr: "Middle-over strike rate", death_bat_sr: "Death-over strike rate",
  bowl_economy: "Bowling economy", bowl_average: "Bowling average", bowl_sr: "Bowling strike rate",
  bowl_dot_pct: "Bowling dot-ball rate", powerplay_bowl_economy: "Powerplay economy",
  middle_bowl_economy: "Middle-over economy", death_bowl_economy: "Death-over economy",
  powerplay_bowl_wickets_per_4: "Powerplay wicket rate", middle_bowl_wickets_per_4: "Middle-over wicket rate",
  death_bowl_wickets_per_4: "Death-over wicket rate",
}[key] || key.replace(/[._]/g, " ").replace(/\b\w/g, x => x.toUpperCase()));
const metricValue = (player, key) => {
  const [section, field] = key.split(".");
  return player?.[section]?.[field];
};

function MetricCard({ label, value, note, tone = "violet", suffix = "" }) {
  return <div className={`pi-metric pi-tone-${tone}`}><span>{label}<MetricInfo label={label} /></span><strong>{value == null ? "—" : `${value}${suffix}`}</strong>{note && <small>{note}</small>}</div>;
}
function SectionTitle({ eyebrow, title, note, action }) {
  return <div className="pi-section-title"><div><span className="pi-eyebrow">{eyebrow}</span><h3>{title}</h3>{note && <p>{note}</p>}</div>{action}</div>;
}
function EmptyState({ title, detail }) {
  return <div className="pi-empty-state"><div className="pi-empty-icon">✦</div><b>{title}</b><span>{detail}</span></div>;
}

export default function PlayerIntelligence() {
  const [data, setData] = useState(null);
  const [mlData, setMlData] = useState(null);
  const [mlError, setMlError] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [season, setSeason] = useState("all");
  const [role, setRole] = useState("all");
  const [sort, setSort] = useState("runs");
  const [selectedId, setSelectedId] = useState("");
  const [compareIds, setCompareIds] = useState([]);
  const [view, setView] = useState("discover");
  const [matchupSearch, setMatchupSearch] = useState("");
  const [targetId, setTargetId] = useState("");
  const [teamName, setTeamName] = useState("");
  const [teamSeason, setTeamSeason] = useState("all");
  const [showAllPlayers, setShowAllPlayers] = useState(false);
  const [recruitMode, setRecruitMode] = useState("like_for_like");
  const [recruitCandidateId, setRecruitCandidateId] = useState("");

  useEffect(() => {
    fetch("/data/scouting_ml.json", { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("Scouting ML export not found. Run python ml/train_scouting_models.py"); return r.json(); })
      .then(setMlData)
      .catch(e => setMlError(e.message));
  }, []);

  useEffect(() => {
    fetch("/data/player_intelligence.json", { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("Player intelligence export not found. Run python player_intelligence_pipeline.py first."); return r.json(); })
      .then(j => { setData(j); setSelectedId(j.players?.[0]?.id || ""); setTargetId(j.players?.[0]?.id || ""); })
      .catch(e => setError(e.message));
  }, []);

  const players = data?.players || [];
  const seasons = data?.meta?.seasons || [];
  const recruitment = data?.recruitment || {};
  const teamSquads = recruitment.team_squads || [];
  const phaseRows = data?.phase_splits || [];
  const seasonMatchups = data?.matchups || [];
  const careerMatchups = data?.career_matchups || [];
  const phaseMatchups = data?.phase_matchups || [];

  const filtered = useMemo(() => players.filter(p => {
    const q = query.trim().toLowerCase();
    const seasonOk = season === "all" || (p.season_stats || []).some(x => String(x.season) === String(season));
    return seasonOk && (role === "all" || p.role === role) && (!q || p.name.toLowerCase().includes(q));
  }).sort((a, b) => {
    const A = getStats(a, season), B = getStats(b, season);
    const av = sort === "wickets" ? num(A.bowling.wickets) : sort === "sr" ? num(A.batting.strike_rate) :
      sort === "average" ? num(A.batting.average) : sort === "economy" ? -num(A.bowling.economy) : num(A.batting.runs);
    const bv = sort === "wickets" ? num(B.bowling.wickets) : sort === "sr" ? num(B.batting.strike_rate) :
      sort === "average" ? num(B.batting.average) : sort === "economy" ? -num(B.bowling.economy) : num(B.batting.runs);
    return bv - av;
  }), [players, season, role, query, sort]);

  useEffect(() => {
    if (filtered.length && !filtered.some(p => p.id === selectedId)) setSelectedId(filtered[0].id);
  }, [filtered, selectedId]);

  const selected = players.find(p => p.id === selectedId) || filtered[0] || null;
  const selectedStats = getStats(selected, season);
  const bat = selectedStats.batting, bowl = selectedStats.bowling;
  const comparePlayers = compareIds.map(id => players.find(p => p.id === id)).filter(Boolean);
  const target = players.find(p => p.id === targetId) || selected;
  const targetMl = mlData?.players?.[target?.id];
  const targetArchetype = targetMl?.ml_archetype;
  const recruitmentV2 = targetMl?.recruitment_v2;
  const targetCandidates = recruitMode === "tactical_alternatives" ? (recruitmentV2?.tactical_alternatives || []) : (recruitmentV2?.like_for_like || targetMl?.recruitment_candidates || target?.recruitment?.replacement_candidates || []);
  const orderedTargetCandidates = targetCandidates;
  const selectedRecruitCandidate = players.find(p => p.id === recruitCandidateId) || null;
  const selectedRecruitEvidence = targetCandidates.find(p => p.player_id === selectedRecruitCandidate?.id) || null;
  const archetypeCatalogue = useMemo(() => {
    const groups = new Map();
    Object.values(mlData?.players || {}).forEach(profile => {
      const assignments = Object.values(profile?.ml_archetypes || (profile?.ml_archetype ? {[profile.ml_archetype.discipline]: profile.ml_archetype} : {}));
      assignments.forEach(a => {
        const key = `${a.discipline}-${a.cluster_id}`;
        const item = groups.get(key) || { discipline:a.discipline, cluster_id:a.cluster_id, archetype:a.archetype, count:0 };
        item.count += 1; groups.set(key,item);
      });
    });
    return [...groups.values()].sort((a,b)=>a.discipline.localeCompare(b.discipline)||a.cluster_id-b.cluster_id);
  }, [mlData]);
  const selectedMl = mlData?.players?.[selected?.id] || null;
  const teamOptions = [...new Set(teamSquads.map(x => x.team))].sort();
  const selectedTeamRows = teamSquads.filter(x => (!teamName || x.team === teamName) && (teamSeason === "all" || String(x.season) === String(teamSeason)));
  const historicalSquad = selectedTeamRows.find(x => x.team === teamName && String(x.season) === String(teamSeason)) || null;
  const selectedPhases = PHASES.map(phase => {
    const rows = phaseRows.filter(x => x.player_id === selected?.id && x.phase === phase && (season === "all" || String(x.season) === String(season)));
    const battingRuns = rows.reduce((a, x) => a + num(x.batting?.runs), 0);
    const bowlingWickets = rows.reduce((a, x) => a + num(x.bowling?.wickets), 0);
    const battingBalls = rows.reduce((a, x) => a + num(x.batting?.balls), 0);
    const bowlingBalls = rows.reduce((a, x) => a + num(x.bowling?.balls), 0);
    const conceded = rows.reduce((a, x) => a + num(x.bowling?.runs_conceded), 0);
    return { phase, runs: battingRuns, wickets: bowlingWickets,
      strikeRate: battingBalls ? battingRuns * 100 / battingBalls : 0,
      economy: bowlingBalls ? conceded * 6 / bowlingBalls : 0 };
  });
  const matchupRows = useMemo(() => {
    const source = season === "all" ? careerMatchups : seasonMatchups.filter(x => String(x.season) === String(season));
    return source.filter(x => x.batter_id === selected?.id || x.bowler_id === selected?.id)
      .filter(x => !matchupSearch || (x.batter_id === selected?.id ? x.bowler : x.batter).toLowerCase().includes(matchupSearch.toLowerCase()))
      .sort((a, b) => num(b.balls) - num(a.balls)).slice(0, 80);
  }, [careerMatchups, seasonMatchups, selected?.id, season, matchupSearch]);

  const compareMetrics = useMemo(() => {
    const keys = [...new Set(comparePlayers.flatMap(p => Object.keys(p.peer_percentiles || {})))];
    return keys.map(key => ({ metric: metricLabel(key), key, ...Object.fromEntries(comparePlayers.map(p => [p.name, p.peer_percentiles?.[key] ?? 0])) }));
  }, [comparePlayers]);

  const phaseMatchupRows = phaseMatchups.filter(x =>
    (x.batter_id === selected?.id || x.bowler_id === selected?.id) &&
    (season === "all" || String(x.season) === String(season))
  );
  const phaseMatchupSummary = PHASES.map(phase => {
    const rows = phaseMatchupRows.filter(x => x.phase === phase);
    return { phase, runs: rows.reduce((a, x) => a + num(x.runs), 0),
      dismissals: rows.reduce((a, x) => a + num(x.dismissals), 0),
      balls: rows.reduce((a, x) => a + num(x.balls), 0) };
  });

  const toggleCompare = (id) => setCompareIds(old => old.includes(id) ? old.filter(x => x !== id) : old.length < 4 ? [...old, id] : [...old.slice(1), id]);
  const kpis = [
    { label: "Player profiles", value: compact(players.length), color: "violet", icon: "◉" },
    { label: "Matches analysed", value: compact(data?.meta?.matches_parsed), color: "cyan", icon: "▦" },
    { label: "Seasons covered", value: seasons.length ? `${seasons[0]}–${seasons[seasons.length - 1]}` : "—", color: "orange", icon: "◷" },
    { label: "Matchup records", value: compact(seasonMatchups.length), color: "pink", icon: "⇄" },
  ];

  if (error) return <div className="pi-shell"><div className="pi-empty-state"><b>Player Intelligence could not load</b><span>{error}</span><code>python player_intelligence_pipeline.py</code></div></div>;
  if (!data) return <div className="pi-shell"><div className="pi-loading"><span className="pi-spinner"/> Loading your scouting workspace…</div></div>;

  return <div className="pi-shell">
    <header className="pi-hero">
      <div className="pi-hero-copy"><div className="pi-eyebrow">CRICKET ANALYTICS LAB <span>/</span> IPL SCOUTING STUDIO</div>
        <h2>Player Intelligence <em>Studio</em></h2>
        <p>Find the right player, understand their game, compare their impact and build evidence-led recruitment shortlists.</p>
        <div className="pi-hero-chips"><span>● Ball-by-ball data</span><span>✦ Role-aware intelligence</span><span>↗ 2008–2026 archive</span></div>
      </div>
      <div className="pi-hero-orbit" aria-hidden="true"><div className="pi-orbit pi-orbit-one"/><div className="pi-orbit pi-orbit-two"/><div className="pi-orbit-core">IPL<br/><b>IQ</b></div><span className="pi-orbit-dot dot-a"/><span className="pi-orbit-dot dot-b"/><span className="pi-orbit-dot dot-c"/></div>
      <div className="pi-generated">DATA REFRESHED <b>{data.meta.generated?.slice(0, 10) || "—"}</b></div>
    </header>

    <section className="pi-kpis">{kpis.map((x, i) => <div className={`pi-kpi pi-kpi-${x.color}`} key={x.label}><div className="pi-kpi-icon">{x.icon}</div><div><span>{x.label}</span><b>{x.value}</b></div><i>{String(i + 1).padStart(2, "0")}</i></div>)}</section>

    <section className="pi-command">
      <div className="pi-command-title"><div><span className="pi-eyebrow">WORKSPACE CONTROLS</span><b>Shape your scouting view</b></div><button className="pi-quiet-btn" onClick={() => { setQuery(""); setRole("all"); setSeason("all"); setSort("runs"); setMatchupSearch(""); }}>↺ Reset filters</button></div>
      <div className="pi-filter-grid">
        <label className="pi-searchbox"><span>⌕</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search any IPL player…" /></label>
        <label><small>SEASON</small><select value={season} onChange={e => setSeason(e.target.value)}><option value="all">Career · all seasons</option>{seasons.map(s => <option key={s} value={s}>IPL {s}</option>)}</select></label>
        <label><small>PLAYER ROLE</small><select value={role} onChange={e => setRole(e.target.value)}><option value="all">All roles</option>{["Batter", "Bowler", "All-rounder", "Other"].map(x => <option key={x}>{x}</option>)}</select></label>
        <label><small>RANK BY</small><select value={sort} onChange={e => setSort(e.target.value)}><option value="runs">Most runs</option><option value="wickets">Most wickets</option><option value="average">Batting average</option><option value="sr">Strike rate</option><option value="economy">Bowling economy</option></select></label>
      </div>
      <div className="pi-filter-foot"><span>Filters update player discovery, profile context and comparisons.</span><b>{compact(filtered.length)} players in view</b></div>
    </section>

    <nav className="pi-workspace-nav" aria-label="Player intelligence sections">
      {[["discover","⌕","Discover"],["profile","◉","Player profile"],["compare","⇄","Compare"],["scouting","✦","Scouting"],["recruitment","♜","Recruitment"],["matchups","⚡","Matchups"]].map(([id, icon, label]) =>
        <button key={id} className={view === id ? "active" : ""} onClick={() => setView(id)}><span>{icon}</span>{label}</button>)}
    </nav>

    {view === "discover" && <section className="pi-view">
      <SectionTitle eyebrow="PLAYER DISCOVERY" title="Find your next match-winner" note="Explore the player pool, then open any profile to understand the numbers behind the name." action={<span className="pi-result-pill">{filtered.length} results</span>}/>
      <div className="pi-discovery-layout">
        <div className="pi-player-grid">{filtered.slice(0, showAllPlayers ? 120 : 24).map((p, index) => {
          const st = getStats(p, season); const active = p.id === selected?.id;
          const primary = p.role === "Bowler" ? `${compact(st.bowling.wickets)} wkts` : `${compact(st.batting.runs)} runs`;
          const secondary = p.role === "Bowler" ? `Econ ${fmt(st.bowling.economy, 2)}` : `SR ${fmt(st.batting.strike_rate, 1)}`;
          return <article className={`pi-player-card ${active ? "is-active" : ""}`} key={p.id} onClick={() => setSelectedId(p.id)}>
            <div className="pi-player-card-top"><div className={`pi-avatar avatar-${index % 6}`}>{initials(p.name)}</div><span className={`pi-role-pill role-${p.role.toLowerCase().replace(/[^a-z]+/g,"-")}`}>{p.role}</span></div>
            <h4>{p.name}</h4><p>{p.matches} appearances <span>·</span> {p.seasons?.length || 0} seasons</p>
            <div className="pi-player-card-stat"><strong>{primary}</strong><span>{secondary}</span></div>
            <div className="pi-card-actions"><button onClick={e => { e.stopPropagation(); setSelectedId(p.id); setView("profile"); }}>Explore profile ↗</button><button className={compareIds.includes(p.id) ? "chosen" : ""} onClick={e => { e.stopPropagation(); toggleCompare(p.id); }} title="Add to comparison">{compareIds.includes(p.id) ? "✓" : "+"}</button></div>
          </article>;
        })}{!filtered.length && <EmptyState title="No players found" detail="Try clearing a filter or searching another name."/>}</div>
        {filtered.length > 24 && <button className="pi-load-more" onClick={() => setShowAllPlayers(v => !v)}>{showAllPlayers ? "Show fewer players" : `Show more players (${filtered.length - 24} remaining)`}</button>}
        <aside className="pi-discovery-aside"><div className="pi-aside-gradient"><span>SCOUTING TIP</span><b>Start with a role, then explore the numbers.</b><p>Career filters help you understand long-term output. A single-season filter helps isolate form in that campaign.</p><button onClick={() => { setRole("Batter"); setSort("sr"); }}>Explore batters →</button></div>
          <div className="pi-aside-card"><span className="pi-eyebrow">CURRENT LEADER</span><b>{filtered[0]?.name || "—"}</b><strong>{sort === "wickets" ? `${compact(getStats(filtered[0], season).bowling.wickets)} wickets` : `${compact(getStats(filtered[0], season).batting.runs)} runs`}</strong><small>Based on your selected ranking</small><button onClick={() => { if (filtered[0]) { setSelectedId(filtered[0].id); setView("profile"); } }}>Open profile ↗</button></div>
          <div className="pi-aside-note"><b>How to read this</b><span>Role labels are inferred from sustained batting and bowling workload. They are not official squad positions.</span></div>
        </aside>
      </div>
    </section>}

    {view === "profile" && (selected ? <section className="pi-view">
      <div className="pi-profile-banner"><div className="pi-profile-person"><div className="pi-avatar pi-avatar-large">{initials(selected.name)}</div><div><span className={`pi-role-pill role-${selected.role.toLowerCase().replace(/[^a-z]+/g,"-")}`}>{selected.role}</span><h3>{selected.name}</h3><p>{selected.matches} indexed appearances · {selected.seasons?.[0]}–{selected.seasons?.[selected.seasons.length - 1]}</p></div></div><div className="pi-profile-actions"><button className="pi-secondary-btn" onClick={() => toggleCompare(selected.id)}>{compareIds.includes(selected.id) ? "✓ Added to compare" : "+ Add to compare"}</button><button className="pi-primary-btn" onClick={() => setView("scouting")}>Open scouting report ↗</button></div></div>
      <div className="pi-profile-kpis">
        <MetricCard label="Runs scored" value={compact(bat.runs)} note={`${compact(bat.balls)} balls faced`} tone="violet"/>
        <MetricCard label="Batting average" value={fmt(bat.average,2)} note="Runs per dismissal" tone="cyan"/>
        <MetricCard label="Strike rate" value={fmt(bat.strike_rate,1)} note="Runs per 100 balls" tone="orange"/>
        <MetricCard label="Wickets" value={compact(bowl.wickets)} note="Bowler-credited" tone="pink"/>
        <MetricCard label="Economy" value={fmt(bowl.economy,2)} note={`${bowl.overs || "0.0"} overs`} tone="green"/>
      </div>
      <div className="pi-profile-grid">
        <div className="pi-panel pi-panel-wide"><SectionTitle eyebrow="PERFORMANCE JOURNEY" title="Season-by-season form" note="See how output has changed across campaigns."/>
          <div className="pi-chart pi-chart-tall"><ResponsiveContainer><AreaChart data={selectedStats.seasons.map(x => ({season:x.season,runs:num(x.batting.runs),wickets:num(x.bowling.wickets),sr:num(x.batting.strike_rate)}))}><defs><linearGradient id="runsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6C63FF" stopOpacity={.35}/><stop offset="100%" stopColor="#6C63FF" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="var(--pi-grid)"/><XAxis dataKey="season"/><YAxis/><Tooltip/><Area type="monotone" dataKey="runs" name="Runs" stroke="#6C63FF" fill="url(#runsFill)" strokeWidth={3}/><Line type="monotone" dataKey="wickets" name="Wickets" stroke="#19B5A5" strokeWidth={2} yAxisId={0}/></AreaChart></ResponsiveContainer></div>
        </div>
        <div className="pi-panel"><SectionTitle eyebrow="ROLE PROFILE" title="Peer percentile snapshot" note="Percentiles compare this player with the same inferred role."/>
          {Object.keys(selected.peer_percentiles || {}).length ? <div className="pi-percentile-list">{Object.entries(selected.peer_percentiles).map(([key, value]) => <div className="pi-percentile-row" key={key}><div><span>{metricLabel(key)}</span><b>{fmt(value,0)}th</b></div><div className="pi-progress"><i style={{width:`${Math.max(0,Math.min(100,value))}%`}}/></div></div>)}</div> : <EmptyState title="Not enough peer data" detail="Percentiles are hidden when the role group does not meet the minimum peer threshold."/>}
        </div>
        <div className="pi-panel"><SectionTitle eyebrow="PHASE SPECIALISATION" title="Where impact happens" note="Batting runs and bowling wickets by match phase."/>
          <div className="pi-chart"><ResponsiveContainer><BarChart data={selectedPhases}><CartesianGrid strokeDasharray="3 3" stroke="var(--pi-grid)"/><XAxis dataKey="phase"/><YAxis/><Tooltip/><Legend/><Bar dataKey="runs" name="Batting runs" fill="#6C63FF" radius={[6,6,0,0]}/><Bar dataKey="wickets" name="Bowling wickets" fill="#19B5A5" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div>
        </div>
        <div className="pi-panel"><SectionTitle eyebrow="BATTING SNAPSHOT" title="Scoring profile" note="A quick view of how runs are accumulated."/>
          <div className="pi-chart"><ResponsiveContainer><PieChart><Pie data={[{name:"Fours",value:num(bat.fours)},{name:"Sixes",value:num(bat.sixes)},{name:"Other runs",value:Math.max(0,num(bat.runs)-4*num(bat.fours)-6*num(bat.sixes))}]} dataKey="value" nameKey="name" innerRadius={55} outerRadius={86} paddingAngle={3}><Cell fill="#6C63FF"/><Cell fill="#FF9F43"/><Cell fill="#D9DCE8"/></Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer></div>
        </div>
      </div>
      <div className="pi-profile-ledger pi-panel">
        <SectionTitle eyebrow="SEASON LEDGER" title="The numbers behind the journey" note="Season-level batting and bowling output from the player intelligence export. Select a season to apply it to the profile context." action={season !== "all" ? <button className="pi-quiet-btn" onClick={() => setSeason("all")}>Show career</button> : null}/>
        <div className="pi-ledger-wrap"><table className="pi-ledger"><thead><tr><th>Season</th><th>Matches*</th><th>Runs</th><th>Average</th><th>Strike rate</th><th>Wickets</th><th>Economy</th><th>4s / 6s</th></tr></thead><tbody>
          {selectedStats.seasons.slice().sort((a,b)=>Number(b.season)-Number(a.season)).map(row=><tr key={row.season} className={String(season)===String(row.season)?"is-current":""} onClick={()=>setSeason(String(row.season))} title={`Filter profile to IPL ${row.season}`}><td><button type="button">{row.season}</button></td><td>{row.batting?.innings ?? "—"}</td><td>{compact(row.batting?.runs)}</td><td>{fmt(row.batting?.average,2)}</td><td>{fmt(row.batting?.strike_rate,1)}</td><td>{compact(row.bowling?.wickets)}</td><td>{fmt(row.bowling?.economy,2)}</td><td>{compact(row.batting?.fours)} / {compact(row.batting?.sixes)}</td></tr>)}
        </tbody></table></div>
        <p className="pi-ledger-foot">*The export provides batting innings rather than a universal player appearance count in this table. A missing value is shown as —, not treated as zero.</p>
      </div>
      <div className="pi-profile-insight-grid">
        <div className="pi-panel"><SectionTitle eyebrow="PHASE OUTPUT" title="Phase rate card" note="Rates are calculated from the phase split records available for the selected context."/><div className="pi-phase-rate-grid">{selectedPhases.map(x=><article key={x.phase}><b>{x.phase}</b><span>{compact(x.runs)} <small>runs</small></span><strong>{fmt(x.strikeRate,1)} <small>batting SR</small></strong><em>{compact(x.wickets)} <small>wickets</small></em><small>{fmt(x.economy,2)} bowling economy</small></article>)}</div></div>
        <div className="pi-panel"><SectionTitle eyebrow="ROLE-RELATIVE READOUT" title="Standout percentile signals" note="Highest and lowest available peer percentiles; descriptive, not a forecast."/><div className="pi-signal-list">{Object.entries(selected.peer_percentiles||{}).length ? [...Object.entries(selected.peer_percentiles).sort((a,b)=>Number(b[1])-Number(a[1])).slice(0,2).map(([key,value])=>({key,value,kind:"Higher relative standing"})),...Object.entries(selected.peer_percentiles).sort((a,b)=>Number(a[1])-Number(b[1])).slice(0,2).map(([key,value])=>({key,value,kind:"Lower relative standing"}))].map((x,i)=><div key={`${x.key}-${i}`}><span>{x.kind}</span><b>{metricLabel(x.key)}</b><strong>{fmt(x.value,0)}th</strong></div>) : <EmptyState title="Peer signals unavailable" detail="The export has no eligible peer percentile values for this player."/>}</div></div>
      </div>
    </section> : <EmptyState title="Choose a player" detail="Select a player from Discover to open their profile."/>)}

    {view === "compare" && <section className="pi-view">
      <SectionTitle eyebrow="COMPARISON LAB" title="Compare players on equal terms" note="Add up to four players from Discover. Percentiles are role-aware, so each player is assessed against their own peer group." action={<button className="pi-quiet-btn" onClick={() => setCompareIds([])}>Clear selection</button>}/>
      <div className="pi-compare-picker">{players.filter(p => compareIds.includes(p.id)).map(p => <span key={p.id}>{p.name}<button onClick={() => toggleCompare(p.id)}>×</button></span>)}<small>{compareIds.length}/4 selected · Add players using the + button on discovery cards.</small></div>
      {comparePlayers.length >= 2 ? <div className="pi-compare-layout"><div className="pi-panel"><SectionTitle eyebrow="ROLE-AWARE METRICS" title="Peer percentile comparison" note="100 means higher within the player's own inferred role group."/><div className="pi-chart pi-chart-tall"><ResponsiveContainer><BarChart data={compareMetrics} layout="vertical" margin={{left:20,right:20}}><CartesianGrid strokeDasharray="3 3" stroke="var(--pi-grid)"/><XAxis type="number" domain={[0,100]}/><YAxis type="category" dataKey="metric" width={125} tick={{fontSize:10}}/><Tooltip/><Legend/>{comparePlayers.map((p,i)=><Bar key={p.id} dataKey={p.name} fill={COLORS[i%COLORS.length]} radius={[0,5,5,0]}/>)}</BarChart></ResponsiveContainer></div></div><div className="pi-compare-cards">{comparePlayers.map((p,i)=>{const st=getStats(p,season);return <div className="pi-compare-card" key={p.id} style={{"--player-color":COLORS[i%COLORS.length]}}><div className="pi-compare-card-top"><span className="pi-avatar">{initials(p.name)}</span><button onClick={()=>toggleCompare(p.id)}>×</button></div><b>{p.name}</b><small>{p.role}</small><strong>{compact(st.batting.runs)} <em>runs</em></strong><div>Avg {fmt(st.batting.average,1)} · SR {fmt(st.batting.strike_rate,1)}</div><div>{compact(st.bowling.wickets)} wkts · Econ {fmt(st.bowling.economy,2)}</div></div>})}</div></div> : <EmptyState title="Build your comparison" detail="Go to Discover and add at least two players. You can compare up to four at once."/>}

      {comparePlayers.length >= 2 && <div className="pi-panel pi-compare-matrix"><SectionTitle eyebrow="RAW OUTPUT MATRIX" title="Compare the underlying numbers" note="Raw totals and rates are shown alongside role-relative percentiles. Different roles and workloads are not directly interchangeable."/><div className="pi-ledger-wrap"><table className="pi-ledger"><thead><tr><th>Player</th><th>Role</th><th>Runs</th><th>Bat avg</th><th>Bat SR</th><th>Wickets</th><th>Bowl econ</th><th>Matches</th></tr></thead><tbody>{comparePlayers.map(p=>{const st=getStats(p,season);return <tr key={p.id}><td>{p.name}</td><td>{p.role}</td><td>{compact(st.batting.runs)}</td><td>{fmt(st.batting.average,2)}</td><td>{fmt(st.batting.strike_rate,1)}</td><td>{compact(st.bowling.wickets)}</td><td>{fmt(st.bowling.economy,2)}</td><td>{compact(p.matches)}</td></tr>})}</tbody></table></div><p className="pi-ledger-foot">Percentiles are role-relative; raw totals depend on opportunities, appearances and role workload. Use the two views together rather than ranking unlike roles by a single raw total.</p></div>}
    </section>}

    {view === "scouting" && (selected ? <section className="pi-view">
      <SectionTitle eyebrow="SCOUTING REPORT" title="Turn performance into a player story" note="Evidence-led archetypes, strengths and development areas based on career output and role-matched percentiles." action={<button className="pi-secondary-btn" onClick={()=>setView("profile")}>← Back to profile</button>}/>
      <div className="pi-scout-hero"><div className="pi-avatar pi-avatar-large">{initials(selected.name)}</div><div><span className={`pi-role-pill role-${selected.role.toLowerCase().replace(/[^a-z]+/g,"-")}`}>{selected.role}</span><h3>{selected.name}</h3><p>{selected.scouting?.basis || "Descriptive profile from career statistics."}</p></div></div>
      <div className="pi-ml-grid">
        <div className="pi-panel pi-ml-panel"><SectionTitle eyebrow="MACHINE-LEARNED ARCHETYPE" title="Data-discovered playing profile" note="Unsupervised role-specific clustering from career and phase features. Signals show cluster-centre deviations in standard deviations; descriptive, not a talent grade."/>
          {Object.keys(selectedMl?.ml_archetypes || (selectedMl?.ml_archetype ? {[selectedMl.ml_archetype.discipline]: selectedMl.ml_archetype} : {})).length ? Object.values(selectedMl?.ml_archetypes || {[selectedMl.ml_archetype.discipline]: selectedMl.ml_archetype}).map(archetype => <div className="pi-ml-archetype-block" key={archetype.discipline}><div className="pi-ml-archetype"><span>{archetype.discipline} cluster {archetype.cluster_id + 1}</span><b>{archetype.archetype}</b><small>{archetype.confidence_note}</small></div><div className="pi-ml-signals">{Object.entries(archetype.signals || {}).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).slice(0,4).map(([k,v])=><div key={k}><span>{metricLabel(k)}</span><b>{v > 0 ? "+" : ""}{fmt(v,2)} SD</b></div>)}</div></div>) : <EmptyState title="No model archetype available" detail={mlError || "This player did not meet the model's minimum workload and data-coverage requirements."}/>}
        </div>
        <div className="pi-panel pi-ml-panel"><SectionTitle eyebrow="NEXT-SEASON OUTLOOK" title="Conditional performance estimates" note={`Based on evidence through ${mlData?.meta?.current_season || "the latest indexed season"}. Assumes participation in the following season.`}/>
          {selectedMl?.forecasts && Object.keys(selectedMl.forecasts).length ? <><div className="pi-forecast-grid">{Object.entries(selectedMl.forecasts).map(([key,item])=>{const evidence=mlData?.meta?.forecast_models?.[key];return <article key={key}><span>{({batting_strike_rate:"Batting strike rate",batting_runs_per_innings:"Runs per innings",bowling_economy:"Bowling economy",bowling_wickets_per_4_overs:"Wickets / 4 overs"})[key] || key}</span><b>{fmt(item.estimate,2)}</b><small>{item.target_season} estimate · {item.status === "model_estimate" ? item.trained_model : "Median baseline"}</small>{evidence?.holdout_metrics && <small>2026 holdout MAE {fmt(evidence.holdout_metrics.candidate_mae,2)} · n={evidence.holdout_metrics.n}</small>}</article>})}</div><p className="pi-model-caveat">Point estimates only; no player-level prediction interval is supplied. Holdout MAE is a population-level error measure, not an individual confidence range.</p></> : <EmptyState title="No eligible forecast" detail="A player needs sufficient latest-season batting or bowling workload to receive a next-season estimate."/>}
        </div>
      </div>
      <div className="pi-panel pi-archetype-catalog"><SectionTitle eyebrow="ARCHETYPE LANDSCAPE" title="Discovered playing profiles" note="Exploratory groups across eligible players. Low silhouette values indicate substantial overlap; cluster sizes are not quality rankings or definitive cricketing roles."/><div className="pi-archetype-counts">{(mlData?.meta?.archetype_models || []).map(model=><div key={model.discipline}><b>{model.discipline}</b><strong>{model.clusters}</strong><small>clusters · {model.eligible_players} eligible profiles · silhouette {fmt(model.silhouette_score,3)}</small></div>)}</div><div className="pi-archetype-directory">{archetypeCatalogue.map(a=><div key={`${a.discipline}-${a.cluster_id}`}><span>{a.discipline} · {a.cluster_id+1}</span><b>{a.archetype}</b><small>{a.count} assigned profiles</small></div>)}</div></div>
      <div className="pi-scout-grid"><div className="pi-panel"><SectionTitle eyebrow="CAREER PROFILE TAGS" title="What kind of player?" note="Descriptive tags from the source scouting export; separate from the unsupervised ML clusters above."/><div className="pi-chip-cloud">{(selected.scouting?.archetypes || []).length ? selected.scouting.archetypes.map(x=><span className="pi-archetype" key={x}>✦ {x}</span>) : <EmptyState title="No archetype assigned" detail="The player does not currently meet a defined workload and performance threshold."/>}</div></div>
        <div className="pi-panel"><SectionTitle eyebrow="RELATIVE STRENGTHS" title="Where they stand out"/><div className="pi-insight-list good">{(selected.scouting?.strengths || []).length ? selected.scouting.strengths.map(x=><div key={x}><b>↗</b><span>{metricLabel(x)}</span><strong>{fmt(selected.peer_percentiles?.[x],0)}th percentile</strong></div>) : <EmptyState title="No standout percentile flags" detail="No metric currently crosses the 75th percentile threshold."/>}</div></div>
        <div className="pi-panel"><SectionTitle eyebrow="DEVELOPMENT SIGNALS" title="Areas to investigate"/><div className="pi-insight-list watch">{(selected.scouting?.development_areas || []).length ? selected.scouting.development_areas.map(x=><div key={x}><b>↘</b><span>{metricLabel(x)}</span><strong>{fmt(selected.peer_percentiles?.[x],0)}th percentile</strong></div>) : <EmptyState title="No low-percentile flags" detail="No metric currently falls at or below the 25th percentile."/>}</div></div>
        <div className="pi-panel"><SectionTitle eyebrow="SIMILAR PLAYER FINDER" title="Players with a similar profile" note="Role-matched statistical analogues ranked by distance across shared peer-percentile metrics; lower distance means closer percentile profiles, not tactical equivalence."/><div className="pi-similar-list">{(selected.similar_players || []).map((p,i)=>{const peer=players.find(x=>x.id===p.player_id);const sharedKeys=Object.keys(selected.peer_percentiles||{}).filter(k=>peer?.peer_percentiles?.[k]!=null);return <button key={p.player_id} onClick={()=>{setSelectedId(p.player_id);setView("profile");}}><span className="pi-similar-rank">0{i+1}</span><span><b>{p.name}</b><small>{p.role} · {p.shared_metrics} shared metrics</small><small>{sharedKeys.map(metricLabel).join(" · ")}</small></span><strong>{fmt(p.similarity_distance,1)}<small>distance ↓</small></strong><em>View ↗</em></button>})}{!(selected.similar_players || []).length && <EmptyState title="No similar profiles available" detail="The role group needs comparable percentile dimensions."/>}</div><p className="pi-model-caveat">Similarity uses the existing role-peer percentile dimensions in the player export. It is a descriptive comparison, not a recruitment recommendation or a trained similarity model.</p></div></div>
    </section> : <EmptyState title="Select a player" detail="Choose a player to open their scouting report."/>)}

    {view === "recruitment" && <section className="pi-view">
      <SectionTitle eyebrow="RECRUITMENT DESK 2.0" title="Build an evidence-led shortlist" note="Find same-role statistical replacements or explore a different tactical profile. Scores are relative ranking aids, not transfer probabilities."/>
      <div className="pi-model-validation"><div><span className="pi-eyebrow">SCOUTING MODEL EVIDENCE</span><b>2026 untouched-season holdout</b><small>Forecast evidence is shown separately from recruitment ranking. It does not train or validate recruitment outcomes.</small></div>{Object.entries(mlData?.meta?.forecast_models || {}).map(([key,item])=><article key={key}><span>{({batting_strike_rate:"Batting SR",batting_runs_per_innings:"Runs / innings",bowling_economy:"Bowling economy",bowling_wickets_per_4_overs:"Wickets / 4 overs"})[key] || key}</span><b>{item.ml_candidate_accepted ? `+${fmt(item.relative_mae_improvement_pct,1)}%` : "Baseline retained"}</b><small>{item.selected_model || item.status} · holdout MAE {fmt(item.holdout_metrics?.candidate_mae,2)} vs {fmt(item.holdout_metrics?.baseline_mae,2)} baseline</small></article>)}</div>
      <div className="pi-recruit-controls"><label><small>TARGET PLAYER</small><select value={target?.id || ""} onChange={e=>{setTargetId(e.target.value);setRecruitCandidateId("");}}>{players.filter(p=>["Batter","Bowler","All-rounder"].includes(p.role)).sort((a,b)=>a.name.localeCompare(b.name)).map(p=><option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}</select></label><div className="pi-target-summary"><span>INFERRED ROLE</span><b>{target?.role || "—"}</b><small>{recruitmentV2?.target_tactical_profile || "Tactical profile unavailable"}</small></div><div className="pi-target-summary"><span>CANDIDATES FOUND</span><b>{targetCandidates.length}</b><small>{recruitMode === "like_for_like" ? "Like-for-like shortlist" : "Different-archetype alternatives"}</small></div></div>
      <div className="pi-recruit-mode"><button className={recruitMode === "like_for_like" ? "active" : ""} onClick={()=>{setRecruitMode("like_for_like");setRecruitCandidateId("");}}>Like-for-like replacements</button><button className={recruitMode === "tactical_alternatives" ? "active" : ""} onClick={()=>{setRecruitMode("tactical_alternatives");setRecruitCandidateId("");}}>Alternative tactical profiles</button></div>
      {target ? <>
        <div className="pi-recruit-target-strip"><div><span>ML ARCHETYPE · CLUSTER DESCRIPTION</span><b>{target.name}</b><small>{recruitmentV2?.target_archetype || targetArchetype?.archetype || "Archetype unavailable"}</small><small>Describes the discovered cluster centre; not an individual tactical assignment.</small></div><div><span>STRONGEST PHASE · ROLE-RELATIVE</span><b>{recruitmentV2?.target_tactical_profile || "Insufficient phase sample"}</b><small>Individual phase performance standardised against eligible same-discipline players. Minimum sample: 60 batting balls or 36 bowling balls in that phase.</small></div></div>
        <div className="pi-replacement-grid">{orderedTargetCandidates.map((p,i)=>{const candidate=players.find(x=>x.id===p.player_id);const candidateArchetype=p.candidate_archetype || mlData?.players?.[p.player_id]?.ml_archetype?.archetype;const selectedCandidate=p.player_id===selectedRecruitCandidate?.id;return <article className={`pi-replacement-card ${selectedCandidate ? "is-selected" : ""}`} key={p.player_id}><div className="pi-replacement-rank">MATCH {String(i+1).padStart(2,"0")}</div><div className="pi-avatar">{initials(p.name)}</div><h4>{p.name}</h4><span className="pi-role-pill">{p.role}</span><div className="pi-candidate-archetype">{candidateArchetype || "Archetype unavailable"}</div><div className="pi-distance"><b>{fmt(p.score,1)}/100</b><small>relative shortlist index · not probability</small>{p.archetype_profile_distance != null && <small>Mean profile distance: {fmt(p.archetype_profile_distance,2)} SD</small>}</div><div className="pi-candidate-tactical"><span>STRONGEST PHASE · ROLE-RELATIVE</span><b>{p.tactical_profile || "Insufficient phase sample"}</b></div><div className="pi-score-components">{Object.entries(p.score_components || {}).map(([k,v])=><div key={k}><span>{({statistical_similarity:"Statistical",phase_suitability:"Phase fit",workload_compatibility:"Workload",archetype_profile_fit:"Profile fit"})[k] || k}</span><b>{fmt(v,0)}</b></div>)}</div><div className="pi-shared-metrics">{(p.shared_metrics||[]).map(x=><span key={x}>{metricLabel(x)}</span>)}</div><button className="pi-select-candidate" onClick={()=>setRecruitCandidateId(p.player_id)}>{selectedCandidate ? "Selected for comparison ✓" : "Compare candidate"}</button><button onClick={()=>{setSelectedId(p.player_id);setView("profile");}}>Open scouting report ↗</button></article>})}{!targetCandidates.length && <EmptyState title="No comparable candidates" detail="No eligible same-role candidates with sufficient shared historical evidence were available."/>}</div>
        {selectedRecruitEvidence && selectedRecruitCandidate && <div className="pi-recruit-compare"><SectionTitle eyebrow="TARGET VS CANDIDATE" title="Candidate evidence comparison" note="Career metrics, role-relative phase outputs and the exact ranking components used for this shortlist."/><div className="pi-recruit-compare-grid"><div><span>TARGET</span><b>{target.name}</b><small>{target.role}</small></div><div><span>SELECTED CANDIDATE</span><b>{selectedRecruitCandidate.name}</b><small>{selectedRecruitCandidate.role}</small></div>{(recruitMode === "like_for_like" ? ["statistical_similarity","phase_suitability","workload_compatibility","archetype_profile_fit"] : ["statistical_similarity","phase_suitability","workload_compatibility"]).map(k=><div className="pi-compare-score" key={k}><span>{({statistical_similarity:"Statistical similarity",phase_suitability:"Phase suitability",workload_compatibility:"Workload compatibility",archetype_profile_fit:"Archetype profile fit"})[k]}</span><b>{fmt(selectedRecruitEvidence.score_components?.[k],1)} / 100</b></div>)}</div><div className="pi-recruit-compare-stats"><div><span>CAREER METRIC</span><b>{target.name}</b><b>{selectedRecruitCandidate.name}</b><b>Target − candidate</b></div>{[["Batting average","batting","average"],["Strike rate","batting","strike_rate"],["Boundary rate","batting","boundary_pct"],["Dot-ball rate","batting","dot_pct"],["Bowling economy","bowling","economy"],["Bowling average","bowling","average"]].map(([label,section,key])=><div key={key}><span>{label}</span><b>{fmt(target?.[section]?.[key],1)}</b><b>{fmt(selectedRecruitCandidate?.[section]?.[key],1)}</b><b>{fmtDiff(target?.[section]?.[key],selectedRecruitCandidate?.[section]?.[key],1)}</b></div>)}</div><div className="pi-recruit-phase"><div className="pi-recruit-phase-heading"><b>PHASE-BY-PHASE EVIDENCE</b><small>Historical aggregate; batting SR is runs per 100 balls. Bowling economy is runs per 6-ball over.</small></div><div className="pi-recruit-phase-table"><div><span>PHASE</span><b>TARGET BAT SR · BALLS</b><b>CANDIDATE BAT SR · BALLS</b><b>TARGET BOWL ECON</b><b>CANDIDATE BOWL ECON</b><b>TARGET WKTS / 4</b><b>CANDIDATE WKTS / 4</b></div>{["powerplay","middle","death"].map(ph=>{const t=selectedRecruitEvidence.target_phase_breakdown?.[ph] || recruitmentV2?.target_phase_breakdown?.[ph];const c=selectedRecruitEvidence.phase_breakdown?.[ph];return <div key={ph}><span>{ph}</span><b>{fmt(t?.batting_strike_rate,1)} · {t?.batting_balls ?? "—"}</b><b>{fmt(c?.batting_strike_rate,1)} · {c?.batting_balls ?? "—"}</b><b>{fmt(t?.bowling_economy,2)}</b><b>{fmt(c?.bowling_economy,2)}</b><b>{fmt(t?.bowling_wickets_per_4,2)}</b><b>{fmt(c?.bowling_wickets_per_4,2)}</b></div>})}</div></div></div>}
      </> : <EmptyState title="No eligible target players" detail="The export does not contain a player with a defined specialist role."/>}
      <div className="pi-method-note"><b>Ranking methodology</b><span>{recruitMode === "like_for_like" ? "Like-for-like: 40% role-peer percentile similarity + 30% phase-profile similarity + 20% per-match workload compatibility + 10% continuous player-level archetype-feature similarity. This is not a binary cluster-match bonus; it compares player-level standardized batting/bowling feature vectors." : "Tactical alternatives: 45% role-peer percentile similarity + 35% phase-profile similarity + 20% workload compatibility. Candidates are drawn from a different discovered archetype."} Scores are calculated from historical IPL performance and are shortlist-relative, not a probability, quality grade or recruitment success prediction. The ML archetype name describes its cluster centre; the strongest-phase label is an individual player statistic relative to the eligible discipline cohort. Batting phase strength uses strike rate; bowling phase strength combines economy control and wickets per four overs.</span></div>
      <SectionTitle eyebrow="HISTORICAL SQUAD CONTEXT" title="Check role coverage in a recorded IPL squad" note="Historical playing-XI records only. This is not a current squad or availability check."/>
      <div className="pi-team-controls"><label><small>TEAM</small><select value={teamName} onChange={e=>setTeamName(e.target.value)}><option value="">Select historical team</option>{teamOptions.map(x=><option key={x}>{x}</option>)}</select></label><label><small>SEASON</small><select value={teamSeason} onChange={e=>setTeamSeason(e.target.value)}><option value="all">Select season</option>{seasons.map(x=><option key={x}>{x}</option>)}</select></label></div>
      {historicalSquad && <div className="pi-historical-fit"><div><span>RECORDED PLAYERS</span><b>{historicalSquad.players_recorded_in_xi}</b></div><div><span>{target?.role || "Target role"} COUNT</span><b>{historicalSquad.role_counts?.[target?.role] ?? "—"}</b></div><div><span>ROLE COVERAGE</span><b>{(historicalSquad.role_coverage_gaps || []).includes(target?.role) ? "Gap flagged" : "No gap flagged"}</b></div><small>Based on players recorded in the selected team's historical XIs. Inferred roles and incomplete historical coverage can affect these counts.</small></div>}
      <div className="pi-method-note"><b>Data boundaries</b><span>{(recruitment.methodology?.limitations || []).join(" ")} No current contract status, auction price, salary, overseas-player slot, injury status or availability data is available in this archive.</span></div>
    </section>}

    {view === "matchups" && (selected ? <section className="pi-view">
      <SectionTitle eyebrow="MATCHUP INTELLIGENCE" title="Explore batter vs bowler history" note="See who won the contest, how often they met and how the matchup changed by phase."/>
      <div className="pi-matchup-summary">{phaseMatchupSummary.map((x,i)=><div key={x.phase} className={`pi-phase-card phase-${i}`}><span>{x.phase}</span><b>{compact(x.runs)} <small>runs</small></b><strong>{compact(x.dismissals)} <small>dismissals</small></strong><em>{compact(x.balls)} balls</em></div>)}</div>
      <div className="pi-panel"><div className="pi-panel-headline"><div><span className="pi-eyebrow">HEAD-TO-HEAD RECORDS</span><h3>{selected.name}'s matchups</h3><p>{season === "all" ? "Career aggregate" : `IPL ${season} only`} · bowler-credited dismissals</p></div><input className="pi-search-inline" value={matchupSearch} onChange={e=>setMatchupSearch(e.target.value)} placeholder="Search opponent…"/></div>
        <div className="pi-matchup-list">{matchupRows.slice(0,30).map((m,i)=>{const batting=m.batter_id===selected.id;return <div className="pi-matchup-row" key={`${m.batter_id}-${m.bowler_id}-${m.season||"career"}-${i}`}><div className="pi-matchup-versus"><span className="pi-matchup-role">{batting?"BATTER VS BOWLER":"BOWLER VS BATTER"}</span><b>{batting?m.bowler:m.batter}</b><small>{m.season?`IPL ${m.season}`:"Career matchup"}</small></div><div><b>{compact(m.runs)}</b><small>Runs</small></div><div><b>{compact(m.balls)}</b><small>Balls</small></div><div><b>{fmt(m.strike_rate,1)}</b><small>Strike rate</small></div><div><b>{compact(m.dismissals)}</b><small>Dismissals</small></div><div className="pi-matchup-boundary"><b>{compact(m.fours)}×4 · {compact(m.sixes)}×6</b><small>{safePct(m.dot_pct)} dots</small></div></div>})}{!matchupRows.length&&<EmptyState title="No matchup records" detail="No recorded batter-bowler encounters match this player and filter."/>}</div>
      </div>
    </section> : <EmptyState title="Choose a player" detail="Select a player from Discover to explore their matchups."/>)}

    <footer className="pi-footer"><span>CRICKET ANALYTICS LAB · PLAYER INTELLIGENCE STUDIO</span><span>Roles are workload-inferred · Archetypes are exploratory clusters · Forecasts are conditional estimates, not selection or availability probabilities.</span></footer>
  </div>;
}
