import { element, formatDate, formatTime, formatWeekday, loadTournament, matchTitle, statusLabel } from "./site.js?v=20261208-2";

const scheduleContent = document.querySelector("#schedule-content");
const googleMapsUrl = /^https:\/\/(?:www\.google\.com\/maps\/|maps\.app\.goo\.gl\/)/;

function detail(label, value, { dateTime, href } = {}) {
  const item = element("div");
  const description = element("dd");

  if (dateTime) {
    description.append(element("time", { text: value, attrs: { datetime: dateTime } }));
  } else if (value && googleMapsUrl.test(href)) {
    description.append(element("a", { text: value, className: "text-link", attrs: { href } }));
  } else {
    description.textContent = value || "TBD";
  }

  item.append(element("dt", { text: label }), description);
  return item;
}

function fixtureCard(match, number, teams) {
  const card = element("li", { className: "card", attrs: { id: match.id } });
  const state = element("p", { className: "status", text: statusLabel(match.status) });
  const details = element("dl", { className: "match-details" });

  state.classList.add(`status-${match.status}`);
  details.append(
    detail("Date", match.date ? formatDate(match.date) : null, { dateTime: match.date }),
    detail("Day", formatWeekday(match.date)),
    detail("Reporting time", match.reportingTime ? formatTime(match.reportingTime) : null, { dateTime: match.reportingTime }),
    detail("Start time", match.time ? formatTime(match.time) : null, { dateTime: match.time }),
    detail("Venue", match.venue, { href: match.venueMapUrl }),
  );

  card.append(
    element("p", { className: "muted", text: `Match ${number} · ${match.round}` }),
    element("h3", { text: matchTitle(teams, match) }),
    state,
    details,
  );

  if (match.result?.summary) {
    card.append(element("p", { text: match.result.summary }));
  }

  return card;
}

function fixtureSection(title, matches, teams) {
  const section = element("section", { className: "section" });
  const list = element("ol", { className: "card-grid", attrs: { role: "list" } });

  section.append(element("h2", { text: title }), list);
  matches.forEach(({ match, number }) => list.append(fixtureCard(match, number, teams)));
  return section;
}

try {
  const { matches, teams, timeZone, venueMapUrl } = await loadTournament();
  const fixtures = matches
    .map((match, index) => ({ match, number: index + 1 }))
    .sort(({ match: first }, { match: second }) => `${first.date || '9999-12-31'}T${first.time || '24:00'}`
      .localeCompare(`${second.date || '9999-12-31'}T${second.time || '24:00'}`));
  const league = fixtures.filter(({ match }) => match.round === "League");
  const knockouts = fixtures.filter(({ match }) => match.round !== "League");

  scheduleContent.replaceChildren();
  if (matches.some(({ status }) => status === "tentative")) {
    scheduleContent.append(element("p", { className: "muted", text: "Fixtures marked tentative may change." }));
  }
  if (timeZone && fixtures.some(({ match }) => match.time)) {
    scheduleContent.append(element("p", { className: "muted", text: `Match times are shown in ${timeZone}.` }));
  }
  if (googleMapsUrl.test(venueMapUrl)) {
    const venueLink = element("p", { className: "section" });
    venueLink.append(element("a", {
      text: "Open the main ground in Google Maps",
      className: "text-link",
      attrs: { href: venueMapUrl },
    }));
    scheduleContent.append(venueLink);
  }
  if (league.length) scheduleContent.append(fixtureSection("League matches", league, teams));
  if (knockouts.length) scheduleContent.append(fixtureSection("Knockouts", knockouts, teams));
  if (!fixtures.length) {
    scheduleContent.append(element("p", { className: "empty-state", text: "Fixtures will appear when announced." }));
  }
  document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
} catch (error) {
  console.error(error);
  scheduleContent.replaceChildren(element("p", {
    className: "empty-state",
    text: "The match schedule could not load. Refresh the page to try again.",
    attrs: { role: "status" },
  }));
}
