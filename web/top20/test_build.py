"""Regression checks that require no private database."""
import numpy as np
import pandas as pd
from web.top20 import build


def test_displayed_index_is_round_weighted_and_missing_maps_remain_missing():
    maps = pd.DataFrame({"rating": [1.5, 0.9], "rounds": [20, 10]})
    assert build.form(maps) == 1.3
    assert build.form(maps.iloc[:0]) is None


def test_ranking_distance_counts_a_swap_and_a_missed_entrant():
    truth = list(range(20))
    # Swap 1 and 2, then replace 20 with a player previously outside the list.
    prediction = [1, 0, *range(2, 19), 99]
    assert build.metrics(truth, prediction) == dict(hit20=19, hit10=10, exact=17, distance=4)


def test_eligibility_requires_both_maps_and_events(monkeypatch):
    def sample(player, count, events):
        return pd.DataFrame({
            "year": 2026, "player_id": player, "nick": str(player),
            "event_id": [i % events for i in range(count)],
        })

    monkeypatch.setattr(build, "features", lambda g: {"name": g.nick.iloc[0], "maps": len(g)})
    d = pd.concat([sample(1, 35, 4), sample(2, 34, 6), sample(3, 60, 3)])
    assert list(build.candidates(d)[2026].index) == ["1"]


def test_only_one_award_per_player_per_event(monkeypatch):
    monkeypatch.setattr(build, "AWARDS", {1: {"mvp": "A", "evp": ["B"]}})
    g = pd.DataFrame({"event_id": [1, 1, 1, 2], "nick": ["B"] * 4})
    assert [kind for _, kind in build.trophies(g)] == ["evp"]


def test_exact_slots_take_priority_over_distance_and_list_overlap():
    def scores(a, b, distance, hits):
        return {y: dict(exact=n, hit20=hits, hit10=hits // 2, distance=distance)
                for y, n in [(2024, a), (2025, b)]}

    assert build.objective(scores(6, 9, 40, 19)) > build.objective(scores(4, 8, 26, 20))
    assert build.objective(scores(6, 9, 40, 19)) > build.objective(scores(5, 10, 26, 20))
    assert build.objective(scores(6, 9, 40, 19)) == build.objective(scores(6, 9, 26, 19))


def test_major_stages_do_not_stack_with_cologne_or_iem(monkeypatch):
    d = pd.DataFrame({
        "event": ["IEM Cologne Major 2026 Stage 1", "IEM Cologne Major 2026 Stage 2",
                  "IEM Cologne Major 2026", "IEM Cologne 2025", "IEM Kraków 2026",
                  "IEM Rio 2026", "PGL Astana 2026", "CS Asia Championships 2026",
                  "FISSURE Playground 3", "BLAST Open Rotterdam 2026"],
        "top10_teams": [1, 3, 10, 9, 10, 7, 6, 4, 3, 9],
        "is_s_tier": [1] * 8 + [0, 1],
        "mapstats_id": range(10), "player_id": 1, "ts": 1750000000, "rounds": 22,
        "format_note": "Best of 3 * Quarter-final",
    })
    monkeypatch.setattr(pd, "read_sql", lambda sql, db: d)
    monkeypatch.setattr(build, "AWARDS", {})
    maps = build.read_maps(None)
    np.testing.assert_allclose(build.event_weights(maps, 0),
                               [.35, .35, 2, 1.65, 1.65, 1, 1, 1, .65, 1.3])
    np.testing.assert_allclose(build.event_weights(maps, build.SELECTED.map_level),
                               [.35, .35, 3.2, 2.475, 2.475, 1.375, 1, .55, .20, 1.3])
    np.testing.assert_allclose(build.event_weights(maps, build.SELECTED.award_level),
                               [.35, .35, 2.4, 1.925, 1.925, 1.125, 1, .85, .50, 1.3])


def test_award_weights_are_separate_and_join_by_player():
    maps = pd.DataFrame({"overall": [1.2, 1.3], "mvp": [3.2, 0], "evp": [0, .2]}, index=["A", "B"])
    medals = pd.DataFrame({"overall": [1, 1], "mvp": [0, 2.4], "evp": [.5, 0]}, index=["B", "A"])
    profiles = {3: {2025: maps}, 1: {2025: medals}}
    frame = build.combine(profiles, build.SELECTED)[2025]
    assert frame.loc["A"].tolist() == [1.2, 2.4, 0]
    assert frame.loc["B"].tolist() == [1.3, 0, .5]
    assert maps.loc["A", "mvp"] == 3.2


def test_award_bonus_changes_close_calls_after_standardization(monkeypatch):
    from dataclasses import replace
    from types import SimpleNamespace

    # Each player leads one column. A small edge in form loses to the MVP bonus.
    frame = pd.DataFrame({col: [1, 0] for col in build.BASE}, index=["A", "B"])
    frame["mvp"] = [0, 1]
    fitted = np.zeros(len(build.BASE))
    fitted[build.BASE.index("overall")] = 1.2
    fitted[build.BASE.index("mvp")] = 1
    monkeypatch.setattr(build, "minimize", lambda *a, **k: SimpleNamespace(success=True, x=fitted))
    frames = {2024: frame, 2025: frame}
    assert build.predict(frames, [2024], 2025, build.SELECTED) == ["B", "A"]
    assert build.predict(frames, [2024], 2025, replace(build.SELECTED, mvp=1)) == ["A", "B"]
