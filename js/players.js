import { element } from './site.js';
import { loadRoster, playerPhoto, playerProfileUrl } from './roster.js';

const availabilityFormat = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 2 });

function hasAvailability(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

function playerRow(player) {
  const row = element('tr');
  const heading = element('th', { attrs: { scope: 'row' } });
  const identity = element('div', { className: 'directory-player' });
  const photo = element('div', { className: 'directory-photo' });
  const details = element('div');
  photo.append(playerPhoto(player, 'lazy'));

  const name = player.id ? element('a', {
    text: player.name,
    className: 'text-link',
    attrs: {
      href: playerProfileUrl(player.id),
      'aria-label': player.auctionOnly ? `${player.name}, ${player.id}` : null,
    },
  }) : element('span', { text: player.name });
  details.append(name, element('span', { className: 'directory-player-id muted', text: player.id || 'ID pending' }));
  identity.append(photo, details);
  heading.append(identity);

  const percent = player.availabilityPercent;
  const availability = hasAvailability(percent)
    ? element('td', { text: availabilityFormat.format(percent / 100) })
    : element('td', { text: 'Not recorded', className: 'muted' });
  row.append(heading, availability);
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
  const available = players.filter(({ availabilityPercent }) =>
    hasAvailability(availabilityPercent) && availabilityPercent > 0).length;
  const participantLabel = available === 1 ? 'participant' : 'participants';
  document.getElementById('players-summary').append(
    element('strong', { text: `${available} available ${participantLabel}` }),
    ` out of ${players.length} listed. Availability is based on at least one match date in the registration form.`,
  );
} catch (error) {
  console.error(error);
  message.textContent = 'The player directory could not load. Refresh the page to try again.';
}
