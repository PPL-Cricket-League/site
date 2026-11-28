import { element, loadTournament, safeLocalImage } from './site.js';

function playerCard(player) {
  const figure = element('figure', { className: 'player-card' });
  const unavailable = element('p', { text: 'Screenshot unavailable', className: 'image-placeholder' });
  const image = safeLocalImage(player.image);
  if (image) {
    const img = element('img', {
      attrs: { alt: player.alt || `${player.name}’s CricHeroes profile`, loading: 'lazy', decoding: 'async' },
    });
    img.addEventListener('error', () => img.replaceWith(unavailable), { once: true });
    img.src = image;
    figure.append(img);
  } else {
    figure.append(unavailable);
  }
  figure.append(element('figcaption', { text: player.name }));
  return figure;
}

function teamSection(team) {
  const headingId = `team-${team.id}`;
  const section = element('section', { className: 'card team-section', attrs: { 'aria-labelledby': headingId } });
  section.append(element('h2', { text: team.name, attrs: { id: headingId } }));
  if (!team.players.length) {
    section.append(element('p', { text: 'Roster to be announced.', className: 'muted' }));
    return section;
  }

  const list = element('ul', { className: 'player-grid' });
  for (const player of team.players) {
    const item = element('li');
    item.append(playerCard(player));
    list.append(item);
  }
  section.append(list);
  return section;
}

try {
  const { teams } = await loadTournament();
  if (teams.length) document.getElementById('teams').replaceChildren(...teams.map(teamSection));
} catch (error) {
  console.error(error);
  document.getElementById('data-notice').hidden = false;
}
