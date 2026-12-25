"""Build the frozen 2026 player forecast. Usage in web/README.md."""
import argparse
import json
import sqlite3
from dataclasses import dataclass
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
BASE = ["overall", "top10", "playoff", "major", "floor", "mvp", "evp", "exposure", "deep", "top5"]


@dataclass(frozen=True)
class Model:
    map_level: int
    award_level: int
    outside: float
    penalty: int
    mvp: float
    evp: float
    extra: tuple = ()


# Level zero reproduces the preceding forecast, including unweighted playoff depth.
PREVIOUS = Model(0, 0, 0.08, 4, 1, 1)
SELECTED = Model(3, 1, 0.25, 16, 1.5, 1.1)
LEVELS = (1, 2, 3)
BONUSES = ((1, 1), (1.1, 1.1), (1.25, 1.25), (1.25, 1.1), (1.5, 1.1))
SQL = """
SELECT ts, event_id, events.name AS event, is_s_tier, top10_teams, match_id, mapstats_id,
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
    major = d.event.str.contains(r"\bMajor\b", case=False)
    d["early"] = major & d.event.str.contains(r"Stage [12]\b|Opening Stage", case=False)
    d["major"] = major & ~d.early
    # Exclude group bracket matches and the third-place match.
    stage = d.format_note.fillna("").str.split("*", n=1, regex=False).str[1].fillna("").str.strip()
    stage = stage.str.replace("^Stage 2 ", "", regex=True).str.lower()
    d["late"] = stage.str.startswith(("semi-final", "grand final"))
    d["playoff"] = d.late | stage.str.startswith(("quarter-final", "round of 12"))
    for key, award in AWARDS.items():
        names = [award["mvp"], *award["evp"]]
        if len(names) != len(set(names)) or set(names) - set(d.loc[d.event_id == key, "nick"]):
            raise ValueError(f"Check recipients at event {key}")
    return d


def event_weights(d, level):
    """Increase the spread one step at a time. Only the first matching tier applies."""
    if level not in (0, *LEVELS):
        raise ValueError(f"Unknown event weight level {level}")
    field = np.select([d.top10_teams >= 9, d.top10_teams < 4], [1.3, 0.65], default=1.0)
    iem = d.event.str.startswith("IEM ") & (d.is_s_tier == 1)
    smaller = (d.is_s_tier == 0) | (d.top10_teams < 6)
    return np.select(
        [d.early, d.major, d.event.str.contains("Katowice|Cologne|Kraków"), iem, smaller],
        [0.35, 2 + 0.4 * level, 1.65 + 0.275 * level,
         field * (1 + 0.125 * level), field - 0.15 * level],
        default=field,
    )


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
        exposure=np.log1p(g.weight.sum()), deep=np.sqrt(g.depth.sum()),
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


def profile(d, level):
    weight = event_weights(d, level)
    return candidates(d.assign(weight=weight, mass=weight * d.rounds,
                               depth=d.playoff * (weight if level else 1)))


def combine(profiles, model):
    # Map and trophy weights can have different spreads. Align by year and nickname.
    maps, awards = profiles[model.map_level], profiles[model.award_level]
    if maps is awards:
        return maps
    return {year: frame.assign(mvp=awards[year].mvp, evp=awards[year].evp)
            for year, frame in maps.items()}


def matrix(frame, extra):
    x = frame[BASE + list(extra)]
    return ((x - x.mean()) / x.std()).to_numpy()


def predict(frames, years, target, model):
    pairs, importance = [], []
    for year in years:
        frame = frames[year]
        x = matrix(frame, model.extra)
        index = {n: i for i, n in enumerate(LISTS[year])}
        r = np.array([index.get(n, 20) for n in frame.index])
        # All unlisted players tie below #20. Never compare two unlisted players.
        i, j = np.where(r[:, None] < r[None, :])
        pairs.append(x[i] - x[j])
        importance.append(np.where(r[j] == 20, model.outside, 1.0))
    a, weights = np.vstack(pairs), np.concatenate(importance)

    def loss(b):
        margin = a @ b
        value = weights @ np.logaddexp(0, -margin) + model.penalty / 2 * (b @ b)
        grad = -a.T @ (weights * expit(-margin)) + model.penalty * b
        return value, grad

    result = minimize(loss, np.ones(a.shape[1]), jac=True, bounds=[(0, None)] * a.shape[1])
    if not result.success:
        raise RuntimeError(result.message)
    # A uniform bonus on raw counts would cancel out during standardization.
    coefficients = result.x.copy()
    coefficients[BASE.index("mvp")] *= model.mvp
    coefficients[BASE.index("evp")] *= model.evp
    scores = matrix(frames[target], model.extra) @ coefficients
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


def check(frames, model):
    # Both lists influenced tuning. The reverse direction is a robustness check only.
    return {y: metrics(LISTS[y], predict(frames, [train], y, model))
            for train, y in [(2024, 2025), (2025, 2024)]}


def objective(results):
    # First count exact slots, then protect the weaker season, then roster overlap.
    exact = [m["exact"] for m in results.values()]
    return (sum(exact), min(exact), sum(m["hit20"] for m in results.values()),
            sum(m["hit10"] for m in results.values()))


def tune(profiles):
    options = product(LEVELS, LEVELS, [0.08, 0.25, 1], [1, 4, 16], BONUSES,
                      [(), ("peak",), ("impact",)])
    results = []
    for maps, awards, outside, penalty, bonuses, extra in options:
        model = Model(maps, awards, outside, penalty, *bonuses, extra)
        scores = check(combine(profiles, model), model)
        results.append((objective(scores), model))
    best, winner = max(results, key=lambda result: result[0])
    print(f"Best of {len(results)} by exact slots, weaker year, Top 20 and Top 10: {best}", winner)
    return winner


def form(g):
    return round(float(np.average(g.rating, weights=g.rounds)), 3) if len(g) else None


def export(d, run_tuning=False):
    history = d[d.year.isin(LISTS)]
    selected_levels = {SELECTED.map_level, SELECTED.award_level}
    profiles = {level: profile(history, level) for level in (LEVELS if run_tuning else selected_levels)}
    if run_tuning and tune(profiles) != SELECTED:
        raise ValueError("The best historical configuration changed. Review before exporting.")
    previous = check(profile(history, 0), PREVIOUS)
    frames = combine(profiles, SELECTED)
    tuned = check(frames, SELECTED)

    season = d[d.year == 2026]
    current = {level: profile(season, level) for level in selected_levels}
    frames = {**frames, **combine(current, SELECTED)}
    ranking = predict(frames, list(LISTS), 2026, SELECTED)
    variants = [predict(frames, [year], 2026, SELECTED) for year in LISTS]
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
        previous=previous, tuned=tuned,
        players=players, events=events,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("database", type=Path)
    parser.add_argument("--tune", action="store_true")
    args = parser.parse_args()
    with sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True) as db:
        data = read_maps(db)
    snapshot = export(data, args.tune)
    (HERE / "forecast.json").write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n")
    print(snapshot["previous"], snapshot["tuned"])
