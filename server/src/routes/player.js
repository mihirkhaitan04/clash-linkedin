const express = require('express');
const { UpstreamApiError } = require('../services/clashRoyale');

/**
 * Creates routes for fetching Clash Royale stats and registering opted-in users.
 * @param {import('../services/clashRoyale').ClashRoyaleService} clashService
 * @param {import('../services/userRegistry').UserRegistry} userRegistry
 */
function createPlayerRouter(clashService, userRegistry) {
  const router = express.Router();

  router.get('/player/:tag', async (req, res) => {
    try {
      const bypassCache = req.query.fresh === 'true' || req.query.fresh === '1';
      const stats = await clashService.getPlayerStats(req.params.tag, bypassCache);

      // Upsert this user's 1 permanent row in the database.
      await userRegistry.upsertUser({
        tag: stats.tag,
        name: stats.name,
        platform: typeof req.query.platform === 'string' ? req.query.platform : 'unknown',
        trophies: stats.trophies,
        bestTrophies: stats.bestTrophies,
        rank: stats.rank,
        clan: stats.clan,
      });

      res.json(stats);
    } catch (error) {
      if (error instanceof UpstreamApiError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      const message = error instanceof Error ? error.message : 'Unexpected server error';
      const statusCode = message.startsWith('Invalid Clash Royale player tag') ? 400 : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  router.post('/register', async (req, res) => {
    try {
      const body = req.body || {};
      if (!body.tag || !body.name) {
        res.status(400).json({ error: 'Both "tag" and "name" are required.' });
        return;
      }

      const record = await userRegistry.upsertUser({
        tag: String(body.tag),
        name: String(body.name),
        platform: body.platform ? String(body.platform) : 'unknown',
        trophies: Number(body.trophies || 0),
        bestTrophies: body.bestTrophies !== undefined ? Number(body.bestTrophies) : undefined,
        rank: body.rank ? String(body.rank) : '',
        clan: body.clan ? String(body.clan) : 'No Clan',
      });

      res.status(200).json({ ok: true, user: record });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected server error';
      const statusCode = message.startsWith('Invalid Clash Royale player tag') ? 400 : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  return router;
}

module.exports = { createPlayerRouter };
