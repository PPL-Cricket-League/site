import { element } from './site.js';
import { cricketBadge, cricketDetail, formatAvailability, isAvailabilityPercent } from './player-details.js';
import { loadRoster, playerPhoto, playerProfileUrl } from './roster.js';

function participantMetric(label, value) {
  const metric = element('div', { className: 'participant-metric' });
  metric.append(element('dt', { text: label }), element('dd', { text: value }));
  return metric;
}

function categoryRow(label, total, count) {
  const row = element('tr');
  const heading = element('th', { attrs: { scope: 'row' } });
  const cell = element('td');
  const measure = element('div', { className: 'participant-count' });
  const share = total ? count / total : 0;
  measure.append(
    element('span', { className: 'participant-count-bar', attrs: { 'aria-hidden': 'true', style: `--share: ${share * 100}%` } }),
    element('span', { text: count }),
  );
  heading.append(label);
  cell.append(measure);
  row.append(heading, cell);
  return row;
}

function renderBreakdown(players, kind, tableId, missingLabel) {
  const counts = new Map();
  for (const player of players) {
    const [label] = cricketDetail(kind, player[kind]);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const ranked = [...counts].filter(([label]) => label)
    .sort(([first, firstCount], [second, secondCount]) => secondCount - firstCount || first.localeCompare(second));
  const rows = ranked.map(([label, count]) => categoryRow(cricketBadge(kind, label), players.length, count));
  if (counts.has('') || !rows.length) {
    rows.push(categoryRow(missingLabel, players.length, counts.get('') ?? 0));
  }
  document.getElementById(tableId).replaceChildren(...rows);
}

function renderSummary(players) {
  const reported = players.map(({ availabilityPercent }) => availabilityPercent).filter(isAvailabilityPercent);
  const average = reported.length ? reported.reduce((sum, percent) => sum + percent, 0) / reported.length : null;
  const probablePool = average === null && players.length > 0
    ? 'Not recorded'
    : Math.round(players.length * (average ?? 0) / 100);
  document.getElementById('player-summary-metrics').replaceChildren(
    participantMetric('Participants listed', players.length),
    participantMetric('Probable pool size', probablePool),
    participantMetric(`Average availability (${reported.length} reported)`, formatAvailability(average) ?? 'Not recorded'),
  );
  renderBreakdown(players, 'role', 'player-summary-roles', 'Role not recorded');
  renderBreakdown(players, 'proficiency', 'player-summary-strengths', 'Strength not recorded');
  document.getElementById('players-summary').hidden = false;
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
  const badges = element('div', { className: 'player-cricket-details' });
  for (const kind of ['role', 'proficiency']) {
    if (cricketDetail(kind, player[kind])[0]) badges.append(cricketBadge(kind, player[kind]));
  }
  if (badges.childElementCount) details.append(badges);
  identity.append(photo, details);
  heading.append(identity);

  const availability = formatAvailability(player.availabilityPercent);
  row.append(heading, element('td', { text: availability ?? 'Not recorded', className: availability ? undefined : 'muted' }));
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
  renderSummary(players);
} catch (error) {
  console.error(error);
  message.textContent = 'The player directory could not load. Refresh the page to try again.';
}
