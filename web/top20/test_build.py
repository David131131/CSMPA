"""Regression checks that require no private database."""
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
