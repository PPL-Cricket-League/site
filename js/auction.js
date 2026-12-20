import { auctionRequest, auctionResultsUrl, SPECTATOR_REFRESH_MS } from './auction-api.js?v=final-results';
import { availabilitySummary, formatAvailability } from './player-details.js?v=manual-roster';
import { playerProfileUrl } from './roster.js?v=manual-roster';
import { element } from './site.js';

const get = (id) => document.getElementById(id);
const controls = get('auction-controls');
const loginForm = get('auction-login');
const manualPlayer = get('auction-manual-player');
const manualForm = get('auction-player-form');
const contactPanel = get('auction-selected-contact');
const contactForm = get('auction-selected-contact-form');
const contactMessage = get('auction-selected-contact-status');
const contactEmail = get('auction-selected-email');
const contactPhone = get('auction-selected-phone');
const status = get('auction-status');
const viewership = get('auction-viewership');
const organiserPanel = get('auction-organiser');
const archiveUrl = await auctionResultsUrl().catch(() => null);
const organiserView = !archiveUrl && (new URLSearchParams(window.location.search).get('view') === 'organiser'
  || window.location.hash === '#auction-organiser');
const format = new Intl.NumberFormat('en-IN');
const points = (value) => `${format.format(value)} pts`;
const phaseLabels = { ready: 'Auction has not opened', open: 'Auction is live', closed: 'Auction complete' };
let state;
let snapshot;
let token;
let busy = false;
let chosenPlayer = '';
let duplicateNames = new Set();
let pollTimer;
let contactPlayer;
let contactRequest = 0;

function viewerSession() {
  const id = crypto.randomUUID();
  try {
    const saved = sessionStorage.getItem('ppl5-auction-viewer');
    if (saved) return saved;
    sessionStorage.setItem('ppl5-auction-viewer', id);
  } catch {
    // A fresh identifier can still hold this tab's seat when storage is unavailable.
  }
  return id;
}

const viewer = organiserView || archiveUrl ? undefined : viewerSession();
if (archiveUrl) get('auction-view-link').hidden = true;

if (organiserView) {
  get('auction-title').textContent = 'Auction organiser';
  const link = get('auction-view-link');
  link.href = 'auction.html';
  link.textContent = 'Spectator view';
  organiserPanel.hidden = false;
  organiserPanel.open = true;
}

function nameKey(name) {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function playerReference(player) {
  return player.manualEntry ? player.id.slice(0, 15) : player.id;
}

function setStatus(text) {
  if (status.textContent !== text) status.textContent = text;
}

function showViewership(audience) {
  viewership.hidden = !audience;
  const text = audience ? `${format.format(audience.count)} of ${format.format(audience.limit)} live spectator seats in use` : '';
  if (viewership.textContent !== text) viewership.textContent = text;
}

function playerLink(player) {
  const link = element('a', { text: player.name, className: 'text-link', attrs: { href: playerProfileUrl(player.id) } });
  if (!duplicateNames.has(nameKey(player.name))) return link;
  const identified = document.createDocumentFragment();
  identified.append(link, element('span', {
    text: `Same name · ${playerReference(player)}`, className: 'auction-name-alert',
  }));
  return identified;
}

function report(text) {
  const notice = get('auction-admin-message');
  notice.textContent = text;
  notice.hidden = !text;
}

async function showPlayerContacts(playerId) {
  contactPanel.hidden = !token || !playerId;
  if (contactPanel.hidden) {
    contactPlayer = undefined;
    contactRequest++;
    contactForm.reset();
    contactMessage.textContent = '';
    return;
  }
  if (contactPlayer === playerId) return;
  contactPlayer = playerId;
  const request = ++contactRequest;
  const session = token;
  const fields = contactForm.querySelector('fieldset');
  contactForm.reset();
  contactMessage.textContent = 'Loading private contact details…';
  fields.disabled = true;
  try {
    const details = await auctionRequest(`/organiser/contacts?${new URLSearchParams({ playerId })}`, { token: session });
    if (request !== contactRequest || token !== session) return;
    contactEmail.value = details.email ?? '';
    contactPhone.value = details.phone ?? '';
    contactMessage.textContent = details.email && details.phone ? '' : 'Enter the missing contact details to identify this player.';
  } catch (error) {
    if (request === contactRequest && token === session) contactMessage.textContent = error.message;
  } finally {
    if (request === contactRequest && token === session) fields.disabled = false;
  }
}

function statRow(symbol, label, value) {
  const pair = element('div');
  const term = element('dt');
  term.append(element('span', { text: symbol, className: 'auction-stat-icon', attrs: { 'aria-hidden': 'true' } }), label);
  pair.append(term, element('dd', { text: value }));
  return pair;
}

function teamCard(team, players, active, phase) {
  const leading = active?.leader?.teamId === team.id;
  const latest = active?.bids.findLast((bid) => bid.teamId === team.id);
  const card = element('article', { className: leading ? 'auction-team-card auction-team-leading' : 'auction-team-card' });
  const header = element('header', { className: 'auction-team-header' });
  const purse = element('dl', { className: 'auction-team-purse' });
  purse.append(statRow('◉', 'Purse', points(team.purse)));
  header.append(element('h3', { text: team.name }), purse);
  const facts = element('dl');
  const { average, probablePool } = availabilitySummary(players);
  if (phase !== 'closed') facts.append(statRow('↑', 'Bid cap', points(team.bidCap)));
  facts.append(
    statRow('▦', 'Squad', team.squadSize),
    statRow('%', 'Probable pool', probablePool === null ? '—' : probablePool),
    statRow('≈', 'Average availability', formatAvailability(average) ?? '—'),
  );
  if (active) {
    facts.append(statRow('↗', 'Current bid', latest ? `${points(latest.amount)}${leading ? ' · leading' : ''}` : 'No bid'));
  }
  facts.className = 'auction-team-stats';
  card.append(header, facts);
  if (phase === 'closed') {
    const list = element('ul', { className: 'auction-final-squad' });
    for (const player of players) {
      const item = element('li');
      item.append(playerLink(player));
      list.append(item);
    }
    card.append(list);
  }
  return card;
}

function outcomeBadge(status) {
  const icon = { Sold: '✓', Unsold: '–', Released: '↩' }[status];
  const badge = element('span', { className: 'auction-outcome' });
  badge.append(element('span', {
    text: icon,
    className: `auction-outcome-icon auction-outcome-${status.toLowerCase()}`,
    attrs: { 'aria-hidden': 'true' },
  }), status);
  return badge;
}

function historyTable(outcomes, players, names, label) {
  const scroll = element('div', {
    className: 'table-scroll', attrs: { tabindex: '0', role: 'region', 'aria-label': label },
  });
  const table = element('table');
  const head = element('thead');
  const headings = element('tr');
  for (const label of ['Player', 'Status', 'Team', 'Price / refund']) {
    headings.append(element('th', { text: label, attrs: { scope: 'col' } }));
  }
  head.append(headings);
  const body = element('tbody');
  for (const { playerId, teamId, amount, status } of outcomes) {
    const row = element('tr', { className: status === 'Released' ? 'auction-history-release' : undefined });
    const player = element('th', { attrs: { scope: 'row' } });
    player.append(playerLink(players.get(playerId)));
    const outcome = element('td');
    outcome.append(outcomeBadge(status));
    row.append(player, outcome, element('td', { text: names.get(teamId) ?? '—' }),
      element('td', { text: teamId ? points(amount) : '—' }));
    body.append(row);
  }
  table.append(head, body);
  scroll.append(table);
  return scroll;
}

function renderHistory(players, names) {
  const history = get('auction-history');
  const lastRecorded = state.sales.findIndex(({ playerId }) => playerId === state.history?.lastRecordedSaleId);
  const split = lastRecorded === -1 ? state.sales.length : lastRecorded + 1;
  const sales = state.sales.map((sale) => ({ ...sale, status: 'Sold' }));
  const recorded = sales.slice(0, split);
  const recordedIds = new Set(recorded.map(({ playerId }) => playerId));
  const releases = (state.releases ?? []).map((release) => ({ ...release, status: 'Released' }));
  const unsold = Object.keys(state.unsold)
    .filter((playerId) => playerId !== state.active?.playerId)
    .map((playerId) => ({ playerId, status: 'Unsold' }));
  const outcomes = [
    ...recorded.flatMap((sale) => [...releases.filter((release) => release.beforeSalePlayerId === sale.playerId), sale]).reverse(),
    ...releases.filter(({ beforeSalePlayerId }) => !recordedIds.has(beforeSalePlayerId)).reverse(),
    ...unsold,
  ];
  if (!outcomes.length) {
    history.replaceChildren(element('p', { className: 'empty-state', text: 'Sold and unsold players will appear here.' }));
    return;
  }
  const reconciled = sales.slice(split).sort((first, second) =>
    second.amount - first.amount || players.get(first.playerId).name.localeCompare(players.get(second.playerId).name));
  const recordedTable = historyTable(outcomes, players, names, 'Recorded auction events');
  if (!reconciled.length) {
    history.replaceChildren(recordedTable);
    return;
  }
  const reconciledSection = element('section', { className: 'auction-reconciled', attrs: { 'aria-labelledby': 'reconciled-heading' } });
  reconciledSection.append(
    element('h3', { text: 'Reconciled sales', attrs: { id: 'reconciled-heading' } }),
    element('p', { className: 'muted', text: 'Added after the auction. Shown highest price first because the sale order was not recorded.' }),
    historyTable(reconciled, players, names, 'Reconciled auction sales'),
  );
  history.replaceChildren(
    element('h3', { text: 'Recorded auction events' }),
    element('p', { className: 'muted', text: 'Shown in reverse auction order where known.' }),
    recordedTable,
    reconciledSection,
  );
}

function renderPublic() {
  const { active, phase, teams } = state;
  const names = new Map(teams.map((team) => [team.id, team.name]));
  const players = new Map(state.players.map((player) => [player.id, player]));
  const playerPanel = get('auction-player');
  const leadingPanel = get('auction-leading');
  get('auction-live').hidden = phase !== 'open';
  if (active) {
    const name = element('p', { className: 'auction-player-name' });
    name.append(playerLink(players.get(active.playerId)));
    playerPanel.replaceChildren(name);
    leadingPanel.replaceChildren(
      element('p', { text: active.leader ? `Highest bid · ${names.get(active.leader.teamId)}` : 'Opening bid' }),
      element('p', { text: points(active.leader?.amount ?? active.nextBid), className: 'auction-price' }),
    );
    if (active.leader) leadingPanel.append(element('p', { text: `Next bid · ${points(active.nextBid)}` }));
  } else {
    playerPanel.replaceChildren(element('p', { text: 'Waiting for the organiser to select a player.' }));
    leadingPanel.replaceChildren();
  }
  const owner = new Map(state.sales.map((sale) => [sale.playerId, sale.teamId]));
  get('auction-teams-section').hidden = false;
  get('auction-squad-note').textContent =
    `Minimum squad size is ${state.minimumSquad} including the captain. The probable pool is the squad size multiplied by average reported availability, rounded to the nearest player.`;
  get('auction-teams').replaceChildren(...teams.map((team) => teamCard(
    team, state.players.filter((player) => (owner.get(player.id) ?? player.teamId) === team.id), active, phase,
  )));
  get('auction-history-section').hidden = false;
  renderHistory(players, names);
}

function actionButton(label, action, { target, disabled = false, reason, confirm } = {}) {
  const button = element('button', {
    text: label, className: 'button button-outline',
    attrs: { type: 'button', id: `action-${action}${target ? `-${target}` : ''}`, title: reason },
  });
  button.disabled = disabled || busy;
  button.addEventListener('click', () => {
    if (!confirm || window.confirm(confirm)) void act(action, target);
  });
  return button;
}

function renderControls() {
  loginForm.hidden = Boolean(token);
  controls.hidden = !token;
  manualPlayer.hidden = !token || !state || state.phase === 'closed';
  manualForm.querySelector('fieldset').disabled = busy;
  const contactId = state?.active?.playerId || (state?.available.includes(chosenPlayer) ? chosenPlayer : undefined);
  void showPlayerContacts(state?.phase === 'open' ? contactId : undefined);
  if (!token || !state) return;
  const focused = document.activeElement?.id;
  const { active, phase } = state;
  const actions = element('div', { className: 'auction-actions' });
  const content = [];
  if (phase === 'ready') {
    if (state.poolShortfall) {
      content.push(element('p', {
        text: `Add ${state.poolShortfall} more eligible player(s) before opening the auction.`, className: 'notice',
      }));
    }
    if (state.fundingShortfall) {
      content.push(element('p', { text: 'The starting purse must cover the minimum squad at the opening price.', className: 'notice' }));
    }
    actions.append(actionButton('Open auction', 'open', { disabled: state.poolShortfall > 0 || state.fundingShortfall }));
  } else if (phase === 'closed') {
    actions.append(actionButton('Reopen auction', 'reopen'));
  } else if (active) {
    for (const team of state.teams) {
      const reason = active.bidBlocks[team.id];
      actions.append(actionButton(`${team.name} · Bid ${points(active.nextBid)}`, 'bid', {
        target: team.id, disabled: Boolean(reason), reason,
      }));
    }
    const lotActions = element('div', { className: 'auction-actions' });
    lotActions.append(
      actionButton('Mark sold', 'sold', { disabled: !active.leader }),
      actionButton('Mark unsold', 'unsold', { disabled: Boolean(active.leader) }),
      actionButton('Undo last bid', 'undo-bid', { disabled: !active.leader }),
    );
    content.push(actions, lotActions);
  } else {
    const form = element('form', { className: 'auction-actions' });
    const select = element('select', { attrs: { id: 'auction-nominee', required: '' } });
    const placeholder = element('option', { text: 'Choose a player', attrs: { value: '' } });
    const available = new Set(state.available);
    const players = state.players.filter((player) => available.has(player.id)).sort((a, b) => a.name.localeCompare(b.name));
    select.append(placeholder);
    for (const player of players) {
      const duplicate = duplicateNames.has(nameKey(player.name));
      const reference = duplicate
        ? `Same name · ${playerReference(player)}`
        : player.manualEntry ? formatAvailability(player.availabilityPercent) : player.id;
      const label = `${player.name} · ${reference}${state.unsold[player.id] ? ' · Unsold' : ''}`;
      select.append(element('option', { text: label, attrs: { value: player.id } }));
    }
    select.value = available.has(chosenPlayer) ? chosenPlayer : '';
    select.disabled = busy || !players.length;
    select.addEventListener('change', () => {
      chosenPlayer = select.value;
      void showPlayerContacts(chosenPlayer);
    });
    const submit = element('button', { text: 'Start bidding', className: 'button button-outline', attrs: { type: 'submit' } });
    submit.disabled = busy || !players.length;
    form.append(element('label', { text: 'Next player', attrs: { for: select.id } }), select, submit);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (select.value) void act('nominate', select.value);
    });
    content.push(form);
    actions.append(
      actionButton('Reverse latest sale', 'undo-sale', {
        disabled: !state.sales.length, confirm: 'Reverse the latest sale and refund the team?',
      }),
      actionButton('Close auction', 'close', {
        disabled: state.remainingRequired > 0,
        confirm: players.length ? `Close the auction with ${players.length} players still available?` : 'Close the auction?',
      }),
    );
    if (state.releaseCandidates?.length) {
      const names = new Map(state.teams.map(({ id, name }) => [id, name]));
      const roster = new Map(state.players.map((player) => [player.id, player]));
      const releaseControls = element('div', { className: 'auction-actions' });
      for (const { playerId, teamId, amount } of state.releaseCandidates) {
        const player = roster.get(playerId);
        const team = names.get(teamId);
        releaseControls.append(actionButton(`Release ${player.name} (${playerReference(player)}) · ${team}`, 'release', {
          target: playerId,
          confirm: `Release ${player.name} (${playerReference(player)}) from ${team} and refund ${points(amount)}? ${team} cannot bid for this player again.`,
        }));
      }
      content.push(releaseControls);
    }
  }
  if (!content.includes(actions)) content.push(actions);
  const signout = element('button', { text: 'Sign out', className: 'button button-outline', attrs: { type: 'button' } });
  signout.disabled = busy;
  signout.addEventListener('click', () => void signOut());
  content.push(element('div', { className: 'auction-actions' }));
  content.at(-1).append(signout);
  controls.replaceChildren(...content);
  if (focused && controls.contains(get(focused))) get(focused).focus();
}

function hideAuction() {
  snapshot = undefined;
  state = undefined;
  for (const id of ['auction-live', 'auction-teams-section', 'auction-history-section']) get(id).hidden = true;
}

function accept({ viewership: audience, ...result }) {
  if (state && result.revision < state.revision) return;
  if (audience || result.phase !== 'open') showViewership(audience);
  setStatus(phaseLabels[result.phase]);
  const serialized = JSON.stringify(result);
  if (snapshot === serialized) return;
  snapshot = serialized;
  state = result;
  const counts = new Map();
  for (const player of result.players) {
    const key = nameKey(player.name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  duplicateNames = new Set([...counts].filter(([, count]) => count > 1).map(([key]) => key));
  renderPublic();
  renderControls();
}

async function refresh() {
  const currentToken = token;
  if (organiserView && !currentToken) {
    hideAuction();
    showViewership();
    setStatus('Sign in to manage the auction.');
    return false;
  }
  try {
    const result = await auctionRequest(organiserView ? '/organiser' : '', { token: currentToken, viewer });
    if (currentToken !== token) return false;
    if (!result) {
      setStatus('The live auction has not been published yet.');
      return false;
    }
    accept(result);
  } catch (error) {
    if (currentToken !== token) return false;
    if (error.code === 'viewer_limit') {
      hideAuction();
      showViewership(error.viewership);
      setStatus(`The live auction is full. We’ll check again in ${SPECTATOR_REFRESH_MS / 1000} seconds.`);
      renderControls();
    } else if (error.status === 401 && currentToken) {
      token = undefined;
      renderControls();
      report('Your organiser session has expired. Sign in again.');
      return refresh();
    } else {
      setStatus(archiveUrl ? 'Unable to load the final auction results.' : state
        ? 'Live updates interrupted. Showing the last received auction state.'
        : 'Unable to connect to the auction. Retrying…');
    }
  }
  return !archiveUrl;
}

async function act(action, target, player) {
  if (busy || !token || !state) return;
  busy = true;
  report('');
  renderControls();
  try {
    const result = await auctionRequest('/action', { token, data: { action, target, player, revision: state.revision } });
    if (action === 'nominate') chosenPlayer = '';
    accept(result);
    return true;
  } catch (error) {
    if (error.status === 401) token = undefined;
    report(error.message);
    if (error.status === 401 || error.status === 409 || !error.status) await refresh();
  } finally {
    busy = false;
    renderControls();
  }
}

async function signOut() {
  if (busy || !token) return;
  busy = true;
  window.clearTimeout(pollTimer);
  const previous = token;
  token = undefined;
  manualForm.reset();
  manualPlayer.open = false;
  report('');
  renderControls();
  try {
    await auctionRequest('/logout', { token: previous, data: {} });
  } catch (error) {
    if (error.status !== 401) report('Signed out here. The server session will expire automatically.');
  } finally {
    busy = false;
    await refresh();
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const field = get('auction-password');
  const { value: password } = field;
  field.value = '';
  report('');
  try {
    const session = await auctionRequest('/login', { data: { password } });
    if (!session) {
      report('The organiser service has not been configured.');
      return;
    }
    token = session.token;
    await poll();
  } catch (error) {
    report(error.message);
  } finally {
    busy = false;
    renderControls();
  }
});

manualForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = get('auction-player-name').value.trim();
  const availabilityPercent = get('auction-player-availability').valueAsNumber;
  const email = get('auction-player-email').value.trim();
  const phone = get('auction-player-phone').value.trim();
  if (await act('add-player', undefined, { name, availabilityPercent, email, phone })) {
    manualForm.reset();
    report(`${name} was added to the auction pool.`);
    get('auction-player-name').focus();
  }
});

contactForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const playerId = contactPlayer;
  if (!playerId) return;
  const saved = await act('set-contacts', playerId, { email: contactEmail.value.trim(), phone: contactPhone.value.trim() });
  if (saved && contactPlayer === playerId) {
    contactPlayer = undefined;
    await showPlayerContacts(playerId);
    if (contactPlayer === playerId) report('Player contacts saved.');
  }
});

async function poll() {
  window.clearTimeout(pollTimer);
  if (await refresh()) {
    const delay = token ? 2500 : SPECTATOR_REFRESH_MS;
    pollTimer = window.setTimeout(poll, delay);
  }
}

void poll();
