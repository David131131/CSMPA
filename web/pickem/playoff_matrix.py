"""Freeze the Singapore Major playoff bracket using its published quarters and the BO3/BO5 model."""
import argparse
from contextlib import closing
from itertools import product
import json
from pathlib import Path
import sqlite3
import time

import pandas as pd

from csmpa.features.build import load_tables
from csmpa.major_matrix import frozen_tables, timestamp
from csmpa.model import committee

EVENT_ID = 8302
QUARTERS = (2400789, 2400790, 2400791, 2400792)
LATER_ROUNDS = (
    ("2026-12-12T09:00:00Z", 3, (0, 1), "Semi-final"),
    ("2026-12-12T12:00:00Z", 3, (2, 3), "Semi-final"),
    ("2026-12-13T10:00:00Z", 5, (4, 5), "Grand final"),
)


def generate(schedule, database, rankings, commit):
    available = {match["match_id"]: match for match in schedule["matches"]}
    quarters = [available[mid] for mid in QUARTERS]
    as_of = schedule["generated_at"]
    cutoff = timestamp(as_of)
    kickoff = quarters[0]["start_time"]
    if not cutoff <= time.time() < timestamp(kickoff):
        raise ValueError("A playoff matrix must be frozen before the first quarter-final.")
    if any(q["event"]["id"] != EVENT_ID or q["best_of"] != 3
           or q["forecast_snapshot"]["revision"] != committee.REVISION
           for q in quarters):
        raise ValueError("The selected quarter-finals must have current ensemble predictions.")

    teams = {q[side]["id"]: q[side]["name"] for q in quarters for side in ("team1", "team2")}
    if len(teams) != 8:
        raise ValueError("The four quarter-finals must contain eight different teams.")
    matches = [{"id": q["match_id"], "start": q["start_time"], "bo": 3,
                "teams": [q["team1"]["id"], q["team2"]["id"]]} for q in quarters]
    fields = [m["teams"] for m in matches]
    probabilities = [[3, *m["teams"], q["p_team1"]] for m, q in zip(matches, quarters, strict=True)]
    probes = []
    for start, bo, parents, note in LATER_ROUNDS:
        left, right = (fields[index] for index in parents)
        fields.append([*left, *right])
        matches.append({"start": start, "bo": bo, "from": list(parents)})
        for a, b in product(left, right):
            probes.append(dict(match_id=-(len(probes) + 1), team1_id=a, team2_id=b,
                               ts=cutoff, event_id=EVENT_ID, best_of=bo, status="upcoming",
                               lan=1, format_note=note, winner_id=None, scraped_at=None,
                               team1_hltv_rank=None, team2_hltv_rank=None,
                               team1_vrs_rank=None, team2_vrs_rank=None))

    with closing(sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True)) as con:
        rings = {ring: frozen_tables(load_tables(con, ring), cutoff) for ring in ("core", "extended")}
    for tables in rings.values():
        tables["matches"] = pd.concat([tables["matches"], pd.DataFrame(probes)], ignore_index=True)
    forecasts = committee.predict(rings, [row["match_id"] for row in probes], rankings)
    for row in probes:
        probability = forecasts[row["match_id"]]["p_team1"]
        probabilities.append([row["best_of"], row["team1_id"], row["team2_id"], round(probability, 6)])
    if time.time() >= timestamp(kickoff):
        raise ValueError("The playoff matrix did not finish before kickoff.")
    return {
        "event": quarters[0]["event"]["name"], "eventId": EVENT_ID, "stage": "Playoffs",
        "format": "playoffs", "firstMatch": kickoff, "asOf": as_of, "commit": commit,
        "model": committee.REVISION, "teams": teams, "matches": matches, "probabilities": probabilities,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--schedule", type=Path, required=True)
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--standings", type=Path, required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    manifest = generate(json.loads(args.schedule.read_text()), args.db,
                        json.loads(args.standings.read_text()), args.commit)
    with args.out.open("x", encoding="utf-8") as output:
        json.dump(manifest, output, indent=2, ensure_ascii=False, allow_nan=False)
        output.write("\n")


if __name__ == "__main__":
    main()
