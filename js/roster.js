import { element, loadTournament, safeLocalImage } from './site.js';

const playersUrl = new URL('../data/players.json', import.meta.url);

export async function loadRoster(tournament = loadTournament()) {
  const [{ teams }, response] = await Promise.all([tournament, fetch(playersUrl, { cache: 'no-cache' })]);
  const legacyPlayers = teams.flatMap((team) =>
    (team.players ?? []).map((player) => ({ ...player, teamId: team.id })));
  if (response.status === 404 && legacyPlayers.length) return { teams, players: legacyPlayers };
  if (!response.ok) throw new Error(`Player data returned HTTP ${response.status}`);

  const players = await response.json();
  // Keep older roster records visible while admins move them into players.json.
  const ids = new Set(players.map((player) => player.id));
  return { teams, players: players.concat(legacyPlayers.filter((player) => !ids.has(player.id))) };
}

export function playerProfileUrl(id) {
  return `player.html?${new URLSearchParams({ id })}`;
}

export function cricHeroesLink(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const cricHeroesHost = url.hostname === 'cricheroes.com' || url.hostname.endsWith('.cricheroes.com');
    const playerShare = url.hostname === 'chshare.link' && /^\/player\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
    if (url.protocol === 'https:' && (cricHeroesHost || playerShare) && !url.username && !url.password) return url.href;
  } catch {
    // An optional link may be missing or invalid.
  }
  return null;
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
