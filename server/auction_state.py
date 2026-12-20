from collections import Counter
from itertools import combinations
from unicodedata import normalize
from uuid import uuid4

from .player_identity import contact_details, contact_digest, contact_keys

OPENING_BID = 10_000


class AuctionError(Exception):
    pass


def next_bid(active):
    if not active["bids"]:
        return OPENING_BID
    current = active["bids"][-1]["amount"]
    for threshold, increment in ((100_000, 20_000), (220_000, 30_000), (500_000, 40_000)):
        if current <= threshold:
            return current + increment
    return current + 50_000


def auction_pool(state, catalog):
    return catalog["pool"] + state.get("manualPlayers", [])


def available_players(state, catalog):
    sold = {sale["playerId"] for sale in state["sales"]}
    return [player for player in auction_pool(state, catalog) if player["id"] not in sold]


def set_player_contacts(state, player_id, details, registered, own_registered=()):
    keys = contact_keys(details.get("email"), details.get("phone"))
    if len(keys) != 2:
        raise AuctionError("Enter a valid email and WhatsApp number. Use a country code for international numbers.")
    digests = [contact_digest(key) for key in keys]
    current = state.get("manualContacts", {})
    if any((digest in registered and digest not in own_registered)
           or (digest in current and current[digest] != player_id) for digest in digests):
        raise AuctionError("A player already uses that email or WhatsApp number. Select their existing auction entry.")
    state["manualContacts"] = {digest: owner for digest, owner in current.items() if owner != player_id}
    state["manualContacts"].update(dict.fromkeys(digests, player_id))
    state.setdefault("playerContactDetails", {})[player_id] = contact_details(keys)


def add_player(state, details, registered):
    if state["phase"] not in ("ready", "open"):
        raise AuctionError("Reopen the auction before adding a player.")
    raw_name = details.get("name")
    name = " ".join(normalize("NFKC", raw_name).split()) if isinstance(raw_name, str) else ""
    if not 1 <= len(name) <= 100 or any(not character.isprintable() for character in name):
        raise AuctionError("Enter a player name of up to 100 characters.")
    availability = details.get("availabilityPercent")
    if type(availability) not in (int, float) or not 0 <= availability <= 100:
        raise AuctionError("Enter an availability percentage between 0 and 100.")
    player_id = f"manual-{uuid4().hex}"
    set_player_contacts(state, player_id, details, registered)
    state.setdefault("manualPlayers", []).append({
        "id": player_id, "name": name, "availabilityPercent": availability, "manualEntry": True,
    })


def team_status(state, catalog):
    counts = Counter(player["teamId"] for player in catalog["assigned"])
    spent = Counter()
    for sale in state["sales"]:
        counts[sale["teamId"]] += 1
        spent[sale["teamId"]] += sale["amount"]

    teams = {}
    for team in catalog["teams"]:
        team_id = team["id"]
        need = max(0, catalog["minimumSquad"] - counts[team_id])
        purse = catalog["startingPurse"] - spent[team_id]
        cap = purse - max(0, need - 1) * OPENING_BID
        teams[team_id] = dict(
            team, squadSize=counts[team_id], requiredPurchases=need, purse=purse, bidCap=max(0, cap),
        )
    return teams


def release_candidates(state):
    highest = Counter()
    for sale in state["sales"]:
        team_id = sale["teamId"]
        highest[team_id] = max(highest[team_id], sale["amount"])
    return [sale for sale in state["sales"] if sale["amount"] == highest[sale["teamId"]]]


def release_restrictions(state):
    restrictions = {}
    for release in state.get("releases", []):
        restrictions.setdefault(release["playerId"], set()).add(release["teamId"])
    return restrictions


def can_fill_squads(required, available, restrictions):
    if sum(required.values()) > len(available):
        return False
    if not restrictions:
        return True
    needing_players = [team_id for team_id, count in required.items() if count]
    # Every group of teams needs enough players eligible for at least one team in the group.
    for size in range(1, len(needing_players) + 1):
        for group in combinations(needing_players, size):
            eligible = sum(not restrictions.get(player["id"], set()).issuperset(group) for player in available)
            if eligible < sum(required[team_id] for team_id in group):
                return False
    return True


def bid_problem(team, teams, available, amount, player_id, restrictions):
    if team["id"] in restrictions.get(player_id, ()):
        return "This team released this player and cannot bid for them again."
    if amount > team["bidCap"]:
        return "That bid would exceed the team's available purse after reserving points for required players."
    required = {team_id: entry["requiredPurchases"] for team_id, entry in teams.items()}
    required[team["id"]] = max(0, required[team["id"]] - 1)
    remaining = [player for player in available if player["id"] != player_id]
    if not can_fill_squads(required, remaining, restrictions):
        return "That purchase would leave too few available players for the other required places."
    return None


def public_state(state, catalog):
    teams = team_status(state, catalog)
    available = available_players(state, catalog)
    restrictions = release_restrictions(state)
    required = sum(team["requiredPurchases"] for team in teams.values())
    active = state["active"]
    current = None
    if active:
        amount = next_bid(active)
        leader = active["bids"][-1] if active["bids"] else None
        blocks = {
            team_id: (
                "This team is already leading."
                if leader and leader["teamId"] == team_id
                else bid_problem(team, teams, available, amount, active["playerId"], restrictions)
            )
            for team_id, team in teams.items()
        }
        current = dict(active, nextBid=amount, leader=leader, bidBlocks=blocks)

    return {
        "revision": state["revision"], "phase": state["phase"], "openingBid": OPENING_BID,
        "minimumSquad": catalog["minimumSquad"], "startingPurse": catalog["startingPurse"],
        "teams": list(teams.values()), "players": catalog["assigned"] + auction_pool(state, catalog),
        "sales": state["sales"],
        "releases": state.get("releases", []),
        "releaseCandidates": release_candidates(state) if state["phase"] == "open" and not active else [],
        "unsold": {player["id"]: state["unsold"][player["id"]] for player in available if player["id"] in state["unsold"]},
        "available": [player["id"] for player in available],
        "active": current, "poolShortfall": max(0, required - len(available)),
        "fundingShortfall": any(team["purse"] < team["requiredPurchases"] * OPENING_BID for team in teams.values()),
        "remainingRequired": required,
    }


def apply_action(state, catalog, action, target):
    phase = state["phase"]
    active = state["active"]
    available = available_players(state, catalog)
    teams = team_status(state, catalog)

    if action == "open":
        if phase != "ready":
            raise AuctionError("The auction has already opened.")
        shortfall = sum(team["requiredPurchases"] for team in teams.values()) - len(available)
        if shortfall > 0:
            raise AuctionError(f"Add {shortfall} more eligible player(s) before opening the auction.")
        if any(team["purse"] < team["requiredPurchases"] * OPENING_BID for team in teams.values()):
            raise AuctionError("The starting purse must cover each team's minimum squad at the opening price.")
        state["catalog"] = catalog
        state["phase"] = "open"
    elif action == "reopen" and phase == "closed":
        state["phase"] = "open"
    elif phase != "open":
        raise AuctionError("Open the auction before making changes.")
    elif action == "nominate":
        if active or target not in {player["id"] for player in available}:
            raise AuctionError("Choose an available player after completing the current lot.")
        state["active"] = {"playerId": target, "bids": []}
    elif action == "bid":
        if not active or target not in teams:
            raise AuctionError("Choose a valid team while a player is up for auction.")
        if active["bids"] and active["bids"][-1]["teamId"] == target:
            raise AuctionError("This team is already leading.")
        amount = next_bid(active)
        problem = bid_problem(teams[target], teams, available, amount, active["playerId"], release_restrictions(state))
        if problem:
            raise AuctionError(problem)
        active["bids"].append({"teamId": target, "amount": amount})
    elif action == "undo-bid":
        if not active or not active["bids"]:
            raise AuctionError("There is no bid to undo.")
        active["bids"].pop()
    elif action in ("sold", "unsold"):
        if not active:
            raise AuctionError("There is no player up for auction.")
        player_id = active["playerId"]
        if action == "sold":
            if not active["bids"]:
                raise AuctionError("Record a bid before confirming a sale.")
            state["sales"].append({"playerId": player_id, **active["bids"][-1]})
        else:
            if active["bids"]:
                raise AuctionError("Undo the bids before marking this player unsold.")
            state["unsold"][player_id] = state["unsold"].get(player_id, 0) + 1
        state["active"] = None
    elif action == "release":
        if active:
            raise AuctionError("Finish the current lot before releasing a player.")
        sale = next((entry for entry in release_candidates(state) if entry["playerId"] == target), None)
        if sale is None:
            raise AuctionError("Choose one of the team's highest-priced auction purchases.")
        team_id = sale["teamId"]
        restrictions = release_restrictions(state)
        restrictions.setdefault(target, set()).add(team_id)
        required = {key: team["requiredPurchases"] for key, team in teams.items()}
        required[team_id] = max(0, catalog["minimumSquad"] - teams[team_id]["squadSize"] + 1)
        if not can_fill_squads(required, [*available, {"id": target}], restrictions):
            raise AuctionError("This release would leave too few eligible players to fill the minimum squads. Add another player before releasing.")
        state["sales"].remove(sale)
        state.setdefault("releases", []).append(sale)
    elif action == "undo-sale":
        if active or not state["sales"]:
            raise AuctionError("Finish the current lot before reversing the latest sale.")
        state["sales"].pop()
    elif action == "close":
        if active or any(team["requiredPurchases"] for team in teams.values()):
            raise AuctionError("Complete the current lot and fill all required squad places before closing.")
        state["phase"] = "closed"
    else:
        raise AuctionError("Unknown auction action.")
