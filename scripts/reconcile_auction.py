"""Compare final offline results with a PPL auction database and append missing sales."""

import argparse
import csv
import json
import os
import sqlite3
from collections import Counter
from contextlib import closing
from datetime import datetime
from pathlib import Path

from server.auction import auction_catalog
from server.auction_state import auction_pool


def read_sheet(path):
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.DictReader(file)
        if set(reader.fieldnames or ()) != {"teamId", "playerId", "name", "amount"}:
            raise ValueError("Expected CSV columns teamId, playerId, name, amount.")
        rows = []
        for line, row in enumerate(reader, start=2):
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"CSV row {line}: expected four fields.")
            row = {key: value.strip() for key, value in row.items()}
            if not row["name"] or not row["amount"].isascii() or not row["amount"].isdigit():
                raise ValueError(f"CSV row {line}: enter a name and a positive whole-number amount.")
            row["amount"] = int(row["amount"])
            if row["amount"] <= 0:
                raise ValueError(f"CSV row {line}: the amount must be positive.")
            rows.append(row)
        if not rows:
            raise ValueError("The final-squads CSV is empty.")
        return rows


def describe(sale):
    return f'{sale["teamId"]}, {sale["amount"]:,} pts'


def compare(state, catalog, rows, price_correction):
    teams = {team["id"]: team["name"] for team in catalog["teams"]}
    players = {player["id"]: player["name"] for player in auction_pool(state, catalog)}
    existing = {sale["playerId"]: sale for sale in state["sales"]}
    released_pairs = {(sale["playerId"], sale["teamId"]) for sale in state.get("releases", [])}
    final = {}
    missing, corrections, issues = [], [], []
    counts = Counter(player["teamId"] for player in catalog["assigned"])
    totals = Counter()
    if state["phase"] not in {"open", "closed"} or state["active"]:
        issues.append("The auction must be open or closed with no active lot.")
    if len(existing) != len(state["sales"]):
        issues.append("The database has multiple current sales for one player.")
    for row in rows:
        player_id, team_id, name, amount = (row[key] for key in ("playerId", "teamId", "name", "amount"))
        if team_id not in teams:
            issues.append(f"{name}: unknown team {team_id!r}.")
            continue
        counts[team_id] += 1
        totals[team_id] += amount
        if not player_id:
            matches = [key for key, value in players.items() if value.casefold() == name.casefold()]
            detail = f" Exact name in database: {', '.join(matches)}." if matches else ""
            issues.append(f"{name} ({describe(row)}): confirm and enter a player ID.{detail}")
            continue
        if player_id not in players:
            issues.append(f"{name}: {player_id} is absent from the auction's pool and manual entries.")
            continue
        if player_id in final:
            issues.append(f"{name}: {player_id} appears more than once in the final sheet.")
            continue
        sale = {"playerId": player_id, "teamId": team_id, "amount": amount}
        final[player_id] = sale
        previous = existing.get(player_id)
        if previous:
            if (previous["teamId"], previous["amount"]) != (team_id, amount):
                if previous["teamId"] == team_id and price_correction == (player_id, previous["amount"]):
                    corrections.append((previous, amount))
                    print(f"Price correction: {name} ({player_id}), {previous['amount']:,} → {amount:,} pts")
                else:
                    issues.append(f"{name} ({player_id}): database has {describe(previous)}; sheet has {describe(sale)}.")
        elif (player_id, team_id) in released_pairs:
            issues.append(f"{name} ({player_id}): {teams[team_id]} previously released this player.")
        else:
            missing.append(sale)
    for player_id, sale in existing.items():
        if player_id not in final:
            issues.append(f"Existing sale absent from resolved sheet: {players.get(player_id, player_id)} ({player_id}), {describe(sale)}.")
    for team_id, name in teams.items():
        print(f"{name}: {counts[team_id]} squad members, {totals[team_id]:,} pts in the sheet")
        if counts[team_id] < catalog["minimumSquad"]:
            issues.append(f"{name} falls below the saved minimum squad size.")
        if totals[team_id] > catalog["startingPurse"]:
            issues.append(f"{name} exceeds the saved starting purse.")
    for sale in missing:
        print(f'Missing sale: {players[sale["playerId"]]} ({sale["playerId"]}), {describe(sale)}')
    if price_correction and not corrections:
        issues.append("The requested price correction did not match an existing sale's team and old price.")
    return missing, corrections, issues


def run(args):
    rows = read_sheet(args.sheet)
    price_correction = None
    if args.correct_price:
        player_id, old_amount = args.correct_price
        price_correction = (player_id, int(old_amount))
    database_uri = args.db.resolve().as_uri()
    applying = args.apply_revision is not None
    mode = "rw" if applying else "ro"
    with closing(sqlite3.connect(f"{database_uri}?mode={mode}", uri=True)) as db, db:
        if applying:
            db.execute("BEGIN IMMEDIATE")
        result = db.execute("SELECT state FROM auction WHERE id = 1").fetchone()
        if result is None:
            raise ValueError("This database has no saved auction.")
        state = json.loads(result[0])
        revision = state["revision"]
        print(f'Auction phase: {state["phase"]}. Revision: {revision}. Existing sales: {len(state["sales"])}.')
        if applying and revision != args.apply_revision:
            raise ValueError("The auction revision changed. Run the read-only comparison again.")
        missing, corrections, issues = compare(state, auction_catalog(state), rows, price_correction)
        for issue in issues:
            print(f"Review: {issue}")
        if issues:
            print("Database unchanged. Resolve the review items first.")
            return 1
        if not applying:
            print(f"Database unchanged. {len(missing)} missing sales can be appended at revision {revision}.")
            if corrections:
                print("The reviewed price correction will also be applied.")
            return 0
        if not missing and not corrections and state["phase"] == "closed":
            print("Already reconciled and closed. Database unchanged.")
            return 0

        timestamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        backup_path = args.db.with_name(f"{args.db.stem}-pre-reconcile-{timestamp}.sqlite3")
        os.close(os.open(backup_path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
        with closing(sqlite3.connect(f"{database_uri}?mode=ro", uri=True)) as source:
            with closing(sqlite3.connect(backup_path)) as backup:
                source.backup(backup)
                if backup.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                    raise ValueError("The pre-update backup failed its integrity check.")
        print(f"Verified backup: {backup_path}")
        for sale, amount in corrections:
            state.setdefault("priceCorrections", []).append({
                **sale, "newAmount": amount, "revision": revision + 1,
            })
            sale["amount"] = amount
        state["sales"].extend(missing)
        state.update(phase="closed", revision=revision + 1)
        db.execute("UPDATE auction SET state = ? WHERE id = 1", (json.dumps(state),))
        db.execute("DELETE FROM viewers")
    print(f"Appended {len(missing)} sales. Corrected {len(corrections)} sale prices. Auction is closed at revision {revision + 1}.")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, required=True)
    parser.add_argument("--sheet", type=Path, required=True)
    parser.add_argument("--correct-price", nargs=2, metavar=("PLAYER_ID", "OLD_AMOUNT"),
                        help="Allow one same-team price correction from this recorded amount to the sheet amount.")
    parser.add_argument("--apply-revision", type=int, help="Append and close only if this reviewed revision still matches.")
    args = parser.parse_args()
    try:
        return run(args)
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
