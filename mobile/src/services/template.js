export const DEFAULT_LINKEDIN_EXPERIENCE_URL =
  'https://www.linkedin.com/in/me/details/experience/';

/** @type {import('../types').TemplatePreset[]} */
export const TEMPLATE_PRESETS = [
  {
    id: 'corporate',
    label: 'Corporate Grind',
    template:
      'Clash Royale Strategist | {trophies} Trophies ({delta}) • {rank} • {role} at {clan}',
  },
  {
    id: 'minimal',
    label: 'Minimalist',
    template: '{trophies} Trophies | {rank} | Clan: {clan}',
  },
  {
    id: 'founder',
    label: 'Founder Parody',
    template:
      'Scaling Elixir ROI at {clan} ({role}). Currently managing {trophies} Trophies ({delta} WoW) in {rank}.',
  },
];

export const TEMPLATE_VARIABLES = [
  '{trophies}',
  '{best_trophies}',
  '{delta}',
  '{rank}',
  '{league}',
  '{arena}',
  '{clan}',
  '{role}',
  '{tag}',
  '{updated_at}',
];

/**
 * Formats signed trophy changes (`+30`, `-28`, `0`).
 * @param {number} delta
 * @returns {string}
 */
export function formatDelta(delta) {
  if (!Number.isFinite(delta) || delta === 0) return '0';
  return delta > 0 ? `+${delta}` : String(delta);
}

/**
 * Formats an ISO date string into a short readable timestamp.
 * @param {string} isoString
 * @returns {string}
 */
export function formatUpdatedAt(isoString) {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Checks whether Trophies, Rank, or Clan changed since the previous snapshot.
 * @param {import('../types').PlayerStats | null} previous
 * @param {import('../types').PlayerStats} next
 * @returns {boolean}
 */
export function hasStatsChanged(previous, next) {
  if (!previous) return true;
  return (
    previous.trophies !== next.trophies ||
    previous.rank !== next.rank ||
    previous.clan !== next.clan ||
    previous.clanRole !== next.clanRole
  );
}

/**
 * Renders the user's Experience template using normalized Clash Royale stats.
 * @param {string} template
 * @param {import('../types').PlayerStats} stats
 * @param {import('../types').PlayerStats | null} [previousStats]
 * @returns {{ text: string, delta: number }}
 */
export function renderExperienceTemplate(template, stats, previousStats = null) {
  const delta = previousStats ? stats.trophies - previousStats.trophies : 0;
  const activeTemplate = (template || '').trim() || TEMPLATE_PRESETS[0].template;

  /** @type {Record<string, string>} */
  const replacements = {
    '{trophies}': Number(stats.trophies || 0).toLocaleString('en-US'),
    '{best_trophies}': Number(stats.bestTrophies || 0).toLocaleString('en-US'),
    '{delta}': formatDelta(delta),
    '{rank}': stats.rank || stats.arena || 'Unranked',
    '{league}': stats.league || stats.arena || 'Unranked',
    '{arena}': stats.arena || 'Arena',
    '{clan}': stats.clan || 'No Clan',
    '{role}': stats.clanRole || 'Free Agent',
    '{tag}': stats.tag || '',
    '{updated_at}': formatUpdatedAt(stats.fetchedAt),
  };

  let text = activeTemplate;
  for (const [token, value] of Object.entries(replacements)) {
    text = text.split(token).join(value);
  }

  return { text, delta };
}

/**
 * Validates and normalizes the target LinkedIn Profile/Experience URL.
 * @param {string} rawUrl
 * @returns {string}
 */
export function buildLinkedInTargetUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return DEFAULT_LINKEDIN_EXPERIENCE_URL;
  if (/^https?:\/\/(www\.)?linkedin\.com\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^linkedin:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_LINKEDIN_EXPERIENCE_URL;
}
