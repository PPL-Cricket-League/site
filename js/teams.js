import { element } from './site.js';
import { loadRoster, playerPhoto, playerProfileUrl } from './roster.js';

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

function teamSection(headingId, name, players) {
  const section = element('section', { className: 'card team-section', attrs: { 'aria-labelledby': headingId } });
  section.append(element('h2', { text: name, attrs: { id: headingId } }));
  if (!players.length) {
    section.append(element('p', { text: 'Roster to be announced.', className: 'muted' }));
    return section;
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

try {
  const { teams, players } = await loadRoster();
  const teamIds = new Set(teams.map(({ id }) => id));
  const sections = teams.map(({ id, name }) =>
    teamSection(`team-${id}`, name, players.filter((player) => player.teamId === id)));
  const unassigned = players.filter((player) => !teamIds.has(player.teamId));
  if (unassigned.length) sections.push(teamSection('unassigned-players', 'Players awaiting team assignment', unassigned));
  if (sections.length) document.getElementById('teams').replaceChildren(...sections);
} catch (error) {
  console.error(error);
  document.getElementById('data-notice').hidden = false;
}
