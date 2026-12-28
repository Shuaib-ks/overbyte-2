import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createApp } from '../server.mjs';
import { upstream } from '../src/upstream.js';
import { openDatabase } from '../server/database.mjs';

const password = 'Valid-test-password-482!';
const future = (hours = 48) => new Date(Date.now() + hours * 3_600_000).toISOString();
const inventoryOf = (state) => state.inventory[state.bizId];

async function fixture(t) {
  const parent = resolve(tmpdir());
  const directory = await mkdtemp(join(parent, 'overbyte-http-test-'));
  const dbPath = join(directory, 'test.sqlite');
  let app;
  let base;
  async function start() {
    const database = openDatabase(dbPath, { config: { driver: process.env.OVERBYTE_SQLITE_DRIVER === 'libsql' ? 'libsql' : 'sqlite' } });
    app = createApp({ database, secureCookies: false, monitorEnabled: false });
    await new Promise((resolveListen, reject) => {
      app.server.once('error', reject);
      app.server.listen(0, '127.0.0.1', resolveListen);
    });
    base = `http://127.0.0.1:${app.server.address().port}`;
  }
  await start();
  t.after(async () => {
    if (app) await app.close();
    // libsql native statement handles are finalized by GC before Windows unlinks files.
    global.gc?.();
    // Only remove the unique directory allocated by this fixture.
    assert.ok(directory.startsWith(parent + sep));
    assert.ok(directory.slice(parent.length + 1).startsWith('overbyte-http-test-'));
    await rm(directory, { recursive: true, force: true });
  });
  const client = () => {
    let cookie = '';
    return {
      async request(path, { method = 'GET', data, headers = {} } = {}) {
        const response = await fetch(base + path, {
          method,
          headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
          body: data === undefined ? undefined : JSON.stringify(data),
          redirect: 'manual',
        });
        const setCookie = response.headers.get('set-cookie');
        if (setCookie) cookie = setCookie.split(';')[0];
        const text = await response.text();
        let body = text;
        if (response.headers.get('content-type')?.includes('application/json')) body = JSON.parse(text);
        return { status: response.status, body, headers: response.headers };
      },
      async getState() {
        const response = await this.request('/api/state');
        assert.equal(response.status, 200, JSON.stringify(response.body));
        return response.body;
      },
      async post(path, data = {}) { return this.request(path, { method: 'POST', data }); },
      async signup(name) {
        this.email = `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}-${randomUUID()}@example.test`;
        const response = await this.post('/api/auth/signup', { email: this.email, password, name, type: 'Restaurant', loc: 'Bengaluru' });
        assert.equal(response.status, 200, JSON.stringify(response.body));
        this.bizId = response.body.state.bizId;
        return response;
      },
    };
  };
  return {
    client,
    get app() { return app; },
    async restart() { await app.close(); app = null; await start(); },
  };
}

async function addInventory(client, overrides = {}) {
  const response = await client.post('/api/inventory', {
    product: 'Chicken Breast', category: 'Meat & Poultry', unit: 'kg', qty: 18,
    cost: 220, market: 240, expiresAt: future(), dailyDemand: 7,
    storage: 'Refrigerated', supplier: 'Test supplier', batch: 'BATCH-001', ...overrides,
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  const item = inventoryOf(response.body.state).find((row) => row.id === response.body.result.id);
  assert.ok(item);
  return item;
}

const stockOf = (state, id) => inventoryOf(state).find((row) => row.id === id);

test('a kitchen with nothing connected adds, edits, sells and adjusts stock by hand', async (t) => {
  const app = await fixture(t), me = app.client();
  await me.signup('Standalone Kitchen');
  const start = await me.getState();
  assert.deepEqual(start.sensors, []);
  assert.deepEqual(inventoryOf(start) ?? [], []);

  const item = await addInventory(me, { product: 'Rice', category: 'Grains', qty: 20, dailyDemand: 4 });
  assert.equal(item.qty, 20);

  const sale = await me.post('/api/sales', { items: [{ inventoryItemId: item.id, qty: 5 }], idempotencyKey: randomUUID() });
  assert.equal(sale.status, 200, JSON.stringify(sale.body));
  assert.equal(stockOf(sale.body.state, item.id).qty, 15);
  assert.equal(sale.body.state.salesHistory.length, 1);

  for (const [kind, delta, left] of [['received', 10, 25], ['adjustment', -2, 23], ['waste', -1, 22], ['donated', -2, 20]]) {
    const moved = await me.post(`/api/inventory/${item.id}/adjust`, { delta, kind });
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.equal(stockOf(moved.body.state, item.id).qty, left);
  }
  const used = await me.post(`/api/inventory/${item.id}/consume`, { qty: 3 });
  assert.equal(stockOf(used.body.state, item.id).qty, 17);

  const edited = await me.request(`/api/inventory/${item.id}`, { method: 'PATCH', data: { storage: 'Dry storage', dailyDemand: 6 } });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal(stockOf(edited.body.state, item.id).storage, 'Dry storage');
  assert.equal(stockOf(edited.body.state, item.id).qty, 17);

  const tooMuch = await me.post('/api/sales', { items: [{ inventoryItemId: item.id, qty: 18 }], idempotencyKey: randomUUID() });
  assert.equal(tooMuch.status, 409);
  assert.equal(stockOf(await me.getState(), item.id).qty, 17);
});

// OverByte ships no POS connector. This stands in for one: a separate signed-in client that posts receipts and deliveries to the same API.
test('a simulated till can sync beside manual work, and stock carries on when it goes away', async (t) => {
  const app = await fixture(t), me = app.client(), till = app.client();
  await me.signup('Till Kitchen');
  assert.equal((await till.post('/api/auth/login', { email: me.email, password })).status, 200);
  const item = await addInventory(me, { product: 'Tomatoes', category: 'Vegetables', qty: 30 });

  const receipt = { items: [{ inventoryItemId: item.id, qty: 4 }], idempotencyKey: 'till-receipt-1001' };
  assert.equal((await till.post('/api/sales', receipt)).status, 200);
  assert.equal((await till.post('/api/sales', receipt)).status, 200); // A re-sent receipt must not sell twice.
  assert.equal(stockOf(await me.getState(), item.id).qty, 26);
  assert.equal((await till.post(`/api/inventory/${item.id}/adjust`, { delta: 6, kind: 'received' })).status, 200);
  assert.equal((await me.post('/api/sales', { items: [{ inventoryItemId: item.id, qty: 2 }], idempotencyKey: randomUUID() })).status, 200);
  assert.equal(stockOf(await me.getState(), item.id).qty, 30);

  await till.post('/api/auth/logout');
  assert.equal((await till.post('/api/sales', { ...receipt, idempotencyKey: 'till-receipt-1002' })).status, 401);
  const after = await me.post('/api/sales', { items: [{ inventoryItemId: item.id, qty: 5 }], idempotencyKey: randomUUID() });
  assert.equal(after.status, 200);
  assert.equal(stockOf(after.body.state, item.id).qty, 25);
  assert.equal(after.body.state.salesHistory.length, 3);
});

test('moving money upstream always adds up to the same budget', () => {
  assert.deepEqual(upstream({ budget: 100, movePct: 10, savePct: 30 }), { put: 10, back: 30, treating: 70, free: 20, perRupee: 3 });
  assert.equal(upstream({ budget: 100, movePct: 10, savePct: 10 }).free, 0);
  assert.equal(upstream({ budget: 100, movePct: 10, savePct: 4 }).free, -6);
});
