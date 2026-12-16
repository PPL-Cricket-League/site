// Install in a standalone Google Apps Script project. See docs/player-intake-plan.md.
const ROSTER_URL = 'https://api.github.com/repos/PPL-Cricket-League/site/contents/data/players.json';
const RESPONSE_TAB = 'Form Responses 1';
const PUBLIC_PROFILE = 'Publish my cricket profile on the public PPL website';
const LEGACY_PERMISSION = 'You allow to collect the information in this form, may be used for planning the said tournament and displayed on relevant channels such as WhatsApp, web etc. Thanks';
const ROLES = new Set(['Allrounder', 'Batsman', 'Bowler', 'Team-player', 'Wicket-Keeper']);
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

function mergeFormResponses_(values, roster) {
  const [headers, ...rows] = values;
  const columns = new Map(headers.map((header, index) => [header.trim(), index]).filter(([header]) => header));
  if (columns.size !== headers.filter(header => header.trim()).length ||
      !columns.has('Timestamp') || !columns.has('Name') ||
      (!columns.has(PUBLIC_PROFILE) && !columns.has(LEGACY_PERMISSION))) {
    throw new Error('Check the response headers and the public profile question.');
  }
  const cell = (row, column) => (row[columns.get(column)] || '').trim();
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
    if ((answer || legacy) !== 'yes' || legacy === 'no') continue;
    const nameKey = key(name);
    if (!/^[\p{L}][\p{L}\p{M} .'’-]{0,79}$/u.test(name) || counts.get(nameKey) !== 1) continue;
    const index = playersByName.get(nameKey);
    if (index === -1 || (index !== undefined && roster[index].auctionOnly)) continue;
    const current = index === undefined ? null : roster[index];
    const player = current ? { ...current } : { id: 'player-' + String(nextId++).padStart(2, '0'), name };
    const role = cell(row, 'Playing Role');
    // Older captain records store captaincy in the role field.
    if (player.role !== 'Captain' && ROLES.has(role)) player.role = role;
    const strength = cell(row, 'Cricket Strength');
    if (STRENGTHS.has(strength)) player.proficiency = strength;
    const cricketLinks = new Set(cell(row, 'Cricheros profile link').split(/\s+/)
      .map(word => word.replace(/^[<("'“‘]+/u, '').split(/[?#]/, 1)[0].replace(/[>)"'”’.,!]+$/u, ''))
      .filter(url => CRIC_HEROES_PROFILE.test(url)));
    if (cricketLinks.size === 1) {
      const [cricketLink] = cricketLinks;
      player.cricHeroesUrl = cricketLink;
    }
    const availability = cell(row, 'Availability');
    if (/^\d{1,3}(?:\.\d+)?%$/.test(availability) && Number(availability.slice(0, -1)) <= 100) {
      player.availabilityPercent = Number(availability.slice(0, -1));
    } else if (/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(availability)) {
      player.availabilityPercent = Math.round(Number(availability) * 10000) / 100;
    }
    if (!current) {
      merged.push(player);
      added++;
    } else if (Object.keys(player).some(field => player[field] !== current[field])) {
      merged[index] = player;
      updated++;
    }
  }
  return { roster: merged, added, updated };
}
