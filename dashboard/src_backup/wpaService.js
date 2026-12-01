const DATA_URL = "/data/wpa/ball_by_ball_wpa.csv";

function parseCsvLine(line) {
  const out = []; let value = ""; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === "," && !quoted) { out.push(value); value = ""; }
    else value += ch;
  }
  out.push(value); return out;
}
const n = (v) => Number(v || 0);
const bool = (v) => String(v).toLowerCase() === "true";

export function parseWpaCsv(text) {
  const source = text.replace(/^\uFEFF/, "");
  const firstBreak = source.indexOf("\n");
  if (firstBreak < 0) throw new Error("The WPA CSV is empty or has no delivery rows.");
  const headers = parseCsvLine(source.slice(0, firstBreak).replace(/\r$/, ""));
  const required = ["match_id", "date", "season", "innings", "delivery_index", "batting_team", "bowling_team", "batter", "bowler", "total_runs", "wickets", "batting_win_prob_before", "batting_win_prob_after", "batting_wpa", "team1_win_prob_before", "team1_win_prob_after", "team1_wpa", "terminal_state"];
  const missing = required.filter(k => !headers.includes(k));
  if (missing.length) throw new Error(`WPA export is missing required columns: ${missing.join(", ")}`);
  const ix = Object.fromEntries(headers.map((h, i) => [h, i]));
  const rows = [];
  let lineStart = firstBreak + 1;
  while (lineStart < source.length) {
    const lineEnd = source.indexOf("\n", lineStart);
    const end = lineEnd < 0 ? source.length : lineEnd;
    const line = source.slice(lineStart, end).replace(/\r$/, "");
    lineStart = lineEnd < 0 ? source.length : lineEnd + 1;
    if (!line) continue;
    const c = parseCsvLine(line); if (c.length !== headers.length) continue;
    const get = (k) => c[ix[k]];
    rows.push({
      matchId: get("match_id"), date: get("date"), season: get("season"), innings: n(get("innings")),
      deliveryIndex: n(get("delivery_index")), legalBallsBefore: n(get("legal_balls_before")), over: n(get("over")), ballInOver: n(get("ball_in_over")),
      battingTeam: get("batting_team"), bowlingTeam: get("bowling_team"), batter: get("batter"), bowler: get("bowler"),
      runsOffBat: n(get("runs_off_bat")), totalRuns: n(get("total_runs")), wickets: n(get("wickets")), bowlerWickets: n(get("bowler_wickets")),
      legal: bool(get("legal_delivery")), dismissed: get("dismissed_players"),
      battingBefore: n(get("batting_win_prob_before")), battingAfter: n(get("batting_win_prob_after")), battingWpa: n(get("batting_wpa")),
      team1Before: n(get("team1_win_prob_before")), team1After: n(get("team1_win_prob_after")), team1Wpa: n(get("team1_wpa")), terminal: bool(get("terminal_state")),
    });
  }
  return rows;
}

export function indexWpaRows(rows) {
  const byMatch = new Map();
  for (const row of rows) {
    if (!byMatch.has(row.matchId)) byMatch.set(row.matchId, []);
    byMatch.get(row.matchId).push(row);
  }
  const matches = [...byMatch.entries()].map(([id, deliveries]) => {
    deliveries.sort((a, b) => a.innings - b.innings || a.deliveryIndex - b.deliveryIndex);
    const first = deliveries.find(d => d.innings === 1);
    const second = deliveries.find(d => d.innings === 2);
    const firstRows = deliveries.filter(d => d.innings === 1);
    const secondRows = deliveries.filter(d => d.innings === 2);
    const team1 = first?.battingTeam || "Unknown team";
    const team2 = first?.bowlingTeam || second?.battingTeam || "Unknown team";
    const firstScore = firstRows.reduce((s, d) => s + d.totalRuns, 0);
    const chaseScore = secondRows.reduce((s, d) => s + d.totalRuns, 0);
    let wickets = 0;
    const enriched = deliveries.map((d, i) => {
      if (i === 0 || d.innings !== deliveries[i - 1].innings) { d.score = 0; d.wicketsLost = 0; }
      const prev = i > 0 && d.innings === deliveries[i - 1].innings ? deliveries[i - 1] : null;
      d.score = (prev?.score || 0) + d.totalRuns;
      d.wicketsLost = (prev?.wicketsLost || 0) + d.wickets;
      d.target = d.innings === 2 ? firstScore + 1 : null;
      d.runsNeeded = d.innings === 2 ? Math.max(0, firstScore + 1 - d.score) : null;
      d.ballsUsed = d.legalBallsBefore + (d.legal ? 1 : 0);
      d.ballLabel = `${d.over}.${d.ballInOver}`;
      d.team1Probability = d.team1After;
      d.battingProbability = d.battingAfter;
      return d;
    });
    return { id, date: first?.date || deliveries[0]?.date, season: first?.season || deliveries[0]?.season, team1, team2, firstScore, chaseScore, result: chaseScore >= firstScore + 1 ? team2 : team1, deliveries: enriched, firstRows, secondRows, deliveryCount: deliveries.length };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return matches;
}

export async function loadWpaMatches() {
  const response = await fetch(DATA_URL, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load ${DATA_URL}. Place ball_by_ball_wpa.csv in dashboard/public/data/wpa/.`);
  const rows = parseWpaCsv(await response.text());
  return indexWpaRows(rows);
}

export function summarizePlayers(match) {
  const map = new Map();
  const touch = (name, team) => {
    const key = `${name}__${team}`;
    if (!map.has(key)) map.set(key, { name, team, battingWpa: 0, bowlingWpa: 0, battingBalls: 0, bowlingBalls: 0, runs: 0, wickets: 0, battingEvents: 0, bowlingEvents: 0 });
    return map.get(key);
  };
  for (const d of match.deliveries) {
    const bat = touch(d.batter, d.battingTeam); bat.battingWpa += d.battingWpa; bat.battingBalls += d.legal ? 1 : 0; bat.runs += d.runsOffBat; bat.battingEvents++;
    const bowl = touch(d.bowler, d.bowlingTeam); bowl.bowlingWpa -= d.battingWpa; bowl.bowlingBalls += d.legal ? 1 : 0; bowl.wickets += d.bowlerWickets; bowl.bowlingEvents++;
  }
  return [...map.values()].map(p => ({ ...p, totalWpa: p.battingWpa + p.bowlingWpa })).sort((a, b) => Math.abs(b.totalWpa) - Math.abs(a.totalWpa));
}
