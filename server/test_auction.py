import io
import json
import os
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4
from wsgiref.util import setup_testing_defaults

from .auction import VIEWER_LEASE_SECONDS, create_app
from .auction_state import next_bid
from .player_identity import contact_digest


class AuctionTest(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.db = Path(directory) / "auction.sqlite3"
        self.password = "auction-preview-test"
        self.enterContext(patch.dict(os.environ, {"AUCTION_PASSWORD": self.password}))
        self.catalog = {
            "teams": [{"id": f"team-{index}", "name": f"Team {index}"} for index in range(1, 5)],
            "assigned": [
                {"id": f"captain-{index}", "name": f"Captain {index}", "teamId": f"team-{index}"}
                for index in range(1, 5)
            ],
            "pool": [{"id": f"test-{index}", "name": f"Test player {index}"} for index in range(56)],
            "startingPurse": 3_000_000,
            "minimumSquad": 15,
        }
        self.enterContext(patch("server.auction.catalog", return_value=self.catalog))
        self.app = create_app(self.db)
        self.token = None

    def request(self, route="", data=None, expected=200, viewer=None):
        environ = {}
        setup_testing_defaults(environ)
        path, _, query = route.partition("?")
        environ["PATH_INFO"] = "/api/auction" + path
        environ["QUERY_STRING"] = query
        if data is not None:
            body = json.dumps(data).encode()
            environ.update(REQUEST_METHOD="POST", CONTENT_TYPE="application/json", CONTENT_LENGTH=str(len(body)))
            environ["wsgi.input"] = io.BytesIO(body)
        if self.token:
            environ["HTTP_AUTHORIZATION"] = f"Bearer {self.token}"
        if viewer:
            environ["HTTP_X_AUCTION_VIEWER"] = viewer
        status = []
        response = self.app(environ, lambda result, _headers: status.append(result))
        status_code = int(status[0].split()[0])
        result = json.loads(b"".join(response))
        if expected is None:
            return status_code, result
        self.assertEqual(status_code, expected, response)
        return result

    def sign_in(self):
        self.token = self.request("/login", {"password": self.password})["token"]

    def action(self, action, target=None, expected=200, player=None):
        revision = self.request()["revision"]
        return self.request("/action", {"action": action, "target": target, "revision": revision, "player": player}, expected)

    def test_open_requires_enough_players_and_organiser_access(self):
        del self.catalog["pool"][-2:]
        state = self.request()
        self.assertEqual(state["poolShortfall"], 2)
        self.assertEqual(state["teams"][0]["bidCap"], 2_870_000)
        self.action("open", expected=401)
        self.sign_in()
        self.action("open", expected=422)
        self.assertEqual(self.request()["revision"], 0)

    def test_bid_sale_correction_unsold_and_reopening_a_lot(self):
        self.sign_in()
        self.action("open")
        lot = self.action("nominate", "test-0")
        self.request("/action", {"action": "bid", "target": "team-1", "revision": lot["revision"] - 1}, 409)
        self.assertEqual(self.action("bid", "team-1")["active"]["leader"]["amount"], 10_000)
        self.assertEqual(self.action("bid", "team-2")["active"]["leader"]["amount"], 30_000)
        self.action("undo-bid")
        self.action("unsold", expected=422)
        result = self.action("sold")
        self.assertEqual(result["sales"], [{"playerId": "test-0", "teamId": "team-1", "amount": 10_000}])
        self.assertEqual(result["teams"][0]["purse"], 2_990_000)
        self.assertEqual(result["teams"][0]["squadSize"], 2)

        self.app = create_app(self.db)
        self.assertEqual(self.request()["sales"], result["sales"])
        result = self.action("undo-sale")
        self.assertEqual(result["sales"], [])
        self.assertEqual(result["teams"][0]["purse"], 3_000_000)
        self.assertEqual(result["teams"][0]["squadSize"], 1)
        self.assertIn("test-0", result["available"])

        self.action("nominate", "test-0")
        self.assertEqual(self.action("unsold")["unsold"], {"test-0": 1})
        self.assertEqual(self.action("nominate", "test-0")["active"]["nextBid"], 10_000)

    def test_release_refunds_highest_purchase_and_blocks_previous_teams(self):
        self.sign_in()
        self.action("open")
        self.action("nominate", "test-0")
        self.action("bid", "team-1")
        self.action("sold")
        self.action("nominate", "test-2")
        self.action("bid", "team-1")
        tied = self.action("sold")
        self.assertEqual([sale["playerId"] for sale in tied["releaseCandidates"]], ["test-0", "test-2"])
        self.action("nominate", "test-1")
        self.action("bid", "team-2")
        self.action("bid", "team-1")
        self.action("release", "test-0", expected=422)
        self.action("sold")

        self.assertEqual([sale["playerId"] for sale in self.request()["releaseCandidates"]], ["test-1"])
        self.action("release", "test-0", expected=422)
        released = self.action("release", "test-1")
        self.assertEqual(released["releases"], [{"playerId": "test-1", "teamId": "team-1", "amount": 30_000}])
        self.assertEqual(released["teams"][0]["purse"], 2_980_000)
        self.assertEqual(released["teams"][0]["squadSize"], 3)
        self.assertIn("test-1", released["available"])
        self.assertEqual(self.request("/roster")["sales"], released["sales"])

        lot = self.action("nominate", "test-1")
        self.assertEqual(lot["active"]["nextBid"], 10_000)
        self.assertIn("released", lot["active"]["bidBlocks"]["team-1"])
        self.action("bid", "team-1", expected=422)
        self.action("bid", "team-2")
        self.action("sold")
        self.action("release", "test-1")
        lot = self.action("nominate", "test-1")
        for team_id in ("team-1", "team-2"):
            self.assertIn("released", lot["active"]["bidBlocks"][team_id])
        self.action("bid", "team-3")
        self.action("sold")
        self.assertIn("test-1", self.action("undo-sale")["available"])
        lot = self.action("nominate", "test-1")
        self.assertIn("released", lot["active"]["bidBlocks"]["team-1"])

    def test_release_and_bids_protect_minimum_squads(self):
        self.catalog["minimumSquad"] = 2
        del self.catalog["pool"][4:]
        self.sign_in()
        self.action("open")
        for index in range(4):
            self.action("nominate", f"test-{index}")
            self.action("bid", f"team-{index + 1}")
            self.action("sold")
        self.action("release", "test-0", expected=422)
        self.action("release", "test-1", expected=422)
        state = self.action("add-player", player={
            "name": "Extra player", "email": "extra@example.com", "phone": "+919876543210", "availabilityPercent": 100,
        })
        extra_id = state["available"][0]
        self.action("release", "test-0")
        lot = self.action("nominate", extra_id)
        self.assertIn("too few available players", lot["active"]["bidBlocks"]["team-2"])
        self.action("bid", "team-2", expected=422)
        self.action("bid", "team-1")
        self.action("sold")

        self.action("release", "test-1")
        self.action("nominate", "test-0")
        self.action("bid", "team-2")
        self.action("sold")

    def test_restarting_app_preserves_existing_auction_and_session(self):
        self.sign_in()
        self.action("open")
        self.action("nominate", "test-0")
        self.action("bid", "team-1")
        self.action("sold")
        self.action("nominate", "test-1")
        self.action("bid", "team-2")
        previous = self.request("/organiser")

        self.app = create_app(self.db)

        self.assertEqual(self.request("/organiser"), previous)
        self.assertEqual(self.action("sold")["sales"][-1], {"playerId": "test-1", "teamId": "team-2", "amount": 10_000})
        self.assertEqual(self.action("release", "test-0")["teams"][0]["purse"], 3_000_000)

    def test_pool_reserve_and_close(self):
        self.sign_in()
        self.action("open")
        for index in range(56):
            self.action("nominate", f"test-{index}")
            if index == 14:
                error = self.action("bid", "team-1", expected=422)["error"]
                self.assertIn("too few", error)
            self.action("bid", f"team-{index // 14 + 1}")
            self.action("sold")
        result = self.action("close")
        self.assertEqual(result["phase"], "closed")
        self.assertEqual(len(result["sales"]), 56)
        self.assertTrue(all(team["squadSize"] == 15 for team in result["teams"]))

    def test_purse_reserve(self):
        self.catalog["startingPurse"] = 140_000
        self.sign_in()
        self.action("open")
        self.action("nominate", "test-0")
        self.action("bid", "team-1")
        error = self.action("bid", "team-2", expected=422)["error"]
        self.assertIn("purse", error)

    def test_manual_player_pool_validation_and_sale(self):
        self.catalog["pool"].pop()
        manual = {
            "name": "  Arjun   Das ", "availabilityPercent": 75.5,
            "email": "arjun@example.test", "phone": "+91 82345 67891",
        }
        self.action("add-player", expected=401, player=manual)
        self.sign_in()
        self.action("add-player", expected=422, player={**manual, "availabilityPercent": 101})
        self.action("add-player", expected=422, player={**manual, "email": "", "phone": "invalid"})
        result = self.action("add-player", player=manual)
        self.assertEqual(result["poolShortfall"], 0)
        player_id = result["players"][-1]["id"]
        self.assertEqual(result["players"][-1]["name"], "Arjun Das")
        self.action("add-player", expected=422, player={**manual, "name": "Different Name", "email": "ARJUN@example.test"})
        self.action("open")
        self.action("nominate", player_id)
        same_name = {"name": "Arjun Das", "availabilityPercent": 0, "email": "another@example.test", "phone": "08234567890"}
        self.action("add-player", player=same_name)
        self.action("add-player", expected=422, player={**same_name, "phone": "+91 82345 67890"})
        self.action("bid", "team-3")
        sale = self.action("sold")
        self.assertEqual(sale["sales"][0]["playerId"], player_id)
        self.assertNotIn(player_id, sale["available"])
        self.app = create_app(self.db)
        players = {entry["id"]: entry for entry in self.request()["players"]}
        self.assertEqual(players[player_id]["availabilityPercent"], 75.5)
        self.assertTrue(players[player_id]["manualEntry"])
        self.assertNotIn("arjun@example.test", json.dumps(self.request()))
        self.assertNotIn("8234567890", json.dumps(self.request()))

    def test_manual_add_rejects_registered_contacts(self):
        with patch("server.auction.registered_contacts", return_value={
            contact_digest("phone:+918234567890"),
        }):
            self.sign_in()
            self.action("add-player", expected=422, player={
                "name": "Existing registration", "availabilityPercent": 75,
                "email": "other@example.test", "phone": "+91 82345 67890",
            })

    def test_player_contacts_require_an_organiser_and_stay_private_after_sale(self):
        player_id = "test-0"
        route = f"/organiser/contacts?playerId={player_id}"
        self.request(route, expected=401)
        self.sign_in()
        self.assertEqual(self.request(route), {})
        details = {"email": "first@example.test", "phone": "+91 82345 67892"}
        self.action("set-contacts", player_id, player=details)
        self.assertEqual(self.request(route), {**details, "phone": "+918234567892"})
        self.action("open")
        self.action("nominate", player_id)
        self.action("bid", "team-3")
        sale = self.action("sold")
        self.assertNotIn("first@example.test", json.dumps(sale))
        self.assertNotIn("8234567892", json.dumps(self.request("/roster")))
        self.token = None
        self.request(route, expected=401)

    def test_increment_uses_current_bid(self):
        for current, following in [(90_000, 110_000), (100_000, 120_000), (110_000, 140_000),
                                   (220_000, 250_000), (500_000, 540_000), (510_000, 560_000)]:
            with self.subTest(current=current):
                self.assertEqual(next_bid({"bids": [{"amount": current}]}), following)

    def test_spectator_leases_expire_and_organiser_can_watch_at_capacity(self):
        self.sign_in()
        self.action("open")
        admin_token, self.token = self.token, None
        first, second = str(uuid4()), str(uuid4())
        now = time.time()
        with patch("server.auction.viewer_limit", return_value=1), patch("server.auction.time.time") as clock:
            clock.return_value = now
            self.request(expected=400)
            self.assertEqual(self.request(viewer=first)["viewership"], {"count": 1, "limit": 1})
            full = self.request(viewer=second, expected=429)
            self.assertEqual(full["code"], "viewer_limit")
            self.assertNotIn("active", full)
            self.request("/organiser", expected=401, viewer=second)
            self.assertEqual(set(self.request("/roster")), {"players", "sales"})
            self.token = admin_token
            self.assertEqual(self.request("/organiser")["viewership"], {"count": 1, "limit": 1})
            self.assertEqual(self.action("nominate", "test-0")["active"]["playerId"], "test-0")
            self.assertEqual(self.request("/organiser")["active"]["playerId"], "test-0")
            self.token = None
            clock.return_value = now + 90  # The viewer missed one 45-second poll.
            self.assertEqual(self.request(viewer=first)["viewership"]["count"], 1)
            clock.return_value = now + VIEWER_LEASE_SECONDS
            self.request(viewer=second, expected=429)
            clock.return_value = now + 90 + VIEWER_LEASE_SECONDS
            self.assertEqual(self.request(viewer=second)["viewership"]["count"], 1)

    def test_concurrent_spectators_cannot_exceed_limit(self):
        self.sign_in()
        self.action("open")
        self.token = None
        with patch("server.auction.viewer_limit", return_value=2), ThreadPoolExecutor(max_workers=6) as pool:
            requests = [pool.submit(self.request, expected=None, viewer=str(uuid4())) for _ in range(6)]
            statuses = sorted(request.result()[0] for request in requests)
        self.assertEqual(statuses, [200, 200, 429, 429, 429, 429])


if __name__ == "__main__":
    unittest.main()
