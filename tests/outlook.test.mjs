import test from 'node:test';
import assert from 'node:assert/strict';
import { outlook, addUp, savedKg, outlookPanel, outlookBubble } from '../src/outlook.js';

const item = (over) => ({ id: over.product, unit: 'kg', qty: 10, cost: 100, shelfHours: 100, availableToList: over.qty ?? 10, forecastAvailable: true, surplus: { mid: 0 }, shortage: null, ...over });
const one = (over) => outlook([item({ product: 'Chicken', ...over })])[0];
const state = (inventory, extra = {}) => ({ bizId: 'b', inventory: { b: inventory }, impact: {}, bowlStats: { kg: 0 }, ...extra });

test('with known sales, only the part that will not be sold in time is at risk', () => {
  const row = one({ qty: 6, availableToList: 6, shelfHours: 13, surplus: { mid: 4 } });
  assert.deepEqual([row.state, row.used, row.left], ['risk', 2, 4]);
});

test('without sales, food close to its date is at risk in full, and later food is not guessed at', () => {
  assert.deepEqual([one({ qty: 5, availableToList: 5, shelfHours: 13, forecastAvailable: false }).state, one({ qty: 5, availableToList: 5, shelfHours: 13, forecastAvailable: false }).left], ['risk', 5]);
  const later = one({ shelfHours: 200, forecastAvailable: false });
  assert.deepEqual([later.state, later.left, later.short], ['unknown', 0, 0]);
});

test('stock already reserved by a buyer is not counted as at risk', () => {
  const row = one({ qty: 5, availableToList: 2, shelfHours: 10, forecastAvailable: false });
  assert.deepEqual([row.used, row.left], [3, 2]);
});

test('food on offer with no buyer is still at risk; only food a buyer reserved is safe', () => {
  const chicken = { id: 'c', product: 'Chicken Breast', qty: 33, availableToList: 0, shelfHours: 13, forecastAvailable: false };
  const offer = (more) => ({ inventoryItemId: 'c', status: 'Active', qtyRemaining: 33, shelfHours: 13, ...more });
  const row = (item, listings) => { const [r] = outlook([item], listings); return [r.state, r.left, r.used, r.unsure]; };
  const base = item(chicken);
  assert.deepEqual(row(base, [offer()]), ['risk', 33, 0, 0], 'the reported bug: this said Okay for now');
  assert.deepEqual(row(base, [offer({ qtyRemaining: 20 })]), ['risk', 20, 13, 0], 'a buyer took 13');
  assert.deepEqual(row(base, []), ['taken', 0, 33, 0]);
  assert.deepEqual(row(base, [offer({ inventoryItemId: null })]), ['taken', 0, 33, 0], 'other kitchens\u2019 offers are ignored');
  assert.deepEqual(row(item({ ...chicken, shelfHours: 200, availableToList: 10 }), [offer({ qtyRemaining: 20, shelfHours: 200 })]), ['extra', 20, 3, 10]);
  assert.deepEqual(row(item({ ...chicken, forecastAvailable: true, availableToList: 13, surplus: { mid: 5 } }), [offer({ qtyRemaining: 20 })]), ['risk', 25, 8, 0]);
  const html = outlookPanel(state([base], { listings: [offer()] }));
  assert.match(html, /33 kg<\/b> at risk/); assert.match(html, /all on offer, no buyer yet/); assert.match(html, /1 food at risk within 48 hours/); assert.doesNotMatch(html, /Okay/);
  assert.match(outlookBubble(state([base], { listings: [offer()] })), /1 food with a gap/);
});

test('oversupply, shortage and expired stock are told apart', () => {
  assert.equal(one({ shelfHours: 200, surplus: { mid: 3 } }).state, 'extra');
  assert.deepEqual([one({ shortage: { qty: 4 } }).state, one({ shortage: { qty: 4 } }).short], ['short', 4]);
  const gone = one({ shelfHours: -2, qty: 3, shortage: { qty: 4 } });
  assert.deepEqual([gone.state, gone.left, gone.short], ['expired', 3, 0]);
  assert.equal(one({}).state, 'ok');
});

test('pieces are whole, and unknown demand is never drawn as food that will be used', () => {
  const eggs = one({ unit: 'pcs', qty: 120, availableToList: 120, surplus: { mid: 53.33 } });
  assert.deepEqual([eggs.used, eggs.left], [67, 53]);
  const html = outlookPanel(state([item({ product: 'Tomatoes', forecastAvailable: false })]));
  assert.match(html, /class="quiet" style/); assert.doesNotMatch(html, /class="used" style/); assert.match(html, /no sales recorded yet/);
});

test('the most urgent food comes first', () => {
  const rows = outlook([item({ product: 'Rice' }), item({ product: 'Oil', shortage: { qty: 1 } }), item({ product: 'Milk', shelfHours: 20, surplus: { mid: 2 } }), item({ product: 'Fish', shelfHours: 5, surplus: { mid: 2 } })]);
  assert.deepEqual(rows.map((r) => r.product), ['Fish', 'Milk', 'Oil', 'Rice']);
});

test('totals never mix kilograms, litres and pieces', () => {
  const total = addUp([{ unit: 'kg', left: 2, cost: 100 }, { unit: 'g', left: 500, cost: 1 }, { unit: 'L', left: 1.5, cost: 60 }, { unit: 'pcs', left: 4, cost: 10 }, { unit: 'kg', left: 0, cost: 5 }], 'left');
  assert.equal(total.text, '2.5 kg + 1.5 L + 4 pcs');
  assert.deepEqual([total.value, total.count], [830, 4]);
});

test('saved food leaves out compost and landfill', () => {
  assert.equal(savedKg({ impact: { soldKg: 7, boughtKg: 1, donatedKg: 2, compostedKg: 50, landfillKg: 9 }, bowlStats: { kg: 0.5 } }), 10.5);
  assert.equal(savedKg({ impact: null }), 0);
});

test('the panel is numbers only, escapes names, and copes with an empty kitchen', () => {
  const html = outlookPanel(state([item({ product: '<b>Milk</b>', qty: 5, shelfHours: 13, surplus: { mid: 4 } })]));
  assert.match(html, /4 kg<\/b> at risk/); assert.match(html, /13 hours left · have 5 kg, will use 1 kg/); assert.match(html, /₹400 at cost/);
  assert.ok(!html.includes('<b><b>Milk')); assert.doesNotMatch(html, /<(button|a|input)\b/);
  assert.match(outlookPanel(state([])), /Add your first food/);
  assert.equal(outlookBubble(state([])), '');
  assert.match(outlookBubble(state([item({ product: 'Milk', shelfHours: 13, surplus: { mid: 4 } })])), /1 food with a gap/);
});
