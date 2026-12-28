import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createApp } from '../server.mjs';
import { openDatabase } from '../server/database.mjs';
import { context, guideAnswer } from '../server/assistant.mjs';
import { mood, says, spareOf } from '../src/talk.js';
import { nextSteps } from '../src/guide.js';
import { SPARKS, WATER_PER_KG, fact, litres } from '../src/spark.js';

const key = () => randomBytes(32).toString('hex');
async function start(t, options = {}) {
  const app = createApp({ database: openDatabase(':memory:', { config: { driver: 'sqlite' } }), secureCookies: false, monitorEnabled: false, geminiKey: '', ...options });
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done));
  t.after(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const client = () => {
    let cookie = '';
    return async (path, data) => {
      const response = await fetch(base + path, { method: data ? 'POST' : 'GET', headers: { ...(cookie && { Cookie: cookie }), ...(data && { 'Content-Type': 'application/json' }) }, body: data && JSON.stringify(data) });
      if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
      return { status: response.status, headers: response.headers, body: await response.json() };
    };
  };
  const kitchen = async (name = 'Test Kitchen') => {
    const call = client();
    const signup = await call('/api/auth/signup', { email: `${key().slice(0, 10)}@example.test`, password: 'Valid-test-password-482!', name, type: 'Restaurant', loc: 'Kochi' });
    assert.equal(signup.status, 200, JSON.stringify(signup.body));
    return call;
  };
  return { client, kitchen };
}
async function stock(call, product, category, qty) {
  const r = await call('/api/inventory', { product, category, qty, unit: 'kg', cost: 50, storage: 'Refrigerated', expiresAt: new Date(Date.now() + 48 * 3600000).toISOString() });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const s = (await call('/api/state')).body;
  return s.inventory[s.bizId].find((i) => i.product === product);
}
const bowl = (item, more = {}) => ({ name: 'Rice bowl', diet: 'Veg', contains: 'None', price: 60, qty: 4, openHours: 2, ingredients: [{ inventoryItemId: item.id, qty: 1.5 }], ...more });

test('cooking takes stock out, and a guest can reserve, retry, and collect with the code', async (t) => {
  const { client, kitchen } = await start(t), cook = await kitchen(), guest = client(), rice = await stock(cook, 'Rice', 'Grocery', 5);
  assert.equal((await cook('/api/kitchen/bowls', bowl(rice))).status, 200);
  let s = (await cook('/api/state')).body;
  assert.equal(s.inventory[s.bizId][0].qty, 3.5);
  const [shown] = (await guest('/api/bowls')).body.bowls;
  assert.equal(shown.remaining, 4);
  const mine = key(), ask = { key: mine, bowlId: shown.id, qty: 3, name: 'Asha' };
  const first = await guest('/api/bowls/reserve', ask), retry = await guest('/api/bowls/reserve', ask);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(retry.body.result.code, first.body.result.code);
  assert.equal((await guest('/api/bowls')).body.bowls[0].remaining, 1, 'a retry must not reserve twice');
  assert.equal((await guest('/api/bowls/reserve', { ...ask, key: key(), qty: 2 })).status, 409);

  s = (await cook('/api/state')).body;
  assert.equal(s.bowlOrders.length, 1);
  assert.equal('code' in s.bowlOrders[0], false, 'the kitchen never sees the code');
  const path = `/api/kitchen/bowl-orders/${s.bowlOrders[0].id}/collect`, { code } = first.body.result, wrong = code === '0000' ? '1111' : '0000';
  assert.equal((await cook(path, { code: wrong })).status, 400);
  assert.equal((await (await kitchen('Other'))(path, { code })).status, 404, 'another kitchen cannot hand it over');
  assert.equal((await cook(path, { code })).status, 200);
  s = (await cook('/api/state')).body;
  assert.equal(s.bowlStats.eaten, 3);
  assert.equal((await guest('/api/bowls/cancel', { key: mine })).status, 409);
});

test('five wrong codes lock an order, and cancelling returns the bowls', async (t) => {
  const { client, kitchen } = await start(t), cook = await kitchen(), guest = client();
  await cook('/api/kitchen/bowls', bowl(await stock(cook, 'Rice', 'Grocery', 5)));
  const [shown] = (await guest('/api/bowls')).body.bowls, mine = key();
  const { code } = (await guest('/api/bowls/reserve', { key: mine, bowlId: shown.id, qty: 2, name: 'Asha' })).body.result;
  const path = `/api/kitchen/bowl-orders/${(await cook('/api/state')).body.bowlOrders[0].id}/collect`;
  for (let i = 0; i < 5; i++) assert.equal((await cook(path, { code: code === '0000' ? '1111' : '0000' })).status, 400);
  assert.equal((await cook(path, { code })).status, 429);
  assert.equal((await guest('/api/bowls/cancel', { key: key() })).status, 404);
  assert.equal((await guest('/api/bowls/cancel', { key: mine })).status, 200);
  assert.equal((await guest('/api/bowls')).body.bowls[0].remaining, 4);
});

test('bowls need honest labels, enough stock and a signed-in kitchen', async (t) => {
  const { client, kitchen } = await start(t), cook = await kitchen(), chicken = await stock(cook, 'Chicken', 'Meat & Poultry', 5);
  for (const bad of [{ diet: 'Veg' }, { diet: 'Non-veg', contains: '' }, { diet: 'Non-veg', ingredients: [{ inventoryItemId: chicken.id, qty: 9 }] }, { diet: 'Non-veg', openHours: 60 }])
    assert.ok((await cook('/api/kitchen/bowls', bowl(chicken, bad))).status >= 400, JSON.stringify(bad));
  assert.equal((await cook('/api/state')).body.bowls.length, 0);
  assert.equal((await client()('/api/kitchen/bowls', bowl(chicken, { diet: 'Non-veg' }))).status, 401);
});

test('the helper needs sign-in, works without a key, and survives a Gemini failure', async (t) => {
  let sent = [];
  const reply = { value: null };
  const online = await start(t, { geminiKey: 'test-key', fetchImpl: async (url, options) => { sent.push({ url, options }); if (!reply.value) throw new Error('down'); return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply.value) }] } }] }); } });
  assert.equal((await online.client()('/api/chat', { message: 'hi' })).status, 401);
  const call = await online.kitchen('Secret Name Kitchen');
  const down = await call('/api/chat', { message: 'How does the code work?' });
  assert.equal(down.body.source, 'guide');
  assert.match(down.body.answer, /4-digit/);
  reply.value = { answer: 'Open Bowls.', page: 'bowls' };
  const up = await call('/api/chat', { message: 'How do I sell bowls?' });
  assert.equal(up.body.source, 'gemini');
  assert.equal(up.body.links[0].href, '#/app/bowls');
  for (const { url, options } of sent) {
    assert.doesNotMatch(url, /test-key/);
    assert.doesNotMatch(options.body, /Secret Name|example\.test|Kochi/);
  }
  assert.equal((await call('/api/chat', { message: 'x'.repeat(501) })).status, 400);
  const offline = await start(t);
  assert.equal((await (await offline.kitchen())('/api/chat', { message: 'Where is my stock?' })).body.source, 'guide');
});

test('framing stays blocked unless the local demo asks for it', async (t) => {
  const { client } = await start(t), { headers } = await client()('/api/bowls');
  assert.equal(headers.get('x-frame-options'), 'DENY');
  assert.match(headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('talking food takes its mood from real hours and ignores tiny leftovers', () => {
  assert.deepEqual([0, 6, 30, 100, 900].map(mood), ['gone', 'panic', 'worried', 'calm', 'sleepy']);
  const item = { id: 'a', product: 'Rice', unit: 'kg', shelfHours: 100, surplus: { mid: 0.01 }, availableToList: 9 };
  assert.equal(spareOf(item), 0);
  assert.equal(says(item), says(item));
  assert.equal(spareOf({ ...item, surplus: { mid: 4 }, availableToList: 3 }), 3);
});

test('the next step guides a new kitchen: food, then a sale, then its location', () => {
  const state = { bizId: 'b', businesses: [{ id: 'b' }], inventory: { b: [] } };
  assert.equal(nextSteps(state)[0].id, 'first-stock');
  state.inventory.b = [{ id: 'i', product: 'Rice', unit: 'kg', qty: 2, shelfHours: 90, forecastAvailable: false }];
  assert.deepEqual(nextSteps(state).map((s) => s.id), ['record-sale', 'location']);
  assert.equal(guideAnswer('what should I do now?', context(state)).source, 'guide');
});

test('did-you-know amounts come from the published figures, and the guide can brainstorm', () => {
  assert.equal(litres(SPARKS.find((s) => s.food === 'Rice')), '2.2');
  assert.equal(litres(SPARKS.find((s) => s.food === 'Eggs')), '29');
  for (const s of SPARKS) { assert.ok(WATER_PER_KG[s.food] > 0); assert.doesNotMatch(fact(s), /NaN|undefined/); }
  assert.match(guideAnswer('Brainstorm with me on wasting less tomatoes').answer, /gravy/);
});
