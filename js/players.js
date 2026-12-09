import { element } from './site.js';
import { cricHeroesLink, loadRoster, playerPhoto, playerProfileUrl } from './roster.js';

function playerRow(player) {
  const row = element('tr');
  const photo = element('td', { className: 'directory-photo' });
  photo.append(playerPhoto(player, 'lazy'));

  const contact = element('td');
  const publicProfile = cricHeroesLink(player.cricHeroesUrl);
  contact.append(element('a', {
    text: publicProfile ? 'CricHeroes' : 'Via organisers',
    className: 'text-link',
    attrs: { href: publicProfile || 'organisers.html#organising-committee' },
  }));

  const profile = element('td');
  if (player.id) {
    profile.append(element('a', {
      text: 'View profile',
      className: 'text-link',
      attrs: { href: playerProfileUrl(player.id), 'aria-label': `View profile for ${player.auctionOnly ? player.id : player.name}` },
    }));
  } else {
    profile.textContent = 'Unavailable';
  }

  row.append(
    element('td', { text: player.id || 'Pending' }),
    element('th', { text: player.name, attrs: { scope: 'row' } }),
    photo,
    contact,
    profile,
  );
  return row;
}

const message = document.getElementById('players-message');
try {
  const { players } = await loadRoster();
  if (players.length) {
    document.getElementById('players-rows').replaceChildren(...players.map(playerRow));
    document.getElementById('players-directory').hidden = false;
    message.hidden = true;
  } else {
    message.textContent = 'Player profiles will appear here when published.';
  }
} catch (error) {
  console.error(error);
  message.textContent = 'The player directory could not load. Refresh the page to try again.';
}
