import argparse
import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from socketserver import ThreadingMixIn
from urllib.parse import parse_qs
from wsgiref.simple_server import WSGIServer, make_server

from .auction_state import AuctionError, add_player, apply_action, auction_pool, public_state, set_player_contacts
from .player_identity import contact_digest, contact_keys, registered_contacts, registered_player_contacts

ROOT = Path(__file__).resolve().parents[1]
API = "/api/auction"
SESSION_SECONDS = 12 * 60 * 60
LOGIN_WINDOW = 5 * 60
LOGIN_ATTEMPTS = 8
VIEWER_LEASE_SECONDS = 135
VIEWER_ID = re.compile(r"[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}")
INITIAL_STATE = '{"revision":0,"phase":"ready","active":null,"sales":[],"unsold":{}}'


class RequestError(Exception):
    def __init__(self, status, message, details=None):
        super().__init__(message)
        self.status = status
        self.details = details or {}


def auction_settings():
    return json.loads((ROOT / "data/auction.json").read_text(encoding="utf-8"))


def viewer_limit():
    limit = auction_settings().get("viewerLimit", 50)
    if type(limit) is not int or limit < 1:
        raise ValueError("viewerLimit must be a positive integer.")
    return limit


def catalog():
    settings = auction_settings()
    for key in ("startingPurse", "minimumSquad"):
        if type(settings.get(key)) is not int or settings[key] < 1:
            raise ValueError(f"{key} must be a positive integer.")
    tournament = json.loads((ROOT / "data/tournament.json").read_text(encoding="utf-8"))
    records = json.loads((ROOT / "data/players.json").read_text(encoding="utf-8"))
    teams = [{key: team[key] for key in ("id", "name")} for team in tournament["teams"]]
    team_ids = {team["id"] for team in teams}
    assigned, pool = [], []
    seen = set()
    for record in records:
        player_id = record.get("id")
        if not player_id or not record.get("name") or player_id in seen:
            continue
        seen.add(player_id)
        team_id = record.get("teamId")
        player = {"id": player_id, "name": record["name"], "availabilityPercent": record.get("availabilityPercent")}
        if team_id in team_ids:
            assigned.append(dict(player, teamId=team_id))
        elif not team_id and (record.get("role") or "").casefold() != "captain":
            pool.append(player)
    return {
        "teams": teams, "assigned": assigned, "pool": pool,
        "startingPurse": settings["startingPurse"], "minimumSquad": settings["minimumSquad"],
    }


def auction_catalog(state):
    snapshot = state.get("catalog")
    if snapshot is None:
        return catalog()
    groups = ("assigned", "pool")
    if all("availabilityPercent" in player for group in groups for player in snapshot[group]):
        return snapshot
    current = catalog()
    availability = {
        player["id"]: player.get("availabilityPercent") for group in groups for player in current[group]
    }
    return {
        **snapshot,
        **{
            group: [
                {**player, "availabilityPercent": player.get("availabilityPercent", availability.get(player["id"]))}
                for player in snapshot[group]
            ]
            for group in groups
        },
    }


def connect(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=5)
    try:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS auction (
                id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT PRIMARY KEY, expires INTEGER NOT NULL, count INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS viewers (id TEXT PRIMARY KEY, expires REAL NOT NULL);
        """)
    except Exception:
        db.close()
        raise
    return db


def state_from(db):
    row = db.execute("SELECT state FROM auction WHERE id = 1").fetchone()
    return json.loads(row[0] if row else INITIAL_STATE)


def request_json(environ):
    if environ.get("CONTENT_TYPE", "").split(";")[0] != "application/json":
        raise RequestError("415 Unsupported Media Type", "Send a JSON request.")
    try:
        length = int(environ.get("CONTENT_LENGTH") or 0)
        if not 0 < length <= 4096:
            raise ValueError
        data = json.loads(environ["wsgi.input"].read(length))
        if not isinstance(data, dict):
            raise ValueError
        return data
    except (ValueError, UnicodeError):
        raise RequestError("400 Bad Request", "Invalid request.") from None


def session_digest(token, password):
    return hmac.new(password.encode(), token.encode(), hashlib.sha256).hexdigest()


def organiser_session(db, environ, password):
    authorization = environ.get("HTTP_AUTHORIZATION", "")
    if len(password) < 12 or not authorization.startswith("Bearer ") or len(authorization) != 50:
        raise RequestError("401 Unauthorized", "Sign in as the organiser.")
    digest = session_digest(authorization[7:], password)
    session = db.execute("SELECT expires FROM sessions WHERE digest = ?", (digest,)).fetchone()
    if not session or session[0] <= time.time():
        raise RequestError("401 Unauthorized", "Your organiser session has expired. Sign in again.")
    return digest


def auction_player(state, player_catalog, player_id):
    players = player_catalog["assigned"] + auction_pool(state, player_catalog)
    player = next((player for player in players if player["id"] == player_id), None)
    if player is None:
        raise RequestError("404 Not Found", "Choose a player from the auction.")
    return player


def organiser_contacts(environ, db_path, password):
    query = parse_qs(environ.get("QUERY_STRING", ""))
    player_id = query.get("playerId", [""])[0]
    with closing(connect(db_path)) as db:
        organiser_session(db, environ, password)
        state = state_from(db)
    auction_player(state, auction_catalog(state), player_id)
    saved = state.get("playerContactDetails", {}).get(player_id)
    return saved if saved is not None else registered_player_contacts(ROOT).get(player_id, {})


def watch_auction(environ, db_path, password, organiser_only=False):
    viewer = environ.get("HTTP_X_AUCTION_VIEWER", "")
    organiser = organiser_only or bool(environ.get("HTTP_AUTHORIZATION"))
    with closing(connect(db_path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if organiser:
            organiser_session(db, environ, password)
        state = state_from(db)
        if state["phase"] != "open":
            return public_state(state, auction_catalog(state))
        limit = viewer_limit()
        now = time.time()
        db.execute("DELETE FROM viewers WHERE expires <= ?", (now,))
        if organiser and VIEWER_ID.fullmatch(viewer):
            db.execute("DELETE FROM viewers WHERE id = ?", (viewer,))
        count = db.execute("SELECT COUNT(*) FROM viewers").fetchone()[0]
        if not organiser:
            if not VIEWER_ID.fullmatch(viewer):
                raise RequestError("400 Bad Request", "Open the Auction page to join as a spectator.")
            seated = db.execute("SELECT 1 FROM viewers WHERE id = ?", (viewer,)).fetchone()
            if not seated and count >= limit:
                raise RequestError("429 Too Many Requests", "The auction has reached its live viewer limit.", {
                    "code": "viewer_limit", "viewership": {"count": count, "limit": limit},
                })
            db.execute("""
                INSERT INTO viewers VALUES (?, ?)
                ON CONFLICT(id) DO UPDATE SET expires = excluded.expires
            """, (viewer, now + VIEWER_LEASE_SECONDS))
            count += int(not seated)
    return dict(public_state(state, auction_catalog(state)), viewership={"count": count, "limit": limit})


def login(environ, db_path, password, data):
    if len(password) < 12:
        raise RequestError("503 Service Unavailable", "Organiser sign-in is not configured.")
    ip = environ.get("REMOTE_ADDR", "")
    now = int(time.time())
    submitted = data.get("password")
    valid = isinstance(submitted, str) and hmac.compare_digest(
        hashlib.sha256(submitted.encode("utf-8", errors="surrogatepass")).digest(),
        hashlib.sha256(password.encode()).digest(),
    )
    with closing(connect(db_path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("DELETE FROM login_attempts WHERE expires <= ?", (now,))
        row = db.execute("SELECT count FROM login_attempts WHERE ip = ?", (ip,)).fetchone()
        if row and row[0] >= LOGIN_ATTEMPTS:
            raise RequestError("429 Too Many Requests", "Too many sign-in attempts. Try again in a few minutes.")
        if valid:
            token = secrets.token_urlsafe(32)
            db.execute("DELETE FROM login_attempts WHERE ip = ?", (ip,))
            db.execute("DELETE FROM sessions WHERE expires <= ?", (now,))
            db.execute("INSERT INTO sessions VALUES (?, ?)", (session_digest(token, password), now + SESSION_SECONDS))
            return {"token": token}
        db.execute("""
            INSERT INTO login_attempts VALUES (?, ?, 1)
            ON CONFLICT(ip) DO UPDATE SET count = count + 1
        """, (ip, now + LOGIN_WINDOW))
    raise RequestError("401 Unauthorized", "Incorrect organiser password.")


def update(environ, db_path, password, route, data):
    with closing(connect(db_path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        digest = organiser_session(db, environ, password)
        if route == "/logout":
            db.execute("DELETE FROM sessions WHERE digest = ?", (digest,))
            return {}

        state = state_from(db)
        revision = data.get("revision")
        if type(revision) is not int or revision != state["revision"]:
            raise RequestError("409 Conflict", "The auction has changed. Review the latest state and try again.")
        action, target = data.get("action"), data.get("target")
        if not isinstance(action, str) or (target is not None and not isinstance(target, str)):
            raise RequestError("400 Bad Request", "Invalid auction action.")
        player_catalog = auction_catalog(state)
        if action in ("add-player", "set-contacts"):
            details = data.get("player")
            if not isinstance(details, dict):
                raise RequestError("400 Bad Request", "Enter the player's details.")
            registered = registered_contacts(ROOT)
            if action == "add-player":
                add_player(state, details, registered)
            else:
                auction_player(state, player_catalog, target)
                matches = registered_player_contacts(ROOT).get(target, {})
                owned = {contact_digest(key) for key in contact_keys(matches.get("email"), matches.get("phone"))}
                set_player_contacts(state, target, details, registered, owned)
        else:
            apply_action(state, player_catalog, action, target)
        if state["phase"] == "closed":
            db.execute("DELETE FROM viewers")
        state["revision"] += 1
        db.execute("INSERT OR REPLACE INTO auction VALUES (1, ?)", (json.dumps(state),))
        body = public_state(state, player_catalog)
        if state["phase"] == "open":
            count = db.execute("SELECT COUNT(*) FROM viewers WHERE expires > ?", (time.time(),)).fetchone()[0]
            body["viewership"] = {"count": count, "limit": viewer_limit()}
        return body


def respond(start_response, status, body, headers=(), content_type="application/json; charset=utf-8"):
    if isinstance(body, (dict, list)):
        body = json.dumps(body, ensure_ascii=False).encode()
    start_response(status, [
        ("Content-Type", content_type), ("Content-Length", str(len(body))),
        ("X-Content-Type-Options", "nosniff"), ("Cache-Control", "no-store"), *headers,
    ])
    return [body]


def static_response(environ, start_response):
    relative = environ["PATH_INFO"].lstrip("/") or "index.html"
    parts = relative.split("/")
    public = (
        (len(parts) == 1 and relative.endswith(".html"))
        or (len(parts) == 2 and parts[0] in {"css", "js"} and relative.endswith((".css", ".js")))
        or relative in {"favicon.ico", "data/auction.json", "data/players.json", "data/tournament.json"}
        or relative == "sponsorship/ppl5-sponsorship-prospectus.pdf"
        or (parts[0] == "images" and relative.lower().endswith((".png", ".jpeg", ".jpg", ".webp", ".gif")))
    )
    path = ROOT / relative
    if public and all(part and not part.startswith(".") and "\\" not in part for part in parts):
        resolved = path.resolve()
        if resolved.is_relative_to(ROOT) and resolved.is_file():
            if relative == "data/auction.json":
                settings = json.loads(resolved.read_text(encoding="utf-8"))
                settings["apiUrl"] = API
                settings.pop("resultsUrl", None)
                return respond(start_response, "200 OK", settings)
            return respond(start_response, "200 OK", resolved.read_bytes(), content_type=(
                mimetypes.guess_type(resolved)[0] or "application/octet-stream"
            ))
    return respond(start_response, "404 Not Found", {"error": "Page not found."})


def create_app(db_path=None, serve_site=False):
    db_path = Path(db_path or os.environ.get("AUCTION_DB", ROOT / ".auction/auction.sqlite3"))
    password = os.environ.get("AUCTION_PASSWORD", "")
    allowed_origins = {origin.strip() for origin in os.environ.get("AUCTION_ALLOWED_ORIGINS", "").split(",") if origin.strip()}

    def application(environ, start_response):
        path = environ["PATH_INFO"]
        method = environ["REQUEST_METHOD"]
        if path != API and not path.startswith(API + "/"):
            if serve_site and method == "GET":
                return static_response(environ, start_response)
            return respond(start_response, "404 Not Found", {"error": "Page not found."})

        origin = environ.get("HTTP_ORIGIN")
        same_origin = f'{environ["wsgi.url_scheme"]}://{environ.get("HTTP_HOST", "")}'
        headers = [("Vary", "Origin")]
        if origin:
            if origin != same_origin and origin not in allowed_origins:
                return respond(start_response, "403 Forbidden", {"error": "This site cannot access the auction."}, headers)
            headers.append(("Access-Control-Allow-Origin", origin))
        if method == "OPTIONS":
            return respond(start_response, "204 No Content", b"", [
                *headers, ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
                ("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Auction-Viewer"),
                ("Access-Control-Max-Age", "600"),
            ])

        route = path[len(API):]
        try:
            if route in ("", "/organiser") and method == "GET":
                body = watch_auction(environ, db_path, password, organiser_only=route == "/organiser")
            elif route == "/organiser/contacts" and method == "GET":
                body = organiser_contacts(environ, db_path, password)
            elif route == "/roster" and method == "GET":
                with closing(connect(db_path)) as db:
                    state = state_from(db)
                body = {"sales": state["sales"], "players": state.get("manualPlayers", [])}
            elif route == "/login" and method == "POST":
                body = login(environ, db_path, password, request_json(environ))
            elif route in ("/action", "/logout") and method == "POST":
                body = update(environ, db_path, password, route, request_json(environ))
            else:
                raise RequestError("404 Not Found", "Auction endpoint not found.")
            return respond(start_response, "200 OK", body, headers)
        except AuctionError as error:
            return respond(start_response, "422 Unprocessable Entity", {"error": str(error)}, headers)
        except RequestError as error:
            return respond(start_response, error.status, {"error": str(error), **error.details}, headers)
        except (OSError, ValueError, KeyError, sqlite3.Error) as error:
            print(f"Auction service error: {type(error).__name__}", file=environ["wsgi.errors"])
            return respond(start_response, "503 Service Unavailable", {"error": "Auction service is temporarily unavailable."}, headers)

    return application


application = create_app(serve_site=os.environ.get("AUCTION_SERVE_SITE") == "1")


class PreviewServer(ThreadingMixIn, WSGIServer):
    daemon_threads = True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Preview the PPL5 site and auction on localhost.")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    with make_server("127.0.0.1", args.port, create_app(serve_site=True), server_class=PreviewServer) as server:
        print(f"Preview at http://127.0.0.1:{server.server_port}/auction.html", flush=True)
        server.serve_forever()
