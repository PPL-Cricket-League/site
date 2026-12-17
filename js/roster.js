import { element, loadTournament, safeLocalImage } from './site.js';

const playersUrl = new URL('../data/players.json', import.meta.url);
const placeholderPhotos = [
  'images/players/placeholder-batter.jpg',
  'images/players/placeholder-bowler.jpg',
  'images/players/placeholder-wicketkeeper.jpg',
];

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

export function applyAuctionRoster(players, auction) {
  const assignments = new Map((auction?.sales ?? []).map(({ playerId, teamId }) => [playerId, teamId]));
  const existingIds = new Set(players.map(({ id }) => id));
  const manual = (auction?.players ?? []).filter(({ id, manualEntry }) => manualEntry && !existingIds.has(id));
  return players.concat(manual).map((player) => {
    const teamId = assignments.get(player.id);
    return teamId ? { ...player, teamId } : player;
  });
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

function placeholderPhoto(player) {
  // A stable hash spreads the placeholders across players and keeps each player's choice consistent.
  let hash = 2166136261;
  for (const character of String(player.id || player.name || '')) {
    hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  }
  return placeholderPhotos[(hash >>> 0) % placeholderPhotos.length];
}

export function playerPhoto(player, loading) {
  const path = safeLocalImage(player.image);
  const image = element('img', {
    attrs: { alt: path ? player.alt || `Photo of ${player.name}` : '', loading, decoding: 'async' },
  });
  let showingPlaceholder = !path;
  image.addEventListener('error', () => {
    if (showingPlaceholder) {
      image.replaceWith(element('p', { text: 'Photo unavailable', className: 'image-placeholder' }));
      return;
    }
    showingPlaceholder = true;
    image.alt = '';
    image.src = placeholderPhoto(player);
  });
  image.src = path || placeholderPhoto(player);
  return image;
}
