import { element } from './site.js';

const percentFormat = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 2 });
const cricketDetails = {
  role: {
    allrounder: ['All-rounder', 'M4 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0m1-3 6 6M8 4v8'],
    batsman: ['Batsman', 'm4 12 1 1 5-5-2-2-5 5 1 1 1 1m5-5 3-3-2-2-3 3'],
    bowler: ['Bowler', 'M4 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0m1-3 6 6'],
    captain: ['Captain', 'M4 14V3m0 1c3-3 5 3 8 0v5c-3 3-5-3-8 0'],
    teamplayer: ['Team player', 'M2 13v-1a3 3 0 0 1 6 0v1m2-4a3 3 0 0 1 4 3v1M3 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m7-2a2 2 0 1 1 0 4'],
    wicketkeeper: ['Wicketkeeper', 'M4 9V4a1 1 0 0 1 2 0v3-4a1 1 0 0 1 2 0v4-3a1 1 0 0 1 2 0v4l1-2a1 1 0 0 1 2 1l-1 4a4 4 0 0 1-7 2L3 10a1 1 0 0 1 1-1Z'],
  },
  proficiency: {
    inningaccumulator: ['Inning accumulator', 'M3 13h10M5 10V8m3 2V5m3 5V3'],
    openingbowler: ['Opening bowler', 'M5 5v8m3-8v8m3-8v8M4 4h8M2 8h1'],
    powerplaydestroyer: ['Powerplay destroyer', 'm9 2-5 7h4l-1 5 5-7H8l1-5Z'],
  },
};

export function isAvailabilityPercent(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

export function availabilitySummary(players) {
  const reported = players.map(({ availabilityPercent }) => availabilityPercent).filter(isAvailabilityPercent);
  const average = reported.length ? reported.reduce((sum, percent) => sum + percent, 0) / reported.length : null;
  return {
    reportedCount: reported.length,
    average,
    probablePool: average === null && players.length > 0 ? null : Math.round(players.length * (average ?? 0) / 100),
  };
}

export function formatAvailability(value) {
  return isAvailabilityPercent(value) ? percentFormat.format(value / 100) : null;
}

export function cricketDetail(kind, value) {
  const label = typeof value === 'string' ? value.trim() : '';
  const key = label.toLowerCase().replace(/[^a-z0-9]/g, '');
  const known = Object.hasOwn(cricketDetails[kind], key) ? cricketDetails[kind][key] : null;
  return known || [label];
}

export function cricketBreakdown(players, kind) {
  const counts = new Map();
  for (const player of players) {
    const [label] = cricketDetail(kind, player[kind]);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const ranked = [...counts].filter(([label]) => label)
    .sort(([first, firstCount], [second, secondCount]) => secondCount - firstCount || first.localeCompare(second));
  if (counts.has('') || !ranked.length) ranked.push(['', counts.get('') ?? 0]);
  return ranked;
}

export function cricHeroesBadges(player) {
  if (!Array.isArray(player.cricHeroesBadges)) return [];
  const labels = player.cricHeroesBadges
    .filter((value) => typeof value === 'string')
    .map((value) => value.trim()).filter(Boolean);
  return [...new Set(labels)];
}

export function cricHeroesBadgeList(player) {
  const labels = cricHeroesBadges(player);
  if (!labels.length) return null;
  const list = element('ul', { className: 'cricheroes-badges', attrs: { 'aria-label': 'CricHeroes badges', role: 'list' } });
  list.append(...labels.map((text) => element('li', { className: 'cricheroes-badge', text })));
  return list;
}

export function cricketBadge(kind, value) {
  const [label, drawing] = cricketDetail(kind, value);
  const badge = element('span', { className: 'cricket-badge' });
  if (drawing) {
    const svgNamespace = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(svgNamespace, 'svg');
    icon.setAttribute('viewBox', '0 0 16 16');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNamespace, 'path');
    path.setAttribute('d', drawing);
    icon.append(path);
    badge.append(icon);
  }
  badge.append(label);
  return badge;
}
