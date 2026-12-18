const { encodeTagForUrl, formatClanRole, getLeagueName, normalizePlayerTag } = require('../utils/format');

/**
 * @typedef {Object} NormalizedPlayerStats
 * @property {string} tag
 * @property {string} name
 * @property {number} trophies
 * @property {number} bestTrophies
 * @property {string} rank
 * @property {string} league
 * @property {number | null} leaderboardRank
 * @property {number | null} pathOfLegendMedals
 * @property {string} arena
 * @property {string} clan
 * @property {string | null} clanTag
 * @property {string} clanRole
 * @property {boolean} isDemo
 * @property {string} fetchedAt
 */

class UpstreamApiError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   */
  constructor(statusCode, message) {
    super(message);
    this.name = 'UpstreamApiError';
    this.statusCode = statusCode;
  }
}

/**
 * Transforms a raw Supercell `/players/{tag}` JSON payload into normalized stats.
 * @param {any} payload
 * @param {boolean} [isDemo]
 * @returns {NormalizedPlayerStats}
 */
function normalizePlayerPayload(payload, isDemo = false) {
  const pol = payload.currentPathOfLegendSeasonResult;
  const leagueFromPol = getLeagueName(pol && pol.leagueNumber);
  const arenaName = (payload.arena && payload.arena.name ? String(payload.arena.name).trim() : '') || 'Arena Unknown';
  const league = leagueFromPol || arenaName;
  const leaderboardRank =
    pol && typeof pol.rank === 'number' && pol.rank > 0 ? pol.rank : null;
  const medals =
    pol && typeof pol.trophies === 'number' && pol.trophies > 0 ? pol.trophies : null;

  const rankParts = [league];
  if (leaderboardRank !== null) {
    rankParts.push(`#${leaderboardRank}`);
  } else if (medals !== null && leagueFromPol === 'Ultimate Champion') {
    rankParts.push(`${medals} Medals`);
  }

  const clanName =
    payload.clan && payload.clan.name ? String(payload.clan.name).trim() : '';
  const clanTag =
    payload.clan && payload.clan.tag ? String(payload.clan.tag).trim() : '';

  return {
    tag: String(payload.tag),
    name: String(payload.name || 'Unknown Player'),
    trophies: Number(payload.trophies || 0),
    bestTrophies: Number(payload.bestTrophies ?? payload.trophies ?? 0),
    rank: rankParts.join(' '),
    league,
    leaderboardRank,
    pathOfLegendMedals: medals,
    arena: arenaName,
    clan: clanName || 'No Clan',
    clanTag: clanTag || null,
    clanRole: payload.clan ? formatClanRole(payload.role) : 'Free Agent',
    isDemo,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Generates deterministic demo stats when CR_API_KEY is not configured.
 * @param {string} normalizedTag
 */
function buildDemoPayload(normalizedTag) {
  const seed = normalizedTag
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const tick = Math.floor(Date.now() / 120000) % 4;
  const trophies = 8200 + (seed % 700) + tick * 30;

  return {
    tag: normalizedTag,
    name: 'DemoRoyaleCEO',
    trophies,
    bestTrophies: Math.max(trophies, 9000),
    role: 'coLeader',
    arena: { id: 54000020, name: 'Legendary Arena' },
    clan: { tag: '#CLAN99', name: 'Synergy Pekka VC' },
    currentPathOfLegendSeasonResult: {
      seasonNumber: 68,
      leagueNumber: 10,
      trophies: 1850 + tick * 25,
      rank: 420 - tick * 15,
    },
  };
}

class ClashRoyaleService {
  /**
   * @param {import('../config').ServerConfig} config
   * @param {typeof fetch} [fetchImpl]
   */
  constructor(config, fetchImpl = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
    /** @type {Map<string, { expiresAt: number, data: NormalizedPlayerStats }>} */
    this.cache = new Map();
    this.rateLimitedUntil = 0;
  }

  /**
   * Fetches normalized stats for a Clash Royale player tag (with TTL caching and 429 backoff).
   * @param {string} rawTag
   * @param {boolean} [bypassCache]
   * @returns {Promise<NormalizedPlayerStats>}
   */
  async getPlayerStats(rawTag, bypassCache = false) {
    const normalizedTag = normalizePlayerTag(rawTag);
    const now = Date.now();

    if (!bypassCache && this.config.cacheTtlMs > 0) {
      const cached = this.cache.get(normalizedTag);
      if (cached && cached.expiresAt > now) {
        return cached.data;
      }
    }

    /** @type {NormalizedPlayerStats} */
    let stats;

    if ((!this.config.crApiKey && this.config.demoMode) || normalizedTag === '#DEMO123') {
      stats = normalizePlayerPayload(buildDemoPayload(normalizedTag), true);
    } else if (!this.config.crApiKey) {
      throw new UpstreamApiError(
        503,
        'CR_API_KEY is not configured on the proxy server and DEMO_MODE is disabled.',
      );
    } else {
      if (this.rateLimitedUntil > now) {
        const waitSeconds = Math.ceil((this.rateLimitedUntil - now) / 1000);
        throw new UpstreamApiError(
          429,
          `Upstream rate-limit backoff active. Please retry in ${waitSeconds}s.`,
        );
      }
      stats = await this.fetchLivePlayer(normalizedTag);
    }

    if (this.config.cacheTtlMs > 0) {
      this.cache.set(normalizedTag, {
        expiresAt: now + this.config.cacheTtlMs,
        data: stats,
      });
    }

    return stats;
  }

  /**
   * @param {string} normalizedTag
   * @returns {Promise<NormalizedPlayerStats>}
   */
  async fetchLivePlayer(normalizedTag) {
    const url = `${this.config.crApiBaseUrl}/players/${encodeTagForUrl(normalizedTag)}`;
    const response = await this.fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${this.config.crApiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      if (response.status === 404) {
        throw new UpstreamApiError(404, `Player tag ${normalizedTag} was not found in Clash Royale.`);
      }
      if (response.status === 403) {
        throw new UpstreamApiError(
          403,
          'Clash Royale API rejected the request (invalid CR_API_KEY or server IP not whitelisted).',
        );
      }
      if (response.status === 429) {
        const retryHeader = Number(response.headers.get('retry-after') || 10);
        const backoffSeconds = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 10;
        this.rateLimitedUntil = Date.now() + backoffSeconds * 1000;
        throw new UpstreamApiError(429, 'Clash Royale API rate limit exceeded. Please retry shortly.');
      }
      throw new UpstreamApiError(
        502,
        `Upstream Clash Royale API error (${response.status}): ${errorText || response.statusText}`,
      );
    }

    const payload = await response.json();
    if (!payload.tag) {
      payload.tag = normalizedTag;
    }
    return normalizePlayerPayload(payload, false);
  }
}

module.exports = {
  ClashRoyaleService,
  UpstreamApiError,
  normalizePlayerPayload,
};
