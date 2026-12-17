"""Preview or apply public roster updates from an approved or raw Google Forms CSV."""

import argparse
import csv
import json
import re
import subprocess
from collections import Counter
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit


ROSTER_PATH = Path(__file__).resolve().parents[1] / "data" / "players.json"
PORTRAIT_DIR = ROSTER_PATH.parents[1] / "images" / "players"
REQUIRED_COLUMNS = {"id", "name", "approved"}
PROFILE_FIELDS = ("role", "proficiency", "battingStyle", "bowlingStyle", "cricHeroesUrl")
ACCEPTED_COLUMNS = REQUIRED_COLUMNS.union(PROFILE_FIELDS, {"Availability"})
PLAYER_ID = re.compile(r"player-[a-z0-9]+(?:-[a-z0-9]+)*")
FORM_PERMISSION = (
    "You allow to collect the information in this form, may be used for planning the said "
    "tournament and displayed on relevant channels such as WhatsApp, web etc. Thanks"
)
FORM_FIELDS = {"Playing Role": "role", "Cricket Strength": "proficiency"}
FORM_PHOTO = "Your photo, to be shared on public tournament website."
PHOTO_EXTENSIONS = (".webp", ".jpg", ".jpeg", ".png")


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


def name_key(name):
    return " ".join(name.casefold().split())


def reviewed_photo(player_id):
    if not PLAYER_ID.fullmatch(player_id):
        return None
    copies = [PORTRAIT_DIR / (player_id + extension) for extension in PHOTO_EXTENSIONS]
    files = [path for path in copies if path.is_file() and path.stat().st_size > 0]
    if len(files) > 1:
        print(f"Skipped photo for {player_id}: keep one reviewed copy per player ID.")
    return f"images/players/{files[0].name}" if len(files) == 1 else None


def form_updates(csv_path, roster, approvals=()):
    with csv_path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source, strict=True)
        headers = reader.fieldnames or []
        if len(headers) != len(set(headers)) or not {"Timestamp", "Name"} <= set(headers):
            raise ValueError("Use the raw Form Responses export with the Timestamp and Name headers.")

        rows = []
        for row in reader:
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"CSV line {reader.line_num}: the number of cells does not match the headings.")
            if row["Timestamp"].strip():
                rows.append((reader.line_num, row))

    names = Counter(name_key(row["Name"]) for _, row in rows)
    roster_names = Counter(name_key(player["name"]) for player in roster)
    roster_by_name = {name_key(player["name"]): player for player in roster}
    roster_ids = {player["id"] for player in roster}
    approvals = list(approvals)
    approved_names = Counter(name_key(profile["name"]) for profile in approvals)
    approved_ids = {name_key(profile["name"]): profile["id"] for profile in approvals}
    profiles, placeholders = [], []
    for line, row in rows:
        key = name_key(row["Name"])
        if not key or names[key] != 1 or roster_names[key] > 1:
            print(f"CSV line {line}: skipped a response without a unique name match.")
            continue
        current = roster_by_name.get(key, {})
        permission = row.get(FORM_PERMISSION, "").strip().casefold()
        if permission == "no":
            if current:
                placeholders.append(current["id"])
            continue
        if approved_names[key] > 1:
            print(f"CSV line {line}: skipped a response with multiple approved player IDs.")
            continue
        approved_id = approved_ids.get(key)
        player_id = current.get("id") or approved_id
        if not player_id:
            print(f"CSV line {line}: pending a verified player ID and publication approval.")
            continue
        if approved_id and (approved_id != player_id or (not current and approved_id in roster_ids)):
            print(f"CSV line {line}: skipped a conflicting approved player ID.")
            continue
        if permission != "yes" and (permission or not approved_id):
            print(f"CSV line {line}: pending verified public-display approval.")
            continue

        profile = {"id": player_id, "name": row["Name"].strip()}
        profile.update({target: row[heading].strip() for heading, target in FORM_FIELDS.items() if row.get(heading, "").strip()})
        link = profile_url(row.get("Cricheros profile link", ""))
        if link:
            profile["cricHeroesUrl"] = link
        if row.get(FORM_PHOTO, "").strip():
            image = reviewed_photo(player_id)
            if image:
                profile["image"] = image
                if current.get("image") != image or not current.get("alt"):
                    profile["alt"] = f"Portrait of {profile['name']}"
        availability = row.get("Availability", "").strip()
        if re.fullmatch(r"\d{1,3}(?:\.\d{1,2})?%", availability) and float(availability[:-1]) <= 100:
            profile["availabilityPercent"] = float(availability[:-1])
        elif re.fullmatch(r"0(?:\.\d+)?|1(?:\.0+)?", availability):
            # Sheets can export an unformatted percentage as a fraction.
            profile["availabilityPercent"] = round(float(availability) * 100, 2)
        elif availability:
            print(f"CSV line {line}: skipped an invalid availability percentage.")
        profiles.append(profile)

    return profiles, placeholders


def merge_profiles(roster, profiles, placeholders=()):
    if not isinstance(roster, list) or any(
        not isinstance(player, dict) or not isinstance(player.get("id"), str) for player in roster
    ):
        raise ValueError("players.json must be a list of records with player IDs.")

    updated = {player["id"]: player for player in roster}
    if len(updated) != len(roster):
        raise ValueError("players.json contains duplicate player IDs.")

    changes = []
    for player_id in placeholders:
        placeholder = {"id": player_id, "name": "Auction entry", "auctionOnly": True}
        if updated[player_id] != placeholder:
            updated[player_id] = placeholder
            changes.append(f"Keep {player_id} as an auction placeholder")
    for profile in profiles:
        player_id = profile["id"]
        existing = updated.get(player_id, {})
        if existing.get("auctionOnly"):
            print(f"Skipped {player_id}: review public display permission before replacing the auction placeholder.")
            continue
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


def contact_form_updates(csv_path, roster, identity_csv):
    with csv_path.open(encoding="utf-8-sig", newline="") as source:
        rows = list(csv.reader(source, strict=True))
    identities = []
    if identity_csv:
        with identity_csv.open(encoding="utf-8-sig", newline="") as source:
            reader = csv.DictReader(source)
            if not {"Contact key", "Player ID"} <= set(reader.fieldnames or []):
                raise ValueError("The private identity export needs Contact key and Player ID columns.")
            identities = [[row["Contact key"], row["Player ID"]] for row in reader]
    runner = """
        const fs = require('node:fs');
        const vm = require('node:vm');
        const context = JSON.parse(fs.readFileSync(0, 'utf8'));
        const code = fs.readFileSync(process.argv[1], 'utf8');
        const result = vm.runInNewContext(code + '\\nmergeFormResponses_(rows, roster, identities)', context);
        process.stdout.write(JSON.stringify({ roster: result.roster, conflicts: result.conflicts }));
    """
    engine = Path(__file__).with_name("sync_form_responses.gs")
    result = subprocess.run(
        ["node", "-e", runner, str(engine)], input=json.dumps(dict(rows=rows, roster=roster, identities=identities)),
        capture_output=True, encoding="utf-8", check=False,
    )
    if result.returncode:
        raise ValueError("The contact-based registration sync could not process this export.")
    updated = json.loads(result.stdout)
    if updated["conflicts"]:
        print(f'{updated["conflicts"]} registrations need private identity review.')
    original = {player["id"]: player for player in roster}
    changes = []
    for player in updated["roster"]:
        previous = original.get(player["id"])
        if previous != player:
            changes.append(f'{"Update" if previous else "Add"} {player["id"]}')
    return updated["roster"], changes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("roster_csv", type=Path, help="CSV downloaded from Google Sheets")
    parser.add_argument("--form-responses", action="store_true", help="Use the raw Form Responses export and its display permissions")
    parser.add_argument("--approved-csv", type=Path, help="Use verified IDs and publication approvals from the Approved profiles CSV")
    parser.add_argument("--contact-identity", action="store_true", help="Use the contact-based Apps Script merge locally")
    parser.add_argument("--identity-csv", type=Path, help="Optional private Player Identities export for the contact-based merge")
    parser.add_argument("--apply", action="store_true", help="Write the verified updates to data/players.json")
    args = parser.parse_args()
    if args.approved_csv and not args.form_responses:
        parser.error("--approved-csv requires --form-responses")
    if args.contact_identity and (not args.form_responses or args.approved_csv):
        parser.error("--contact-identity requires --form-responses and cannot be combined with --approved-csv")
    if args.identity_csv and not args.contact_identity:
        parser.error("--identity-csv requires --contact-identity")

    try:
        original = ROSTER_PATH.read_text(encoding="utf-8")
        roster = json.loads(original)
        if args.contact_identity:
            roster, changes = contact_form_updates(args.roster_csv, roster, args.identity_csv)
        elif args.form_responses:
            approvals = approved_profiles(args.approved_csv) if args.approved_csv else ()
            profiles, placeholders = form_updates(args.roster_csv, roster, approvals)
            roster, changes = merge_profiles(roster, profiles, placeholders)
        else:
            roster, changes = merge_profiles(roster, approved_profiles(args.roster_csv))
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
