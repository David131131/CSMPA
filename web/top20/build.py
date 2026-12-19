"""Build the frozen 2026 player forecast. Usage in web/README.md."""
import argparse
import json
import sqlite3
from itertools import product
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import expit

HERE = Path(__file__).resolve().parent
AWARDS = {int(k): v for k, v in json.loads((HERE / "awards.json").read_text()).items()}
# Official lists in order. Only these two years are used for selection or fitting.
LISTS = {
    2024: ("donk m0NESY ZywOo NiKo jL sh1ro flameZ broky b1t frozen "
           "w0nderful malbsMd Spinx xertioN XANTARES iM Jimpphat ropz EliGE torzsi").split(),
    2025: ("ZywOo donk ropz m0NESY sh1ro molodoy flameZ frozen KSCERATO Spinx "
           "Twistzz mezii Senzu XANTARES YEKINDAR xertioN torzsi NiKo iM b1t").split(),
}
BASE = ["overall", "top10", "playoff", "major", "floor", "mvp", "evp", "exposure", "deep"]
PREVIOUS = ((), False, 1, 4)
SELECTED = (("top5",), False, 0.08, 4)
SQL = """
SELECT ts, event_id, events.name AS event, top10_teams, match_id, mapstats_id,
       player_id, nick, team_id, teams.name AS team, rating, swing,
       team1_rounds + team2_rounds AS rounds, format_note,
       CASE WHEN team_id = team1_id THEN team2_hltv_rank
            WHEN team_id = team2_id THEN team1_hltv_rank END AS opponent
FROM player_stats JOIN match_maps USING (match_id, mapstats_id)
JOIN matches USING (match_id) JOIN events USING (event_id)
JOIN players USING (player_id) JOIN teams USING (team_id)
WHERE coverage = 'core' AND mapstats_id > 0 AND rating IS NOT NULL
  AND ts >= strftime('%s','2024-01-01') AND ts < strftime('%s','2026-12-14')
ORDER BY ts, match_id, map_order, player_id
"""


def read_maps(db):
    d = pd.read_sql(SQL, db)
    if d.empty or d.duplicated(["mapstats_id", "player_id"]).any() or not d.rounds.gt(0).all():
        raise ValueError("Expected one observation per player and played map, with rounds")
    dates = pd.to_datetime(d.ts, unit="s", utc=True)
    d["year"], d["quarter"] = dates.dt.year, dates.dt.quarter
    early = d.event.str.contains("Stage [12]|Opening Stage", case=False)
    d["major"] = d.event.str.contains("Major") & ~early
    # Exclude group bracket matches and the third-place match.
    stage = d.format_note.fillna("").str.split("*", n=1, regex=False).str[1].fillna("").str.strip()
    stage = stage.str.replace("^Stage 2 ", "", regex=True).str.lower()
    d["late"] = stage.str.startswith(("semi-final", "grand final"))
    d["playoff"] = d.late | stage.str.startswith(("quarter-final", "round of 12"))
    d["weight"] = np.select(
        [early, d.major, d.event.str.contains("Katowice|Cologne|Kraków"),
         d.top10_teams >= 9, d.top10_teams < 4],
        [0.35, 2, 1.65, 1.3, 0.65], default=1.0)
    d["mass"] = d.weight * d.rounds
    for key, award in AWARDS.items():
        names = [award["mvp"], *award["evp"]]
        if len(names) != len(set(names)) or set(names) - set(d.loc[d.event_id == key, "nick"]):
            raise ValueError(f"Check recipients at event {key}")
    return d


def trophies(g):
    nick = g.nick.iloc[-1]
    for row in g.drop_duplicates("event_id").itertuples():
        award = AWARDS.get(row.event_id)
        if award:
            if nick == award["mvp"]:
                yield row, "mvp"
            elif nick in award["evp"]:
                yield row, "evp"


def adjusted(g, maps):
    # Partial pooling. Twenty-two rounds are approximately one map.
    return 1.065 + ((g.rating - 1.065) * g.mass).sum() / (g.mass.sum() + 22 * maps)


def features(g):
    medals = list(trophies(g))
    return dict(
        name=g.nick.iloc[-1], overall=adjusted(g, 15),
        top10=adjusted(g[g.opponent <= 10], 18), top5=adjusted(g[g.opponent <= 5], 20),
        playoff=adjusted(g[g.playoff], 16), major=adjusted(g[g.major], 22),
        peak=adjusted(g[g.late], 14), impact=np.average(g.swing, weights=g.mass),
        floor=np.average(g.rating >= 1, weights=g.weight),
        mvp=sum(row.weight for row, kind in medals if kind == "mvp"),
        evp=sum(row.weight for row, kind in medals if kind == "evp"),
        exposure=np.log1p(g.weight.sum()), deep=np.sqrt(g.playoff.sum()),
    )


def candidates(d):
    rows = {}
    for year, season in d.groupby("year"):
        frame = pd.DataFrame([features(g) for _, g in season.groupby("player_id")
                              if len(g) >= 35 and g.event_id.nunique() >= 4])
        rows[year] = frame.set_index("name")
        if not rows[year].index.is_unique:
            raise ValueError(f"Ambiguous nicknames in {year}")
        missing = set(LISTS.get(year, [])) - set(rows[year].index)
        if missing:
            raise ValueError(f"Missing historical players {missing}")
    return rows


def matrix(frame, extra, saturate):
    x = frame[BASE + list(extra)].copy()
    if saturate:
        x[["mvp", "evp"]] = np.log1p(x[["mvp", "evp"]])
    return ((x - x.mean()) / x.std()).to_numpy()


def predict(frames, years, target, params=SELECTED):
    extra, saturate, outside, penalty = params
    pairs, importance = [], []
    for year in years:
        frame = frames[year]
        x = matrix(frame, extra, saturate)
        index = {n: i for i, n in enumerate(LISTS[year])}
        r = np.array([index.get(n, 20) for n in frame.index])
        # All unlisted players tie below #20. Never compare two unlisted players.
        i, j = np.where(r[:, None] < r[None, :])
        pairs.append(x[i] - x[j])
        importance.append(np.where(r[j] == 20, outside, 1.0))
    a, weights = np.vstack(pairs), np.concatenate(importance)

    def loss(b):
        margin = a @ b
        value = weights @ np.logaddexp(0, -margin) + penalty / 2 * (b @ b)
        grad = -a.T @ (weights * expit(-margin)) + penalty * b
        return value, grad

    result = minimize(loss, np.ones(a.shape[1]), jac=True, bounds=[(0, None)] * a.shape[1])
    if not result.success:
        raise RuntimeError(result.message)
    scores = matrix(frames[target], extra, saturate) @ result.x
    return frames[target].index[np.argsort(-scores, kind="stable")].tolist()


def metrics(truth, prediction):
    p = prediction[:20]
    a = {name: i for i, name in enumerate(truth)}
    b = {name: i for i, name in enumerate(p)}
    return dict(
        hit20=len(a.keys() & b.keys()), hit10=len(set(truth[:10]) & set(p[:10])),
        exact=sum(x == y for x, y in zip(truth, p)),
        distance=sum(abs(a.get(n, 20) - b.get(n, 20)) for n in a.keys() | b.keys()),
    )


def check(frames, params):
    # Both lists influenced tuning. The reverse direction is a robustness check only.
    return {y: metrics(LISTS[y], predict(frames, [train], y, params))
            for train, y in [(2024, 2025), (2025, 2024)]}


def tune(frames):
    options = product([(), ("impact",), ("peak",), ("top5",), ("impact", "peak")],
                      [False, True], [1, 0.25, 0.08], [1, 4, 16])
    results = [(sum(m["distance"] for m in check(frames, p).values()), p) for p in options]
    print("Lowest combined rank distance", sorted(results)[:4])


def form(g):
    return round(float(np.average(g.rating, weights=g.rounds)), 3) if len(g) else None


def export(d, frames):
    season = d[d.year == 2026]
    ranking = predict(frames, [2024, 2025], 2026)
    variants = [predict(frames, [year], 2026) for year in LISTS]
    players, events = [], {}
    for name in ranking[:25]:
        g = season[season.nick == name]
        if g.player_id.nunique() != 1:
            raise ValueError(f"Ambiguous name {name}")
        last = g.iloc[-1]
        awards = {"mvp": [], "evp": []}
        for row, kind in trophies(g):
            awards[kind].append(row.event_id)
            events[row.event_id] = dict(name=row.event, url=AWARDS[row.event_id]["url"])
        splits = [g[g.opponent <= 5], g[g.opponent <= 10], g[g.playoff], g[g.major]]
        players.append(dict(
            id=int(last.player_id), name=name, team=last.team, teamId=int(last.team_id),
            maps=len(g), form=form(g), quarters=[form(g[g.quarter == i]) for i in range(1, 5)],
            splits=[dict(form=form(sub), maps=len(sub)) for sub in splits],
            ranks=[order.index(name) + 1 for order in variants], **awards,
        ))
    return dict(
        year=2026, through=pd.to_datetime(season.ts.max(), unit="s", utc=True).date().isoformat(),
        maps=season.mapstats_id.nunique(), candidates=len(ranking),
        awardEvents=len(set(season.event_id) & AWARDS.keys()),
        previous=check(frames, PREVIOUS), tuned=check(frames, SELECTED),
        players=players, events=events,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("database", type=Path)
    parser.add_argument("--tune", action="store_true")
    args = parser.parse_args()
    with sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True) as db:
        data = read_maps(db)
    frames = candidates(data)
    if args.tune:
        tune(frames)
    snapshot = export(data, frames)
    (HERE / "forecast.json").write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n")
    print(snapshot["previous"], snapshot["tuned"])
