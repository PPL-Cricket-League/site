import { element, formatDate, formatTime, formatWeekday, loadTournament, statusLabel } from "./site.js?v=fixture-status";
import { matchupLabel } from "./team-labels.js";

const scheduleContent = document.querySelector("#schedule-content");
const googleMapsUrl = /^https:\/\/(?:www\.google\.com\/maps\/|maps\.app\.goo\.gl\/)/;

function fixtureTime(value, format) {
  return element(value ? "time" : "span", {
    text: format(value),
    attrs: value ? { datetime: value } : {},
  });
}

function venueLink(name, url) {
  if (name && googleMapsUrl.test(url)) {
    return element("a", { text: name, className: "text-link", attrs: { href: url } });
  }
  return element("span", { text: name || "TBD" });
}

function mobileLabel(text) {
  return element("span", { text, className: "fixture-mobile-label", attrs: { "aria-hidden": "true" } });
}

function fixtureRow({ match, number, mapUrl, alternateGround }, teams) {
  const row = element("tr", {
    className: alternateGround ? "fixture-alternate-ground" : undefined,
    attrs: { id: match.id, role: "row" },
  });
  const date = element("td", { className: "fixture-date", attrs: { role: "cell" } });
  const matchup = element("th", { className: "fixture-matchup", attrs: { scope: "row", role: "rowheader" } });
  const times = element("td", { className: "fixture-times", attrs: { role: "cell" } });
  const venue = element("td", { className: "fixture-venue", attrs: { role: "cell" } });
  const status = element("td", { className: "fixture-status", attrs: { role: "cell" } });

  date.append(fixtureTime(match.date, formatDate));
  const weekday = formatWeekday(match.date);
  if (weekday !== "TBD") {
    date.append(element("span", { className: "fixture-note", text: weekday }));
  }

  const matchLabel = match.round === "League" ? `Match ${number}` : `Match ${number} · ${match.round}`;
  matchup.append(
    matchupLabel(teams, match),
    element("span", { className: "fixture-note", text: matchLabel }),
  );

  const reporting = element("span", { className: "fixture-note" });
  reporting.append("Report ", fixtureTime(match.reportingTime, formatTime));
  times.append(mobileLabel("Start time"), fixtureTime(match.time, formatTime), reporting);

  venue.append(mobileLabel("Venue"), venueLink(match.venue, mapUrl));
  if (alternateGround) {
    venue.append(element("span", { className: "fixture-ground-note", text: "Different ground" }));
  }

  status.append(element("span", { className: `status status-${match.status}`, text: statusLabel(match.status) }));
  if (match.status === "tentative" && match.statusNote) {
    status.append(element("span", { className: "fixture-note", text: match.statusNote }));
  }
  if (match.result?.summary) {
    status.append(element("p", { className: "fixture-result", text: match.result.summary }));
  }

  row.append(date, matchup, times, venue, status);
  return row;
}

function venueNotice(fixtures) {
  const notice = element("aside", { className: "schedule-venue-notice", attrs: { "aria-labelledby": "venue-notice-heading" } });
  const list = element("ul");
  for (const { match, number, mapUrl } of fixtures) {
    const item = element("li");
    item.append(
      element("a", { text: `Match ${number}`, className: "text-link", attrs: { href: `#${match.id}` } }),
      venueLink(match.venue, mapUrl),
    );
    list.append(item);
  }
  notice.append(
    element("h2", {
      text: fixtures.length === 1 ? "Different ground" : "Different grounds",
      attrs: { id: "venue-notice-heading" },
    }),
    list,
  );
  return notice;
}

function fixtureSection(id, title, matches, teams) {
  const section = element("section", { className: "section" });
  const headingId = `${id}-fixtures-heading`;
  const scroll = element("div", {
    className: "table-scroll fixture-table-wrap",
  });
  const table = element("table", { className: "fixture-table", attrs: { role: "table", "aria-labelledby": headingId } });
  const head = element("thead", { attrs: { role: "rowgroup" } });
  const headerRow = element("tr", { attrs: { role: "row" } });
  const body = element("tbody", { attrs: { role: "rowgroup" } });

  for (const label of ["Date", "Match", "Start time", "Venue", "Status"]) {
    headerRow.append(element("th", { text: label, attrs: { scope: "col", role: "columnheader" } }));
  }
  head.append(headerRow);
  for (const fixture of matches) {
    body.append(fixtureRow(fixture, teams));
  }
  table.append(head, body);
  scroll.append(table);
  section.append(element("h2", { className: "section-heading", text: title, attrs: { id: headingId } }));
  if (id === "knockout") {
    const rules = element("p", { className: "schedule-rules-link" });
    rules.append(element("a", {
      text: "See how teams qualify for the knockouts",
      className: "text-link",
      attrs: { href: "rules.html#knockout" },
    }));
    section.append(rules);
  }
  section.append(scroll);
  return section;
}

try {
  const { matches, teams, timeZone, mainVenue, venueMapUrl } = await loadTournament();
  const venuesWithoutLinks = new Set(matches.filter(match => match.venue && !match.venueMapUrl).map(match => match.venue));
  const standardGround = mainVenue || (venuesWithoutLinks.size === 1 ? [...venuesWithoutLinks][0] : null);
  const groundLinks = new Map();
  if (standardGround && googleMapsUrl.test(venueMapUrl)) groundLinks.set(standardGround, venueMapUrl);
  for (const { venue, venueMapUrl: matchMapUrl } of matches) {
    if (venue && googleMapsUrl.test(matchMapUrl) && !groundLinks.has(venue)) groundLinks.set(venue, matchMapUrl);
  }

  const fixtures = [...matches]
    .sort((first, second) => {
      const sectionOrder = Number(first.round !== "League") - Number(second.round !== "League");
      return sectionOrder || `${first.date || '9999-12-31'}T${first.time || '24:00'}`
        .localeCompare(`${second.date || '9999-12-31'}T${second.time || '24:00'}`);
    })
    .map((match, index) => ({
      match,
      number: index + 1,
      mapUrl: googleMapsUrl.test(match.venueMapUrl) ? match.venueMapUrl : groundLinks.get(match.venue),
      alternateGround: Boolean(match.venue && standardGround && match.venue !== standardGround),
    }));
  const league = fixtures.filter(({ match }) => match.round === "League");
  const knockouts = fixtures.filter(({ match }) => match.round !== "League");

  scheduleContent.replaceChildren();
  if (timeZone && fixtures.some(({ match }) => match.time || match.reportingTime)) {
    const zone = timeZone === "Asia/Kolkata" ? "IST" : timeZone;
    scheduleContent.append(element("p", { className: "muted schedule-time-zone", text: `All times in ${zone}` }));
  }
  const alternateFixtures = fixtures.filter(fixture => fixture.alternateGround);
  if (alternateFixtures.length) scheduleContent.append(venueNotice(alternateFixtures));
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
