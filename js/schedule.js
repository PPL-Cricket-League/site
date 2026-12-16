import { element, formatDate, formatTime, formatWeekday, loadTournament, matchTitle, statusLabel } from "./site.js?v=20261208-2";

const scheduleContent = document.querySelector("#schedule-content");
const googleMapsUrl = /^https:\/\/(?:www\.google\.com\/maps\/|maps\.app\.goo\.gl\/)/;

function fixtureTime(value, format) {
  return element(value ? "time" : "span", {
    text: format(value),
    attrs: value ? { datetime: value } : {},
  });
}

function fixtureRow(match, number, teams) {
  const row = element("tr", { attrs: { id: match.id } });
  const date = element("td", { className: "fixture-date" });
  const matchup = element("th", { className: "fixture-matchup", attrs: { scope: "row" } });
  const times = element("td", { className: "fixture-times" });
  const venue = element("td");
  const status = element("td");

  date.append(fixtureTime(match.date, formatDate));
  const weekday = formatWeekday(match.date);
  if (weekday !== "TBD") {
    date.append(element("span", { className: "fixture-note", text: weekday }));
  }

  const matchLabel = match.round === "League" ? `Match ${number}` : `Match ${number} · ${match.round}`;
  matchup.append(
    element("span", { text: matchTitle(teams, match) }),
    element("span", { className: "fixture-note", text: matchLabel }),
  );

  const reporting = element("span", { className: "fixture-note" });
  reporting.append("Report ", fixtureTime(match.reportingTime, formatTime));
  times.append(fixtureTime(match.time, formatTime), reporting);

  if (match.venue && googleMapsUrl.test(match.venueMapUrl)) {
    venue.append(element("a", { text: match.venue, className: "text-link", attrs: { href: match.venueMapUrl } }));
  } else {
    venue.textContent = match.venue || "TBD";
  }

  status.append(element("span", { className: `status status-${match.status}`, text: statusLabel(match.status) }));
  if (match.result?.summary) {
    status.append(element("p", { className: "fixture-result", text: match.result.summary }));
  }

  row.append(date, matchup, times, venue, status);
  return row;
}

function fixtureSection(id, title, matches, teams) {
  const section = element("section", { className: "section" });
  const headingId = `${id}-fixtures-heading`;
  const scroll = element("div", {
    className: "table-scroll",
    attrs: { tabindex: "0", role: "region", "aria-labelledby": headingId },
  });
  const table = element("table", { className: "fixture-table", attrs: { "aria-labelledby": headingId } });
  const head = element("thead");
  const headerRow = element("tr");
  const body = element("tbody");

  for (const label of ["Date", "Match", "Start time", "Venue", "Status"]) {
    headerRow.append(element("th", { text: label, attrs: { scope: "col" } }));
  }
  head.append(headerRow);
  for (const { match, number } of matches) {
    body.append(fixtureRow(match, number, teams));
  }
  table.append(head, body);
  scroll.append(table);
  section.append(element("h2", { className: "section-heading", text: title, attrs: { id: headingId } }), scroll);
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
  const info = element("div", { className: "schedule-info" });
  if (timeZone && fixtures.some(({ match }) => match.time)) {
    const zone = timeZone === "Asia/Kolkata" ? "IST" : timeZone;
    info.append(element("p", { className: "muted", text: `All times in ${zone}` }));
  }
  if (googleMapsUrl.test(venueMapUrl)) {
    info.append(element("a", {
      text: "Open the main ground in Google Maps",
      className: "text-link",
      attrs: { href: venueMapUrl },
    }));
  }
  if (info.childElementCount) scheduleContent.append(info);
  if (fixtures.length) {
    scheduleContent.append(element("p", { className: "muted fixture-scroll-hint", text: "Scroll across the tables for venues and match status." }));
  }
  if (league.length) scheduleContent.append(fixtureSection("league", "League matches", league, teams));
  if (knockouts.length) scheduleContent.append(fixtureSection("knockout", "Knockouts", knockouts, teams));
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
