import { auctionRequest } from './auction-api.js';
import { availabilitySummary, formatAvailability } from './player-details.js?v=manual-roster';
import { playerProfileUrl } from './roster.js?v=manual-roster';
import { element } from './site.js';

const get = (id) => document.getElementById(id);
const controls = get('auction-controls');
const loginForm = get('auction-login');
const manualPlayer = get('auction-manual-player');
const manualForm = get('auction-player-form');
const status = get('auction-status');
const format = new Intl.NumberFormat('en-IN');
const points = (value) => `${format.format(value)} pts`;
const phaseLabels = { ready: 'Auction has not opened', open: 'Auction is live', closed: 'Auction complete' };
let state;
let snapshot;
let token;
let busy = false;
let chosenPlayer = '';
let duplicateNames = new Set();

function nameKey(name) {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function playerReference(player) {
  return player.manualEntry ? player.id.slice(0, 15) : player.id;
}

function setStatus(text) {
  if (status.textContent !== text) status.textContent = text;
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

function renderHistory(players, names) {
  const history = get('auction-history');
  const unsold = get('auction-unsold');
  const passed = Object.keys(state.unsold).filter((id) => id !== state.active?.playerId);
  unsold.hidden = passed.length === 0;
  unsold.textContent = passed.length ? `Unsold players · ${passed.map((id) => {
    const player = players.get(id);
    return duplicateNames.has(nameKey(player.name)) ? `${player.name} (${playerReference(player)})` : player.name;
  }).join(', ')}` : '';
  if (!state.sales.length) {
    history.replaceChildren(element('p', { className: 'empty-state', text: 'Confirmed sales will appear here.' }));
    return;
  }
  const scroll = element('div', {
    className: 'table-scroll', attrs: { tabindex: '0', role: 'region', 'aria-label': 'Confirmed player sales' },
  });
  const table = element('table');
  const head = element('thead');
  const headings = element('tr');
  for (const label of ['Player', 'Team', 'Sold for']) {
    headings.append(element('th', { text: label, attrs: { scope: 'col' } }));
  }
  head.append(headings);
  const body = element('tbody');
  for (const sale of state.sales.slice().reverse()) {
    const row = element('tr');
    const player = element('th', { attrs: { scope: 'row' } });
    player.append(playerLink(players.get(sale.playerId)));
    row.append(player, element('td', { text: names.get(sale.teamId) }), element('td', { text: points(sale.amount) }));
    body.append(row);
  }
  table.append(head, body);
  scroll.append(table);
  history.replaceChildren(scroll);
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
    select.addEventListener('change', () => { chosenPlayer = select.value; });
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

function accept(result) {
  if (state && result.revision < state.revision) return;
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
  get('auction-organiser').hidden = false;
  renderPublic();
  renderControls();
}

async function refresh() {
  try {
    const result = await auctionRequest();
    if (!result) {
      setStatus('The live auction has not been published yet.');
      return false;
    }
    accept(result);
  } catch {
    setStatus(state
      ? 'Live updates interrupted. Showing the last received auction state.'
      : 'Unable to connect to the auction. Retrying…');
  }
  return true;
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
    if (error.status === 409 || !error.status) await refresh();
  } finally {
    busy = false;
    renderControls();
  }
}

async function signOut() {
  if (busy || !token) return;
  busy = true;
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
    ({ token } = await auctionRequest('/login', { data: { password } }));
    await refresh();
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

async function poll() {
  if (await refresh()) window.setTimeout(poll, 2500);
}

void poll();
