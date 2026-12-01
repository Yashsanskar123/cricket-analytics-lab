import React, { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  BarChart, Bar, Cell, ReferenceLine,
} from "recharts";
import { loadWpaMatches, summarizePlayers } from "./wpaService.js";
import { MD } from "./matchdata.js";
import "./match-impact.css";
import { MetricInfo } from "./MetricProvenance.jsx";

const pct = (v, d = 1) => `${(Number(v || 0) * 100).toFixed(d)}%`;
const signed = (v, d = 3) => `${v > 0 ? "+" : ""}${Number(v || 0).toFixed(d)}`;
const fmtDate = (s) => s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtOver = (d) => `${d.over}.${d.ballInOver}`;
const impactTone = (v) => v > 0.00001 ? "positive" : v < -0.00001 ? "negative" : "neutral";

function Metric({ label, value, detail, tone = "" }) { return <div className={`mi-metric ${tone}`}><span>{label}<MetricInfo label={label} /></span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>; }
function Empty({ title, text }) { return <div className="mi-empty"><div className="mi-empty-mark">↗</div><b>{title}</b><p>{text}</p></div>; }
function ProbabilityTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return <div className="mi-tooltip"><b>{p.innings === 1 ? "First innings" : "Chase"} · Over {p.overLabel}</b><strong>{pct(p.probability)}</strong><span>{p.team} batting · {p.score}/{p.wickets}</span><span>Team 1 win probability after this delivery</span></div>;
}

export default function MatchImpactLab() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [matchId, setMatchId] = useState("");
  const [search, setSearch] = useState("");
  const [season, setSeason] = useState("all");
  const [workspace, setWorkspace] = useState("flow");
  const [view, setView] = useState("momentum");
  const [innings, setInnings] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");
  const [sortImpact, setSortImpact] = useState("absolute");
  const [pressureLens, setPressureLens] = useState("combined");
  const [pressureRrrLimit, setPressureRrrLimit] = useState(10);
  const [pressureBallsLimit, setPressureBallsLimit] = useState(30);
  const [pressureWicketsLimit, setPressureWicketsLimit] = useState(7);
  const [selectedPressureDelivery, setSelectedPressureDelivery] = useState(null);

  useEffect(() => {
    let alive = true;
    loadWpaMatches().then(data => { if (alive) { setMatches(data); setMatchId(data[0]?.id || ""); setLoading(false); } })
      .catch(e => { if (alive) { setError(e.message); setLoading(false); } });
    return () => { alive = false; };
  }, []);

  const seasons = useMemo(() => [...new Set(matches.map(m => String(m.season)))].sort((a,b) => Number(b)-Number(a)), [matches]);
  const filteredMatches = useMemo(() => matches.filter(m => (season === "all" || String(m.season) === season) && (!search || `${m.team1} ${m.team2} ${m.id}`.toLowerCase().includes(search.toLowerCase()))), [matches, season, search]);
  const match = matches.find(m => m.id === matchId) || filteredMatches[0] || null;
  useEffect(() => { if (filteredMatches.length && !filteredMatches.some(m => m.id === matchId)) setMatchId(filteredMatches[0].id); }, [filteredMatches, matchId]);

  const deliveries = match?.deliveries || [];
  const metadataRows = MD.rows || [];
  const matchMeta = metadataRows.find(r => String(r.id) === String(match?.id)) || null;
  const venueRows = matchMeta?.venue ? metadataRows.filter(r => r.venue === matchMeta.venue && r.winner) : [];
  const tossRows = metadataRows.filter(r => r.toss_winner && r.toss_decision && r.winner);
  const teamRows = metadataRows.filter(r => r.winner && (r.team1 || r.team2));
  const phaseRows = useMemo(() => {
    const bins = [
      {key:"powerplay",label:"Powerplay",overs:"1–6",start:0,end:36,why:"Set the innings platform"},
      {key:"middle",label:"Middle overs",overs:"7–15",start:36,end:90,why:"Build, rotate and manage risk"},
      {key:"death",label:"Death overs",overs:"16–20",start:90,end:120,why:"Convert the finish"},
    ];
    return bins.map(b => {
      const phaseDeliveries = deliveries.filter(d => d.legalBallsBefore >= b.start && d.legalBallsBefore < b.end);
      const innings = [1,2].map(n => {
        const rows = phaseDeliveries.filter(d => d.innings === n);
        const legal = rows.filter(d => d.legal).length;
        const runs = rows.reduce((a,d) => a + d.totalRuns, 0);
        const wickets = rows.reduce((a,d) => a + (d.wickets || 0), 0);
        const boundaries = rows.filter(d => d.runsOffBat >= 4).length;
        const dots = rows.filter(d => d.totalRuns === 0).length;
        const batterMap = new Map();
        const bowlerMap = new Map();
        rows.forEach(d => {
          const batter = batterMap.get(d.batter) || {name:d.batter,runs:0,wpa:0};
          batter.runs += d.runsOffBat || 0; batter.wpa += d.battingWpa || 0; batterMap.set(d.batter,batter);
          const bowler = bowlerMap.get(d.bowler) || {name:d.bowler,wickets:0,wpa:0};
          bowler.wickets += d.bowlerWickets || 0; bowler.wpa -= d.battingWpa || 0; bowlerMap.set(d.bowler,bowler);
        });
        const topBatter = [...batterMap.values()].sort((a,b) => b.runs-a.runs || b.wpa-a.wpa)[0] || null;
        const topBowler = [...bowlerMap.values()].sort((a,b) => b.wickets-a.wickets || b.wpa-a.wpa)[0] || null;
        return {innings:n,team:rows[0]?.battingTeam || (n===1?match?.team1:match?.team2) || `Innings ${n}`,runs,legal,wickets,boundaries,dots,runRate:legal?runs/(legal/6):0,dotRate:legal?dots/legal:0,boundaryRate:legal?boundaries/legal:0,battingWpa:rows.reduce((a,d)=>a+(d.battingWpa||0),0),topBatter,topBowler,deliveries:rows.length};
      });
      return {...b,innings,totalRuns:innings.reduce((a,x)=>a+x.runs,0),totalWickets:innings.reduce((a,x)=>a+x.wickets,0),totalBalls:innings.reduce((a,x)=>a+x.legal,0)};
    });
  }, [deliveries, match]);
  const bowlingSpells = useMemo(() => {
    const overMap = new Map();
    deliveries.forEach(d => {
      const key = `${d.innings}|${d.over}|${d.bowler}|${d.bowlingTeam}`;
      if (!overMap.has(key)) overMap.set(key, { innings:d.innings, over:d.over, bowler:d.bowler, team:d.bowlingTeam, runs:0, wickets:0, legal:0, dots:0, boundaries:0, bowlingWpa:0, balls:[] });
      const x = overMap.get(key);
      x.runs += d.totalRuns; x.wickets += d.bowlerWickets; x.legal += d.legal ? 1 : 0;
      x.dots += d.totalRuns === 0 ? 1 : 0; x.boundaries += d.runsOffBat >= 4 ? 1 : 0; x.bowlingWpa -= d.battingWpa; x.balls.push({ type:d.bowlerWickets>0?"wicket":d.totalRuns===0?"dot":d.runsOffBat>=4?"boundary":"other" });
    });
    const overs = [...overMap.values()].sort((a,b)=>a.innings-b.innings||a.over-b.over);
    const spells = [];
    overs.forEach(o => {
      const prev = spells[spells.length-1];
      if (prev && prev.innings === o.innings && prev.bowler === o.bowler && prev.team === o.team && o.over === prev.overs[prev.overs.length-1].over + 1) prev.overs.push(o);
      else spells.push({ innings:o.innings, bowler:o.bowler, team:o.team, overs:[o] });
    });
    return spells.map((sp,i) => {
      const rows=sp.overs, runs=rows.reduce((a,x)=>a+x.runs,0), legal=rows.reduce((a,x)=>a+x.legal,0);
      const wickets=rows.reduce((a,x)=>a+x.wickets,0), dots=rows.reduce((a,x)=>a+x.dots,0), boundaries=rows.reduce((a,x)=>a+x.boundaries,0);
      const bowlingWpa=rows.reduce((a,x)=>a+x.bowlingWpa,0);
      return { ...sp, id:`${sp.innings}-${sp.bowler}-${i}`, start:rows[0].over, end:rows[rows.length-1].over, overCount:rows.length, runs, legal, wickets, dots, boundaries, bowlingWpa, economy:legal?runs/(legal/6):0, dotRate:legal?dots/legal:0 };
    }).sort((a,b)=>b.bowlingWpa-a.bowlingWpa);
  }, [deliveries]);
  const pressureRows = useMemo(() => deliveries.filter(d=>d.innings===2 && d.runsNeeded>0 && d.legal).map(d=>({...d,ballsRemaining:Math.max(0,120-d.ballsUsed),requiredRate:d.ballsUsed<120?d.runsNeeded/((120-d.ballsUsed)/6):Infinity})),[deliveries]);
  const highPressure = pressureRows.filter(d=>d.requiredRate>=10 || d.ballsRemaining<=30 || d.wicketsLost>=7);
  const pressureCohort = useMemo(() => pressureRows.filter(d => {
    if (pressureLens === "required") return d.requiredRate >= pressureRrrLimit;
    if (pressureLens === "late") return d.ballsRemaining <= pressureBallsLimit;
    if (pressureLens === "wickets") return d.wicketsLost >= pressureWicketsLimit;
    return d.requiredRate >= pressureRrrLimit || d.ballsRemaining <= pressureBallsLimit || d.wicketsLost >= pressureWicketsLimit;
  }), [pressureRows, pressureLens, pressureRrrLimit, pressureBallsLimit, pressureWicketsLimit]);
  const pressureBatters = useMemo(() => {
    const map = new Map();
    pressureCohort.forEach(d => {
      const x = map.get(d.batter) || {name:d.batter, runs:0, balls:0, dismissals:0, wpa:0};
      x.runs += d.runsOffBat || 0; x.balls += d.legal ? 1 : 0; x.dismissals += d.wicketKind && d.playerOut === d.batter ? 1 : 0; x.wpa += d.battingWpa || 0;
      map.set(d.batter, x);
    });
    return [...map.values()].sort((a,b)=>b.runs-a.runs || b.wpa-a.wpa).slice(0,6);
  }, [pressureCohort]);
  const pressureBowlers = useMemo(() => {
    const map = new Map();
    pressureCohort.forEach(d => {
      const x = map.get(d.bowler) || {name:d.bowler, wickets:0, dots:0, balls:0, wpa:0};
      x.wickets += d.bowlerWickets || 0; x.dots += d.totalRuns===0 ? 1 : 0; x.balls += d.legal ? 1 : 0; x.wpa -= d.battingWpa || 0;
      map.set(d.bowler, x);
    });
    return [...map.values()].sort((a,b)=>b.wickets-a.wickets || b.wpa-a.wpa).slice(0,6);
  }, [pressureCohort]);
  const pressureTimeline = useMemo(() => {
    const byOver = new Map();
    pressureRows.forEach(d => {
      const key = d.over;
      const x = byOver.get(key) || {over:key, requiredRateTotal:0, count:0, flagged:0};
      if (Number.isFinite(d.requiredRate)) { x.requiredRateTotal += d.requiredRate; x.count += 1; }
      if (pressureCohort.some(p => p.deliveryIndex === d.deliveryIndex)) x.flagged += 1;
      byOver.set(key,x);
    });
    return [...byOver.values()].sort((a,b)=>a.over-b.over).map(x=>({...x, avgRrr:x.count?x.requiredRateTotal/x.count:0}));
  }, [pressureRows, pressureCohort]);
  const selectedPressure = pressureCohort.find(d=>d.deliveryIndex===selectedPressureDelivery) || pressureCohort[0] || null;
  const venueWinRate = venueRows.length ? venueRows.filter(r=>r.winner===matchMeta?.team1 || r.winner===matchMeta?.team2).length / venueRows.length : null;
  const tossDecisionRows = tossRows.filter(r=>r.toss_decision === "bat" || r.toss_decision === "field");
  const selectedTeamRows = teamRows.filter(r=>r.team1===match?.team1 || r.team2===match?.team1);
  const selectedTeamWins = selectedTeamRows.filter(r=>r.winner===match?.team1).length;
  const opponentRows = teamRows.filter(r=>r.team1===match?.team2 || r.team2===match?.team2);
  const opponentWins = opponentRows.filter(r=>r.winner===match?.team2).length;
  const h2hRows = teamRows.filter(r=>(r.team1===match?.team1&&r.team2===match?.team2)||(r.team1===match?.team2&&r.team2===match?.team1));
  const h2hOneWins = h2hRows.filter(r=>r.winner===match?.team1).length;
  const players = useMemo(() => match ? summarizePlayers(match) : [], [match]);
  const chartData = useMemo(() => {
    if (!match?.deliveries?.length) return [];
    const out = [];
    let lastInnings = null;
    match.deliveries.forEach((d, i) => {
      const probability = Number(d.team1After);
      if (!Number.isFinite(probability)) return;
      if (lastInnings !== null && lastInnings !== d.innings) {
        out.push({ x: `break-${i}`, probability: null, innings: 0, separator: true });
      }
      out.push({
        x: `${d.innings === 1 ? "1st" : "2nd"} · ${fmtOver(d)}`,
        probability: Math.max(0, Math.min(1, probability)),
        innings: d.innings,
        overLabel: fmtOver(d),
        team: d.battingTeam,
        score: d.score,
        wickets: d.wicketsLost,
        event: d,
      });
      lastInnings = d.innings;
    });
    return out;
  }, [match]);
  const maxSwing = useMemo(() => [...deliveries].filter(d => !d.terminal).sort((a,b) => Math.abs(b.team1Wpa)-Math.abs(a.team1Wpa))[0], [deliveries]);
  const battingContributors = players.filter(p => p.battingEvents > 0);
  const bowlingContributors = players.filter(p => p.bowlingEvents > 0);
  const bestBat = battingContributors.reduce((a,b) => !a || b.battingWpa > a.battingWpa ? b : a, null);
  const bestBowl = bowlingContributors.reduce((a,b) => !a || b.bowlingWpa > a.bowlingWpa ? b : a, null);
  const deliveryRows = useMemo(() => deliveries.filter(d => (innings === "all" || String(d.innings) === innings) && (eventFilter === "all" || (eventFilter === "wicket" ? d.wickets > 0 : eventFilter === "boundary" ? d.runsOffBat >= 4 : eventFilter === "swing" ? Math.abs(d.battingWpa) >= .08 : d.totalRuns === 0))).slice().sort((a,b) => b.innings-a.innings || b.deliveryIndex-a.deliveryIndex), [deliveries, innings, eventFilter]);
  const playerRows = useMemo(() => players.slice().sort((a,b) => sortImpact === "batting" ? b.battingWpa-a.battingWpa : sortImpact === "bowling" ? b.bowlingWpa-a.bowlingWpa : Math.abs(b.totalWpa)-Math.abs(a.totalWpa)), [players, sortImpact]);
  const turningPoints = useMemo(() => deliveries.filter(d => !d.terminal && Math.abs(d.battingWpa) >= .025).slice().sort((a,b) => Math.abs(b.battingWpa)-Math.abs(a.battingWpa)).slice(0, 12), [deliveries]);

  if (loading) return <div className="mi-shell"><div className="mi-loading"><div className="mi-spinner"/><b>Reading ball-by-ball impact</b><span>Indexing 284k+ delivery states…</span></div></div>;
  if (error) return <div className="mi-shell"><div className="mi-hero"><div><span className="mi-eyebrow">CRICKET ANALYTICS LAB / BATCH 03A</span><h2>Match <em>Impact Lab</em></h2><p>Every ball changes the game. Discover how.</p></div></div><Empty title="WPA data not connected" text={error}/><div className="mi-install-note">Place <code>ball_by_ball_wpa.csv</code> at <code>dashboard/public/data/wpa/ball_by_ball_wpa.csv</code>, then refresh the dashboard.</div></div>;

  return <div className="mi-shell">
    <section className="mi-hero">
      <div className="mi-hero-copy"><span className="mi-eyebrow">CRICKET ANALYTICS LAB <i/> BATCH 03A · BALL-BY-BALL MODEL</span><h2>Every ball changes <em>the game.</em></h2><p>Go beyond who is likely to win. Trace how every delivery shifts the balance, uncover the moments that mattered, and see which players moved the win probability.</p><div className="mi-hero-tags"><span>1,182 matches</span><span>284,311 deliveries</span><span>2008–2026</span><span>Chronological model validation</span></div></div>
      <div className="mi-hero-orbit"><div className="mi-orbit mi-orbit-a"/><div className="mi-orbit mi-orbit-b"/><div className="mi-orbit-core"><b>WPA</b><small>IMPACT</small></div><span className="mi-orbit-dot d1"/><span className="mi-orbit-dot d2"/><span className="mi-orbit-dot d3"/></div>
    </section>

    <section className="mi-matchbar">
      <div className="mi-matchbar-label"><span className="mi-eyebrow">MATCH EXPLORER</span><b>Choose a match to investigate</b></div>
      <label className="mi-control"><span>Find match / team</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search team or match ID…"/></label>
      <label className="mi-control"><span>Season</span><select value={season} onChange={e=>setSeason(e.target.value)}><option value="all">All seasons</option>{seasons.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
      <label className="mi-control mi-match-select"><span>Selected match · {filteredMatches.length.toLocaleString("en-IN")} available</span><select value={match?.id || ""} onChange={e=>setMatchId(e.target.value)}>{filteredMatches.map(m=><option key={m.id} value={m.id}>{m.date} · {m.team1} vs {m.team2}</option>)}</select></label>
    </section>

    {!match ? <Empty title="No matches found" text="Try another team name or season."/> : <>
      <section className="mi-scoreline"><div className="mi-fixture"><span>{fmtDate(match.date)} <i/> {match.season} SEASON <i/> MATCH {match.id}</span><div><b>{match.team1}</b><strong>{match.firstScore}</strong><small>1ST INNINGS</small></div><div><b>{match.team2}</b><strong>{match.chaseScore}</strong><small>2ND INNINGS</small></div></div><div className="mi-result"><span>RESULT</span><b>{match.result} won</b><small>{match.deliveryCount.toLocaleString("en-IN")} deliveries analysed</small></div></section>

      <section className="mi-kpis">
        <Metric label="Largest probability swing" value={maxSwing ? `${maxSwing.team1Wpa>0?"+":""}${pct(maxSwing.team1Wpa)}` : "—"} detail={maxSwing ? `${maxSwing.batter} · ${maxSwing.innings === 1 ? "1st innings" : "Chase"} ${fmtOver(maxSwing)}` : "No swing found"} tone={maxSwing ? impactTone(maxSwing.team1Wpa) : ""}/>
        <Metric label="Top batting contribution" value={bestBat ? signed(bestBat.battingWpa) : "—"} detail={bestBat?.name || "—"} tone="positive"/>
        <Metric label="Top bowling contribution" value={bestBowl ? signed(bestBowl.bowlingWpa) : "—"} detail={bestBowl?.name || "—"} tone="positive"/>
        <Metric label="Match impact events" value={turningPoints.length.toLocaleString("en-IN")} detail="Delivery swings ≥ 2.5 percentage points"/>
      </section>

      <nav className="mi-workspaces" aria-label="Match impact workspaces">
        {[["flow","◒","Match Flow","momentum"],["performance","◈","Performance Intelligence","players"],["context","⌖","Match Context","venue"],["report","✧","Match Intelligence Report","report"],["method","ⓘ","Model & Methodology","learn"]].map(([key,icon,label,firstView])=><button key={key} className={workspace===key?"active":""} onClick={()=>{setWorkspace(key);setView(firstView);}}><span>{icon}</span>{label}</button>)}
      </nav>
      <div className="mi-subnav" aria-label="Workspace sections">
        {(workspace==="flow" ? [["momentum","Match momentum"],["deliveries","Delivery explorer"],["turning","Turning points"]] : workspace==="performance" ? [["players","Player impact"],["bowling","Bowling analysis"],["phases","Phase intelligence"],["pressure","Pressure analysis"]] : workspace==="context" ? [["venue","Venue profile"],["toss","Toss impact"],["teams","Team strength & H2H"]] : workspace==="report" ? [["report","Unified match report"]] : [["learn","WPA & model evidence"]]).map(([key,label])=><button key={key} className={view===key?"active":""} onClick={()=>setView(key)}>{label}</button>)}
      </div>

      {view === "momentum" && <div className="mi-content-grid">
        <section className="mi-panel mi-chart-panel"><div className="mi-panel-head"><div><span className="mi-eyebrow">THE MATCH STORY</span><h3>How the balance shifted</h3><p>Team 1 win probability after every delivery. The innings break is intentionally separated.</p></div><div className="mi-legend"><span><i/> {match.team1}</span></div></div><div className="mi-chart">{chartData.some(d => Number.isFinite(d.probability)) ? <ResponsiveContainer width="100%" height={360} minWidth={0}><AreaChart data={chartData} margin={{top:12,right:14,left:0,bottom:8}}><defs><linearGradient id="miProbFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7c78ff" stopOpacity={.34}/><stop offset="100%" stopColor="#7c78ff" stopOpacity={.015}/></linearGradient></defs><CartesianGrid stroke="var(--mi-grid)" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="x" tick={false} axisLine={false} tickLine={false}/><YAxis domain={[0,1]} tickFormatter={v=>`${Math.round(v*100)}%`} ticks={[0,.25,.5,.75,1]} width={48} axisLine={false} tickLine={false} tick={{fill:"var(--mi-muted)",fontSize:10}}/><Tooltip content={<ProbabilityTip/>}/><ReferenceLine y={.5} stroke="var(--mi-muted)" strokeDasharray="4 5"/><Area type="monotone" dataKey="probability" stroke="#8b83ff" strokeWidth={2.4} fill="url(#miProbFill)" connectNulls={false} activeDot={{r:4,strokeWidth:0,fill:"#b8b3ff"}}/></AreaChart></ResponsiveContainer> : <Empty title="Win-probability timeline unavailable" text="This match has no usable probability values in the delivery export. Check the selected match and WPA data file."/>}</div><div className="mi-chart-foot"><span><i className="mi-dot purple"/> 100% = Team 1 certain to win</span><span><i className="mi-dot muted"/> 50% = evenly balanced</span><span><i className="mi-dot teal"/> 0% = Team 2 certain to win</span></div></section>
        <section className="mi-panel mi-story-panel"><span className="mi-eyebrow">READ THE MATCH</span><h3>Impact at a glance</h3><div className="mi-team-prob"><div><span>Team 1 · {match.team1}</span><b>{pct(deliveries.at(-1)?.team1After || 0)}</b></div><div className="mi-prob-track"><i style={{width:`${(deliveries.at(-1)?.team1After || 0)*100}%`}}/></div><small>Final model probability after the last delivery</small></div><div className="mi-story-stat"><span>First innings</span><b>{match.firstScore} runs</b></div><div className="mi-story-stat"><span>Chase</span><b>{match.chaseScore}/{deliveries.filter(d=>d.innings===2).at(-1)?.wicketsLost || 0}</b></div><div className="mi-story-callout"><b>What does this chart mean?</b><p>When the line rises, Team 1's estimated chance of winning improved. When it falls, Team 2 gained the advantage. The size of each step is the delivery's change in win probability.</p></div></section>
      </div>}

      {view === "deliveries" && <section className="mi-panel"><div className="mi-panel-head"><div><span className="mi-eyebrow">BALL-BY-BALL BREAKDOWN</span><h3>Every delivery has a story</h3><p>Explore the score state and probability change attached to each ball.</p></div><div className="mi-filters"><select value={innings} onChange={e=>setInnings(e.target.value)}><option value="all">Both innings</option><option value="1">First innings</option><option value="2">Chase</option></select><select value={eventFilter} onChange={e=>setEventFilter(e.target.value)}><option value="all">All deliveries</option><option value="wicket">Wickets</option><option value="boundary">Boundaries (4/6)</option><option value="swing">Big swings (≥8%)</option><option value="dot">Dot / no-run</option></select></div></div><div className="mi-delivery-grid">{deliveryRows.slice(0,100).map((d,i)=><article className="mi-delivery" key={`${d.matchId}-${d.innings}-${d.deliveryIndex}`}><div className="mi-delivery-over"><b>{d.innings===1?"1st":"2nd"}</b><span>{fmtOver(d)}</span></div><div className="mi-delivery-main"><b>{d.bowler} <i>to</i> {d.batter}</b><span>{d.wickets ? `WICKET${d.dismissed?` · ${d.dismissed}`:""}` : d.runsOffBat===6?"SIX":d.runsOffBat===4?"FOUR":d.totalRuns===0?"DOT BALL":`${d.totalRuns} run${d.totalRuns===1?"":"s"}`} · {d.score}/{d.wicketsLost}</span></div><div className="mi-delivery-shift"><span>Team 1 WPA</span><b className={impactTone(d.team1Wpa)}>{signed(d.team1Wpa)}</b></div></article>)}</div>{deliveryRows.length>100&&<p className="mi-table-note">Showing the latest 100 of {deliveryRows.length.toLocaleString("en-IN")} matching deliveries. Use the filters to narrow the match.</p>}{!deliveryRows.length&&<Empty title="No deliveries match" text="Try a different innings or event filter."/>}</section>}

      {view === "players" && <section className="mi-panel"><div className="mi-panel-head"><div><span className="mi-eyebrow">WHO MOVED THE NEEDLE?</span><h3>Player impact breakdown</h3><p>Batting contribution is the sum of batting WPA; bowling contribution is the inverse of the batting side's WPA on balls bowled.</p></div><select className="mi-sort" value={sortImpact} onChange={e=>setSortImpact(e.target.value)}><option value="absolute">Sort by total impact</option><option value="batting">Best batting impact</option><option value="bowling">Best bowling impact</option></select></div><div className="mi-player-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={playerRows.slice(0,12)} layout="vertical" margin={{top:5,right:18,left:8,bottom:5}}><CartesianGrid stroke="var(--mi-grid)" horizontal={false}/><XAxis type="number" tickFormatter={v=>v.toFixed(2)} tick={{fill:"var(--mi-muted)",fontSize:10}} axisLine={false} tickLine={false}/><YAxis type="category" dataKey="name" width={125} tick={{fill:"var(--mi-text)",fontSize:10}} axisLine={false} tickLine={false}/><Tooltip formatter={v=>Number(v).toFixed(3)} contentStyle={{background:"var(--mi-panel)",border:"1px solid var(--mi-line)",borderRadius:10,color:"var(--mi-text)"}}/><Bar dataKey={sortImpact==="batting"?"battingWpa":sortImpact==="bowling"?"bowlingWpa":"totalWpa"} name="Win probability added" radius={[0,5,5,0]}>{playerRows.slice(0,12).map((p,i)=><Cell key={i} fill={(sortImpact==="batting"?p.battingWpa:sortImpact==="bowling"?p.bowlingWpa:p.totalWpa)>=0?"#36c9a2":"#ef7891"}/>)}</Bar></BarChart></ResponsiveContainer></div><div className="mi-player-cards">{playerRows.slice(0,8).map(p=><article key={`${p.name}-${p.team}`} className="mi-player-card"><div className="mi-player-avatar">{p.name.split(/\s+/).map(x=>x[0]).slice(0,2).join("")}</div><div className="mi-player-info"><b>{p.name}</b><span>{p.team}</span></div><div className="mi-player-numbers"><span>Bat <b className={impactTone(p.battingWpa)}>{signed(p.battingWpa)}</b></span><span>Bowl <b className={impactTone(p.bowlingWpa)}>{signed(p.bowlingWpa)}</b></span></div></article>)}</div></section>}

      {view === "turning" && <section className="mi-panel"><div className="mi-panel-head"><div><span className="mi-eyebrow">THE DEFINING MOMENTS</span><h3>Deliveries that changed the match</h3><p>Ranked by absolute batting-side WPA. Terminal outcomes are excluded because they resolve the match by definition.</p></div></div><div className="mi-turning-list">{turningPoints.map((d,i)=><article key={`${d.innings}-${d.deliveryIndex}`} className="mi-turning-row"><div className="mi-turn-rank">{String(i+1).padStart(2,"0")}</div><div className="mi-turn-event"><span>{d.innings===1?"FIRST INNINGS":"THE CHASE"} · OVER {fmtOver(d)}</span><b>{d.bowler} to {d.batter}</b><small>{d.wickets?`Wicket · ${d.dismissed || "Dismissal"}`:d.runsOffBat===6?"Six hit":d.runsOffBat===4?"Four hit":`${d.totalRuns} runs`} · Score {d.score}/{d.wicketsLost}</small></div><div className="mi-turn-prob"><span>Batting WPA</span><b className={impactTone(d.battingWpa)}>{signed(d.battingWpa)}</b></div><div className="mi-turn-shift"><span>{pct(d.battingBefore)} <i>→</i> {pct(d.battingAfter)}</span><div><i style={{width:`${Math.min(100,Math.abs(d.battingWpa)*100)}%`}}/></div></div></article>)}</div></section>}

      {view === "venue" && <div className="mi-advanced-grid">
        <section className="mi-panel mi-wide"><span className="mi-eyebrow">VENUE PROFILE</span><h3>{matchMeta?.venue || "Venue metadata not connected"}</h3><p>{matchMeta?.city || "Connect the Notebook 08 matches.json export to unlock venue and toss context."} · {venueRows.length ? `${venueRows.length} historical matches at this venue` : "No venue sample available"}</p><div className="mi-metric-grid"><Metric label="Venue matches" value={venueRows.length || "—"} detail="Historical sample"/><Metric label="Average first innings" value={venueRows.length ? (venueRows.reduce((a,r)=>a+Number(r.first_runs||0),0)/venueRows.length).toFixed(1) : "—"} detail="Approx. from recorded target"/><Metric label="Selected match total" value={match.firstScore} detail="First innings runs"/><Metric label="Selected match result" value={match.result} detail="Actual result"/></div></section>
        <section className="mi-panel"><span className="mi-eyebrow">VENUE CONTEXT</span><h3>What the data can tell us</h3><p className="mi-body-copy">Venue-level scoring and win patterns are descriptive historical tendencies. They are not direct measurements of pitch pace, bounce, grass, moisture or boundary dimensions.</p><div className="mi-insight-list"><div><b>{venueRows.length ? `${venueRows.length} matches` : "Unavailable"}</b><span>Historical venue sample</span></div><div><b>{matchMeta?.venue || "Not supplied"}</b><span>Venue recorded for this match</span></div><div><b>{matchMeta?.city || "Not supplied"}</b><span>City metadata</span></div></div></section>
      </div>}

      {view === "toss" && <div className="mi-advanced-grid">
        <section className="mi-panel mi-wide"><span className="mi-eyebrow">TOSS DECISION ANALYSIS</span><h3>Does the toss translate into a match advantage?</h3><p>Historical results from the connected Notebook 08 match index. Bat and field decisions are compared separately.</p><div className="mi-metric-grid"><Metric label="Toss records" value={tossDecisionRows.length.toLocaleString("en-IN")} detail="With winner and decision"/><Metric label="Chose to bat" value={tossDecisionRows.filter(r=>r.toss_decision==="bat").length.toLocaleString("en-IN")} detail="Historical matches"/><Metric label="Chose to field" value={tossDecisionRows.filter(r=>r.toss_decision==="field").length.toLocaleString("en-IN")} detail="Historical matches"/><Metric label="Selected match toss" value={matchMeta?.toss_decision ? `${matchMeta.toss_winner} · ${matchMeta.toss_decision}` : "Unavailable"} detail="Match-specific metadata"/></div></section>
        <section className="mi-panel"><span className="mi-eyebrow">OUTCOME BY DECISION</span><h3>Win rate after toss decision</h3>{["bat","field"].map(dec=>{const rows=tossDecisionRows.filter(r=>r.toss_decision===dec);const wins=rows.filter(r=>r.winner===r.toss_winner).length;return <div className="mi-rate-row" key={dec}><div><b>{dec==="bat"?"Chose to bat":"Chose to field"}</b><strong>{rows.length?pct(wins/rows.length):"—"}</strong></div><div className="mi-rate-track"><i style={{width:`${rows.length?wins/rows.length*100:0}%`}}/></div><small>{wins.toLocaleString("en-IN")} toss-winning teams won · {rows.length.toLocaleString("en-IN")} matches</small></div>})}<p className="mi-footnote-inline">This is an observational comparison, not a causal estimate of toss advantage. Team quality, venue and season can confound the result.</p></section>
      </div>}

      {view === "teams" && <div className="mi-advanced-grid">
        <section className="mi-panel mi-wide"><span className="mi-eyebrow">TEAM STRENGTH & HEAD-TO-HEAD</span><h3>{match.team1} vs {match.team2}</h3><p>Historical match outcomes from the connected match index. Strength is represented here by descriptive win records, not a trained rating model.</p><div className="mi-metric-grid"><Metric label={`${match.team1} historical wins`} value={selectedTeamWins.toLocaleString("en-IN")} detail={`${selectedTeamRows.length} indexed matches`}/><Metric label={`${match.team2} historical wins`} value={opponentWins.toLocaleString("en-IN")} detail={`${opponentRows.length} indexed matches`}/><Metric label="Head-to-head matches" value={h2hRows.length.toLocaleString("en-IN")} detail="All available seasons"/><Metric label={`${match.team1} H2H wins`} value={h2hOneWins.toLocaleString("en-IN")} detail={h2hRows.length?`${pct(h2hOneWins/h2hRows.length)} of H2H sample`:"No sample"}/></div></section>
        <section className="mi-panel"><span className="mi-eyebrow">MATCHUP CONTEXT</span><h3>Historical head-to-head</h3>{h2hRows.length?<div className="mi-h2h-bar"><div><b>{match.team1}</b><strong>{h2hOneWins}</strong></div><div className="mi-h2h-track"><i style={{width:`${h2hOneWins/h2hRows.length*100}%`}}/></div><div><b>{match.team2}</b><strong>{h2hRows.length-h2hOneWins}</strong></div><small>{h2hRows.length} completed indexed matches · ties/no-results excluded from this summary</small></div>:<Empty title="No head-to-head sample" text="The connected match index has no completed matches between these teams."/>}</section>
      </div>}

      {view === "bowling" && <section className="mi-bowling-workspace">
        <div className="mi-bowling-intro"><div><span className="mi-eyebrow">BOWLING SPELL INTELLIGENCE</span><h3>How did each spell shape the innings?</h3><p>Explore consecutive-over spells, their control, wicket-taking and delivery-level win-probability impact.</p></div><div className="mi-spell-count"><strong>{bowlingSpells.length}</strong><span>derived spells</span></div></div>
        <div className="mi-spell-summary">
          <div><span>Best WPA spell</span><b>{bowlingSpells[0]?.bowler || "—"}</b><small>{bowlingSpells[0] ? signed(bowlingSpells[0].bowlingWpa) : "No data"} bowling WPA</small></div>
          <div><span>Most wickets in a spell</span><b>{Math.max(0,...bowlingSpells.map(s=>s.wickets))}</b><small>{bowlingSpells.slice().sort((a,b)=>b.wickets-a.wickets)[0]?.bowler || "—"}</small></div>
          <div><span>Most economical spell*</span><b>{bowlingSpells.some(s=>s.legal>=6) ? Math.min(...bowlingSpells.filter(s=>s.legal>=6).map(s=>s.economy)).toFixed(2) : "—"}</b><small>Minimum 1 over completed</small></div>
        </div>
        <div className="mi-spell-list">{bowlingSpells.map((sp,i)=><article className="mi-spell-card" key={sp.id}>
          <div className="mi-spell-rank">{String(i+1).padStart(2,"0")}</div>
          <div className="mi-spell-main"><div className="mi-spell-title"><div><span>{sp.innings===1?"FIRST INNINGS":"THE CHASE"} · {sp.team}</span><h4>{sp.bowler}</h4><small>Overs {sp.start}{sp.end!==sp.start?`–${sp.end}`:""} · {sp.overCount} consecutive over{sp.overCount===1?"":"s"}</small></div><div className={`mi-spell-wpa ${impactTone(sp.bowlingWpa)}`}><b>{signed(sp.bowlingWpa)}</b><span>Bowling WPA</span></div></div>
            <div className="mi-spell-over-track">{sp.overs.map(o=><div className="mi-spell-over" key={`${sp.id}-${o.over}`}><div className="mi-spell-over-top"><b>O{o.over}</b><strong>{o.runs}</strong></div><div className="mi-spell-balls">{o.balls.map((ball,j)=><i key={j} className={ball.type}/>)}</div><small>{o.wickets} W · {o.dots} dots</small></div>)}</div>
            <div className="mi-spell-stats"><div><b>{sp.runs}</b><span>Team runs conceded*</span></div><div><b>{sp.wickets}</b><span>Bowler wickets</span></div><div><b>{sp.economy.toFixed(2)}</b><span>Runs / 6 legal balls*</span></div><div><b>{pct(sp.dotRate)}</b><span>Dot-ball rate</span></div><div><b>{sp.boundaries}</b><span>4s & 6s conceded</span></div></div>
          </div>
        </article>)}</div>
        <p className="mi-footnote-inline">Spells are derived by merging a bowler's consecutive overs within an innings; a gap starts a new spell. *Runs use total_runs, so they include byes and leg-byes and are not official bowler-conceded runs/economy. Ball markers are a compact visual summary, not a delivery-by-delivery over scorecard. WPA is summed from the model's delivery-level bowling perspective.</p>
        {!bowlingSpells.length && <Empty title="No bowling spells found" text="This match has no usable bowling delivery records."/>}
      </section>}

      {view === "phases" && <section className="mi-phase-workspace">
        <div className="mi-phase-intro">
          <div><span className="mi-eyebrow">PHASE INTELLIGENCE · T20 INNINGS MAP</span><h3>Read the match in three chapters</h3><p>Each phase answers a different question: who built the platform, who controlled the middle, and who finished strongly? Compare both innings using the same measures.</p></div>
          <div className="mi-phase-key"><span><i className="mi-phase-dot first"/> First innings</span><span><i className="mi-phase-dot chase"/> Chase</span></div>
        </div>
        <div className="mi-phase-guide">
          <div><b>01 · POWERPLAY</b><strong>Overs 1–6</strong><span>Early scoring and wickets</span></div>
          <div><b>02 · MIDDLE OVERS</b><strong>Overs 7–15</strong><span>Rotation, control and acceleration</span></div>
          <div><b>03 · DEATH OVERS</b><strong>Overs 16–20</strong><span>Finishing and late wickets</span></div>
        </div>
        <div className="mi-phase-cards">
          {phaseRows.map((phase, index) => <article className="mi-phase-detail" key={phase.key}>
            <header className="mi-phase-detail-head"><div><span>PHASE 0{index+1} · OVERS {phase.overs}</span><h4>{phase.label}</h4><p>{phase.why}</p></div><div className="mi-phase-total"><b>{phase.totalRuns}</b><small>combined runs</small></div></header>
            <div className="mi-phase-innings-grid">
              {phase.innings.map(side => <div className={`mi-phase-innings ${side.innings===1?"first":"chase"}`} key={side.innings}>
                <div className="mi-phase-team"><span>{side.innings===1?"FIRST INNINGS":"SECOND INNINGS · CHASE"}</span><b>{side.team}</b></div>
                {side.deliveries ? <>
                  <div className="mi-phase-score"><strong>{side.runs}</strong><span>runs</span><small>{side.wickets} wickets lost</small></div>
                  <div className="mi-phase-stat-grid">
                    <div><b>{side.runRate.toFixed(2)}</b><span>Run rate</span></div>
                    <div><b>{side.legal}</b><span>Legal balls</span></div>
                    <div><b>{pct(side.dotRate)}</b><span>Dot-ball rate</span></div>
                    <div><b>{side.boundaries}</b><span>4s / 6s</span></div>
                  </div>
                  <div className="mi-phase-leaders">
                    <div><span>TOP BATTER</span><b>{side.topBatter?.name||"—"}</b><small>{side.topBatter?`${side.topBatter.runs} runs`:"No batting data"}</small></div>
                    <div><span>TOP BOWLER</span><b>{side.topBowler?.name||"—"}</b><small>{side.topBowler?`${side.topBowler.wickets} wickets · ${signed(side.topBowler.wpa)} WPA`:"No bowling data"}</small></div>
                  </div>
                </> : <div className="mi-phase-no-data">No deliveries recorded in this phase</div>}
              </div>)}
            </div>
            <div className="mi-phase-reading"><b>How to read this</b><span>Run rate shows scoring speed. Dot-ball rate shows how often the batting side failed to score. Wickets lost show the cost of scoring. Compare the two innings in context—these figures alone do not prove which phase decided the result.</span></div>
          </article>)}
        </div>
        <div className="mi-phase-method"><b>Definitions</b><span>Powerplay = legal balls 1–36 · Middle = 37–90 · Death = 91–120. Run rate = total team runs ÷ legal overs. Dot-ball rate = deliveries with zero total runs ÷ legal balls. Top batter is ranked by runs off the bat; top bowler by bowler-credited wickets, then bowling WPA. This is a descriptive phase breakdown, not a causal verdict.</span></div>
        {!phaseRows.some(p=>p.totalBalls>0) && <Empty title="No phase data available" text="This match does not contain usable ball-by-ball phase records."/>}
      </section>}

      {view === "pressure" && <section className="mi-pressure-workspace">
        <header className="mi-pressure-hero">
          <div><span className="mi-eyebrow">PRESSURE PERFORMANCE · INTERACTIVE CHASE LAB</span><h3>Who handled the chase when it got difficult?</h3><p>Explore difficult chase situations, change what “pressure” means, then inspect the exact deliveries and players behind the numbers.</p></div>
          <div className="mi-pressure-definition"><b>What counts as pressure?</b><span>A chase state where the required rate is high, few balls remain, or many wickets are down. It is a match-state proxy—not a measurement of a player's emotions.</span></div>
        </header>
        <section className="mi-pressure-controls mi-panel">
          <div className="mi-pressure-control-heading"><div><span className="mi-eyebrow">STEP 1 · CHOOSE A PRESSURE LENS</span><h4>What kind of difficulty do you want to investigate?</h4></div><span className="mi-pressure-live-count">{pressureCohort.length.toLocaleString("en-IN")} matching deliveries</span></div>
          <div className="mi-pressure-lenses">
            {[ ["combined","Overall pressure","Any of the three conditions"],["required","Run-rate pressure","The chase needs 10+ runs per over (adjustable)"],["late","End-game pressure","30 or fewer balls remain (adjustable)"],["wickets","Wicket pressure","7 or more wickets have fallen (adjustable)"] ].map(([key,title,desc])=><button key={key} className={pressureLens===key?"active":""} onClick={()=>setPressureLens(key)}><b>{title}</b><span>{desc}</span></button>)}
          </div>
          <div className="mi-pressure-thresholds">
            <label><span>Required rate threshold <b>{pressureRrrLimit} runs / over</b></span><input type="range" min="6" max="18" step="1" value={pressureRrrLimit} onChange={e=>setPressureRrrLimit(Number(e.target.value))}/><small>Only used by Run-rate pressure and Overall pressure</small></label>
            <label><span>End-game threshold <b>{pressureBallsLimit} balls left</b></span><input type="range" min="6" max="48" step="6" value={pressureBallsLimit} onChange={e=>setPressureBallsLimit(Number(e.target.value))}/><small>Only used by End-game pressure and Overall pressure</small></label>
            <label><span>Wickets-fallen threshold <b>{pressureWicketsLimit} wickets</b></span><input type="range" min="4" max="9" step="1" value={pressureWicketsLimit} onChange={e=>setPressureWicketsLimit(Number(e.target.value))}/><small>Only used by Wicket pressure and Overall pressure</small></label>
          </div>
          <p className="mi-pressure-note"><b>How the filter works:</b> Overall pressure includes a delivery if at least one threshold is met. Each individual lens uses only its named condition. Move the sliders to test stricter or looser definitions.</p>
        </section>
        <div className="mi-pressure-kpis">
          <div><span>Deliveries in this pressure sample</span><strong>{pressureCohort.length.toLocaleString("en-IN")}</strong><small>From {pressureRows.length.toLocaleString("en-IN")} legal chase deliveries</small></div>
          <div><span>Runs scored by batters</span><strong>{pressureCohort.reduce((a,d)=>a+(d.runsOffBat||0),0)}</strong><small>Off the bat; excludes extras</small></div>
          <div><span>Wickets in sample</span><strong>{pressureCohort.reduce((a,d)=>a+(d.wickets||0),0)}</strong><small>Wicket events on these deliveries</small></div>
          <div><span>Batting WPA in sample</span><strong className={impactTone(pressureCohort.reduce((a,d)=>a+(d.battingWpa||0),0))}>{signed(pressureCohort.reduce((a,d)=>a+(d.battingWpa||0),0))}</strong><small>Sum of delivery-level batting impact</small></div>
        </div>
        <div className="mi-pressure-main-grid">
          <section className="mi-panel mi-pressure-timeline-panel"><div className="mi-pressure-section-head"><div><span className="mi-eyebrow">STEP 2 · CHASE PRESSURE MAP</span><h4>When did the chase become difficult?</h4><p>Each point represents the average required run rate at that over. Bars show how many deliveries matched your selected pressure lens.</p></div></div>
            <div className="mi-pressure-over-map">{pressureTimeline.map(o=><button key={o.over} title={`Over ${o.over}: average required rate ${o.avgRrr.toFixed(1)} RPO; ${o.flagged} matching deliveries`} className={o.flagged?"flagged":""} onClick={()=>{const d=pressureCohort.find(x=>x.over===o.over); if(d)setSelectedPressureDelivery(d.deliveryIndex);}}><span>O{o.over}</span><i style={{height:`${Math.max(5,Math.min(100,o.avgRrr/18*100))}%`}}/><b>{o.flagged||"·"}</b></button>)}</div>
            <div className="mi-pressure-legend"><span><i className="active-dot"/> Over contains matching pressure deliveries</span><span><i className="idle-dot"/> No matching deliveries</span></div>
            <div className="mi-pressure-event-list"><div className="mi-pressure-event-heading"><b>Explore pressure deliveries</b><span>Select an event to inspect the match state</span></div>{pressureCohort.slice().sort((a,b)=>a.deliveryIndex-b.deliveryIndex).slice(0,60).map((d,i)=><button key={`${d.innings}-${d.deliveryIndex}-${i}`} className={selectedPressure?.deliveryIndex===d.deliveryIndex?"selected":""} onClick={()=>setSelectedPressureDelivery(d.deliveryIndex)}><span>Over {d.over}.{d.ballInOver}</span><b>{d.batter}</b><strong>{d.score}/{d.wicketsLost}</strong><small>{Number.isFinite(d.requiredRate)?`${d.requiredRate.toFixed(1)} RPO`:`${d.ballsRemaining} balls left`}</small></button>)}</div>
          </section>
          <section className="mi-panel mi-pressure-inspector"><span className="mi-eyebrow">STEP 3 · DELIVERY INSPECTOR</span><h4>{selectedPressure?`Over ${selectedPressure.over}.${selectedPressure.ballInOver}`:"No matching delivery"}</h4>
            {selectedPressure?<><div className="mi-pressure-score"><div><span>Batting team</span><b>{selectedPressure.battingTeam}</b></div><strong>{selectedPressure.score}/{selectedPressure.wicketsLost}</strong></div><div className="mi-pressure-state-grid"><div><span>Runs still needed</span><b>{selectedPressure.runsNeeded}</b></div><div><span>Balls remaining</span><b>{selectedPressure.ballsRemaining}</b></div><div><span>Required rate</span><b>{Number.isFinite(selectedPressure.requiredRate)?selectedPressure.requiredRate.toFixed(2):"—"}</b></div><div><span>Wickets lost</span><b>{selectedPressure.wicketsLost}</b></div></div><div className="mi-pressure-delivery-result"><span>What happened on this ball?</span><b>{selectedPressure.batter} faced {selectedPressure.bowler}</b><strong>{selectedPressure.totalRuns===0?"Dot ball":`${selectedPressure.totalRuns} team run${selectedPressure.totalRuns===1?"":"s"}`}{selectedPressure.wickets>0?` · ${selectedPressure.wickets} wicket${selectedPressure.wickets===1?"":"s"}`:""}</strong><small>Batting WPA {signed(selectedPressure.battingWpa)} · Positive means the batting side's modelled win probability improved.</small></div><div className="mi-pressure-interpretation"><b>How to interpret this state</b><p>{selectedPressure.requiredRate>=pressureRrrLimit?`The required rate (${selectedPressure.requiredRate.toFixed(1)}) is above your ${pressureRrrLimit} RPO threshold. `:"The required rate is below your selected threshold. "}{selectedPressure.ballsRemaining<=pressureBallsLimit?`Only ${selectedPressure.ballsRemaining} balls remain, so time is limited. `:"There is still more than your selected end-game window remaining. "}{selectedPressure.wicketsLost>=pressureWicketsLimit?`${selectedPressure.wicketsLost} wickets are down, leaving limited batting resources.`:`${10-selectedPressure.wicketsLost} wickets remain in hand.`}</p></div></>:<Empty title="No deliveries match this lens" text="Try a different pressure lens or loosen one of the thresholds."/>}
          </section>
        </div>
        <div className="mi-pressure-player-grid">
          <section className="mi-panel"><span className="mi-eyebrow">STEP 4A · BATTER RESPONSE</span><h4>Who scored under pressure?</h4><p>Ranked by runs off the bat within the selected pressure sample. WPA helps show whether those deliveries improved the batting side's modelled position.</p>{pressureBatters.length?pressureBatters.map((p,i)=><div className="mi-pressure-player-row" key={p.name}><span>{i+1}</span><div><b>{p.name}</b><small>{p.balls} legal balls · {p.wpa>=0?"improved":"reduced"} modelled win probability overall</small></div><strong>{p.runs} runs</strong><em className={impactTone(p.wpa)}>{signed(p.wpa)} WPA</em></div>):<Empty title="No batting contribution in this sample" text="Choose a broader pressure definition to include more deliveries."/>}</section>
          <section className="mi-panel"><span className="mi-eyebrow">STEP 4B · BOWLER RESPONSE</span><h4>Who created pressure with the ball?</h4><p>Ranked by bowler-credited wickets. Dot balls and bowling WPA provide additional context.</p>{pressureBowlers.length?pressureBowlers.map((p,i)=><div className="mi-pressure-player-row" key={p.name}><span>{i+1}</span><div><b>{p.name}</b><small>{p.dots}/{p.balls} dot balls · bowling-side impact</small></div><strong>{p.wickets} wickets</strong><em className={impactTone(p.wpa)}>{signed(p.wpa)} WPA</em></div>):<Empty title="No bowling contribution in this sample" text="Choose a broader pressure definition to include more deliveries."/>}</section>
        </div>
        <div className="mi-pressure-method"><b>Method & caveats</b><p>Pressure is a transparent state-based filter for the second innings: required run rate, balls remaining and wickets lost. It does not claim to measure nerves or mental strength. Batter runs are runs off the bat. Wickets are wicket events; bowler wickets use the dataset's bowler-credited wicket field. WPA is a model-estimated change in win probability, not proof of causation. The delivery inspector reports the recorded state for the selected delivery.</p></div>
      </section>}

      {view === "report" && <div className="mi-report">
        <section className="mi-report-hero"><span className="mi-eyebrow">UNIFIED MATCH INTELLIGENCE</span><h3>{match.team1} <em>vs</em> {match.team2}</h3><p>One match, multiple analytical lenses. This report combines observed match evidence; it does not invent a pre-match probability or a composite strength score.</p><div className="mi-report-result"><b>{match.result}</b><span>Actual match winner · {match.firstScore} vs {match.chaseScore}</span></div></section>
        <div className="mi-report-grid">
          <article className="mi-panel"><span className="mi-eyebrow">MOMENTUM</span><h4>Largest swing</h4><strong>{maxSwing? signed(maxSwing.team1Wpa):"—"}</strong><p>{maxSwing?`${maxSwing.batter} · over ${fmtOver(maxSwing)} · ${maxSwing.innings===1?"first innings":"chase"}`:"No event found"}</p></article>
          <article className="mi-panel"><span className="mi-eyebrow">BATTING IMPACT</span><h4>Top contributor</h4><strong>{bestBat?.name||"—"}</strong><p>{bestBat?signed(bestBat.battingWpa):"No batting WPA"} batting WPA</p></article>
          <article className="mi-panel"><span className="mi-eyebrow">BOWLING IMPACT</span><h4>Top contributor</h4><strong>{bestBowl?.name||"—"}</strong><p>{bestBowl?signed(bestBowl.bowlingWpa):"No bowling WPA"} bowling impact</p></article>
          <article className="mi-panel"><span className="mi-eyebrow">PHASE PROFILE</span><h4>Highest-scoring phase</h4><strong>{phaseRows.slice().sort((a,b)=>b.totalRuns-a.totalRuns)[0]?.label||"—"}</strong><p>{phaseRows.slice().sort((a,b)=>b.totalRuns-a.totalRuns)[0]?.totalRuns||0} runs in selected match</p></article>
        </div>
        <section className="mi-panel"><span className="mi-eyebrow">CONTEXT AVAILABLE</span><h3>Match conditions and historical context</h3><div className="mi-insight-list"><div><b>{matchMeta?.venue||"Venue not connected"}</b><span>Venue metadata</span></div><div><b>{matchMeta?.toss_winner?`${matchMeta.toss_winner} · ${matchMeta.toss_decision}`:"Toss not connected"}</b><span>Toss result and decision</span></div><div><b>{h2hRows.length?`${h2hOneWins}–${h2hRows.length-h2hOneWins}`:"No H2H sample"}</b><span>Historical head-to-head for these teams</span></div><div><b>{venueRows.length?`${venueRows.length} matches`:"No venue sample"}</b><span>Historical venue sample</span></div></div><p className="mi-footnote-inline">The unified report is evidence-led and post-match. A separate, validated pre-match model would be required before presenting a forecast or team win percentage.</p></section>
      </div>}

      {view === "learn" && <div className="mi-learn-grid"><section className="mi-panel mi-learn-hero"><span className="mi-eyebrow">THE IDEA IN ONE EQUATION</span><h3>Win Probability Added</h3><div className="mi-equation">WPA = P<sub>after</sub> − P<sub>before</sub></div><p>WPA measures how much a delivery changes the model's estimate of a team's chance of winning. A positive value means the batting side improved its position; a negative value means it lost ground.</p></section><section className="mi-panel"><span className="mi-eyebrow">READING THE NUMBERS</span><h3>What does +0.08 mean?</h3><p className="mi-body-copy">An +0.08 batting WPA means the batting team's estimated win probability increased by 8 percentage points after that delivery. The bowling team's impact for that delivery is −0.08 from its opponent's perspective.</p><div className="mi-example"><div><span>Before</span><b>42%</b></div><i>→</i><div><span>After</span><b>50%</b></div><strong>+8 pp WPA</strong></div></section><section className="mi-panel"><span className="mi-eyebrow">IMPORTANT DISTINCTION</span><h3>Impact is not causation</h3><p className="mi-body-copy">WPA is a model-based change in win probability associated with a delivery and the resulting match state. It is not proof that one player single-handedly caused the eventual result. Context, teammates and the model's uncertainty all matter.</p></section><section className="mi-panel"><span className="mi-eyebrow">MODEL SCOPE</span><h3>What powers this view?</h3><ul className="mi-method-list"><li><b>Separate innings models</b><span>First-innings and chase states are modelled separately.</span></li><li><b>Chronological validation</b><span>Validation uses 2021–2025; 2026 is the holdout season.</span></li><li><b>Delivery-level states</b><span>Every exported row represents one recorded delivery.</span></li><li><b>Historical data only</b><span>Cricsheet match data; this is not a live scoring feed.</span></li></ul></section></div>}
    </>}
    <footer className="mi-footnote">WPA is a model estimate, not a causal verdict. Probabilities describe the model's perspective at each delivery state.</footer>
  </div>;
}
