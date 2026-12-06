const pairKey = (bo, a, b) => bo + ":" + Math.min(a, b) + ":" + Math.max(a, b);

export function playoffModel(board) {
  const odds = new Map(board.probabilities.map(([bo, a, b, p]) =>
    [pairKey(bo, a, b), a < b ? p : 1 - p],
  ));
  const sides = (index, picks) => {
    const match = board.matches[index];
    return match.teams ?? match.from.map((parent) => picks[parent]);
  };
  const chance = (index, a, b) => {
    if (a == null || b == null) return null;
    const value = odds.get(pairKey(board.matches[index].bo, a, b));
    if (!Number.isFinite(value) || value <= 0 || value >= 1) throw new Error("Missing playoff matchup probability.");
    return a < b ? value : 1 - value;
  };

  let outcomes = [{ picks: [], weight: 1 }];
  for (let index = 0; index < board.matches.length; index++) {
    outcomes = outcomes.flatMap(({ picks, weight }) => {
      const [a, b] = sides(index, picks);
      const p = chance(index, a, b);
      return [{ picks: [...picks, a], weight: weight * p }, { picks: [...picks, b], weight: weight * (1 - p) }];
    });
  }
  const titles = new Map();
  for (const { picks, weight } of outcomes) {
    const winner = picks[6];
    titles.set(winner, (titles.get(winner) ?? 0) + weight);
  }

  function grade(picks) {
    let quarter = 0, semi = 0, final = 0, all = 0, expected = 0;
    for (const result of outcomes) {
      const hits = picks.map((id, index) => Number(id === result.picks[index]));
      const quarterHits = hits[0] + hits[1] + hits[2] + hits[3];
      const semiHits = hits[4] + hits[5];
      if (quarterHits >= 2) quarter += result.weight;
      if (semiHits >= 1) semi += result.weight;
      if (hits[6]) final += result.weight;
      if (quarterHits >= 2 && semiHits >= 1 && hits[6]) all += result.weight;
      expected += (quarterHits + semiHits + hits[6]) * result.weight;
    }
    return { quarter, semi, final, all, expected };
  }

  let best;
  for (const { picks } of outcomes) {
    const result = grade(picks);
    if (!best || result.all > best.all + 1e-12 ||
        (Math.abs(result.all - best.all) <= 1e-12 && result.expected > best.expected)) {
      best = { ...result, picks };
    }
  }

  function normalize(picks) {
    const valid = [];
    for (let index = 0; index < board.matches.length; index++) {
      const id = picks[index];
      valid.push(id != null && sides(index, valid).includes(id) ? id : null);
    }
    return valid;
  }

  return { sides, chance, titles, grade, recommended: best.picks, normalize };
}

export function playoffResults(board, rows, sides) {
  const first = Date.parse(board.firstMatch);
  const end = Date.parse(board.matches.at(-1).start) + 86400000;
  const available = new Map();
  for (const match of rows) {
    const start = Date.parse(match.start_time);
    if (match.event?.id !== board.eventId || !(start >= first && start < end) ||
        (match.status && match.status !== "finished") ||
        !["team1", "team2"].includes(match.winner)) continue;
    available.set(match.match_id, match);
  }

  const winners = [];
  for (const [index, game] of board.matches.entries()) {
    const teams = sides(index, winners);
    const actual = [...available.values()].find((match) =>
      (game.id == null || game.id === match.match_id) && match.best_of === game.bo &&
      match.team1?.id !== match.team2?.id &&
      teams.includes(match.team1?.id) && teams.includes(match.team2?.id),
    );
    winners.push(actual ? actual[actual.winner].id : null);
  }
  return winners;
}
