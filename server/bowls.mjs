/* Bowls: a kitchen cooks stock into ready meals; anyone nearby can reserve one without an account.
   A guest's order is protected by a random key kept on their own phone. Only its hash is stored. */
import { randomInt, randomUUID } from "node:crypto";
import { HttpError, checks, distance } from "./service.mjs";
import { toKg } from "../src/carbon.js";
import { DIETS } from "../src/taste.js";

const fail = (message, status = 400) => { throw new HttpError(status, message); };
const now = () => new Date().toISOString();
const round = (n) => Math.round(n * 100) / 100;
export const whole = (value, label, min, max) => {
  const n = checks.num(value, label, min, max);
  return Number.isInteger(n) ? n : fail(`${label} must be a whole number.`);
};
export const MAX_EACH = 6;

export function cook(service, b, p) {
  const name = checks.str(p.name, "Bowl name", 60), contains = checks.str(p.contains, "Allergens", 160),
    qty = whole(p.qty, "Number of bowls", 1, 500), price = checks.num(p.price, "Price", 1, 10000),
    openHours = checks.num(p.openHours, "Pickup time", 0.5, 12);
  if (!DIETS.includes(p.diet)) fail("Choose veg, egg or non-veg.");
  if (!Array.isArray(p.ingredients) || !p.ingredients.length || p.ingredients.length > 8) fail("Choose 1 to 8 foods from your stock.");
  if (new Set(p.ingredients.map((i) => i?.inventoryItemId)).size !== p.ingredients.length) fail("Choose each food once.");
  const closes = new Date(Date.now() + openHours * 3600000).toISOString();
  return service.tx(() => {
    const used = p.ingredients.map((entry) => {
      const item = service.owned("inventory", checks.str(entry?.inventoryItemId, "Food", 80), b), amount = checks.num(entry.qty, `${item.product} quantity`, 0.01);
      if (["pcs", "packs"].includes(item.unit) && amount % 1) fail("Piece and pack quantities must be whole numbers.");
      if (item.expires_at <= closes) fail(`${item.product} passes its use-by time before pickup ends. Choose a shorter pickup time.`);
      if (p.diet !== "Non-veg" && /meat|poultry|seafood|fish/i.test(item.category)) fail(`${item.product} makes this a non-veg bowl.`);
      if (amount > round(item.qty - service.committed(item.id))) fail(`Not enough unreserved ${item.product}.`, 409);
      service.run("UPDATE inventory SET qty=?,updated_at=? WHERE id=?", round(item.qty - amount), now(), item.id);
      // A separate kind: one batch of cooking must not look like a jump in daily sales.
      service.movement(b, item.id, "cooked", -amount);
      return { product: item.product, unit: item.unit, qty: amount };
    });
    const id = `bwl_${randomUUID()}`, kg = used.reduce((sum, i) => sum + (toKg(i.qty, i.unit) || 0), 0);
    service.run("INSERT INTO bowls VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", id, b, name, p.diet, contains, price, qty, qty, JSON.stringify(used), kg, closes, "Active", now());
    return { id };
  });
}

export function closeBowl(service, b, id) {
  service.owned("bowls", id, b);
  service.run("UPDATE bowls SET status='Closed' WHERE id=? AND business_id=?", id, b);
  return { id };
}

const kitchenOrder = (service, b, id) => service.one("SELECT * FROM bowl_orders WHERE id=? AND seller_id=?", id, b) || fail("Order not found.", 404);
export function handOver(service, b, id, code) {
  const o = kitchenOrder(service, b, id);
  if (o.status === "Collected") return { id };
  if (o.status !== "Reserved") fail("This order was cancelled.", 409);
  if (o.attempts >= 5) fail("Too many wrong codes. Cancel this order and ask the customer to reserve again.", 429);
  if (String(code ?? "").trim() !== o.code) {
    service.run("UPDATE bowl_orders SET attempts=attempts+1 WHERE id=?", id);
    fail("That code does not match. Ask the customer for their 4-digit code.");
  }
  service.run("UPDATE bowl_orders SET status='Collected',updated_at=? WHERE id=? AND status='Reserved'", now(), id);
  return { id };
}
export function cancelRow(service, o) {
  return service.tx(() => {
    const current = service.one("SELECT status FROM bowl_orders WHERE id=?", o.id);
    if (current.status === "Cancelled") return { id: o.id };
    if (current.status !== "Reserved") fail("This bowl was already collected.", 409);
    service.run("UPDATE bowl_orders SET status='Cancelled',updated_at=? WHERE id=?", now(), o.id);
    service.run("UPDATE bowls SET remaining=remaining+? WHERE id=?", o.qty, o.bowl_id);
    return { id: o.id };
  });
}
export const cancelByKitchen = (service, b, id) => cancelRow(service, kitchenOrder(service, b, id));

/* ---------- Guests ---------- */
export const guestKey = (key) => typeof key === "string" && /^[a-f0-9]{64}$/.test(key) ? checks.hash(key) : fail("Refresh the page and try again.");
const menuRow = (r) => ({ id: r.id, name: r.name, diet: r.diet, contains: r.contains, price: r.price, qty: r.qty, remaining: r.remaining,
  ingredients: JSON.parse(r.ingredients).map((i) => i.product), kgEach: r.kg / r.qty, closesAt: r.closes_at, kitchen: { name: r.kitchen, loc: r.loc } });
/** `from` adds how far away each kitchen is. The kitchen's exact spot is never sent. */
export const menu = (service, from = null) => service.all(
  "SELECT w.*,b.name kitchen,b.loc,b.lat,b.lng FROM bowls w JOIN businesses b ON b.id=w.business_id WHERE w.status='Active' AND w.remaining>0 AND w.closes_at>? ORDER BY w.closes_at LIMIT 100", now()).map((r) => {
    const km = from && distance(from, r);
    return km == null ? menuRow(r) : { ...menuRow(r), km: Math.round(km * 10) / 10 };
  });

export function reserve(service, p) {
  place(service, { key: guestKey(p.key), qty: whole(p.qty, "Number of bowls", 1, MAX_EACH), name: checks.str(p.name, "Your first name", 40), bowlId: p.bowlId });
  return mine(service, [p.key])[0];
}
/** Takes bowls off the counter for one person. `also` runs in the same step, so an order is never half saved. */
export function place(service, { key, qty, name, bowlId }, also) {
  return service.tx(() => {
    const before = service.one("SELECT id FROM bowl_orders WHERE key_hash=?", key);
    if (before) return before.id; // A retry of the same tap.
    const bowl = service.one("SELECT * FROM bowls WHERE id=?", checks.str(bowlId, "Bowl", 80));
    if (!bowl || bowl.status !== "Active" || bowl.closes_at <= now()) fail("This bowl is no longer available.", 409);
    if (qty > bowl.remaining) fail(bowl.remaining ? `Only ${bowl.remaining} left.` : "Someone just took the last one.", 409);
    service.run("UPDATE bowl_orders SET name='' WHERE created_at<?", new Date(Date.now() - 7 * 86400000).toISOString());
    service.run("UPDATE bowls SET remaining=remaining-? WHERE id=?", qty, bowl.id);
    const id = `bo_${randomUUID()}`;
    service.run("INSERT INTO bowl_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?)", id, bowl.id, bowl.business_id, name, qty, Math.round(bowl.price * qty * 100), "Reserved", String(randomInt(10000)).padStart(4, "0"), 0, key, now(), now());
    also?.(id);
    service.notify(bowl.business_id, "ORDER", `${qty} ${qty === 1 ? "bowl" : "bowls"} reserved`, `${bowl.name} for ${name}. Ask for the 4-digit code at pickup.`, "#/app/bowls", `bowl:${id}`);
    return id;
  });
}
export const orderRow = (o) => ({ bowl: o.bowl, diet: o.diet, contains: o.contains, ingredients: JSON.parse(o.ingredients).map((i) => i.product), qty: o.qty, total: o.total_paise / 100, status: o.status, code: o.status === "Reserved" ? o.code : null, closesAt: o.closes_at, kitchen: { name: o.kitchen, loc: o.loc } });
export function mine(service, keys) {
  if (!Array.isArray(keys) || keys.length > 20) fail("Refresh the page and try again.");
  if (!keys.length) return [];
  const hashes = keys.map(guestKey), byHash = new Map(hashes.map((h, i) => [h, keys[i]]));
  return service.all(`SELECT o.*,w.name bowl,w.diet,w.contains,w.closes_at,w.ingredients,b.name kitchen,b.loc FROM bowl_orders o JOIN bowls w ON w.id=o.bowl_id JOIN businesses b ON b.id=o.seller_id WHERE o.key_hash IN (${hashes.map(() => "?").join(",")}) ORDER BY o.created_at DESC`, ...hashes)
    .map((o) => ({ key: byHash.get(o.key_hash), ...orderRow(o) }));
}
export function cancelByGuest(service, key) {
  const o = service.one("SELECT * FROM bowl_orders WHERE key_hash=?", guestKey(key));
  return o ? cancelRow(service, o) : fail("Order not found.", 404);
}

/** What the kitchen sees. The code stays with the customer. */
export function kitchenView(data) {
  const stats = data.bowlStats[0] || {};
  return {
    bowls: data.bowls.map((r) => ({ id: r.id, name: r.name, diet: r.diet, contains: r.contains, price: r.price, qty: r.qty, remaining: r.remaining, ingredients: JSON.parse(r.ingredients), kg: r.kg, closesAt: r.closes_at, open: r.status === "Active" && r.closes_at > now(), createdAt: r.created_at })),
    bowlOrders: data.bowlOrders.map((o) => ({ id: o.id, bowlId: o.bowl_id, bowl: o.bowl, name: o.name, qty: o.qty, total: o.total_paise / 100, status: o.status, createdAt: o.created_at, late: o.closes_at <= now() })),
    bowlStats: { eaten: stats.eaten || 0, kg: stats.kg || 0 },
  };
}
