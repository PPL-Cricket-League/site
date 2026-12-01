import { element } from './site.js';
import { loadRoster, playerPhoto } from './roster.js';

const title = document.getElementById('player-name');
const message = document.getElementById('profile-message');
const content = document.getElementById('profile-content');

function cricHeroesLink(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const trustedHost = url.hostname === 'cricheroes.com' || url.hostname.endsWith('.cricheroes.com');
    if (url.protocol === 'https:' && trustedHost && !url.username && !url.password) return url.href;
  } catch {
    // An optional link may be missing or invalid.
  }
  return null;
}

function facts(entries) {
  const details = element('dl', { className: 'profile-facts' });
  for (const [label, value] of entries) {
    const row = element('div');
    row.append(element('dt', { text: label }), element('dd', { text: value }));
    details.append(row);
  }
  return details;
}

function renderPlayer(player, teamName) {
  title.textContent = player.name;
  document.title = `${player.name} | Pratistha Premiere leaugue`;
  const summary = element('div', { className: 'card profile-summary' });
  const portrait = element('div', { className: 'profile-portrait' });
  portrait.append(playerPhoto(player));
  const overview = element('div', { className: 'profile-overview' });
  const details = [
    ['Team', teamName], ['Role', player.role], ['Strengths', player.proficiency],
    ['Batting style', player.battingStyle], ['Bowling style', player.bowlingStyle],
  ];
  overview.append(facts(details.filter(([, value]) => value)));
  const href = cricHeroesLink(player.cricHeroesUrl);
  if (href) overview.append(element('a', { text: 'View CricHeroes profile', className: 'text-link', attrs: { href } }));
  summary.append(portrait, overview);

  const stats = element('section', { className: 'card profile-stats' });
  stats.append(element('h2', { text: 'Fifth-edition stats' }));
  const counts = [
    ['Matches played', player.stats?.matches],
    ['Runs scored', player.stats?.runs],
    ['Wickets taken', player.stats?.wickets],
  ];
  const recorded = counts.filter(([, value]) => Number.isInteger(value) && value >= 0);
  stats.append(recorded.length ? facts(recorded) : element('p', { className: 'muted', text: 'Stats are yet to be recorded.' }));

  content.replaceChildren(summary, stats);
  message.hidden = true;
}

const id = new URLSearchParams(window.location.search).get('id');
try {
  const { teams, players } = id ? await loadRoster() : { teams: [], players: [] };
  const player = players.find((entry) => entry.id === id);
  if (player) {
    const team = teams.find((entry) => entry.id === player.teamId);
    renderPlayer(player, team?.name ?? 'Team to be announced');
  } else {
    message.textContent = 'Player profile not found. Choose a player from Teams and players.';
  }
} catch (error) {
  console.error(error);
  message.textContent = 'The player profile could not load. Refresh the page to try again.';
}
