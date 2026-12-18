const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');

const config = loadConfig();
const { app, userRegistry } = createApp(config);

/**
 * Vercel Serverless Function entrypoint.
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 */
module.exports = async (req, res) => {
  await userRegistry.init();
  return app(req, res);
};
