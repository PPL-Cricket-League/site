"""Export the public website data for a closed auction."""

import argparse
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from server.auction import auction_catalog
from server.auction_state import public_state


def export_results(database):
    uri = database.resolve().as_uri()
    with closing(sqlite3.connect(f"{uri}?mode=ro", uri=True)) as db:
        row = db.execute("SELECT state FROM auction WHERE id = 1").fetchone()
    if row is None:
        raise ValueError("This database has no saved auction.")
    state = json.loads(row[0])
    if state["phase"] != "closed" or state["active"]:
        raise ValueError("Close the auction before exporting final results.")
    public = public_state(state, auction_catalog(state))
    if public["remainingRequired"] or any(team["purse"] < 0 for team in public["teams"]):
        raise ValueError("The final squads or purses do not meet the saved auction rules.")

    fields = {
        "teams": ("id", "name", "squadSize", "purse"),
        "players": ("id", "name", "teamId", "availabilityPercent", "manualEntry"),
        "sales": ("playerId", "teamId", "amount"),
        "releases": ("playerId", "teamId", "amount"),
    }
    archive = {key: public[key] for key in ("revision", "phase", "minimumSquad", "active", "unsold", "available")}
    known_players = {player["id"] for player in public["players"]}
    known_teams = {team["id"] for team in public["teams"]}
    for key in ("sales", "releases"):
        if any(record["playerId"] not in known_players or record["teamId"] not in known_teams for record in public.get(key, [])):
            raise ValueError(f"The auction contains {key} referencing unknown players or teams.")
    for group, keys in fields.items():
        archive[group] = [{key: entry[key] for key in keys if key in entry} for entry in public.get(group, [])]
    return archive


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path)
    args = parser.parse_args()
    try:
        print(json.dumps(export_results(args.db), ensure_ascii=True, indent=2))
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
