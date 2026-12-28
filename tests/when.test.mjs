import test from 'node:test';
import assert from 'node:assert/strict';
import { readWhen, readOffer, whenText } from '../src/when.js';

const now = new Date(2026, 11, 28, 10, 0); // Monday, 10 in the morning
const say = (text, at = now) => { const w = readWhen(text, at); return w && whenText(w); };

test('typed pickup times become a real day and time, spelling mistakes included', () => {
  for (const [typed, shown] of [
    ['tommorow 1:30', 'Tue 29 Dec, 1:30 PM'], ['tomorrow 1.30pm', 'Tue 29 Dec, 1:30 PM'], ['tmrw at 9', 'Tue 29 Dec, 9:00 AM'], ['tomorow', 'Tue 29 Dec'],
    ['Today, 4–7 PM', 'Mon 28 Dec, 4:00–7:00 PM'], ['today 11-1pm', 'Mon 28 Dec, 11:00 AM–1:00 PM'], ['10 to 2 tomorrow', 'Tue 29 Dec, 10:00 AM–2:00 PM'], ['e.g. Today, 5:00–7:00 PM', 'Mon 28 Dec, 5:00–7:00 PM'],
    ['day after tomorrow 17:45', 'Wed 30 Dec, 5:45 PM'], ['friday evening', 'Fri 1 Jan, 4:00–7:00 PM'], ['wednsday 6pm', 'Wed 30 Dec, 6:00 PM'], ['2 jan 8am', 'Sat 2 Jan, 8:00 AM'], ['Jan 2, 8 am', 'Sat 2 Jan, 8:00 AM'],
    ['tonight', 'Mon 28 Dec, 7:00–9:00 PM'], ['tonight 8', 'Mon 28 Dec, 8:00 PM'], ['tomorrow morning', 'Tue 29 Dec, 8:00–11:00 AM'], ['tomorrow noon', 'Tue 29 Dec, 12:00 PM'], ['12 pm', 'Mon 28 Dec, 12:00 PM'], ['in 2 hours', 'Mon 28 Dec, 12:00 PM'],
    ['1:30', 'Mon 28 Dec, 1:30 PM'], ['call me first', null], ['', null], ['99:99', null],
  ]) assert.equal(say(typed), shown, typed);
});

test('a time that has gone moves on only when no day was given', () => {
  const evening = new Date(2026, 11, 28, 20, 0);
  assert.equal(say('9', evening), 'Mon 28 Dec, 9:00 PM');
  assert.equal(say('4-7 pm', evening), 'Tue 29 Dec, 4:00–7:00 PM');
  assert.equal(say('today 4-7 pm', evening), 'Mon 28 Dec, 4:00–7:00 PM');
  assert.equal(say('monday 4pm', evening), 'Mon 4 Jan, 4:00 PM');
  assert.equal(say('tomorrow 1:30', new Date(2026, 11, 31, 9)), 'Fri 1 Jan, 1:30 PM');
});

test('one line fills food, amount, price and time without mixing the numbers up', () => {
  const items = [{ id: 'c', product: 'Chicken Breast', unit: 'kg' }, { id: 't', product: 'Tomatoes', unit: 'kg' }, { id: 'm', product: 'Milk', unit: 'L' }];
  const all = readOffer('10 kg chiken, ₹20, tommorow 1:30', items, now);
  assert.deepEqual([all.item.id, all.amount('kg'), all.price, whenText(all.when)], ['c', 10, 20, 'Tue 29 Dec, 1:30 PM']);
  const other = readOffer('tomato 500 g at 35.50 per kg today 5-7pm', items, now);
  assert.deepEqual([other.item.id, other.amount('kg'), other.price, whenText(other.when)], ['t', 0.5, 35.5, 'Mon 28 Dec, 5:00–7:00 PM']);
  const milk = readOffer('all the milk for rs 1,200', items, now);
  assert.deepEqual([milk.item.id, milk.share, milk.price, milk.when], ['m', 1, 1200, null]);
  assert.equal(readOffer('10 kg milk', items, now).amount('L'), null);
  const none = readOffer('hello there', items, now);
  assert.deepEqual([none.item, none.price, none.amount, none.when], [undefined, undefined, undefined, null]);
});
