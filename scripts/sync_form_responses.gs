// Install in a standalone Google Apps Script project. See docs/player-intake-plan.md.
const ROSTER_URL = 'https://api.github.com/repos/PPL-Cricket-League/site/contents/data/players.json';
const RESPONSE_TAB = 'Form Responses 1';
const PUBLIC_PROFILE = 'Publish my cricket profile on the public PPL website';
const LEGACY_PERMISSION = 'You allow to collect the information in this form, may be used for planning the said tournament and displayed on relevant channels such as WhatsApp, web etc. Thanks';
const ROLES = new Set(['Allrounder', 'Batsman', 'Bowler', 'Team-player', 'Wicket-Keeper']);
const REGISTRATION_WEEKENDS = new Map([
  ['2027-01-16', '2027-01-17'],
  ['2027-01-23', '2027-01-24'],
  ['2027-01-30', '2027-01-31'],
  ['2027-02-06', '2027-02-07'],
  ['2027-02-13', '2027-02-14'],
  ['2027-02-20', '2027-02-21'],
  ['2027-02-27', '2027-02-28'],
]);
const STRENGTHS = new Set(['Inning-accumulator', 'Opening-bowler', 'Powerplay-destroyer']);
const CRIC_HEROES_PROFILE = /^https:\/\/(?:(?:[a-z0-9-]+\.)*cricheroes\.com\/player-profile\/[a-z0-9_/-]+|chshare\.link\/player\/[a-z0-9_-]+\/?)$/i;

function previewFormResponses() {
  syncFormResponses_(false);
}

function publishFormResponses() {
  syncFormResponses_(true);
}

function syncFormResponses_(publish) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const sheetId = properties.getProperty('PPL_SPREADSHEET_ID');
    const token = properties.getProperty('PPL_GITHUB_TOKEN');
    if (!sheetId || !token) throw new Error('Set PPL_SPREADSHEET_ID and PPL_GITHUB_TOKEN in Script properties.');
    const sheet = SpreadsheetApp.openById(sheetId).getSheetByName(RESPONSE_TAB);
    if (!sheet) throw new Error('Could not find the Form Responses 1 tab.');
    const file = githubRosterRequest_(ROSTER_URL + '?ref=main', token);
    if (file.encoding !== 'base64' || !file.sha) throw new Error('Unexpected roster response.');
    const saved = Utilities.newBlob(Utilities.base64Decode(file.content.replace(/\s/g, ''))).getDataAsString('UTF-8');
    const roster = JSON.parse(saved);
    const changes = mergeFormResponses_(sheet.getDataRange().getDisplayValues(), roster);
    console.log('%s: %s new public profiles, %s updated.', publish ? 'Publish' : 'Preview', changes.added, changes.updated);
    if (!publish || (!changes.added && !changes.updated)) return;
    const content = JSON.stringify(changes.roster, null, 2) + '\n';
    const result = githubRosterRequest_(ROSTER_URL, token, {
      message: 'Sync public player profiles',
      branch: 'main',
      sha: file.sha,
      content: Utilities.base64Encode(content, Utilities.Charset.UTF_8),
    });
    console.log('Published roster to main in commit %s.', result.commit.sha);
  } finally {
    lock.releaseLock();
  }
}

function githubRosterRequest_(url, token, payload) {
  const options = {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
    muteHttpExceptions: true,
    followRedirects: false,
  };
  if (payload) {
    options.method = 'put';
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }
  const result = UrlFetchApp.fetch(url, options);
  const status = result.getResponseCode();
  if (status !== 200) {
    const operation = payload ? 'write' : 'read';
    throw new Error('GitHub roster ' + operation + ' on main returned HTTP ' + status + '.');
  }
  return JSON.parse(result.getContentText());
}

function availabilityDate_(header) {
  const grid = /^Availability(?: for tentative match dates)? \[([^\]]+)\]$/i.exec(header);
  if (!grid) return null;

  const label = grid[1].trim();
  const longDate = /^(?:[a-z]+,? )?(\d{1,2}) ([a-z]+) (\d{4})$/i.exec(label);
  let date = label;
  if (longDate) {
    const months = 'January February March April May June July August September October November December'.split(' ');
    const monthLabel = longDate[2].toLowerCase();
    const month = months.findIndex(name => [name.toLowerCase(), name.slice(0, 3).toLowerCase()].includes(monthLabel)) + 1;
    if (!month) return null;
    date = `${longDate[3]}-${String(month).padStart(2, '0')}-${longDate[1].padStart(2, '0')}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

function nearestWeekendDay_(monthLabel, day, weekday) {
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  const month = months.indexOf(monthLabel.toLowerCase());
  if (month === -1) return null;
  const date = new Date(Date.UTC(2027, month, Number(day)));
  if (date.getUTCMonth() !== month) return null;

  // Pick the closest occurrence of the named weekday, at most three days away.
  const offset = (weekday - date.getUTCDay() + 10) % 7 - 3;
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function weekendAvailability_(value) {
  if (!value) return {};
  const selected = new Set();
  const options = value.split(/,\s*(?=[a-z]{3}[ -]\d)/i);
  for (const option of options) {
    const match = /^([a-z]{3})[ -](\d{1,2}),\s*Sat\s*&\s*([a-z]{3})[ -](\d{1,2}),\s*Sun$/i.exec(option.trim());
    if (!match) return {};
    const saturday = nearestWeekendDay_(match[1], match[2], 6);
    const sunday = nearestWeekendDay_(match[3], match[4], 0);
    if (!saturday || REGISTRATION_WEEKENDS.get(saturday) !== sunday) return {};
    selected.add(saturday);
    selected.add(sunday);
  }
  return Object.fromEntries([...REGISTRATION_WEEKENDS].flat().map(date =>
    [date, selected.has(date) ? 'weekend-selected' : 'weekend-not-selected']));
}

function updateAvailability_(player, row, dateColumns, percentage, weekends) {
  if (/^\d{1,3}(?:\.\d+)?%$/.test(percentage) && Number(percentage.slice(0, -1)) <= 100) {
    player.availabilityPercent = Number(percentage.slice(0, -1));
  } else if (/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(percentage)) {
    player.availabilityPercent = Math.round(Number(percentage) * 10000) / 100;
  }
  const fallback = weekendAvailability_(weekends);
  if (!dateColumns.size && !Object.keys(fallback).length) return;

  const answers = { ...player.availabilityByDate };
  const allowed = new Set(['available', 'unavailable', 'unsure']);
  for (const [date, answer] of Object.entries(fallback)) {
    if (!allowed.has(answers[date])) answers[date] = answer;
  }
  for (const [date, index] of dateColumns) {
    const answer = (row[index] || '').trim().toLowerCase();
    if (allowed.has(answer)) {
      answers[date] = answer;
    } else if (fallback[date]) {
      answers[date] = fallback[date];
    } else {
      delete answers[date];
    }
  }
  const entries = Object.keys(answers).sort().map(date => [date, answers[date]]);
  if (!entries.length) {
    delete player.availabilityByDate;
  } else if (JSON.stringify(entries) !== JSON.stringify(Object.entries(player.availabilityByDate || {}))) {
    player.availabilityByDate = Object.fromEntries(entries);
  }
}

function refreshCricketProfile_(player, read) {
  const role = read('Playing Role');
  // Older captain records store captaincy in the role field.
  if (player.role !== 'Captain' && ROLES.has(role)) player.role = role;
  const strength = read('Cricket Strength');
  if (STRENGTHS.has(strength)) player.proficiency = strength;
  const cricketLinks = new Set(read('Cricheros profile link').split(/\s+/)
    .map(word => word.replace(/^[<("'\u201c\u2018]+/u, '').split(/[?#]/, 1)[0].replace(/[>)"'\u201d\u2019.,!]+$/u, ''))
    .filter(url => CRIC_HEROES_PROFILE.test(url)));
  if (cricketLinks.size === 1) {
    const [cricketLink] = cricketLinks;
    player.cricHeroesUrl = cricketLink;
  }
}

function mergeFormResponses_(values, roster) {
  const [headers, ...rows] = values;
  const columns = new Map(headers.map((header, index) => [header.trim(), index]).filter(([header]) => header));
  if (columns.size !== headers.filter(header => header.trim()).length ||
      !columns.has('Timestamp') || !columns.has('Name')) {
    throw new Error('Check the response headers for unique columns, Timestamp, and Name.');
  }
  const cell = (row, column) => (row[columns.get(column)] || '').trim();
  const dateColumns = new Map();
  const ambiguousDates = new Set();
  for (const [header, index] of columns) {
    const date = availabilityDate_(header);
    if (!date) continue;
    if (dateColumns.has(date)) ambiguousDates.add(date);
    dateColumns.set(date, index);
  }
  for (const date of ambiguousDates) dateColumns.delete(date);
  const key = name => name.normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
  const playersByName = new Map();
  for (const [index, player] of roster.entries()) {
    const name = key(player.name);
    playersByName.set(name, playersByName.has(name) ? -1 : index);
  }
  const ids = new Set(roster.map(player => player.id));
  if (ids.size !== roster.length) throw new Error('The existing roster has duplicate player IDs.');
  let nextId = Math.max(0, ...Array.from(ids).map(id => Number(/^player-(\d+)$/.exec(id)?.[1] || 0))) + 1;
  const responses = rows.filter(row => cell(row, 'Timestamp'));
  const counts = new Map();
  for (const row of responses) {
    const name = key(cell(row, 'Name'));
    counts.set(name, (counts.get(name) || 0) + 1);
  }

  const merged = roster.slice();
  let added = 0;
  let updated = 0;
  for (const row of responses) {
    const name = cell(row, 'Name').replace(/\s+/g, ' ');
    const answer = cell(row, PUBLIC_PROFILE).toLowerCase();
    const legacy = cell(row, LEGACY_PERMISSION).toLowerCase();
    const publishProfile = (answer || legacy) === 'yes' && legacy !== 'no';
    const nameKey = key(name);
    if (!/^[\p{L}][\p{L}\p{M} .'’-]{0,79}$/u.test(name) || counts.get(nameKey) !== 1) continue;
    const index = playersByName.get(nameKey);
    if (index === -1 || (index !== undefined && roster[index].auctionOnly)) continue;
    const current = index === undefined ? null : roster[index];
    if (!current && !publishProfile) continue;
    const player = current ? { ...current } : { id: 'player-' + String(nextId++).padStart(2, '0'), name };
    updateAvailability_(player, row, dateColumns, cell(row, 'Availability'), cell(row, 'What weeks will you attend?'));
    if (publishProfile) {
      refreshCricketProfile_(player, column => cell(row, column));
    }
    if (!current) {
      merged.push(player);
      added++;
    } else if (Object.keys(player).length !== Object.keys(current).length ||
        Object.keys(player).some(field => player[field] !== current[field])) {
      merged[index] = player;
      updated++;
    }
  }
  return { roster: merged, added, updated };
}
