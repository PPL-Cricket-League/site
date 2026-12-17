const configUrl = new URL('../data/auction.json', import.meta.url);
const localHosts = ['localhost', '127.0.0.1', '[::1]'];
let endpoint;

export const SPECTATOR_REFRESH_MS = 15_000;

export function auctionEndpoint() {
  endpoint ??= fetch(configUrl, { cache: 'no-cache' }).then(async (response) => {
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Auction configuration is temporarily unavailable.');
    const { apiUrl } = await response.json();
    if (!apiUrl) return null;
    const url = new URL(apiUrl, configUrl);
    if ((url.protocol !== 'https:' && !localHosts.includes(url.hostname)) || url.username || url.password) {
      throw new Error('The auction service requires an HTTPS address.');
    }
    return url.href.replace(/\/$/, '');
  }).catch((error) => {
    endpoint = undefined;
    throw error;
  });
  return endpoint;
}

export async function auctionRequest(route = '', { token, data, viewer } = {}) {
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
