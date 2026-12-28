import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { buildNeeds, planList } from '../src/tomorrow.js';
import { openDatabase } from '../server/database.mjs';
import { Service } from '../server/service.mjs';

const listing = (o = {}) => ({ id: 'l', own: false, status: 'Active', product: 'Rice', category: 'Grocery', unit: 'kg', qtyRemaining: 10, minOrder: 1, price: 40, shelfHours: 72, dist: 3, ...o });
const need = { product: 'rice', unit: 'kg', qty: 12, category: 'Grocery' };

test('the list fills from the nearest kitchens first and leaves only the rest to buy fresh', () => {
  const [plan] = planList([need], [listing({ id: 'far', dist: 9 }), listing({ id: 'near', dist: 2, qtyRemaining: 8 })]);
  assert.deepEqual(plan.offers.map((o) => [o.listing.id, o.qty]), [['near', 8], ['far', 4]]);
  assert.deepEqual([plan.nearby, plan.fresh], [12, 0]);
});

test('the list skips own, spoiling, wrong-unit, far and carbon-losing food', () => {
  const [plan] = planList([{ ...need, qty: 1 }], [listing({ own: true }), listing({ shelfHours: 5 }), listing({ unit: 'g' }), listing({ dist: 90 }), listing({ product: 'rice', qtyRemaining: 1, dist: 24 })]);
  assert.equal(plan.offers.length, 0);
  assert.equal(plan.skipped, 2);
  assert.equal(plan.fresh, 1);
});

test('forecast shortages prefill the list, saved quantities win, and well-stocked food is marked as covered', () => {
  const inventory = [
    { product: 'Rice', unit: 'kg', category: 'Grocery', shortage: { qty: 6 }, forecastAvailable: true, shelfHours: 50 },
    { product: 'Milk', unit: 'L', category: 'Dairy', shortage: null, forecastAvailable: true, shelfHours: 50 },
  ];
  assert.deepEqual(buildNeeds(inventory).needs.map((n) => [n.product, n.qty]), [['Rice', 6]]);
  assert.deepEqual(buildNeeds(inventory).covered.map((n) => n.product), ['Milk']);
  assert.equal(buildNeeds(inventory, [{ product: 'RICE', unit: 'kg', qty: 9 }]).needs[0].qty, 9);
  assert.equal(buildNeeds(inventory, [{ product: 'Rice', unit: 'kg', qty: 0 }]).needs.length, 0);
});

function setup(t) {
  const db = openDatabase(':memory:', { config: { driver: 'sqlite' } }), service = new Service(db);
  t.after(() => db.close());
  const account = (name, lat) => {
    const user = service.signup({ name, loc: 'Test', email: `${randomUUID()}@example.test`, password: 'Tomorrow-test-pass-1' }).user;
    service.profile(user.business_id, { lat, lng: 76.7 });
    return user;
  };
  const seller = account('Seller', 9.9), buyer = account('Secret Buyer', 9.92), far = account('Far', 12);
  const stock = (user) => service.addInventory(user.business_id, { product: 'Tomatoes', category: 'Produce', unit: 'kg', qty: 20, cost: 30, dailyDemand: 2, expiresAt: new Date(Date.now() + 72 * 3600000).toISOString() }).id;
  const item = stock(seller);
  stock(far);
  return { service, seller, buyer, far, item };
}
const ask = (service, user, qty, product = 'tomatoes') => service.shareNeeds(user.business_id, { items: [{ product, unit: 'kg', qty }] });

test('sharing a need reaches nearby holders once a day without naming the buyer', (t) => {
  const { service, seller, buyer, far } = setup(t);
  assert.equal(ask(service, buyer, 6).told, 1);
  ask(service, buyer, 7);
  const state = service.state(seller), told = state.notifications.filter((n) => /near you needs/.test(n.title));
  assert.equal(told.length, 1);
  assert.deepEqual([state.demandNearby[0].qty, state.demandNearby[0].kitchens, state.demandNearby[0].spare], [7, 1, 14]);
  assert.ok(!JSON.stringify([told, state.demandNearby]).includes(buyer.business_id) && !/Secret/.test(JSON.stringify([told, state.demandNearby])));
  assert.equal(service.state(far).demandNearby.length, 0);
  assert.deepEqual(service.state(buyer).needs, [{ product: 'tomatoes', unit: 'kg', qty: 7 }]);
  assert.throws(() => ask(service, buyer, -1), /Quantity/);
  assert.throws(() => service.shareNeeds(buyer.business_id, { items: [] }), /between 1 and 50/);
  service.run('UPDATE needs SET expires_at=?', new Date(Date.now() - 1).toISOString());
  assert.equal(service.state(seller).demandNearby.length, 0);
});

test('reserving reduces the need, cancelling restores it, and only the buyer sees the code', (t) => {
  const { service, seller, buyer, item } = setup(t);
  ask(service, buyer, 6);
  const listingId = service.createListing(seller.business_id, { inventoryItemId: item, qty: 10, price: 20, minOrder: 1, pickup: 'Today' }).id;
  const order = service.createOrder(buyer.business_id, { listingId, qty: 4, idempotencyKey: randomUUID() }).id;
  assert.equal(service.state(buyer).needs[0].qty, 2);
  const mine = service.state(buyer).orders[0], theirs = service.state(seller).orders[0];
  assert.match(mine.code, /^\d{4}$/);
  assert.equal(theirs.code, undefined);
  assert.equal(theirs.hasCode, true);
  assert.throws(() => service.pickupStep(seller.business_id, order, { stage: 'Arrived' }), (e) => e.status === 403);
  service.pickupStep(buyer.business_id, order, { stage: 'Arrived' });
  service.pickupStep(buyer.business_id, order, { stage: 'On my way' });
  assert.equal(service.state(seller).orders[0].pickupStage, 'Arrived');
  service.cancelOrder(buyer.business_id, order);
  assert.equal(service.state(buyer).needs[0].qty, 6);
});

test('a handover needs the right code, locks after five wrong tries, and a new code unlocks it', (t) => {
  const { service, seller, buyer, item } = setup(t), s = seller.business_id;
  const listingId = service.createListing(s, { inventoryItemId: item, qty: 5, price: 20, minOrder: 1, pickup: 'Today' }).id;
  const order = service.createOrder(buyer.business_id, { listingId, qty: 5, idempotencyKey: randomUUID() }).id;
  const code = () => service.state(buyer).orders[0].code;
  const wrong = () => String((Number(code()) + 1) % 10000).padStart(4, '0');
  assert.throws(() => service.advanceOrder(s, order), /does not match/);
  for (let i = 0; i < 4; i++) assert.throws(() => service.advanceOrder(s, order, { code: wrong() }), /does not match/);
  assert.throws(() => service.advanceOrder(s, order, { code: code() }), (e) => e.status === 429);
  assert.equal(service.state(seller).orders[0].status, 'Ready for pickup');
  service.pickupStep(buyer.business_id, order, { newCode: true });
  service.advanceOrder(s, order, { code: code() });
  assert.equal(service.state(buyer).orders[0].status, 'Picked up');
  assert.equal(service.state(buyer).orders[0].code, undefined);
});
