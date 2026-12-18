const PATH_OF_LEGEND_LEAGUES = {
  1: 'Challenger I',
  2: 'Challenger II',
  3: 'Challenger III',
  4: 'Master I',
  5: 'Master II',
  6: 'Master III',
  7: 'Champion',
  8: 'Grand Champion',
  9: 'Royal Champion',
  10: 'Ultimate Champion',
};

const CLAN_ROLE_LABELS = {
  leader: 'Leader',
  coLeader: 'Co-Leader',
  elder: 'Elder',
  member: 'Member',
};

/**
 * Normalizes a Clash Royale player tag to uppercase with a leading `#`.
 * @param {string} rawTag
 * @returns {string}
 */
function normalizePlayerTag(rawTag) {
  const cleaned = decodeURIComponent(String(rawTag || ''))
    .trim()
    .toUpperCase()
    .replace(/^#/, '');

  if (!cleaned || !/^[A-Z0-9]{3,16}$/.test(cleaned)) {
    throw new Error('Invalid Clash Royale player tag. Expected 3-16 alphanumeric characters.');
  }
  return `#${cleaned}`;
}

/**
 * URL-encodes a normalized `#TAG` into `%23TAG` for Supercell API paths.
 * @param {string} normalizedTag
 * @returns {string}
 */
function encodeTagForUrl(normalizedTag) {
  return encodeURIComponent(normalizedTag);
}

/**
 * Maps a Path of Legend leagueNumber (1-10) to its human-readable title.
 * @param {number | null | undefined} leagueNumber
 * @returns {string | null}
 */
function getLeagueName(leagueNumber) {
  if (!leagueNumber || !Number.isFinite(leagueNumber)) {
    return null;
  }
  return PATH_OF_LEGEND_LEAGUES[leagueNumber] || `League ${leagueNumber}`;
}

/**
 * Formats Supercell clan role strings (e.g. `coLeader` -> `Co-Leader`).
 * @param {string | null | undefined} role
 * @returns {string}
 */
function formatClanRole(role) {
  if (!role) return 'Free Agent';
  return CLAN_ROLE_LABELS[role] || role;
}

/**
 * Normalizes the client platform identifier for the user database.
 * @param {unknown} rawPlatform
 * @returns {'android' | 'ios' | 'unknown'}
 */
function normalizePlatform(rawPlatform) {
  const value = String(rawPlatform || '').trim().toLowerCase();
  if (value === 'android') return 'android';
  if (value === 'ios') return 'ios';
  return 'unknown';
}

module.exports = {
  normalizePlayerTag,
  encodeTagForUrl,
  getLeagueName,
  formatClanRole,
  normalizePlatform,
};
