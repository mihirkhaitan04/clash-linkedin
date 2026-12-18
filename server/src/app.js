const cors = require('cors');
const express = require('express');
const { createAdminRouter } = require('./routes/admin');
const { createPlayerRouter } = require('./routes/player');
const { ClashRoyaleService } = require('./services/clashRoyale');
const { UserRegistry } = require('./services/userRegistry');

/**
 * Builds the Express application with health check, API proxy routes, and admin dashboard.
 * @param {import('./config').ServerConfig} config
 * @param {Object} [deps]
 * @param {ClashRoyaleService} [deps.clashService]
 * @param {UserRegistry} [deps.userRegistry]
 */
function createApp(config, deps = {}) {
  const app = express();
  const clashService = deps.clashService || new ClashRoyaleService(config);
  const userRegistry =
    deps.userRegistry || new UserRegistry({ databaseUrl: config.databaseUrl });

  const allowedOrigins =
    config.corsOrigin === '*'
      ? true
      : config.corsOrigin
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);

  app.use(cors({ origin: allowedOrigins }));
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      service: 'Clash-In API Proxy',
      ok: true,
      health: '/health',
    });
  });

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      mode: !config.crApiKey && config.demoMode ? 'demo' : 'live',
      database: config.databaseUrl ? 'postgres' : 'json-local',
      baseUrl: config.crApiBaseUrl,
    });
  });

  // Optional shared secret guard if the proxy is deployed publicly.
  app.use('/api', (req, res, next) => {
    if (!config.proxyAccessKey) {
      next();
      return;
    }
    const provided = req.header('x-proxy-key') || '';
    if (provided !== config.proxyAccessKey) {
      res.status(401).json({ error: 'Unauthorized: missing or invalid x-proxy-key header.' });
      return;
    }
    next();
  });

  app.use('/api', createPlayerRouter(clashService, userRegistry));
  app.use('/admin', createAdminRouter(config, userRegistry));

  return { app, clashService, userRegistry };
}

module.exports = { createApp };
