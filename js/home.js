import { completedMatches, element, formatDate, formatTime, loadTournament, matchTitle, tournamentClock } from './site.js?v=20261208-2';
import { renderOrganisers } from './organiser-list.js';

const deadlineFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' });

function nextMatch(matches, timeZone) {
  const now = tournamentClock(timeZone);
  return matches
    .filter(({ status, date, time }) => ['tentative', 'scheduled'].includes(status) && formatDate(date) !== 'TBD'
      && (date > now.date || (date === now.date && (!time || time >= now.time))))
    .sort((first, second) => `${first.date}T${first.time || '24:00'}`
      .localeCompare(`${second.date}T${second.time || '24:00'}`))[0];
}

function announceLink(maybeUrl) {
  try {
    const url = new URL(maybeUrl, document.baseURI);
    const relative = /^[\w-]+\.html(?:#[\w-]+)?$/.test(maybeUrl);
    if (relative || url.protocol === 'https:') return url.href;
  } catch {
    // The announcement is still shown when the optional link is invalid.
  }
  return null;
}

function renderAnnouncements(announcements) {
  if (!announcements.length) return;
  const list = element('div', { className: 'notice-list' });
  for (const { title, text, date, deadline, link } of announcements) {
    const article = element('article', { className: 'card' });
    article.append(element('h3', { text: title }));
    if (deadline && formatDate(deadline) !== 'TBD') {
      const badge = element('p', { text: 'By ', className: 'announcement-deadline' });
      badge.append(element('time', { text: deadlineFormat.format(new Date(deadline)), attrs: { datetime: deadline } }));
      article.append(badge);
    }
    if (date && formatDate(date) !== 'TBD') {
      article.append(element('time', { text: formatDate(date), className: 'muted', attrs: { datetime: date } }));
    }
    if (text) article.append(element('p', { text }));
    if (link?.label && link.url) {
      const href = announceLink(link.url);
      if (href) article.append(element('a', { text: link.label, className: 'text-link', attrs: { href } }));
    }
    list.append(article);
  }
  document.getElementById('announcements').replaceChildren(list);
}

function renderMatch(titleId, detailId, title, detail) {
  document.getElementById(titleId).textContent = title;
  const detailElement = document.getElementById(detailId);
  detailElement.textContent = detail;
  detailElement.hidden = !detail;
}

try {
  const tournament = await loadTournament();
  const { name, stage, announcements, matches } = tournament;
  document.getElementById('tournament-name').textContent = name;
  document.getElementById('tournament-stage').textContent = stage;
  renderAnnouncements(announcements);

  const next = nextMatch(matches, tournament.timeZone);
  if (next) {
    const reporting = next.reportingTime && `Report ${formatTime(next.reportingTime)}`;
    const start = next.time && `Start ${[formatTime(next.time), tournament.timeZone].filter(Boolean).join(' ')}`;
    const details = [next.status === 'tentative' ? 'Tentative' : null, formatDate(next.date), reporting, start, next.venue].filter(Boolean);
    renderMatch('next-match', 'next-match-detail', matchTitle(tournament.teams, next), details.join(' · '));
  } else if (matches.some(({ date }) => date)) {
    document.getElementById('next-match').textContent = 'No upcoming match is listed.';
  }

  const [latest] = completedMatches(matches, tournament.timeZone);
  if (latest) {
    renderMatch('latest-result', 'latest-result-detail', matchTitle(tournament.teams, latest), latest.result.summary);
  }
  await renderOrganisers(document.getElementById('organisers'), tournament);
} catch (error) {
  console.error(error);
  document.getElementById('data-notice').hidden = false;
}
