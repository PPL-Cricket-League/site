const configUrl = new URL('../data/auction.json', import.meta.url);
const localHosts = ['localhost', '127.0.0.1', '[::1]'];
let config;

export const SPECTATOR_REFRESH_MS = 45_000;

function auctionConfig() {
  config ??= fetch(configUrl, { cache: 'no-cache' }).then(async (response) => {
    if (response.status === 404) return {};
    if (!response.ok) throw new Error('Auction configuration is temporarily unavailable.');
    return response.json();
  }).catch((error) => {
    config = undefined;
    throw error;
  });
  return config;
}

export async function auctionResultsUrl() {
  const { resultsUrl } = await auctionConfig();
  if (!resultsUrl) return null;
  const url = new URL(resultsUrl, configUrl);
  if (url.origin !== configUrl.origin || url.username || url.password) {
    throw new Error('Final auction results must be hosted on this site.');
  }
  return url;
}

async function auctionEndpoint() {
  const { apiUrl } = await auctionConfig();
  if (!apiUrl) return null;
  const url = new URL(apiUrl, configUrl);
  if ((url.protocol !== 'https:' && !localHosts.includes(url.hostname)) || url.username || url.password) {
    throw new Error('The auction service requires an HTTPS address.');
  }
  return url.href.replace(/\/$/, '');
}

export async function hasAuctionSource() {
  return Boolean(await auctionResultsUrl() || await auctionEndpoint());
}

export async function auctionRequest(route = '', { token, data, viewer } = {}) {
  const results = await auctionResultsUrl();
  if (results) {
    if (data || token || (route !== '' && route !== '/roster')) return null;
    const response = await fetch(results, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Final auction results are temporarily unavailable.');
    const archive = await response.json();
    if (archive.phase !== 'closed' || !Array.isArray(archive.sales) || !Array.isArray(archive.players)) {
      throw new Error('The final auction results file is invalid.');
    }
    return archive;
  }
  const url = await auctionEndpoint();
  if (!url) return null;
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (viewer) headers['X-Auction-Viewer'] = viewer;
  if (data) headers['Content-Type'] = 'application/json';
  const response = await fetch(url + route, {
    method: data ? 'POST' : 'GET', headers, body: data && JSON.stringify(data),
    cache: 'no-store', signal: AbortSignal.timeout(8000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(result?.error || 'The auction service is temporarily unavailable.');
    error.status = response.status;
    error.code = result?.code;
    error.viewership = result?.viewership;
    throw error;
  }
  return result;
}
