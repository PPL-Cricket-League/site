import { element } from './site.js';
import { cricketBadge, cricketBreakdown } from './player-details.js?v=squad-summary';
import { applyAuctionRoster, loadRoster, playerPhoto, playerProfileUrl } from './roster.js?v=manual-roster';
import { auctionRequest, hasAuctionSource } from './auction-api.js?v=final-results';

const refreshButton = document.getElementById('refresh-squads');
const refreshStatus = document.getElementById('squad-refresh-status');
const rosterNotice = document.getElementById('auction-roster-notice');

function playerCard(player) {
  const figure = element('figure', { className: 'player-card' });
  const caption = element('figcaption');
  if (player.id) {
    caption.append(element('a', {
      text: player.auctionOnly ? `${player.name} · ${player.id}` : player.name,
      className: 'text-link',
      attrs: { href: playerProfileUrl(player.id) },
    }));
  } else {
    caption.textContent = player.name;
  }
  figure.append(playerPhoto(player, 'lazy'), caption);
  return figure;
}

function squadBreakdown(players, kind, title) {
  const group = element('div', { className: 'squad-breakdown' });
  const counts = element('dl');
  for (const [label, count] of cricketBreakdown(players, kind)) {
    const row = element('div');
    const name = element('dt');
    name.append(label ? cricketBadge(kind, label) : 'Not recorded');
    row.append(name, element('dd', { text: count }));
    counts.append(row);
  }
  group.append(element('h3', { text: title }), counts);
  return group;
}

function teamSection(headingId, name, players, showSummary = true) {
  const section = element('section', { className: 'card team-section', attrs: { 'aria-labelledby': headingId } });
  section.append(element('h2', { text: name, attrs: { id: headingId } }));
  if (!players.length) {
    section.append(element('p', { text: 'Roster to be announced.', className: 'muted' }));
    return section;
  }

  section.append(element('p', { text: `${players.length} ${players.length === 1 ? 'player' : 'players'}`, className: 'muted' }));
  if (showSummary) {
    const summary = element('div', { className: 'squad-summary' });
    summary.append(squadBreakdown(players, 'role', 'Roles'), squadBreakdown(players, 'proficiency', 'Cricket strengths'));
    section.append(summary);
  }
  const list = element('ul', { className: 'player-grid', attrs: { role: 'list' } });
  for (const player of players) {
    const item = element('li');
    item.append(playerCard(player));
    list.append(item);
  }
  section.append(list);
  return section;
}

function renderTeams(teams, players) {
  const teamIds = new Set(teams.map(({ id }) => id));
  const sections = teams.map(({ id, name }) =>
    teamSection(`team-${id}`, name, players.filter((player) => player.teamId === id)));
  const unassigned = players.filter((player) => !teamIds.has(player.teamId));
  if (unassigned.length) sections.push(teamSection('unassigned-players', 'Players awaiting team assignment', unassigned, false));
  if (sections.length) document.getElementById('teams').replaceChildren(...sections);
}

async function refreshSquads(teams, players, announce = false) {
  refreshButton.disabled = true;
  refreshStatus.textContent = '';
  try {
    if (!(await hasAuctionSource())) return;
    refreshButton.hidden = false;
    const auction = await auctionRequest('/roster');
    renderTeams(teams, applyAuctionRoster(players, auction));
    rosterNotice.hidden = true;
    if (announce) refreshStatus.textContent = 'Squads refreshed.';
  } catch {
    rosterNotice.hidden = false;
  } finally {
    refreshButton.disabled = false;
  }
}

try {
  const { teams, players } = await loadRoster();
  renderTeams(teams, players);
  refreshButton.addEventListener('click', () => void refreshSquads(teams, players, true));
  void refreshSquads(teams, players);
} catch (error) {
  console.error(error);
  document.getElementById('data-notice').hidden = false;
}
