"""Preview or apply approved player profile updates from a Google Sheets CSV."""

import argparse
import csv
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit


ROSTER_PATH = Path(__file__).resolve().parents[1] / "data" / "players.json"
REQUIRED_COLUMNS = {"id", "name", "approved"}
PROFILE_FIELDS = ("role", "proficiency", "battingStyle", "bowlingStyle", "cricHeroesUrl")
ACCEPTED_COLUMNS = REQUIRED_COLUMNS.union(PROFILE_FIELDS, {"Availability"})
PLAYER_ID = re.compile(r"player-[a-z0-9]+(?:-[a-z0-9]+)*")


def profile_url(value):
    links = set()
    for match in re.findall(r"https://[^\s<>\"']+", value):
        try:
            url = urlsplit(match.rstrip(".,);]"))
            host = url.hostname or ""
        except ValueError:
            continue
        if url.username is not None or url.password is not None:
            continue
        direct_profile = (host == "cricheroes.com" or host.endswith(".cricheroes.com")) and url.path.startswith("/player-profile/")
        player_share = host == "chshare.link" and re.fullmatch(r"/player/[a-zA-Z0-9_-]+/?", url.path)
        if direct_profile or player_share:
            links.add(url._replace(query="", fragment="").geturl())
    return next(iter(links)) if len(links) == 1 else None


def approved_profiles(csv_path):
    with csv_path.open(encoding="utf-8-sig", newline="") as source:
        rows = csv.DictReader(source, strict=True)
        headings = rows.fieldnames or []
        columns = set(headings)
        if len(columns) != len(headings) or not REQUIRED_COLUMNS <= columns <= ACCEPTED_COLUMNS:
            raise ValueError("Use the Approved profiles tab with the column headings in the player intake guide.")

        seen = set()
        for row in rows:
            line = rows.line_num
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"CSV line {line}: the number of cells does not match the headings.")

            approval = row["approved"].strip().casefold()
            if approval in {"", "no", "pending"}:
                continue
            if approval != "yes":
                raise ValueError(f"CSV line {line}: approved must be Yes, No, Pending, or blank.")

            player_id, name = row["id"].strip(), row["name"].strip()
            if not PLAYER_ID.fullmatch(player_id) or not name:
                raise ValueError(f"CSV line {line}: an approved record needs a player ID and a display name.")
            if player_id in seen:
                raise ValueError(f"CSV line {line}: duplicate approved player ID.")
            seen.add(player_id)

            profile = {key: row[key].strip() for key in PROFILE_FIELDS if row.get(key, "").strip()}
            if "cricHeroesUrl" in profile:
                link = profile_url(profile.pop("cricHeroesUrl"))
                if link:
                    profile["cricHeroesUrl"] = link
                else:
                    print(f"CSV line {line}: skipped an invalid or ambiguous CricHeroes profile link.")
            yield {"id": player_id, "name": name, **profile}


def merge_profiles(roster, profiles):
    if not isinstance(roster, list) or any(
        not isinstance(player, dict) or not isinstance(player.get("id"), str) for player in roster
    ):
        raise ValueError("players.json must be a list of records with player IDs.")

    updated = {player["id"]: player for player in roster}
    if len(updated) != len(roster):
        raise ValueError("players.json contains duplicate player IDs.")

    changes = []
    for profile in profiles:
        player_id = profile["id"]
        existing = updated.get(player_id, {})
        # The current roster still stores captaincy in the role field.
        if existing.get("role") == "Captain":
            profile.pop("role", None)
        merged = {**existing, **profile}
        if existing != merged:
            action = "Update" if existing else "Add"
            fields = ", ".join(key for key, value in profile.items() if existing.get(key) != value)
            changes.append(f"{action} {player_id} ({fields})")
            updated[player_id] = merged
    return list(updated.values()), changes


def save_roster(path, players):
    pending = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n", dir=path.parent, delete=False) as output:
            pending = Path(output.name)
            json.dump(players, output, indent=2, ensure_ascii=False)
            output.write("\n")
        pending.replace(path)
    finally:
        if pending is not None:
            pending.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("approved_csv", type=Path, help="CSV downloaded from the Approved profiles tab")
    parser.add_argument("--apply", action="store_true", help="Write the verified updates to data/players.json")
    args = parser.parse_args()

    try:
        original = ROSTER_PATH.read_text(encoding="utf-8")
        roster, changes = merge_profiles(json.loads(original), approved_profiles(args.approved_csv))
        if not changes:
            print("No roster changes.")
            return 0

        print("\n".join(changes))
        if args.apply:
            if ROSTER_PATH.read_text(encoding="utf-8") != original:
                raise ValueError("players.json changed during the import. Run the preview again.")
            save_roster(ROSTER_PATH, roster)
            print("Updated data/players.json locally. Review the Git diff before publishing.")
        else:
            print("Preview only. Rerun with --apply to write the changes locally.")
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"Import failed: {error}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
