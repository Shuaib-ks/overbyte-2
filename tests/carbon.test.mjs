import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { footprint, foodCarbon, tripCarbon, netRescue } from '../src/carbon.js';
import { openDatabase } from '../server/database.mjs';
import { Service } from '../server/service.mjs';

const future = (hours = 48) => new Date(Date.now() + hours * 3_600_000).toISOString();
function setup(t) {
  const db = openDatabase(':memory:', { config: { driver: 'sqlite' } }), service = new Service(db);
  t.after(() => db.close());
  const account = (name, lat, lng) => {
    const user = service.signup({ name, loc: 'Test', email: `${randomUUID()}@example.test`, password: 'Carbon-test-password-1' }).user;
    if (lat != null) service.profile(user.business_id, { lat, lng });
    return user;
  };
  const add = (user, overrides = {}) => service.addInventory(user.business_id, {
    product: 'Chicken Breast', category: 'Meat & Poultry', unit: 'kg', qty: 20, cost: 200, expiresAt: future(), ...overrides }).id;
  const trade = (seller, buyer, item, qty) => {
    const listing = service.createListing(seller.business_id, { inventoryItemId: item, qty, price: 150, minOrder: 1, pickup: 'Today' }).id;
    const order = service.createOrder(buyer.business_id, { listingId: listing, qty, idempotencyKey: randomUUID() }).id;
    return () => service.advanceOrder(seller.business_id, order, { code: service.one('SELECT code FROM handovers WHERE order_id=?', order).code });
  };
  return { service, account, add, trade };
}

test('food factors match whole product names, use cautious category fallbacks, and never guess', () => {
  assert.equal(footprint({ product: 'Tomatoes', category: 'Produce' }).perKg, 2.09);
  assert.equal(footprint({ product: 'Eggplant', category: 'Produce' }).perKg, 0.53);
  assert.equal(footprint({ product: 'Coconut milk', category: 'Dairy' }), null);
  assert.equal(footprint({ product: 'Mystery sauce', category: 'Other' }), null);
  assert.equal(footprint({ product: 'Thing', category: 'constructor' }), null);
  assert.equal(foodCarbon({ product: 'Rice', category: 'Grocery', unit: 'g', qty: 500 }), 2.23);
  assert.equal(foodCarbon({ product: 'Bread', category: 'Bakery', unit: 'pcs', qty: 10 }), null);
});

test('net rescue subtracts the return trip and exposes pickups that emit more than they save', () => {
  assert.equal(tripCarbon(10), 6.5);
  assert.equal(tripCarbon(null), null);
  const near = netRescue({ product: 'Chicken', unit: 'kg', qty: 10, distanceKm: 4 });
  assert.deepEqual([near.food, near.trip, near.net], [98.7, 2.6, 96.1]);
  const far = netRescue({ product: 'Potatoes', unit: 'kg', qty: 5, distanceKm: 60 });
  assert.ok(far.net < 0);
  assert.equal(far.breakEvenKg, 84.78);
  assert.equal(netRescue({ product: 'Rice', unit: 'kg', qty: 5 }).net, null);
});

test('impact counts food only after handover, for both parties, net of the pickup trip', (t) => {
  const { service, account, add, trade } = setup(t);
  const seller = account('Seller', 9.9, 76.7), buyer = account('Buyer', 9.93, 76.72), stranger = account('Stranger');
  const handover = trade(seller, buyer, add(seller), 10);
  assert.equal(service.state(seller).impact.net, 0);
  handover();
  const sold = service.state(seller).impact, bought = service.state(buyer).impact;
  assert.equal(sold.soldKg, 10);
  assert.equal(bought.boughtKg, 10);
  assert.equal(bought.soldKg, 0);
  assert.equal(sold.food, 98.7);
  assert.ok(sold.trips > 0);
  assert.equal(sold.net, Math.round((98.7 - sold.trips) * 100) / 100);
  assert.equal(bought.net, sold.net);
  assert.equal(service.state(stranger).impact.net, 0);
});

test('an unknown pickup distance is reported instead of being treated as zero emissions', (t) => {
  const { service, account, add, trade } = setup(t);
  const seller = account('Seller'), buyer = account('Buyer');
  trade(seller, buyer, add(seller), 5)();
  const impact = service.state(seller).impact;
  assert.equal(impact.unknownTrips, 1);
  assert.equal(impact.trips, 0);
});

test('donation, compost and landfill are separate routes; compost claims no saving', (t) => {
  const { service, account, add } = setup(t), user = account('Kitchen'), b = user.business_id;
  const id = add(user);
  service.adjust(b, id, { delta: -4, kind: 'donated' });
  service.adjust(b, id, { delta: -3, kind: 'composted' });
  service.adjust(b, id, { delta: -1, kind: 'waste' });
  const impact = service.state(user).impact;
  assert.deepEqual([impact.donatedKg, impact.compostedKg, impact.landfillKg], [4, 3, 1]);
  assert.equal(impact.net, 39.48);
  assert.equal(impact.lost, 39.48);
  assert.equal(impact.divertedPct, 88);
  assert.throws(() => service.adjust(b, id, { delta: 1, kind: 'donated' }), /Invalid stock movement/);
  service.run('UPDATE inventory SET expires_at=? WHERE id=?', new Date(Date.now() - 1000).toISOString(), id);
  assert.throws(() => service.adjust(b, id, { delta: -1, kind: 'donated' }), /Expired food cannot be donated/);
  service.adjust(b, id, { delta: -1, kind: 'composted' });
});

test('foods without a weight or factor are disclosed as unmeasured', (t) => {
  const { service, account, add } = setup(t), user = account('Bakery');
  const id = add(user, { product: 'Bread', category: 'Bakery', unit: 'pcs', qty: 10 });
  service.adjust(user.business_id, id, { delta: -5, kind: 'donated' });
  const impact = service.state(user).impact;
  assert.equal(impact.unmeasured, 1);
  assert.equal(impact.net, 0);
});

test('the pitch demo shows a strong nearby rescue and an honest warning for a wasteful trip', async () => {
  const { seedDemo } = await import('../scripts/demo.mjs');
  const db = openDatabase(':memory:', { config: { driver: 'sqlite' } }), service = new Service(db);
  try {
    const { kitchen, cafe } = seedDemo(db);
    const view = (b) => service.state(service.one('SELECT * FROM users WHERE business_id=?', b));
    const seller = view(kitchen), buyer = view(cafe);
    assert.ok(seller.impact.net > 0 && seller.impact.divertedPct > 90);
    assert.ok(seller.alerts.some((a) => a.product === 'Chicken Breast' && a.kind === 'surplus'));
    assert.ok(buyer.alerts.some((a) => a.product === 'Chicken Breast' && a.kind === 'shortage'));
    const potatoes = buyer.listings.find((l) => l.product === 'Potatoes');
    assert.ok(netRescue({ ...potatoes, qty: potatoes.qtyRemaining, distanceKm: potatoes.dist }).net < 0);
  } finally { db.close(); }
});
