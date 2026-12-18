const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { normalizeProxyUrl, normalizeTagInput } = require('../src/services/api');
const {
  buildLinkedInTargetUrl,
  DEFAULT_LINKEDIN_EXPERIENCE_URL,
  formatDelta,
  hasStatsChanged,
  renderExperienceTemplate,
} = require('../src/services/template');

describe('mobile template & diff helpers', () => {
  const baseStats = {
    tag: '#2PP',
    name: 'Mihir',
    trophies: 8450,
    bestTrophies: 9000,
    rank: 'Ultimate Champion #420',
    league: 'Ultimate Champion',
    leaderboardRank: 420,
    pathOfLegendMedals: 1850,
    arena: 'Legendary Arena',
    clan: 'Founders VC',
    clanTag: '#C1',
    clanRole: 'Co-Leader',
    isDemo: false,
    fetchedAt: '2026-12-16T12:00:00.000Z',
  };

  it('formats signed trophy deltas', () => {
    assert.equal(formatDelta(30), '+30');
    assert.equal(formatDelta(-28), '-28');
    assert.equal(formatDelta(0), '0');
  });

  it('renders placeholders and computes delta from previous snapshot', () => {
    const previous = { ...baseStats, trophies: 8420 };
    const result = renderExperienceTemplate(
      '{role} at {clan} | {trophies} Trophies ({delta}) | {rank}',
      baseStats,
      previous,
    );

    assert.equal(result.delta, 30);
    assert.equal(
      result.text,
      'Co-Leader at Founders VC | 8,450 Trophies (+30) | Ultimate Champion #420',
    );
  });

  it('detects when trophies, rank, or clan changed', () => {
    assert.equal(hasStatsChanged(null, baseStats), true);
    assert.equal(hasStatsChanged({ ...baseStats }, baseStats), false);
    assert.equal(hasStatsChanged({ ...baseStats, trophies: 8420 }, baseStats), true);
    assert.equal(hasStatsChanged({ ...baseStats, rank: 'Royal Champion' }, baseStats), true);
    assert.equal(hasStatsChanged({ ...baseStats, clan: 'Other Clan' }, baseStats), true);
  });

  it('validates LinkedIn URLs, proxy URLs, and player tags', () => {
    assert.equal(buildLinkedInTargetUrl(''), DEFAULT_LINKEDIN_EXPERIENCE_URL);
    assert.equal(
      buildLinkedInTargetUrl('https://www.linkedin.com/in/mihir/edit/forms/position/123/'),
      'https://www.linkedin.com/in/mihir/edit/forms/position/123/',
    );
    assert.equal(buildLinkedInTargetUrl('https://evil.example.com'), DEFAULT_LINKEDIN_EXPERIENCE_URL);

    assert.equal(normalizeTagInput(' 2pp '), '#2PP');
    assert.throws(() => normalizeTagInput('x'), /valid Clash Royale player tag/i);
    assert.equal(normalizeProxyUrl('clash-in.onrender.com/'), 'https://clash-in.onrender.com');
  });
});
