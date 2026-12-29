import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createApp } from '../server.mjs';
import { openDatabase } from '../server/database.mjs';
import { rescued } from '../server/customers.mjs';
import { fits, rank, warnings } from '../src/taste.js';
import { homeRoute, returningUserRoute } from '../src/startup.js';

const key = () => randomBytes(32).toString('hex');
const PASSWORD = 'Valid-test-password-482!';
async function start(t, options = {}) {
  const app = createApp({ database: openDatabase(':memory:', { config: { driver: 'sqlite' } }), secureCookies: false, monitorEnabled: false, geminiKey: '', ...options });
  await new Promise((done) => app.server.listen(0, '127.0.0.1', done));
  t.after(() => app.close());
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const client = () => {
    let cookie = '';
    return async (path, data, method = data ? 'POST' : 'GET') => {
      const response = await fetch(base + path, { method, headers: { ...(cookie && { Cookie: cookie }), ...(data && { 'Content-Type': 'application/json' }) }, body: data && JSON.stringify(data) });
      if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
      return { status: response.status, body: await response.json() };
    };
  };
  const join = async (data) => {
    const call = client(), email = `${key().slice(0, 10)}@example.test`, r = await call('/api/auth/signup', { email, password: PASSWORD, ...data });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return Object.assign(call, { email, first: r.body.state });
  };
  const kitchen = async (name = 'Test Kitchen') => {
    const call = await join({ name, type: 'Restaurant', loc: 'Kochi' });
    await call('/api/profile', { lat: 9.9, lng: 76.7 }, 'PATCH');
    await call('/api/inventory', { product: 'Rice', category: 'Grocery', qty: 5, unit: 'kg', cost: 50, storage: 'Dry', expiresAt: new Date(Date.now() + 48 * 3600000).toISOString() });
    const s = (await call('/api/state')).body;
    const cooked = await call('/api/kitchen/bowls', { name: 'Rice bowl', diet: 'Veg', contains: 'Milk', price: 60, qty: 4, openHours: 2, ingredients: [{ inventoryItemId: s.inventory[s.bizId][0].id, qty: 2 }] });
    assert.equal(cooked.status, 200, JSON.stringify(cooked.body));
    return call;
  };
  return { app, client, join, kitchen, eater: (more = {}) => join({ kind: 'customer', name: 'Asha', diet: 'Veg', ...more }) };
}

test('a customer reserves, retries safely, collects with the code, and the rescue is counted', async (t) => {
  const { kitchen, eater } = await start(t), cook = await kitchen(), me = await eater();
  assert.equal(me.first.kind, 'customer');
  const [bowl] = me.first.menu, ask = { key: key(), bowlId: bowl.id, qty: 2 };
  const first = await me('/api/my/bowls', ask), retry = await me('/api/my/bowls', ask);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(retry.body.result.id, first.body.result.id);
  assert.equal(retry.body.state.menu[0].remaining, 2, 'a retry must not reserve twice');
  const [order] = first.body.state.myBowls;
  assert.match(order.code, /^\d{4}$/);
  const waiting = (await cook('/api/state')).body.bowlOrders[0];
  assert.deepEqual([waiting.name, waiting.qty, 'code' in waiting], ['Asha', 2, false]);
  assert.doesNotMatch(JSON.stringify(waiting), new RegExp(me.email), 'the kitchen never gets the email');
  assert.equal((await cook(`/api/kitchen/bowl-orders/${waiting.id}/collect`, { code: order.code })).status, 200);
  const after = (await me('/api/state')).body;
  assert.deepEqual([after.myBowls[0].status, after.myBowls[0].code], ['Collected', null]);
  // Two of four bowls made from 2 kg of rice: 1 kg, at 4.45 kg CO2e and 2,248 litres per kg.
  assert.deepEqual(after.saved, { bowls: 2, kg: 1, carbon: 4.45, litres: 2248 });
  assert.equal((await me(`/api/my/bowls/${order.id}/cancel`, {})).status, 409);
});

test('customers and kitchens can never open each other’s side', async (t) => {
  const { kitchen, eater, client } = await start(t), cook = await kitchen(), me = await eater(), other = await eater({ name: 'Joel' });
  const text = JSON.stringify((await me('/api/state')).body);
  for (const secret of ['inventory', 'salesHistory', 'businesses', 'password', cook.email, '76.7']) assert.ok(!text.includes(secret), `customer state holds ${secret}`);
  for (const [path, method] of [['/api/inventory', 'POST'], ['/api/kitchen/bowls', 'POST'], ['/api/orders', 'POST'], ['/api/profile', 'PATCH'], ['/api/onboarding', 'POST'], ['/api/settings', 'PATCH']])
    assert.equal((await me(path, {}, method)).status, 403, path);
  assert.equal((await cook('/api/my/bowls', { key: key(), bowlId: me.first.menu[0].id, qty: 1 })).status, 404);
  assert.equal((await client()('/api/my/bowls', { key: key(), bowlId: me.first.menu[0].id, qty: 1 })).status, 401);
  const order = (await me('/api/my/bowls', { key: key(), bowlId: me.first.menu[0].id, qty: 1 })).body.state.myBowls[0];
  assert.equal((await other(`/api/my/bowls/${order.id}/cancel`, {})).status, 404, 'someone else cannot cancel it');
  assert.equal((await other('/api/state')).body.myBowls.length, 0);
  assert.equal((await me(`/api/my/bowls/${order.id}/cancel`, {})).body.state.menu[0].remaining, 4);
});

test('one email is one account, and one sign-in form works for both kinds', async (t) => {
  const { kitchen, eater, client } = await start(t), cook = await kitchen(), me = await eater();
  assert.equal((await client()('/api/auth/signup', { email: me.email.toUpperCase(), password: PASSWORD, name: 'Copy', type: 'Café', loc: 'Kochi' })).status, 409);
  assert.equal((await client()('/api/auth/signup', { kind: 'customer', email: cook.email, password: PASSWORD, name: 'Copy' })).status, 409);
  const again = client();
  assert.equal((await again('/api/auth/login', { email: me.email, password: PASSWORD })).body.state.kind, 'customer');
  assert.equal((await again('/api/auth/login', { email: cook.email, password: PASSWORD })).body.state.kind, undefined);
  const wrong = await Promise.all([me.email, cook.email, 'nobody@example.test'].map((email) => client()('/api/auth/login', { email, password: 'Wrong-password-000' })));
  assert.deepEqual(wrong.map((r) => [r.status, r.body.error]), Array(3).fill([401, 'Email or password is incorrect.']), 'the reply never says which emails exist');
  assert.equal((await me('/api/auth/logout', {})).status, 200);
  assert.equal((await me('/api/state')).body.authed, false);
});

test('signing out really ends the session, even if the cookie is kept', async (t) => {
  const { app, eater } = await start(t), me = await eater();
  assert.equal(app.service.one('SELECT COUNT(*) n FROM customer_sessions').n, 1);
  await me('/api/auth/logout', {});
  assert.equal(app.service.one('SELECT COUNT(*) n FROM customer_sessions').n, 0);
});

test('bowls reserved as a guest come along when that person makes an account', async (t) => {
  const { kitchen, client, eater } = await start(t); await kitchen();
  const guest = client(), mine = key(), [bowl] = (await guest('/api/bowls')).body.bowls;
  await guest('/api/bowls/reserve', { key: mine, bowlId: bowl.id, qty: 1, name: 'Asha' });
  const me = await eater({ keys: [mine] }), thief = await eater({ name: 'Joel', keys: [key(), mine] });
  assert.equal(me.first.myBowls.length, 1);
  assert.equal(thief.first.myBowls.length, 0, 'an order belongs to one account');
});

test('preferences are checked, saved, and only the distance leaves the server', async (t) => {
  const { kitchen, eater } = await start(t); await kitchen(); const me = await eater();
  assert.equal('km' in me.first.menu[0], false);
  const s = (await me('/api/my/profile', { diet: 'Egg', avoid: ['Milk', 'Milk'], lat: 9.91, lng: 76.7 }, 'PATCH')).body.state;
  assert.deepEqual(s.customer, { name: 'Asha', diet: 'Egg', avoid: ['Milk'], located: true });
  assert.equal(s.menu[0].km, 1.1);
  assert.equal((await me('/api/my/profile', { lat: null, lng: null }, 'PATCH')).body.state.customer.located, false);
  for (const bad of [{ diet: 'Meat' }, { avoid: ['constructor'] }, { avoid: 'Milk' }, { lat: 200, lng: 1 }, { lat: 9 }, { lat: '9', lng: '76' }, { name: '' }])
    assert.equal((await me('/api/my/profile', bad, 'PATCH')).status, 400, JSON.stringify(bad));
  for (const bad of [{ qty: 7 }, { qty: 0 }, { qty: 1.5 }, { key: 'short' }, { bowlId: 'nope' }])
    assert.ok((await me('/api/my/bowls', { key: key(), bowlId: s.menu[0].id, qty: 1, ...bad })).status >= 400, JSON.stringify(bad));
});

test('the customer helper works offline and sends Gemini no names, places or allergies', async (t) => {
  const sent = [], reply = { answer: 'Open Bowls.', page: 'my-find' };
  const { kitchen, eater } = await start(t, { geminiKey: 'test-key', fetchImpl: async (url, options) => { sent.push(options.body); return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] }); } });
  await kitchen('Secret Name Kitchen'); const me = await eater();
  await me('/api/my/profile', { avoid: ['Sesame'], lat: 9.91, lng: 76.7 }, 'PATCH');
  const r = await me('/api/chat', { message: 'What can I eat?', page: 'my-home' });
  assert.deepEqual([r.body.source, r.body.links[0].href], ['gemini', '#/my/find']);
  assert.match(sent[0], /Rice bowl/); assert.doesNotMatch(sent[0], /Secret Name|Asha|example\.test|Kochi|Sesame|76\.7/);
  await me('/api/my/profile', { avoid: ['Milk'] }, 'PATCH');
  await me('/api/chat', { message: 'What can I eat?', page: 'my-home' });
  assert.doesNotMatch(sent[1], /Rice bowl|Milk/, 'a bowl they want a warning about is never suggested, and the reason is not sent');
  const offline = await start(t);
  const plain = await (await offline.eater())('/api/chat', { message: 'I have a nut allergy, is it safe?' });
  assert.equal(plain.body.source, 'guide'); assert.match(plain.body.answer, /always ask/i);
});

test('taste: diets nest, warnings read every label, and the best pick is never one they avoid', () => {
  const bowl = (more) => ({ id: 'b', name: 'Bowl', diet: 'Veg', contains: 'None', ingredients: ['Rice'], closesAt: '2030-01-01T10:00:00Z', ...more });
  assert.deepEqual(['Veg', 'Egg', 'Non-veg'].map((d) => fits(bowl({ diet: 'Egg' }), d)), [false, true, true]);
  assert.deepEqual(warnings(bowl({ contains: 'Groundnuts, curd' }), ['Milk', 'Peanut', 'Soy']), ['Milk', 'Peanut']);
  assert.deepEqual(warnings(bowl({ ingredients: ['Paneer'] }), ['Milk']), ['Milk']);
  assert.deepEqual(warnings(bowl({ name: 'Eggplant curry' }), ['Egg']), []);
  const menu = [bowl({ id: 'far', km: 5 }), bowl({ id: 'near', km: 1 }), bowl({ id: 'milk', km: 0.1, contains: 'Milk' }), bowl({ id: 'meat', km: 0.2, diet: 'Non-veg' })];
  assert.deepEqual(rank(menu, { diet: 'Veg', avoid: ['Milk'] }).map((b) => b.id), ['near', 'far']);
});

test('rescued food counts only what was collected, and unknown foods add no carbon', () => {
  const order = (more) => ({ status: 'Collected', qty: 1, made: 2, kg: 3, ingredients: JSON.stringify([{ product: 'Mystery', unit: 'kg', qty: 3 }]), ...more });
  assert.deepEqual(rescued([order(), order({ status: 'Reserved' }), order({ status: 'Cancelled' })]), { bowls: 1, kg: 1.5, carbon: 0, litres: 0 });
});

test('the demo has a customer with a real history and bowls to choose from', async () => {
  const { seedDemo } = await import('../scripts/demo.mjs');
  const { state } = await import('../server/customers.mjs'), { Service } = await import('../server/service.mjs');
  const db = openDatabase(':memory:', { config: { driver: 'sqlite' } }), service = new Service(db);
  try {
    seedDemo(db);
    const s = state(service, service.one('SELECT * FROM customers'));
    assert.equal(s.menu.length, 5); assert.ok(s.menu.every((b) => b.km > 0));
    assert.equal(s.saved.bowls, 8); assert.ok(s.saved.carbon > 0 && s.saved.litres > 0);
    assert.equal(rank(s.menu, s.customer).length, 4, 'the peanut bowl is held back');
  } finally { db.close(); }
});

test('each kind of account opens its own home', () => {
  assert.equal(homeRoute({ authed: true, onboarded: true, kind: 'customer' }), '#/my/home');
  assert.equal(homeRoute({ authed: true, onboarded: false }), '#/onboarding');
  for (const hash of ['', '#/signup/customer', '#/eat', '#/app/inventory']) assert.equal(returningUserRoute({ authed: true, onboarded: true, kind: 'customer' }, hash), '#/my/home', hash);
  assert.equal(returningUserRoute({ authed: true, onboarded: true, kind: 'customer' }, '#/my/codes'), null);
  assert.equal(returningUserRoute({ authed: true, onboarded: true }, '#/my/codes'), '#/app/dashboard');
});
