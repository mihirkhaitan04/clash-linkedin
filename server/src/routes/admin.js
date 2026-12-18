const crypto = require('node:crypto');
const express = require('express');

/**
 * Escapes HTML special characters to prevent XSS in the admin table.
 * @param {unknown} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats signed trophy deltas cleanly (`+30`, `-28`, `0`).
 * @param {number} delta
 * @returns {string}
 */
function formatDelta(delta) {
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

/**
 * Checks the provided admin key against `config.adminKey` in constant time.
 * @param {string} expected
 * @param {string} provided
 * @returns {boolean}
 */
function isValidAdminKey(expected, provided) {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Renders the creator's HTML user tracking table.
 * @param {import('../services/userRegistry').UserRecord[]} users
 * @returns {string}
 */
function renderAdminHtml(users) {
  const rows = users
    .map((user) => {
      const deltaClass =
        user.lastTrophyDelta > 0 ? 'pos' : user.lastTrophyDelta < 0 ? 'neg' : 'flat';
      const gainClass =
        user.totalTrophyGain > 0 ? 'pos' : user.totalTrophyGain < 0 ? 'neg' : 'flat';

      return `
        <tr>
          <td><code>${escapeHtml(user.id)}</code></td>
          <td><strong>${escapeHtml(user.name)}</strong><br><span class="muted">${escapeHtml(user.tag)}</span></td>
          <td><span class="badge">${escapeHtml(user.platform)}</span></td>
          <td>${escapeHtml(user.currentTrophies.toLocaleString('en-US'))} <span class="${deltaClass}">(${escapeHtml(formatDelta(user.lastTrophyDelta))})</span></td>
          <td class="${gainClass}">${escapeHtml(formatDelta(user.totalTrophyGain))}</td>
          <td>${escapeHtml(user.currentRank || '-')}</td>
          <td>${escapeHtml(user.currentClan)}</td>
          <td>${escapeHtml(user.syncCount)}</td>
          <td>${escapeHtml(user.joinedAt)}</td>
          <td>${escapeHtml(user.lastPlayedAt)}</td>
          <td>${escapeHtml(user.lastActiveAt)}</td>
        </tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Clash-In Admin — Tracked Users</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b1020; color: #e2e8f0; margin: 0; padding: 24px; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    .sub { color: #94a3b8; margin-bottom: 20px; font-size: 14px; }
    .table-wrap { overflow-x: auto; border: 1px solid #1e293b; border-radius: 10px; background: #111827; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #1e293b; white-space: nowrap; }
    th { background: #172033; color: #93c5fd; font-weight: 600; }
    .muted { color: #94a3b8; font-size: 12px; }
    .badge { background: #1e293b; padding: 2px 8px; border-radius: 999px; text-transform: uppercase; font-size: 11px; }
    .pos { color: #4ade80; font-weight: 600; }
    .neg { color: #f87171; font-weight: 600; }
    .flat { color: #94a3b8; }
  </style>
</head>
<body>
  <h1>Clash-In — Tracked Users (${users.length})</h1>
  <div class="sub">1 permanent row per player (upserted in-place on every sync).</div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>Player / Tag</th>
          <th>Platform</th>
          <th>Current Trophies (Last Δ)</th>
          <th>Total Gain</th>
          <th>Rank</th>
          <th>Clan</th>
          <th>Syncs</th>
          <th>Joined At (UTC)</th>
          <th>Last Played (UTC)</th>
          <th>Last Active (UTC)</th>
        </tr>
      </thead>
      <tbody>
        ${rows || '<tr><td colspan="11" class="muted">No users recorded yet.</td></tr>'}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

/**
 * Creates creator-only routes (`/admin` HTML table and `/admin/users` JSON).
 * @param {import('../config').ServerConfig} config
 * @param {import('../services/userRegistry').UserRegistry} userRegistry
 */
function createAdminRouter(config, userRegistry) {
  const router = express.Router();

  router.use((req, res, next) => {
    if (!config.adminKey) {
      res.status(503).json({
        error: 'ADMIN_KEY is not configured on the server. Set ADMIN_KEY in environment variables.',
      });
      return;
    }
    const provided =
      req.header('x-admin-key') ||
      (typeof req.query.key === 'string' ? req.query.key : '');
    if (!isValidAdminKey(config.adminKey, provided)) {
      res.status(401).json({ error: 'Unauthorized: invalid or missing admin key.' });
      return;
    }
    next();
  });

  router.get('/users', async (_req, res) => {
    try {
      const users = await userRegistry.listUsers();
      res.json({ totalUsers: users.length, users });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load user list';
      res.status(500).json({ error: message });
    }
  });

  router.get('/', async (_req, res) => {
    try {
      const users = await userRegistry.listUsers();
      res.type('html').send(renderAdminHtml(users));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to render admin dashboard';
      res.status(500).send(`<pre>${escapeHtml(message)}</pre>`);
    }
  });

  return router;
}

module.exports = { createAdminRouter };
