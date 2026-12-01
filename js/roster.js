import { element, loadTournament, safeLocalImage } from './site.js';

const playersUrl = new URL('../data/players.json', import.meta.url);

export async function loadRoster() {
  const [{ teams }, response] = await Promise.all([loadTournament(), fetch(playersUrl)]);
  const legacyPlayers = teams.flatMap((team) =>
    (team.players ?? []).map((player) => ({ ...player, teamId: team.id })));
  if (response.status === 404 && legacyPlayers.length) return { teams, players: legacyPlayers };
  if (!response.ok) throw new Error(`Player data returned HTTP ${response.status}`);

  const players = await response.json();
  // Keep older roster records visible while admins move them into players.json.
  const ids = new Set(players.map((player) => player.id));
  return { teams, players: players.concat(legacyPlayers.filter((player) => !ids.has(player.id))) };
}

export function playerPhoto(player, loading) {
  const placeholder = element('p', { text: 'Photo unavailable', className: 'image-placeholder' });
  const path = safeLocalImage(player.image);
  if (!path) return placeholder;

  const image = element('img', {
    attrs: { alt: player.alt || `Photo of ${player.name}`, loading, decoding: 'async' },
  });
  image.addEventListener('error', () => image.replaceWith(placeholder), { once: true });
  image.src = path;
  return image;
}
