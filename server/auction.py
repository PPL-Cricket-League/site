import argparse
import hashlib
import hmac
import json
import mimetypes
import os
import secrets
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIServer, make_server

from .auction_state import AuctionError, add_player, apply_action, public_state
from .player_identity import registered_contacts

ROOT = Path(__file__).resolve().parents[1]
API = "/api/auction"
SESSION_SECONDS = 12 * 60 * 60
LOGIN_WINDOW = 5 * 60
LOGIN_ATTEMPTS = 8
INITIAL_STATE = '{"revision":0,"phase":"ready","active":null,"sales":[],"unsold":{}}'


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def catalog():
    settings = json.loads((ROOT / "data/auction.json").read_text(encoding="utf-8"))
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
    authorization = environ.get("HTTP_AUTHORIZATION", "")
    if len(password) < 12 or not authorization.startswith("Bearer ") or len(authorization) != 50:
        raise RequestError("401 Unauthorized", "Sign in as the organiser.")
    digest = session_digest(authorization[7:], password)
    with closing(connect(db_path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        session = db.execute("SELECT expires FROM sessions WHERE digest = ?", (digest,)).fetchone()
        if not session or session[0] <= time.time():
            raise RequestError("401 Unauthorized", "Your organiser session has expired. Sign in again.")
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
        if action == "add-player":
            details = data.get("player")
            if not isinstance(details, dict):
                raise RequestError("400 Bad Request", "Enter the player's name and availability.")
            add_player(state, details, registered_contacts(ROOT))
        else:
            apply_action(state, player_catalog, action, target)
        state["revision"] += 1
        db.execute("INSERT OR REPLACE INTO auction VALUES (1, ?)", (json.dumps(state),))
        return public_state(state, player_catalog)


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
        or relative in {"data/auction.json", "data/players.json", "data/tournament.json"}
        or (parts[0] == "images" and relative.lower().endswith((".png", ".jpeg", ".jpg", ".webp", ".gif")))
    )
    path = ROOT / relative
    if public and all(part and not part.startswith(".") and "\\" not in part for part in parts):
        resolved = path.resolve()
        if resolved.is_relative_to(ROOT) and resolved.is_file():
            if relative == "data/auction.json":
                settings = json.loads(resolved.read_text(encoding="utf-8"))
                settings["apiUrl"] = settings.get("apiUrl") or API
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
                ("Access-Control-Allow-Headers", "Authorization, Content-Type"),
            ])

        route = path[len(API):]
        try:
            if route == "" and method == "GET":
                with closing(connect(db_path)) as db:
                    state = state_from(db)
                body = public_state(state, auction_catalog(state))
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
            return respond(start_response, error.status, {"error": str(error)}, headers)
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
