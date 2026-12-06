const SWISS_SIZE = 16;
const FINAL_ROUND_START = 30;
const SERIES_TOTAL = 33;

function sides(row) {
  return [row.team1?.id, row.team2?.id];
}

function recordKey({ wins, losses }) {
  return wins === 3 ? (losses === 0 ? "unbeaten" : "advance") :
    wins === 0 && losses === 3 ? "winless" : null;
}

export function stageProgress(board, history, schedule) {
  const from = Date.parse(board.tracking?.startsAt ?? board.firstMatch);
  const until = Date.parse(board.tracking?.endsAt);
  if (!(from < until) || board.teams.length !== SWISS_SIZE) return null;

  const records = new Map(board.teams.map(({ id }) => [id, { wins: 0, losses: 0 }]));
  const rows = new Map();
  for (const row of [...history, ...schedule]) {
    const start = Date.parse(row.start_time);
    const [a, b] = sides(row);
    if (row.event?.id !== board.tracking.eventId || !(start >= from && start < until) ||
        !Number.isSafeInteger(row.match_id) || a === b || !records.has(a) || !records.has(b)) continue;
    const winner = (row.status === "finished" || row.status == null) &&
      (row.winner === "team1" || row.winner === "team2") ? row[row.winner].id : null;
    if (winner != null || !rows.get(row.match_id)?.winner)
      rows.set(row.match_id, { start, a, b, winner });
  }

  const finished = [...rows.values()].filter(row => row.winner != null).sort((a, b) => a.start - b.start);
  if (!finished.length || finished.length > SERIES_TOTAL) return null;
  const played = new Set();
  for (const { a, b, winner } of finished) {
    const one = records.get(a), two = records.get(b);
    const pair = a < b ? a + ":" + b : b + ":" + a;
    // One game per pair, with both teams in the same Swiss record before the match.
    if (one.wins !== two.wins || one.losses !== two.losses || one.wins === 3 ||
        one.losses === 3 || played.has(pair)) return null;
    played.add(pair);
    records.get(winner).wins++;
    records.get(winner === a ? b : a).losses++;
  }
  const pending = [...rows.values()].filter(row => row.winner == null);
  const alive = [...records].filter(([, r]) => r.wins < 3 && r.losses < 3);
  const finalRound = finished.length >= FINAL_ROUND_START &&
    finished.length + pending.length === SERIES_TOTAL &&
    pending.length * 2 === alive.length &&
    new Set(pending.flatMap(({ a, b }) => [a, b])).size === alive.length &&
    alive.every(([id, r]) => r.wins === 2 && r.losses === 2 && pending.some(({ a, b }) => a === id || b === id));
  return { records, finished: finished.length, complete: finished.length === SERIES_TOTAL,
    pending: finalRound ? pending : null };
}

export function pickProgress(progress, picks) {
  const outcomes = new Map(picks.map(({ id, slot }) => [id, slot]));
  const hits = picks.filter(({ id, slot }) => recordKey(progress.records.get(id)) === slot).length;
  if (!progress.pending) return { hits, min: null, max: null };
  let min = hits, max = hits;
  for (const { a, b } of progress.pending) {
    const left = outcomes.get(a) === "advance", right = outcomes.get(b) === "advance";
    min += Number(left && right);
    max += Number(left || right);
  }
  return { hits, min, max };
}
