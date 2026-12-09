import { element } from './site.js?v=20261208-2';
import { loadRoster, playerProfileUrl } from './roster.js?v=organiser-profiles';

function nameKey(value) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function loadOrganiserProfiles(tournament) {
  const { players } = await loadRoster(tournament).catch(() => ({ players: [] }));
  const publicPlayers = players.filter(player => player.id && !player.auctionOnly);
  return (tournament.organisers ?? []).map(organiser => {
    const { name, playerId, publicContact } = typeof organiser === 'string' ? { name: organiser } : organiser;
    if (playerId) return { name, publicContact, player: publicPlayers.find(player => player.id === playerId) };

    const matches = publicPlayers.filter(player => nameKey(player.name) === nameKey(name));
    return { name, publicContact, player: matches.length === 1 ? matches[0] : undefined };
  });
}

export async function renderOrganisers(container, tournament) {
  const profiles = await loadOrganiserProfiles(tournament);
  if (!profiles.length) {
    container.replaceChildren(element('p', { text: 'Organiser names will be posted here.', className: 'empty-state' }));
    return;
  }

  const list = element('ul', { className: 'card organisers-list' });
  for (const { name, player } of profiles) {
    const item = element('li');
    if (player) {
      item.append(element('a', { text: name, className: 'text-link', attrs: { href: playerProfileUrl(player.id) } }));
    } else {
      item.textContent = name;
    }
    list.append(item);
  }
  container.replaceChildren(list);
}
