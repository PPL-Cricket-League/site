import { element, safeLocalImage } from './site.js';
import { cricketBadge, cricketBreakdown, cricketDetail, cricHeroesBadges, cricHeroesBadgeList } from './player-details.js?v=cricheroes-badges';
import { applyAuctionRoster, loadRoster, playerPhoto, playerProfileUrl } from './roster.js?v=manual-roster';
import { auctionRequest, hasAuctionSource } from './auction-api.js?v=final-results';

const refreshButton = document.getElementById('refresh-squads');
const refreshStatus = document.getElementById('squad-refresh-status');
const rosterNotice = document.getElementById('auction-roster-notice');
const squadTitle = document.getElementById('squad-title');
const teamId = squadTitle ? new URLSearchParams(window.location.search).get('id') : null;
const teamContent = document.getElementById('teams');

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
  if (cricketDetail('role', player.role)[0]) {
    const role = element('div', { className: 'player-cricket-details' });
    role.append(cricketBadge('role', player.role));
    caption.append(role);
  }
  const badges = cricHeroesBadgeList(player);
  if (badges) caption.append(badges);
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

function squadProfileBadges(players) {
  const group = element('div', { className: 'squad-breakdown squad-profile-badges' });
  const counts = new Map();
  let covered = 0;
  for (const player of players) {
    const labels = cricHeroesBadges(player);
    if (labels.length) covered++;
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  group.append(
    element('h3', { text: 'CricHeroes badges' }),
    element('p', { className: 'muted squad-badge-coverage', text: `Verified for ${covered} of ${players.length} players` }),
  );
  if (!covered) return group;
  const list = element('ul', { className: 'cricheroes-badges', attrs: { role: 'list' } });
  const ranked = [...counts].sort(([first, firstCount], [second, secondCount]) => secondCount - firstCount || first.localeCompare(second));
  for (const [label, count] of ranked) {
    list.append(element('li', { className: 'cricheroes-badge', text: `${label} · ${count}` }));
  }
  group.append(list);
  return group;
}

function squadSize(players) {
  return `${players.length} ${players.length === 1 ? 'player' : 'players'}`;
}

function teamImage(team, loading) {
  const src = safeLocalImage(team.image);
  if (!src) return null;
  const image = element('img', {
    className: 'team-image',
    attrs: { src, alt: `${team.name} team image`, loading, decoding: 'async' },
  });
  image.addEventListener('error', () => image.remove(), { once: true });
  return image;
}

function teamSection(team, players) {
  const headingId = `summary-${team.id}`;
  const section = element('section', { className: 'card team-section', attrs: { 'aria-labelledby': headingId } });
  section.append(element('h2', { text: team.name, attrs: { id: headingId } }));
  const image = teamImage(team, 'lazy');
  if (image) section.append(image);
  if (players.length) {
    const summary = element('div', { className: 'squad-summary' });
    summary.append(squadBreakdown(players, 'role', 'Roles'), squadBreakdown(players, 'proficiency', 'Cricket strengths'), squadProfileBadges(players));
    section.append(element('p', { text: squadSize(players), className: 'muted' }), summary);
  } else {
    section.append(element('p', { text: 'Roster to be announced.', className: 'muted' }));
  }
  section.append(element('a', {
    text: 'View squad', className: 'text-link team-squad-link',
    attrs: { href: `team.html?${new URLSearchParams({ id: team.id })}`, 'aria-label': `View ${team.name} squad` },
  }));
  return section;
}

function renderSquad(team, players) {
  if (!team) {
    squadTitle.textContent = 'Squad not found';
    teamContent.replaceChildren(element('p', { className: 'empty-state', text: 'Choose a squad from the Teams page.' }));
    return;
  }
  squadTitle.textContent = team.name;
  document.title = `${team.name} | Pratishtha Premier League`;
  document.getElementById('squad-size').textContent = squadSize(players);
  const image = teamImage(team, 'eager');
  const layout = element('div', { className: 'squad-layout' });
  if (image || team.statement) {
    const intro = element('div', { className: 'squad-intro' });
    if (image) intro.append(image);
    if (team.statement) intro.append(element('p', { className: 'card team-statement', text: team.statement }));
    layout.append(intro);
  }
  if (!players.length) {
    layout.append(element('p', { className: 'empty-state', text: 'Roster to be announced.' }));
    teamContent.replaceChildren(layout);
    return;
  }
  const list = element('ul', { className: 'player-grid', attrs: { role: 'list' } });
  for (const player of players) {
    const item = element('li');
    item.append(playerCard(player));
    list.append(item);
  }
  layout.append(list);
  teamContent.replaceChildren(layout);
}

function renderTeams(teams, players) {
  if (squadTitle) {
    renderSquad(teams.find(({ id }) => id === teamId), players.filter((player) => player.teamId === teamId));
  } else if (teams.length) {
    teamContent.replaceChildren(...teams.map((team) => teamSection(team, players.filter((player) => player.teamId === team.id))));
  }
}

async function refreshSquads(teams, players, announce = false) {
  refreshButton.disabled = true;
  refreshStatus.textContent = '';
  try {
    if (!(await hasAuctionSource())) return false;
    refreshButton.hidden = false;
    const auction = await auctionRequest('/roster');
    renderTeams(teams, applyAuctionRoster(players, auction));
    rosterNotice.hidden = true;
    if (announce) refreshStatus.textContent = 'Squads refreshed.';
    return true;
  } catch {
    rosterNotice.hidden = false;
    return false;
  } finally {
    refreshButton.disabled = false;
  }
}

try {
  const { teams, players } = await loadRoster();
  if (squadTitle && !teams.some(({ id }) => id === teamId)) {
    renderSquad(null, []);
  } else {
    refreshButton.addEventListener('click', () => void refreshSquads(teams, players, true));
    if (!(await refreshSquads(teams, players))) renderTeams(teams, players);
  }
} catch (error) {
  console.error(error);
  document.getElementById('data-notice').hidden = false;
}
