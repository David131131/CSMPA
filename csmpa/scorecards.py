"""Export completed match scorecards and player histories for the static site.

Run with python -m csmpa.scorecards to rebuild only the results.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
from collections import defaultdict
from contextlib import closing
from pathlib import Path

from csmpa.site_data import iso, write_text

SHARD_SIZE = 25

FINAL_MATCHES = """
    SELECT m.*, e.name AS event_name, e.event_type,
           a.name AS team1_name, b.name AS team2_name
    FROM matches m
    JOIN events e USING (event_id)
    JOIN teams a ON a.team_id = m.team1_id
    JOIN teams b ON b.team_id = m.team2_id
    WHERE e.is_s_tier = 1 AND m.status = 'finished' AND m.ts IS NOT NULL
      AND m.winner_id IN (m.team1_id, m.team2_id)
"""

STAT_KEYS = ("kills", "deaths", "adr", "kast", "swing", "rating", "rating_version")


def _numbers(row):
    return {key: row[key] for key in STAT_KEYS if row[key] is not None}


def _match(row):
    first = "team1" if row["winner_id"] == row["team1_id"] else "team2"
    a, b = row["team1_score"], row["team2_score"]
    return {
        "match_id": row["match_id"],
        "start_time": iso(row["ts"]),
        "event": {"id": row["event_id"], "name": row["event_name"],
                  "is_major": row["event_type"] == "MAJOR" or "major" in row["event_name"].lower()},
        "best_of": row["best_of"], "lan": None if row["lan"] is None else bool(row["lan"]),
        "stage": row["format_note"] or "",
        "team1": {"id": row["team1_id"], "name": row["team1_name"]},
        "team2": {"id": row["team2_id"], "name": row["team2_name"]},
        "winner": first,
        "score": f"{a}-{b}" if a is not None and b is not None else None,
        "status": "finished",
    }


def _save(path, content):
    encoded = json.dumps(content, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n"
    if path.is_file() and path.read_text(encoding="utf-8") == encoded:
        return
    write_text(path, encoded)


def export_scorecards(con: sqlite3.Connection, out_dir: Path):
    matches = {row["match_id"]: _match(row) for row in con.execute(FINAL_MATCHES + " ORDER BY m.match_id")}
    maps = defaultdict(list)
    order_for = {}
    administrative = set()
    for row in con.execute(f"""
        SELECT p.* FROM match_maps p JOIN ({FINAL_MATCHES}) m USING (match_id)
        WHERE p.played = 1 ORDER BY p.match_id, p.map_order
    """):
        mid, order = row["match_id"], row["map_order"]
        name = row["map_name"]
        if not name:
            continue
        if name.casefold() == "default":
            administrative.add(mid)
            continue
        maps[mid].append({
            "order": order, "name": name,
            "rounds": [row["team1_rounds"], row["team2_rounds"]],
            "picked_by": row["picked_by"],
        })
        if row["mapstats_id"]:
            order_for[mid, row["mapstats_id"]] = order

    stats = defaultdict(lambda: defaultdict(list))
    career = {}
    for row in con.execute(f"""
        SELECT s.*, p.nick FROM player_stats s
        JOIN ({FINAL_MATCHES}) m USING (match_id)
        JOIN players p USING (player_id)
        ORDER BY s.match_id, s.mapstats_id, s.team_id, s.player_id
    """):
        mid, pid = row["match_id"], row["player_id"]
        match = matches[mid]
        side = "team1" if row["team_id"] == match["team1"]["id"] else "team2"
        other = "team2" if side == "team1" else "team1"
        if row["team_id"] != match[side]["id"]:
            continue
        order = order_for.get((mid, row["mapstats_id"])) if row["mapstats_id"] else 0
        if order is None:
            continue
        numbers = _numbers(row)
        stats[mid][order].append({"id": pid, "nick": row["nick"], "side": side, **numbers})
        if order == 0:
            profile = career.setdefault(pid, {"id": pid, "nick": row["nick"], "matches": []})
            profile["matches"].append({
                "id": mid, "date": match["start_time"], "opponent": match[other]["name"],
                "team": match[side]["name"], **numbers,
            })
        else:
            career.setdefault(pid, {"id": pid, "nick": row["nick"], "matches": []})

    dest = out_dir / "scorecards"
    shards = defaultdict(dict)
    for mid, match in matches.items():
        shards[mid // SHARD_SIZE][mid] = {
            "match": match, "maps": maps[mid], "stats": stats[mid],
            **({"administrative": True} if mid in administrative and not maps[mid] else {}),
        }
    for shard, scorecards in shards.items():
        _save(dest / f"m{shard}.json", scorecards)
    for pid, profile in career.items():
        profile["matches"].sort(key=lambda row: (row["date"], row["id"]), reverse=True)
        _save(dest / "players" / f"{pid}.json", profile)
    _save(dest / "index.json", {"matches": list(matches.values())})
    return {"matches": len(matches), "players": len(career)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=Path("data/csmpa.db"))
    parser.add_argument("--out", type=Path, default=Path("web/data"))
    args = parser.parse_args()
    with closing(sqlite3.connect(args.db.resolve().as_uri() + "?mode=ro", uri=True)) as con:
        con.row_factory = sqlite3.Row
        con.execute("BEGIN")
        print(export_scorecards(con, args.out))


if __name__ == "__main__":
    main()
