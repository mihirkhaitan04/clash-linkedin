const { createApp } = require('./app');
const { loadConfig } = require('./config');

const config = loadConfig();
const { app, userRegistry } = createApp(config);

userRegistry
  .init()
  .then(() => {
    app.listen(config.port, () => {
      const modeLabel =
        !config.crApiKey && config.demoMode ? 'DEMO MODE (no CR_API_KEY set)' : 'LIVE SUPERCELL API';
      const dbLabel = config.databaseUrl ? 'PostgreSQL' : 'Local JSON fallback';
      console.log(
        `Clash-In Server running on http://localhost:${config.port} [${modeLabel} | DB: ${dbLabel}]`,
      );
    });
  })
  .catch((error) => {
    console.error('Failed to initialize server:', error);
    process.exit(1);
  });
