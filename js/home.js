import { completedMatches, element, formatDate, formatTime, loadTournament, matchTitle, tournamentClock } from './site.js?v=20261208-2';
import { renderOrganisers } from './organiser-list.js?v=manual-organisers';
import { matchupLabel } from './team-labels.js';

const announcementDateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' });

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

function announcementCard(announcement, timeZone, heading = 'h3') {
  const { title, text, date, time, venue, deadline, deadlineLabel, featured, link } = announcement;
  const zone = timeZone === 'Asia/Kolkata' ? 'IST' : timeZone;
  const article = element('article', { className: featured ? 'card announcement-featured' : 'card' });
  article.append(element(heading, { text: title }));
  if (date && formatDate(date) !== 'TBD') {
    article.append(element('time', {
      text: featured ? announcementDateFormat.format(new Date(date)) : formatDate(date),
      className: featured ? 'announcement-event-date' : 'muted',
      attrs: { datetime: date },
    }));
  }
  const start = formatTime(time);
  const details = element('dl', { className: 'announcement-event-details' });
  for (const [label, value] of [
    ['Planned start', start === 'TBD' ? null : element('time', {
      text: [start, zone].filter(Boolean).join(' '), attrs: { datetime: time },
    })],
    ['Venue', venue],
  ]) {
    if (!value) continue;
    const detail = element('div');
    const description = element('dd');
    description.append(value);
    detail.append(element('dt', { text: label }), description);
    details.append(detail);
  }
  if (details.childElementCount) article.append(details);
  if (text) article.append(element('p', { text }));
  if (deadline && formatDate(deadline) !== 'TBD') {
    const due = element('p', { text: `${deadlineLabel || 'By'} `, className: 'announcement-deadline' });
    due.append(element('time', {
      text: announcementDateFormat.format(new Date(deadline)), attrs: { datetime: deadline },
    }));
    article.append(due);
  }
  const href = link?.label && link.url && announceLink(link.url);
  if (href) article.append(element('a', { text: link.label, className: featured ? 'button' : 'text-link', attrs: { href } }));
  return article;
}

function renderAnnouncements(announcements, timeZone) {
  const featured = announcements.find(announcement => announcement.featured);
  if (featured) {
    const spotlight = document.getElementById('featured-announcement');
    spotlight.replaceChildren(announcementCard(featured, timeZone, 'h2'));
    spotlight.hidden = false;
  }
  const remaining = announcements.filter(announcement => announcement !== featured);
  if (!remaining.length) {
    document.getElementById('home-announcements').hidden = true;
    return;
  }
  const list = element('div', { className: 'notice-list' });
  list.append(...remaining.map(announcement => announcementCard(announcement, timeZone)));
  document.getElementById('announcements').replaceChildren(list);
}

function renderMatch(titleId, detailId, title, detail) {
  document.getElementById(titleId).replaceChildren(title);
  const detailElement = document.getElementById(detailId);
  detailElement.textContent = detail;
  detailElement.hidden = !detail;
}

try {
  const tournament = await loadTournament();
  const { name, announcements, matches } = tournament;
  document.getElementById('tournament-name').textContent = name;
  renderAnnouncements(announcements, tournament.timeZone);

  const next = nextMatch(matches, tournament.timeZone);
  if (next) {
    const zone = tournament.timeZone === 'Asia/Kolkata' ? 'IST' : tournament.timeZone;
    const reporting = next.reportingTime && `Report ${formatTime(next.reportingTime)}`;
    const start = next.time && `Start ${[formatTime(next.time), zone].filter(Boolean).join(' ')}`;
    const status = next.status === 'tentative' ? next.statusNote || 'Tentative' : null;
    const date = document.getElementById('next-match-date');
    date.dateTime = next.date;
    date.textContent = announcementDateFormat.format(new Date(next.date));
    date.hidden = false;
    const note = document.getElementById('next-match-status');
    note.textContent = status || '';
    note.hidden = !status;
    const details = [start, reporting, next.venue].filter(Boolean);
    renderMatch('next-match', 'next-match-detail', matchupLabel(tournament.teams, next), details.join(' · '));
    if (next.id) document.getElementById('next-match-link').href = `schedule.html#${encodeURIComponent(next.id)}`;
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
