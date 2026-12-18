const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { afterEach, describe, it } = require('node:test');

const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');
const { ClashRoyaleService, normalizePlayerPayload } = require('../src/services/clashRoyale');
const { UserRegistry } = require('../src/services/userRegistry');
const { formatClanRole, getLeagueName, normalizePlayerTag } = require('../src/utils/format');

const tempDirs = [];

function createTempJsonPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clash-in-test-'));
  tempDirs.push(dir);
  return path.join(dir, 'users.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('format helpers', () => {
  it('normalizes tags cleanly and rejects invalid tags', () => {
    assert.equal(normalizePlayerTag(' 2pp '), '#2PP');
    assert.equal(normalizePlayerTag('%23abc123'), '#ABC123');
    assert.throws(() => normalizePlayerTag('a'), /Invalid Clash Royale player tag/);
    assert.throws(() => normalizePlayerTag('bad$tag'), /Invalid Clash Royale player tag/);
  });

  it('maps league numbers and clan roles', () => {
    assert.equal(getLeagueName(10), 'Ultimate Champion');
    assert.equal(getLeagueName(null), null);
    assert.equal(formatClanRole('coLeader'), 'Co-Leader');
    assert.equal(formatClanRole(null), 'Free Agent');
  });
});

describe('ClashRoyaleService', () => {
  it('normalizes live payload including Path of Legend and clanless fallback', () => {
    const withPol = normalizePlayerPayload({
      tag: '#2PP',
      name: 'Mihir',
      trophies: 8450,
      bestTrophies: 9000,
      role: 'leader',
      arena: { name: 'Legendary Arena' },
      clan: { tag: '#C1', name: 'Founders' },
      currentPathOfLegendSeasonResult: { leagueNumber: 10, rank: 420, trophies: 1900 },
    });
    assert.equal(withPol.rank, 'Ultimate Champion #420');
    assert.equal(withPol.clan, 'Founders');
    assert.equal(withPol.clanRole, 'Leader');

    const clanless = normalizePlayerPayload({
      tag: '#999',
      name: 'Solo',
      trophies: 5200,
      arena: { name: 'Arena 15' },
      clan: null,
    });
    assert.equal(clanless.rank, 'Arena 15');
    assert.equal(clanless.clan, 'No Clan');
    assert.equal(clanless.clanRole, 'Free Agent');
  });

  it('caches responses and enforces 429 backoff', async () => {
    let calls = 0;
    let nextStatus = 200;

    /** @type {typeof fetch} */
    const fakeFetch = async () => {
      calls += 1;
      if (nextStatus === 429) {
        return new Response('rate limited', { status: 429, headers: { 'retry-after': '15' } });
      }
      return new Response(
        JSON.stringify({
          tag: '#2PP',
          name: 'Mihir',
          trophies: 8500,
          arena: { name: 'Legendary Arena' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    };

    const config = loadConfig({
      CR_API_KEY: 'test-key',
      CACHE_TTL_SECONDS: '30',
      DEMO_MODE: 'false',
    });
    const service = new ClashRoyaleService(config, fakeFetch);

    const first = await service.getPlayerStats('2pp');
    const second = await service.getPlayerStats('#2PP');
    assert.equal(first.trophies, 8500);
    assert.equal(second.trophies, 8500);
    assert.equal(calls, 1);

    nextStatus = 429;
    await assert.rejects(() => service.getPlayerStats('#2PP', true), /rate limit/i);
    await assert.rejects(() => service.getPlayerStats('#999', true), /backoff active/i);
  });
});

describe('UserRegistry (1 row per user forever)', () => {
  it('preserves id, joinedAt, and initialTrophies while updating latest stats in-place', async () => {
    const registry = new UserRegistry({ jsonFilePath: createTempJsonPath() });

    const initial = await registry.upsertUser({
      tag: '#2PP',
      name: 'Mihir',
      platform: 'android',
      trophies: 8000,
      bestTrophies: 8500,
      rank: 'Master III',
      clan: 'Founders',
    });

    const afterWin = await registry.upsertUser({
      tag: '2pp',
      name: 'Mihir',
      platform: 'android',
      trophies: 8030,
      bestTrophies: 8500,
      rank: 'Champion',
      clan: 'Founders',
    });

    const noChangeSync = await registry.upsertUser({
      tag: '#2PP',
      name: 'Mihir',
      platform: 'android',
      trophies: 8030,
      bestTrophies: 8500,
      rank: 'Champion',
      clan: 'Founders',
    });

    const users = await registry.listUsers();
    assert.equal(users.length, 1);
    assert.equal(afterWin.id, initial.id);
    assert.equal(afterWin.joinedAt, initial.joinedAt);
    assert.equal(afterWin.initialTrophies, 8000);
    assert.equal(afterWin.lastTrophyDelta, 30);
    assert.equal(afterWin.totalTrophyGain, 30);
    assert.equal(noChangeSync.lastTrophyDelta, 30);
    assert.equal(noChangeSync.lastPlayedAt, afterWin.lastPlayedAt);
    assert.equal(noChangeSync.syncCount, 3);
  });
});

describe('Express HTTP API + Admin dashboard', () => {
  it('serves /health, /api/player/:tag, /api/register, and protects /admin/users', async () => {
    let trophies = 8400;
    /** @type {typeof fetch} */
    const fakeFetch = async () =>
      new Response(
        JSON.stringify({
          tag: '#ABC123',
          name: 'FounderKing',
          trophies,
          bestTrophies: 8600,
          role: 'coLeader',
          arena: { name: 'Legendary Arena' },
          clan: { tag: '#CL1', name: 'Elixir VC' },
          currentPathOfLegendSeasonResult: { leagueNumber: 10, rank: 150 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );

    const config = loadConfig({
      CR_API_KEY: 'live-key',
      ADMIN_KEY: 'super-secret-admin',
      CACHE_TTL_SECONDS: '0',
      DEMO_MODE: 'false',
    });
    const clashService = new ClashRoyaleService(config, fakeFetch);
    const userRegistry = new UserRegistry({ jsonFilePath: createTempJsonPath() });
    const { app } = createApp(config, { clashService, userRegistry });

    const server = await new Promise((resolve) => {
      const instance = app.listen(0, () => resolve(instance));
    });

    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const rootRes = await fetch(`${baseUrl}/`);
      assert.equal(rootRes.status, 200);
      const rootBody = await rootRes.json();
      assert.equal(rootBody.ok, true);

      const healthRes = await fetch(`${baseUrl}/health`);
      assert.equal(healthRes.status, 200);
      const healthBody = await healthRes.json();
      assert.equal(healthBody.ok, true);

      const regRes = await fetch(`${baseUrl}/api/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tag: '#REG1', name: 'OptInPlayer', trophies: 'not-a-number' }),
      });
      assert.equal(regRes.status, 200);
      const regBody = await regRes.json();
      assert.equal(regBody.user.currentTrophies, 0);

      const p1 = await fetch(`${baseUrl}/api/player/abc123?platform=android`);
      assert.equal(p1.status, 200);
      const p1Json = await p1.json();
      assert.equal(p1Json.trophies, 8400);
      assert.equal(p1Json.rank, 'Ultimate Champion #150');

      trophies = 8432;
      const p2 = await fetch(`${baseUrl}/api/player/abc123?platform=android`);
      assert.equal(p2.status, 200);

      const unauthAdmin = await fetch(`${baseUrl}/admin/users`);
      assert.equal(unauthAdmin.status, 401);

      const authAdmin = await fetch(`${baseUrl}/admin/users`, {
        headers: { 'x-admin-key': 'super-secret-admin' },
      });
      assert.equal(authAdmin.status, 200);
      const adminJson = await authAdmin.json();
      assert.equal(adminJson.totalUsers, 2);
      assert.equal(adminJson.users[0].name, 'FounderKing');
      assert.equal(adminJson.users[0].lastTrophyDelta, 32);
      assert.equal(adminJson.users[0].syncCount, 2);

      const htmlAdmin = await fetch(`${baseUrl}/admin?key=super-secret-admin`);
      assert.equal(htmlAdmin.status, 200);
      const htmlText = await htmlAdmin.text();
      assert.match(htmlText, /FounderKing/);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await userRegistry.close();
    }
  });
});
