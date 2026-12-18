const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const { normalizePlatform, normalizePlayerTag } = require('../utils/format');

/**
 * @typedef {Object} UserRecord
 * @property {string} id
 * @property {string} tag
 * @property {string} name
 * @property {'android' | 'ios' | 'unknown'} platform
 * @property {string} joinedAt
 * @property {string} lastPlayedAt
 * @property {string} lastActiveAt
 * @property {number} initialTrophies
 * @property {number} currentTrophies
 * @property {number} lastTrophyDelta
 * @property {number} totalTrophyGain
 * @property {number} bestTrophies
 * @property {string} currentRank
 * @property {string} currentClan
 * @property {number} syncCount
 */

/**
 * @typedef {Object} UpsertUserInput
 * @property {string} tag
 * @property {string} name
 * @property {string} [platform]
 * @property {number} trophies
 * @property {number} [bestTrophies]
 * @property {string} [rank]
 * @property {string} [clan]
 */

const CREATE_USERS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tag TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'unknown',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  initial_trophies INTEGER NOT NULL DEFAULT 0,
  current_trophies INTEGER NOT NULL DEFAULT 0,
  last_trophy_delta INTEGER NOT NULL DEFAULT 0,
  total_trophy_gain INTEGER NOT NULL DEFAULT 0,
  best_trophies INTEGER NOT NULL DEFAULT 0,
  current_rank TEXT NOT NULL DEFAULT '',
  current_clan TEXT NOT NULL DEFAULT 'No Clan',
  sync_count INTEGER NOT NULL DEFAULT 1
);
`;

const UPSERT_USER_SQL = `
INSERT INTO users (
  id, tag, name, platform, joined_at, last_played_at, last_active_at,
  initial_trophies, current_trophies, last_trophy_delta, total_trophy_gain,
  best_trophies, current_rank, current_clan, sync_count
)
VALUES (
  $1, $2, $3, $4, $5, $5, $5,
  $6, $6, 0, 0,
  $7, $8, $9, 1
)
ON CONFLICT (tag) DO UPDATE SET
  name = EXCLUDED.name,
  platform = CASE
    WHEN EXCLUDED.platform <> 'unknown' THEN EXCLUDED.platform
    ELSE users.platform
  END,
  last_active_at = EXCLUDED.last_active_at,
  last_played_at = CASE
    WHEN EXCLUDED.current_trophies <> users.current_trophies
      OR EXCLUDED.current_rank <> users.current_rank
      OR EXCLUDED.current_clan <> users.current_clan
    THEN EXCLUDED.last_active_at
    ELSE users.last_played_at
  END,
  last_trophy_delta = CASE
    WHEN EXCLUDED.current_trophies <> users.current_trophies
    THEN EXCLUDED.current_trophies - users.current_trophies
    ELSE users.last_trophy_delta
  END,
  total_trophy_gain = EXCLUDED.current_trophies - users.initial_trophies,
  current_trophies = EXCLUDED.current_trophies,
  best_trophies = GREATEST(users.best_trophies, EXCLUDED.best_trophies, EXCLUDED.current_trophies),
  current_rank = EXCLUDED.current_rank,
  current_clan = EXCLUDED.current_clan,
  sync_count = users.sync_count + 1
RETURNING *;
`;

/**
 * Safely coerces unknown numeric inputs to an integer for PostgreSQL INTEGER columns.
 * @param {unknown} value
 * @param {number} [fallback]
 * @returns {number}
 */
function toSafeInt(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : fallback;
}

/**
 * Generates a short readable persistent user ID (`usr_...`).
 * @returns {string}
 */
function generateUserId() {
  return `usr_${crypto.randomBytes(6).toString('hex')}`;
}

/**
 * Converts a snake_case PostgreSQL row into a camelCase UserRecord.
 * @param {any} row
 * @returns {UserRecord}
 */
function mapDbRowToUser(row) {
  return {
    id: String(row.id),
    tag: String(row.tag),
    name: String(row.name),
    platform: normalizePlatform(row.platform),
    joinedAt: new Date(row.joined_at).toISOString(),
    lastPlayedAt: new Date(row.last_played_at).toISOString(),
    lastActiveAt: new Date(row.last_active_at).toISOString(),
    initialTrophies: Number(row.initial_trophies),
    currentTrophies: Number(row.current_trophies),
    lastTrophyDelta: Number(row.last_trophy_delta),
    totalTrophyGain: Number(row.total_trophy_gain),
    bestTrophies: Number(row.best_trophies),
    currentRank: String(row.current_rank || ''),
    currentClan: String(row.current_clan || 'No Clan'),
    syncCount: Number(row.sync_count),
  };
}

/**
 * Stores exactly 1 persistent row per user (upserted in-place by tag).
 * Uses PostgreSQL when `databaseUrl` is set, or a local JSON file fallback for local dev/testing.
 */
class UserRegistry {
  /**
   * @param {Object} options
   * @param {string} [options.databaseUrl]
   * @param {string} [options.jsonFilePath]
   */
  constructor({ databaseUrl = '', jsonFilePath = '' } = {}) {
    this.databaseUrl = databaseUrl.trim();
    this.jsonFilePath = jsonFilePath || path.join(__dirname, '..', '..', 'data', 'users.json');
    /** @type {Pool | null} */
    this.pool = this.databaseUrl
      ? new Pool({
          connectionString: this.databaseUrl,
          ssl: this.databaseUrl.includes('localhost') || this.databaseUrl.includes('127.0.0.1')
            ? false
            : { rejectUnauthorized: false },
        })
      : null;
    this.schemaReady = false;
    /** @type {Promise<void> | null} */
    this.initPromise = null;
  }

  /**
   * Ensures the PostgreSQL `users` table (or local JSON parent folder) exists.
   */
  async init() {
    if (this.pool) {
      if (this.schemaReady) return;
      if (!this.initPromise) {
        this.initPromise = this.pool
          .query(CREATE_USERS_TABLE_SQL)
          .then(() => {
            this.schemaReady = true;
          })
          .finally(() => {
            this.initPromise = null;
          });
      }
      await this.initPromise;
      return;
    }

    const dir = path.dirname(this.jsonFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Inserts a new user once or updates their single existing row in-place.
   * @param {UpsertUserInput} input
   * @returns {Promise<UserRecord>}
   */
  async upsertUser(input) {
    await this.init();

    const tag = normalizePlayerTag(input.tag);
    const name = String(input.name || 'Unknown Player').trim();
    const platform = normalizePlatform(input.platform);
    const trophies = toSafeInt(input.trophies, 0);
    const bestTrophies = toSafeInt(input.bestTrophies, trophies);
    const rank = String(input.rank || '').trim();
    const clan = String(input.clan || 'No Clan').trim();
    const nowIso = new Date().toISOString();

    if (this.pool) {
      const result = await this.pool.query(UPSERT_USER_SQL, [
        generateUserId(),
        tag,
        name,
        platform,
        nowIso,
        trophies,
        bestTrophies,
        rank,
        clan,
      ]);
      return mapDbRowToUser(result.rows[0]);
    }

    return this.upsertJsonUser({
      tag,
      name,
      platform,
      trophies,
      bestTrophies,
      rank,
      clan,
      nowIso,
    });
  }

  /**
   * Lists every tracked user sorted by most recently active first.
   * @returns {Promise<UserRecord[]>}
   */
  async listUsers() {
    await this.init();

    if (this.pool) {
      const result = await this.pool.query('SELECT * FROM users ORDER BY last_active_at DESC;');
      return result.rows.map(mapDbRowToUser);
    }

    const usersMap = this.readJsonMap();
    return Object.values(usersMap).sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime(),
    );
  }

  /** Closes the PostgreSQL connection pool (if active). */
  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  /** @returns {Record<string, UserRecord>} */
  readJsonMap() {
    if (!fs.existsSync(this.jsonFilePath)) {
      return {};
    }
    const raw = fs.readFileSync(this.jsonFilePath, 'utf8').trim();
    if (!raw) return {};
    return JSON.parse(raw);
  }

  /**
   * @param {Record<string, UserRecord>} usersMap
   */
  writeJsonMap(usersMap) {
    fs.writeFileSync(this.jsonFilePath, JSON.stringify(usersMap, null, 2), 'utf8');
  }

  /**
   * @param {Object} params
   * @returns {UserRecord}
   */
  upsertJsonUser({ tag, name, platform, trophies, bestTrophies, rank, clan, nowIso }) {
    const usersMap = this.readJsonMap();
    const existing = usersMap[tag];

    /** @type {UserRecord} */
    let record;

    if (!existing) {
      record = {
        id: generateUserId(),
        tag,
        name,
        platform,
        joinedAt: nowIso,
        lastPlayedAt: nowIso,
        lastActiveAt: nowIso,
        initialTrophies: trophies,
        currentTrophies: trophies,
        lastTrophyDelta: 0,
        totalTrophyGain: 0,
        bestTrophies: Math.max(trophies, bestTrophies),
        currentRank: rank,
        currentClan: clan,
        syncCount: 1,
      };
    } else {
      const statsChanged =
        existing.currentTrophies !== trophies ||
        existing.currentRank !== rank ||
        existing.currentClan !== clan;
      const trophyChanged = existing.currentTrophies !== trophies;

      record = {
        id: existing.id,
        tag: existing.tag,
        name,
        platform: platform !== 'unknown' ? platform : existing.platform,
        joinedAt: existing.joinedAt,
        lastPlayedAt: statsChanged ? nowIso : existing.lastPlayedAt,
        lastActiveAt: nowIso,
        initialTrophies: existing.initialTrophies,
        currentTrophies: trophies,
        lastTrophyDelta: trophyChanged ? trophies - existing.currentTrophies : existing.lastTrophyDelta,
        totalTrophyGain: trophies - existing.initialTrophies,
        bestTrophies: Math.max(existing.bestTrophies, bestTrophies, trophies),
        currentRank: rank,
        currentClan: clan,
        syncCount: existing.syncCount + 1,
      };
    }

    usersMap[tag] = record;
    this.writeJsonMap(usersMap);
    return record;
  }
}

module.exports = { UserRegistry };
