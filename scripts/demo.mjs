// Offline pitch demo: rebuilds data/demo.sqlite with fictional businesses, then serves it.
// It never opens the normal database or a hosted one, even if Turso variables are set.
import http from 'node:http';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { openDatabase } from '../server/database.mjs';
import { Service } from '../server/service.mjs';
import { createApp } from '../server.mjs';
import { cook, reserve, handOver } from '../server/bowls.mjs';
import { randomBytes } from 'node:crypto';
import * as customers from '../server/customers.mjs';

export const DEMO_PASSWORD = 'sparkathon-demo';
const DAY = 86400000;
const at = (offset) => new Date(Date.now() + offset).toISOString();

export function seedDemo(db) {
  const service = new Service(db);
  const account = (name, type, email, loc, lat, lng) => {
    const user = service.signup({ name, type, email, loc, password: DEMO_PASSWORD }).user, b = user.business_id;
    service.profile(b, { lat, lng, pickup: 'Today, 4–7 PM' });
    service.run('UPDATE businesses SET onboarded=1 WHERE id=?', b);
    return b;
  };
  const kitchen = account('Green Fork Kitchen (Demo)', 'Restaurant', 'kitchen@demo.test', 'Thodupuzha', 9.8959, 76.7184);
  const cafe = account('Hilltop Café (Demo)', 'Café', 'cafe@demo.test', 'Near Thodupuzha', 9.913, 76.735);
  const farm = account('Far Valley Store (Demo)', 'Grocery Store', 'farm@demo.test', 'About 60 km away', 9.55, 77.13);
  const add = (b, product, category, qty, cost, hours, extra = {}) => service.addInventory(b, {
    product, category, unit: 'kg', qty, cost, expiresAt: at(hours * 3600000), storage: 'Refrigerated', supplier: 'Demo supplier', ...extra }).id;
  const list = (b, item, qty, price) => service.createListing(b, { inventoryItemId: item, qty, price, minOrder: 1, pickup: 'Today, 4–7 PM', notes: 'Example listing for the demo.' }).id;
  const order = (buyer, listing, qty) => service.createOrder(buyer, { listingId: listing, qty, idempotencyKey: randomUUID() }).id;
  const complete = (seller, id) => { service.advanceOrder(seller, id, { code: service.one('SELECT code FROM handovers WHERE order_id=?', id).code }); service.advanceOrder(seller, id); };

  // Past activity.
  const tomatoes = add(kitchen, 'Tomatoes', 'Produce', 40, 35, 96, { market: 45, dailyDemand: 8 });
  complete(kitchen, order(cafe, list(kitchen, tomatoes, 15, 22), 15));
  const rice = add(kitchen, 'Rice', 'Grocery', 25, 55, 24 * 60, { storage: 'Dry storage', dailyDemand: 2 });
  service.adjust(kitchen, rice, { delta: -5, kind: 'donated' });
  const lettuce = add(kitchen, 'Lettuce', 'Produce', 9, 80, 40, { dailyDemand: 4 });
  service.adjust(kitchen, lettuce, { delta: -3, kind: 'composted' });
  service.adjust(kitchen, lettuce, { delta: -1, kind: 'waste' });

  // Live story: the kitchen has too much chicken; the café 3 km away is short.
  const chicken = add(kitchen, 'Chicken Breast', 'Meat & Poultry', 48, 210, 44, { market: 240, batch: 'DEMO-CHK' });
  for (let day = 6; day >= 0; day--) {
    const sale = service.registerSale(kitchen, chicken, { qty: day % 2 ? 4 : 5, idempotencyKey: `demo-${day}` });
    service.run('UPDATE inventory_sales SET created_at=? WHERE id=?', at(-day * DAY), sale.id);
  }
  service.run('UPDATE inventory SET created_at=? WHERE id=?', at(-7 * DAY), chicken);
  add(cafe, 'Chicken Breast', 'Meat & Poultry', 2, 230, 30, { dailyDemand: 10 });
  const cafeRice = add(cafe, 'Rice', 'Grocery', 12, 55, 24 * 40, { storage: 'Dry storage', dailyDemand: 2 });
  service.shareNeeds(cafe, { items: [{ product: 'Potatoes', unit: 'kg', qty: 5 }] });

  // Contrast: cheap food, tiny quantity, long drive.
  list(farm, add(farm, 'Potatoes', 'Produce', 30, 20, 24 * 10, { storage: 'Ambient' }), 5, 12);

  // Bowls for hungry people: some already eaten, some on the counter.
  const bowl = cook(service, kitchen, { name: 'Tomato rice bowl', diet: 'Veg', contains: 'None', price: 60, qty: 12, openHours: 4,
    ingredients: [{ inventoryItemId: tomatoes, qty: 2.4 }, { inventoryItemId: rice, qty: 1.8 }] }).id;
  for (const [name, qty] of [['Anu', 2], ['Joel', 1]]) {
    reserve(service, { key: randomBytes(32).toString('hex'), bowlId: bowl, qty, name });
    const row = service.one('SELECT id,code FROM bowl_orders WHERE name=?', name);
    handOver(service, kitchen, row.id, row.code);
  }
  cook(service, cafe, { name: 'Peanut lemon rice', diet: 'Veg', contains: 'Peanuts', price: 50, qty: 8, openHours: 3, ingredients: [{ inventoryItemId: cafeRice, qty: 1.2 }] });

  // A kitchen by the lake, so the customer's app has some choice and some history. It cooks every gram it adds.
  const lake = account('Lakeside Kitchen (Demo)', 'Restaurant', 'lake@demo.test', 'Muttom Road', 9.878, 76.735);
  const dish = (name, diet, contains, price, qty, openHours, foods) => cook(service, lake, { name, diet, contains, price, qty, openHours,
    ingredients: foods.map(([product, category, kg]) => ({ inventoryItemId: add(lake, product, category, kg, 60, 72), qty: kg })) }).id;
  const eater = customers.signup(service, { name: 'Asha', email: 'asha@demo.test', password: DEMO_PASSWORD, diet: 'Non-veg' }).user;
  customers.update(service, eater.id, { avoid: ['Peanut'], lat: 9.889, lng: 76.722 });
  for (const [days, name, diet, contains, price, qty, foods] of [
    [30, 'Tomato rice', 'Veg', 'None', 55, 2, [['Rice', 'Grocery', 0.8], ['Tomatoes', 'Produce', 0.6]]], [19, 'Paneer rice', 'Veg', 'Milk', 80, 1, [['Rice', 'Grocery', 0.8], ['Paneer', 'Dairy', 0.4]]],
    [10, 'Chicken rice', 'Non-veg', 'None', 90, 2, [['Chicken Breast', 'Meat & Poultry', 0.7], ['Rice', 'Grocery', 0.8]]], [3, 'Egg rice', 'Egg', 'Egg', 60, 3, [['Rice', 'Grocery', 0.9], ['Tomatoes', 'Produce', 0.3]]]]) {
    const id = dish(name, diet, contains, price, 4, 1, foods), { id: order } = customers.reserve(service, eater, { key: randomBytes(32).toString('hex'), bowlId: id, qty });
    handOver(service, lake, order, service.one('SELECT code FROM bowl_orders WHERE id=?', order).code);
    service.run("UPDATE bowls SET created_at=?,closes_at=?,status='Closed' WHERE id=?", at(-days * DAY - 3600000), at(-days * DAY), id);
    service.run('UPDATE bowl_orders SET created_at=?,updated_at=? WHERE id=?', at(-days * DAY - 3000000), at(-days * DAY), order);
  }
  dish('Chicken curry bowl', 'Non-veg', 'None', 95, 6, 2.5, [['Chicken Breast', 'Meat & Poultry', 1.2], ['Rice', 'Grocery', 1]]);
  dish('Egg fried rice', 'Egg', 'Egg', 65, 5, 1.5, [['Rice', 'Grocery', 1.4]]);
  dish('Paneer tomato bowl', 'Veg', 'Milk', 85, 3, 5, [['Paneer', 'Dairy', 0.6], ['Tomatoes', 'Produce', 0.6]]);
  return { kitchen, cafe, farm };
}

/* One page, both sides. The two kitchens run on their own ports with their own cookies, sharing one database. */
export function stagePage({ kitchen, cafe }) {
  const step = (n, side, text) => `<li><b>${n}</b><span><em>${side}</em> ${text}</span></li>`;
  const pane = (name, note, src, id = '') => `<section><header><h2>${name}</h2><span>${note}</span><a href="${src}" target="_blank" rel="noopener">Full screen</a></header><div class="phone"><iframe ${id} title="${name}" src="${src}"></iframe></div></section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OverByte: both sides</title><style>
  *{box-sizing:border-box;margin:0}body{font:16px/1.45 "Segoe UI",system-ui,sans-serif;background:#e6efe6;color:#17231b;height:100vh;display:grid;grid-template-columns:minmax(230px,1fr) auto;gap:24px;padding:20px 28px;overflow:hidden}
  .bar{display:flex;flex-direction:column;gap:20px;justify-content:center;max-width:420px;margin:auto}.bar h1{font-size:clamp(26px,3vw,44px);letter-spacing:-.05em;line-height:1.02}.tabs{display:flex;gap:8px;flex-wrap:wrap}
  a,button{font:600 14px/1 "Segoe UI",system-ui,sans-serif;color:#19653f}.tabs a,button{min-height:44px;padding:0 18px;border-radius:99px;border:1px solid #b9c8bc;background:#fff;display:inline-flex;align-items:center;text-decoration:none;cursor:pointer}.tabs a[aria-current]{background:#1f7a4d;color:#fff;border-color:#1f7a4d}
  a:focus-visible,button:focus-visible{outline:3px solid #2b6680;outline-offset:2px}
  ol{list-style:none;padding:0;display:grid;gap:14px}li{display:flex;gap:12px}li b{flex:none;width:28px;height:28px;border-radius:50%;background:#1f7a4d;color:#fff;display:grid;place-items:center;font-size:14px}em{font-style:normal;font-weight:650}
  main{display:flex;gap:24px;min-height:0;align-items:stretch}section{width:min(360px,34vw);display:flex;flex-direction:column;min-height:0}header{display:flex;align-items:center;gap:8px;padding:0 8px 10px;white-space:nowrap}h2{font-size:16px}header span{color:#4a564e;font-size:14px;margin-right:auto}
  .phone{flex:1;min-height:0;border:9px solid #17231b;border-radius:44px;overflow:clip;background:#f7f5ef}iframe{border:0;width:114%;height:114%;transform:scale(.8772);transform-origin:0 0;display:block}
  @media(max-width:900px){body{height:auto;overflow:auto;grid-template-columns:1fr;padding:18px}main{flex-direction:column}section{width:100%;max-width:400px;margin:auto}.phone{flex:none;height:86vh}}</style></head><body>
  <div class="bar"><h1>One kitchen’s extra is another’s order.</h1><nav class="tabs" aria-label="Demo"><a href="/" ${cafe.guest ? '' : 'aria-current="page"'}>Kitchen to kitchen</a><a href="/bowls" ${cafe.guest ? 'aria-current="page"' : ''}>Kitchen to customer</a></nav><form method="post" action="/reset"><button>Start over</button></form>
  <ol>${(cafe.guest ? [['Customer', 'taps a floating bowl and reserves it.'], ['Kitchen', 'opens Pickups, then Bowls.'], ['Customer', 'shows the 4-digit code.'], ['Kitchen', 'types it in and hands over the bowl.']]
    : [['Kitchen', 'taps Offer it: the chicken has no plans.'], ['Café', 'opens List and taps Pour it to me.'], ['Kitchen', 'opens Pickups. Café shows its code.'], ['Kitchen', 'types the code. The food moves across.']]).map(([side, text], i) => step(i + 1, side, text)).join('')}</ol></div>
  <main>${pane('Green Fork Kitchen', 'has too much', kitchen)}${cafe.guest ? pane('Asha, a customer', 'is hungry', cafe.url) : pane('Hilltop Café', 'needs some', cafe.url)}</main></body></html>`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = resolve(dirname(fileURLToPath(import.meta.url)), '../data/demo.sqlite');
  mkdirSync(dirname(file), { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true });
  const db = openDatabase(file, { config: { driver: 'sqlite' } });
  seedDemo(db);
  const port = Number(process.env.PORT) || 3000, stage = `http://localhost:${port}`;
  const stop = (error) => { console.error(error.code === 'EADDRINUSE' ? `Port ${error.port} is busy. Close the other OverByte window first.` : error.message); process.exit(1); };
  const side = (offset, email) => {
    const cookieName = `overbyte_demo_${offset}`;
    const app = createApp({ database: db, secureCookies: false, cookieName, frameAncestors: stage, monitorEnabled: false });
    // Example accounts only: opens the right kitchen without typing a password.
    http.createServer((req, res) => {
      const go = /^\/demo-login(?:\/(bowls))?$/.exec(req.url);
      if (!go || email === 'none') return app.handler(req, res);
      const { token, user } = customers.login(app.service, { email, password: DEMO_PASSWORD });
      res.writeHead(302, { 'Set-Cookie': `${cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/`, Location: user.kind === 'customer' ? '/#/my/home' : `/#/app/${go[1] || 'dashboard'}`, 'Cache-Control': 'no-store' }).end();
    }).on('error', stop).listen(port + offset, '127.0.0.1');
    return `http://localhost:${port + offset}`;
  };
  const kitchen = side(1, 'kitchen@demo.test'), cafe = side(2, 'cafe@demo.test'), guest = side(3, 'none'), eater = side(4, 'asha@demo.test');
  http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/reset' && (!req.headers.origin || req.headers.origin === stage)) {
      const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all();
      db.exec('PRAGMA foreign_keys=OFF'); for (const { name } of tables) db.exec(`DELETE FROM "${name}"`); db.exec('PRAGMA foreign_keys=ON');
      seedDemo(db);
      return res.writeHead(303, { Location: '/' }).end();
    }
    if (req.method !== 'GET' || !['/', '/bowls'].includes(req.url)) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(stagePage({ kitchen: `${kitchen}/demo-login${req.url === '/bowls' ? '/bowls' : ''}`, cafe: req.url === '/bowls' ? { url: `${eater}/demo-login`, guest: true } : { url: `${cafe}/demo-login` } }));
  }).on('error', stop).listen(port, '127.0.0.1', () => console.log(`\nOverByte DEMO (example data, reset on every start)
  Both sides:  ${stage}
  Customers:   ${stage}/bowls
  No account:  ${guest}/#/eat
  Welcome:     ${guest}
  Helper:      ${process.env.GEMINI_API_KEY ? 'Gemini, with the built-in guide as backup' : 'built-in guide (no Gemini key found)'}\n`));
}
