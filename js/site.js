const tournamentUrl = new URL('../data/tournament.json', import.meta.url);
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});
const weekdayFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  timeZone: 'UTC',
});
const timeFormat = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'UTC',
});

export async function loadTournament() {
  // Fixture times can change between page visits.
  const response = await fetch(tournamentUrl, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Tournament data returned HTTP ${response.status}`);
  }
  return response.json();
}

// Keep data values as text. Set only attributes chosen by the page module.
export function element(tag, { text, className, attrs = {} } = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = String(text);
  if (className) node.className = className;
  for (const [name, value] of Object.entries(attrs)) {
    if (value != null) node.setAttribute(name, String(value));
  }
  return node;
}

function parseCalendarDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime()) || value.toISOString().slice(0, 10) !== date) return null;
  return value;
}

export function formatDate(date) {
  const value = parseCalendarDate(date);
  return value ? dateFormat.format(value) : 'TBD';
}

export function formatWeekday(date) {
  const value = parseCalendarDate(date);
  return value ? weekdayFormat.format(value) : 'TBD';
}

export function formatTime(time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'TBD';
  return timeFormat.format(new Date(`2000-01-01T${time}:00Z`));
}

export function statusLabel(status) {
  const labels = {
    tbd: 'To be announced',
    tentative: 'Tentative',
    scheduled: 'To be played',
    completed: 'Completed',
    postponed: 'Postponed',
    abandoned: 'Abandoned',
  };
  return Object.hasOwn(labels, status) ? labels[status] : 'TBD';
}

export function teamName(teams, participant) {
  return teams.find(({ id }) => id === participant?.teamId)?.name || participant?.qualifier || 'TBD';
}

export function matchTitle(teams, match) {
  return `${teamName(teams, match.home)} vs ${teamName(teams, match.away)}`;
}

export function tournamentClock(timeZone, instant = new Date()) {
  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  };
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat('en', { ...options, timeZone: timeZone || undefined });
  } catch {
    formatter = new Intl.DateTimeFormat('en', options);
  }
  const fields = formatter.formatToParts(instant).map(({ type, value }) => [type, value]);
  const { year, month, day, hour, minute, second } = Object.fromEntries(fields);
  return { date: `${year}-${month}-${day}`, time: `${hour}:${minute}`, second };
}

export function completedMatches(matches, timeZone) {
  const completed = matches.filter(({ status, result }) => status === 'completed' && result?.summary);
  // When dates are unavailable, the later entry supplies the first result.
  return completed.reverse().sort((first, second) => completedTime(second, timeZone) - completedTime(first, timeZone));
}

function completedTime({ completedAt, date, time }, timeZone) {
  const instant = new Date(completedAt ?? NaN);
  if (Number.isNaN(instant.getTime())) return Date.parse(`${date}T${time || '00:00'}:00Z`) || 0;
  // Compare the completion timestamp and fixture fallback in the same wall-clock zone.
  const clock = tournamentClock(timeZone, instant);
  return Date.parse(`${clock.date}T${clock.time}:${clock.second}Z`) + instant.getUTCMilliseconds();
}

export function safeLocalImage(path) {
  if (typeof path !== 'string') return null;
  let decoded;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return null;
  }
  if (!decoded.startsWith('images/') || /[\\?#:\u0000-\u001f\u007f]/.test(decoded)) return null;
  if (decoded.split('/').some((part) => !part || part === '.' || part === '..')) return null;
  return path;
}
