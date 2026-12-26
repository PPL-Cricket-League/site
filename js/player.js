import { element, formatDate, formatWeekday, loadTournament } from './site.js';
import { teamLabel } from './team-labels.js';
import { cricketBadge, cricHeroesBadgeList, formatAvailability } from './player-details.js?v=cricheroes-badges';
import { applyAuctionRoster, cricHeroesLink, loadRoster, playerPhoto } from './roster.js?v=manual-roster';
import { auctionRequest } from './auction-api.js?v=final-results';

const title = document.getElementById('player-name');
const message = document.getElementById('profile-message');
const content = document.getElementById('profile-content');

function facts(entries) {
  const details = element('dl', { className: 'profile-facts' });
  for (const [label, value, kind] of entries) {
    const row = element('div');
    const detail = element('dd');
    detail.append(kind ? cricketBadge(kind, value) : value);
    row.append(element('dt', { text: label }), detail);
    details.append(row);
  }
  return details;
}

const availabilityLabels = new Map([
  ['available', 'Yes'],
  ['unavailable', 'No'],
  ['unsure', 'Unsure'],
  ['weekend-selected', 'Yes'],
  ['weekend-not-selected', 'No'],
]);

function matchAvailability(player, dates) {
  const section = element('section', { className: 'profile-availability' });
  const headingId = 'match-availability-heading';
  section.append(
    element('h2', { text: 'Match availability', className: 'section-heading', attrs: { id: headingId } }),
    element('p', { text: `Overall availability: ${formatAvailability(player.availabilityPercent) ?? 'Not recorded'}` }),
  );
  if (player.manualEntry && !player.availabilityByDate) return section;
  if (!dates.length) {
    section.append(element('p', { className: 'muted', text: 'Match dates will appear when scheduled.' }));
    return section;
  }
  if (dates.some(date => player.availabilityByDate?.[date]?.startsWith?.('weekend-'))) {
    section.append(element('p', { className: 'muted', text: 'Weekend selections apply to both dates on that registration option.' }));
  }
  const scroll = element('div', { className: 'table-scroll' });
  const table = element('table', { attrs: { 'aria-labelledby': headingId } });
  const head = element('thead');
  const headings = element('tr');
  for (const label of ['Date', 'Availability']) {
    headings.append(element('th', { text: label, attrs: { scope: 'col' } }));
  }
  head.append(headings);
  const body = element('tbody');
  for (const date of dates) {
    const row = element('tr');
    const day = element('th', { attrs: { scope: 'row' } });
    day.append(element('time', { text: `${formatWeekday(date)}, ${formatDate(date)}`, attrs: { datetime: date } }));
    const label = availabilityLabels.get(player.availabilityByDate?.[date]);
    row.append(day, element('td', { text: label ?? 'T.B.D', className: label ? undefined : 'muted' }));
    body.append(row);
  }
  table.append(head, body);
  scroll.append(table);
  section.append(scroll);
  return section;
}

function appendCricHeroes(container, player) {
  const href = cricHeroesLink(player.cricHeroesUrl);
  if (href) container.append(element('a', { text: 'View CricHeroes profile', className: 'text-link', attrs: { href } }));
  const badges = cricHeroesBadgeList(player);
  if (badges) container.append(badges);
}

function renderPlayer(player, assignedTeamLink, dates, saleAmount) {
  title.textContent = player.name;
  document.title = `${player.name} | Pratishtha Premier League`;
  const teamDetails = assignedTeamLink ? [['Team', assignedTeamLink]] : [];
  if (Number.isInteger(saleAmount) && saleAmount > 0) {
    teamDetails.push(['Auction value', `${saleAmount.toLocaleString('en-IN')} pts`]);
  }
  if (player.auctionOnly) {
    const summary = element('div', { className: 'card' });
    const details = [['Player ID', player.id], ...teamDetails];
    if (!assignedTeamLink) details.push(['Status', 'Registered for the auction']);
    summary.append(facts(details));
    appendCricHeroes(summary, player);
    content.replaceChildren(summary, matchAvailability(player, dates));
    message.hidden = true;
    return;
  }
  const summary = element('div', { className: 'card profile-summary' });
  const portrait = element('div', { className: 'profile-portrait' });
  portrait.append(playerPhoto(player));
  const overview = element('div', { className: 'profile-overview' });
  const details = [
    ...teamDetails,
    ['Role', player.role, 'role'], ['Strengths', player.proficiency, 'proficiency'],
    ['Batting style', player.battingStyle], ['Bowling style', player.bowlingStyle],
  ];
  if (!assignedTeamLink) details.unshift(['Team', 'Team to be announced']);
  overview.append(facts(details.filter(([, value]) => value)));
  appendCricHeroes(overview, player);
  summary.append(portrait, overview);

  const stats = element('section', { className: 'card profile-stats' });
  stats.append(element('h2', { text: 'Fifth-edition stats' }));
  const counts = [
    ['Matches played', player.stats?.matches],
    ['Runs scored', player.stats?.runs],
    ['Wickets taken', player.stats?.wickets],
  ];
  const recorded = counts.filter(([, value]) => Number.isInteger(value) && value >= 0);
  stats.append(recorded.length ? facts(recorded) : element('p', { className: 'muted', text: 'Stats are yet to be recorded.' }));

  content.replaceChildren(summary, matchAvailability(player, dates), stats);
  message.hidden = true;
}

const id = new URLSearchParams(window.location.search).get('id');
try {
  const tournament = id ? loadTournament() : Promise.resolve({ teams: [], matches: [] });
  const [{ teams, players }, { matches }, auction] = await Promise.all([
    id ? loadRoster(tournament) : { teams: [], players: [] },
    tournament,
    id ? auctionRequest('/roster').catch(() => {
      document.getElementById('profile-auction-notice').hidden = false;
      return null;
    }) : null,
  ]);
  const player = applyAuctionRoster(players, auction).find((entry) => entry.id === id);
  if (player) {
    const team = teams.find(({ id }) => id === player.teamId);
    const assignedTeamLink = team ? element('a', {
      className: 'text-link',
      attrs: { href: `team.html?${new URLSearchParams({ id: team.id })}` },
    }) : null;
    assignedTeamLink?.append(teamLabel(teams, player));
    const sale = auction?.sales?.find(({ playerId }) => playerId === player.id);
    const dates = [...new Set(matches.map(({ date }) => date).filter(date => formatDate(date) !== 'TBD'))].sort();
    renderPlayer(player, assignedTeamLink, dates, sale?.amount);
  } else {
    message.textContent = 'Player profile not found. Choose a player from the Players page.';
  }
} catch (error) {
  console.error(error);
  message.textContent = 'The player profile could not load. Refresh the page to try again.';
}
