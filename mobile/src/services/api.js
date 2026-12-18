/**
 * Normalizes a Clash Royale player tag to `#UPPERCASE`.
 * @param {string} rawTag
 * @returns {string}
 */
export function normalizeTagInput(rawTag) {
  const cleaned = String(rawTag || '')
    .trim()
    .toUpperCase()
    .replace(/^#/, '');
  if (!cleaned || !/^[A-Z0-9]{3,16}$/.test(cleaned)) {
    throw new Error('Enter a valid Clash Royale player tag (3-16 letters/numbers, e.g. #2PP).');
  }
  return `#${cleaned}`;
}

/**
 * Normalizes a proxy server base URL without trailing slashes.
 * @param {string} rawUrl
 * @returns {string}
 */
export function normalizeProxyUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Enter your Clash-In proxy server URL.');
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

/**
 * Calls the Node.js proxy server for normalized Clash Royale player stats.
 * @param {Object} params
 * @param {string} params.proxyUrl
 * @param {string} params.playerTag
 * @param {'android' | 'ios' | 'unknown'} params.platform
 * @param {string} [params.proxyAccessKey]
 * @param {boolean} [params.fresh]
 * @returns {Promise<import('../types').PlayerStats>}
 */
export async function fetchPlayerStats({
  proxyUrl,
  playerTag,
  platform,
  proxyAccessKey = '',
  fresh = true,
}) {
  const baseUrl = normalizeProxyUrl(proxyUrl);
  const tag = normalizeTagInput(playerTag);
  const query = new URLSearchParams({
    platform,
    fresh: fresh ? 'true' : 'false',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    /** @type {Record<string, string>} */
    const headers = { Accept: 'application/json' };
    if (proxyAccessKey.trim()) {
      headers['x-proxy-key'] = proxyAccessKey.trim();
    }

    const response = await fetch(
      `${baseUrl}/api/player/${encodeURIComponent(tag)}?${query.toString()}`,
      { headers, signal: controller.signal },
    );

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body.error || `Server returned HTTP ${response.status}`);
    }

    return body;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('Proxy server timed out (if using Render free tier, wait ~30s and retry).');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Checks `/health` on the configured proxy server.
 * @param {string} proxyUrl
 * @returns {Promise<{ ok: boolean, mode: string, database: string }>}
 */
export async function checkProxyHealth(proxyUrl) {
  const baseUrl = normalizeProxyUrl(proxyUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.ok) {
      throw new Error(body.error || `Health check failed (${response.status})`);
    }
    return body;
  } finally {
    clearTimeout(timeout);
  }
}
