import csv
import hashlib
import os
import re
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


def registered_contacts(root):
    source = os.environ.get("AUCTION_REGISTRATION_CSV")
    paths = [Path(source)] if source else list((root / "data/players").glob("* - Form Responses 1.csv"))
    if len(paths) > 1:
        raise ValueError("Set AUCTION_REGISTRATION_CSV to select the active registration export.")
    if not paths:
        return set()
    with paths[0].open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        headers = set(reader.fieldnames or [])
        if "Timestamp" not in headers or not headers & {"Email Address", "WhatsApp Number"}:
            raise ValueError("The registration CSV needs a timestamp and email or phone column.")
        return {
            contact_digest(key)
            for row in reader if (row.get("Timestamp") or "").strip()
            for key in contact_keys(row.get("Email Address"), row.get("WhatsApp Number"))
        }
