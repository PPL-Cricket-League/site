import { completedMatches, element, formatDate, loadTournament, matchTitle, safeLocalImage } from "./site.js";
import { matchupLabel, teamLabel } from "./team-labels.js";

const standingsContent = document.querySelector("#standings-content");
const resultsContent = document.querySelector("#results-content");
const columns = [
  ["Played", "played"],
  ["Won", "won"],
  ["Lost", "lost"],
  ["Points", "points"],
  ["Net run rate", "nrr"],
];

function standingsTable(standings, teams) {
  const scroll = element("div", {
    className: "table-scroll",
    attrs: { tabindex: "0", role: "region", "aria-label": "Tournament standings" },
  });
  const table = element("table", { attrs: { "aria-labelledby": "standings-heading" } });
  const head = element("thead");
  const headerRow = element("tr");
  const body = element("tbody");

  for (const label of ["Team", ...columns.map(([label]) => label)]) {
    headerRow.append(element("th", { text: label, attrs: { scope: "col" } }));
  }

  for (const entry of standings) {
    const row = element("tr");
    const team = element("th", { attrs: { scope: "row" } });
    team.append(teamLabel(teams, entry));
    row.append(team);
    for (const [, field] of columns) {
      const value = entry[field];
      row.append(element("td", { text: value == null ? "—" : String(value) }));
    }
    body.append(row);
  }

  head.append(headerRow);
  table.append(head, body);
  scroll.append(table);
  return scroll;
}

function scorecardLink(scorecard, title) {
  const path = safeLocalImage(scorecard.image);
  if (!path) return null;

  const anchor = element("a", {
    className: "scorecard-link text-link",
    attrs: { href: path, "aria-label": `Open full-size scorecard for ${title}` },
  });
  const image = element("img", {
    attrs: { src: path, alt: scorecard.alt || `Scorecard for ${title}`, loading: "lazy" },
  });

  anchor.append(image, element("span", { text: "Open full-size scorecard" }));
  image.addEventListener("error", () => {
    anchor.replaceWith(element("p", { className: "muted", text: "The scorecard image is unavailable." }));
  });
  return anchor;
}

function resultCard(match, teams) {
  const card = element("li", { className: "card" });
  const details = element("p", { className: "muted", text: match.round });
  const title = element("h3");
  title.append(matchupLabel(teams, match));

  if (match.date) {
    details.append(" · ", element("time", {
      text: formatDate(match.date),
      attrs: { datetime: match.date },
    }));
  }

  card.append(details, title, element("p", { text: match.result.summary }));

  if (match.result.scorecard) {
    const scorecard = scorecardLink(match.result.scorecard, matchTitle(teams, match));
    if (scorecard) card.append(scorecard);
  }
  return card;
}

try {
  const { matches, teams, standings, timeZone } = await loadTournament();
  const completed = completedMatches(matches, timeZone);

  standingsContent.replaceChildren(standings.length ? standingsTable(standings, teams) : element("p", {
    className: "empty-state",
    text: "Standings are yet to be announced.",
  }));

  if (completed.length) {
    const list = element("ol", { className: "card-grid", attrs: { role: "list" } });
    completed.forEach((match) => list.append(resultCard(match, teams)));
    resultsContent.replaceChildren(list);
  } else {
    resultsContent.replaceChildren(element("p", {
      className: "empty-state",
      text: "Results will appear after matches are completed.",
    }));
  }
} catch (error) {
  console.error(error);
  for (const [container, label] of [[standingsContent, "standings"], [resultsContent, "match results"]]) {
    container.replaceChildren(element("p", {
      className: "empty-state",
      text: `The ${label} could not load. Refresh the page to try again.`,
      attrs: { role: "status" },
    }));
  }
}
