import csv
import hashlib
import json
import os
import re
from collections import Counter
from pathlib import Path
from unicodedata import normalize


def contact_keys(email, phone):
    keys = []
    address = normalize("NFKC", email).strip().lower() if isinstance(email, str) else ""
    if re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", address):
        keys.append(f"email:{address}")
    number = normalize("NFKC", phone).strip() if isinstance(phone, str) else ""
    number = re.sub(r"[\s().-]", "", number)
    number = re.sub(r"^00(?=[0-9])", "+", number)
    if re.fullmatch(r"0?[0-9]{10}", number):
        keys.append("phone:+91" + number[-10:])
    elif re.fullmatch(r"\+?91[0-9]{10}", number):
        keys.append("phone:+" + number.lstrip("+"))
    elif re.fullmatch(r"\+[1-9][0-9]{7,14}", number):
        keys.append("phone:" + number)
    return keys


def contact_digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


def private_rows(root, variable, pattern, required):
    source = os.environ.get(variable)
    paths = [Path(source)] if source else list((root / "data/players").glob(pattern))
    if len(paths) > 1:
        raise ValueError(f"Set {variable} to select the active private export.")
    if not paths:
        return []
    with paths[0].open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if not required <= set(reader.fieldnames or []):
            raise ValueError(f"The private export in {variable} is missing required columns.")
        return list(reader)


def registration_rows(root):
    rows = private_rows(root, "AUCTION_REGISTRATION_CSV", "* - Form Responses 1.csv", {"Timestamp", "Name"})
    return [row for row in rows if (row.get("Timestamp") or "").strip()]


def identity_links(root):
    rows = private_rows(root, "AUCTION_IDENTITY_CSV", "* - Private Player Identities.csv", {"Contact key", "Player ID"})
    links = {}
    for row in rows:
        key, player_id = (row["Contact key"] or "").strip(), (row["Player ID"] or "").strip()
        if not key.startswith(("email:", "phone:")) or not player_id:
            continue
        if key in links and links[key] != player_id:
            raise ValueError("The private identity export contains a conflicting contact.")
        links[key] = player_id
    return links


def row_keys(row):
    return contact_keys(row.get("Email Address"), row.get("WhatsApp Number"))


def registered_contacts(root):
    return {contact_digest(key) for key in identity_links(root)} | {
        contact_digest(key) for row in registration_rows(root) for key in row_keys(row)
    }


def contact_details(keys):
    return dict(key.split(":", 1) for key in keys)


def name_key(name):
    return " ".join(normalize("NFKC", name or "").casefold().split())


def profile_link(raw):
    links = {
        re.split(r"[?#]", link.rstrip(".,);]"), maxsplit=1)[0].rstrip("/")
        for link in re.findall(r"https://[^\s<>\"']+", raw or "")
    }
    return next(iter(links)) if len(links) == 1 else None


def registered_player_contacts(root):
    rows = registration_rows(root)
    links = identity_links(root)
    roster = json.loads((root / "data/players.json").read_text(encoding="utf-8"))
    ids = {player["id"] for player in roster}
    book, pending = {}, []
    for key, player_id in links.items():
        if player_id in ids:
            book.setdefault(player_id, {}).update(contact_details([key]))
    for row in rows:
        keys = row_keys(row)
        if not keys:
            continue
        owners = {links[key] for key in keys if key in links}
        if len(owners) == 1 and owners <= ids:
            book[next(iter(owners))].update(contact_details(keys))
        elif not owners:
            pending.append((row, keys))

    # A unique public cricket profile can identify a player when their name is shared.
    # Names are used only when exactly one unmatched submission and roster entry remain.
    for row_value, player_value in (
        (
            lambda row: name_and_profile(row.get("Name"), row.get("Cricheros profile link")),
            lambda player: name_and_profile(player.get("name"), player.get("cricHeroesUrl")),
        ),
        (lambda row: name_key(row.get("Name")), lambda player: name_key(player.get("name"))),
    ):
        unmatched_players = [player for player in roster if player["id"] not in book]
        counts = Counter(row_value(row) for row, _ in pending)
        positions = Counter(player_value(player) for player in unmatched_players)
        unique = {player_value(player): player["id"] for player in unmatched_players if positions[player_value(player)] == 1}
        remaining = []
        for row, keys in pending:
            value = row_value(row)
            if value and counts[value] == 1 and value in unique:
                book[unique[value]] = contact_details(keys)
            else:
                remaining.append((row, keys))
        pending = remaining
    return book


def name_and_profile(name, url):
    profile = profile_link(url)
    return (name_key(name), profile) if profile else None
