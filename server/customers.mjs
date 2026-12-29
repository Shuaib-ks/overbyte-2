/* Customers: people who eat, with their own accounts. They live in their own tables with their own sessions,
   so a customer's login can never open a kitchen's data, and a kitchen's login can never open theirs.
   The kitchen sees a first name and an amount. What someone eats, avoids and where they are stays here. */
import { randomBytes, randomUUID } from "node:crypto";
import { HttpError, SESSION_MAX_AGE, accounts, checks } from "./service.mjs";
import { cancelRow, guestKey, menu, orderRow, place, whole, MAX_EACH } from "./bowls.mjs";
import { AVOID, DIETS } from "../src/taste.js";
import { footprint, toKg } from "../src/carbon.js";
import { WATER_PER_KG } from "../src/spark.js";

const fail = (message, status = 400) => { throw new HttpError(status, message); };
const now = () => new Date().toISOString();
const round = (n) => Math.round(n * 100) / 100;

/* ---------- Accounts ---------- */
// The mark on the token says which table to look in, so every request still needs only one lookup.
const MARK = "c_";
export const isCustomerToken = (token) => typeof token === "string" && token.startsWith(MARK);
export function session(service, token) {
  const row = service.one("SELECT c.* FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>?", checks.hash(token), now());
  return row ? { ...row, kind: "customer" } : null;
}
export const logout = (service, token) => { service.run("DELETE FROM customer_sessions WHERE token_hash=?", checks.hash(token)); };
function newSession(service, id) {
  const token = MARK + randomBytes(32).toString("hex");
  service.run("DELETE FROM customer_sessions WHERE expires_at<=?", now());
  service.run("INSERT INTO customer_sessions VALUES(?,?,?)", checks.hash(token), id, new Date(Date.now() + SESSION_MAX_AGE * 1000).toISOString());
  return token;
}
const diet = (value) => DIETS.includes(value) ? value : fail("Choose what you eat.");
const byId = (service, id) => ({ ...service.one("SELECT * FROM customers WHERE id=?", id), kind: "customer" });

export function signup(service, p) {
  const email = accounts.email(p.email), password = accounts.passwordHash(p.password), name = checks.str(p.name, "Your first name", 40), eats = diet(p.diet ?? "Non-veg");
  return service.tx(() => {
    if (accounts.taken(service, email)) fail("An account already uses this email. Sign in instead.", 409);
    const id = `cus_${randomUUID()}`;
    service.run("INSERT INTO customers(id,name,email,password_hash,diet,created_at) VALUES(?,?,?,?,?,?)", id, name, email, password, eats, now());
    claim(service, id, p.keys);
    return { user: byId(service, id), token: newSession(service, id) };
  });
}
/** One sign-in form for everyone: a customer's email signs in here, any other goes to the kitchens. */
export function login(service, p) {
  const c = service.one("SELECT * FROM customers WHERE email=?", accounts.email(p.email));
  if (!c) return service.login(p);
  if (!accounts.validPassword(p.password, c.password_hash)) fail("Email or password is incorrect.", 401);
  return service.tx(() => {
    claim(service, c.id, p.keys);
    return { user: { ...c, kind: "customer" }, token: newSession(service, c.id) };
  });
}
/** Bowls reserved on this device before signing in come along. Holding the order's key is the proof. */
function claim(service, id, keys) {
  if (!Array.isArray(keys) || !keys.length) return;
  const hashes = keys.slice(0, 20).map(guestKey);
  service.run(`INSERT OR IGNORE INTO customer_orders SELECT id,?,created_at FROM bowl_orders WHERE key_hash IN (${hashes.map(() => "?").join(",")})`, id, ...hashes);
}

export function update(service, id, p) {
  const c = byId(service, id), has = (key) => Object.hasOwn(p, key);
  const avoid = has("avoid") ? Array.isArray(p.avoid) && p.avoid.every((a) => typeof a === "string" && Object.hasOwn(AVOID, a)) ? [...new Set(p.avoid)] : fail("Choose from the list.") : JSON.parse(c.avoid);
  let { lat, lng } = c;
  if (has("lat") || has("lng")) {
    if (p.lat == null && p.lng == null) lat = lng = null;
    else [lat, lng] = [[p.lat, 90], [p.lng, 180]].map(([value, most]) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= most ? Math.round(value * 1000) / 1000 : fail("That location does not look right."));
  }
  service.run("UPDATE customers SET name=?,diet=?,avoid=?,lat=?,lng=? WHERE id=?",
    has("name") ? checks.str(p.name, "Your first name", 40) : c.name, has("diet") ? diet(p.diet) : c.diet, JSON.stringify(avoid), lat, lng, id);
  return { id };
}

/* ---------- Eating ---------- */
export function reserve(service, customer, p) {
  guestKey(p.key); // Same shape as a guest's key, then tied to this account so keys can never collide.
  const id = place(service, { key: checks.hash(`${customer.id}:${p.key}`), qty: whole(p.qty, "Number of bowls", 1, MAX_EACH), name: customer.name, bowlId: p.bowlId },
    (order) => service.run("INSERT INTO customer_orders VALUES(?,?,?)", order, customer.id, now()));
  return { id };
}
export function cancel(service, customer, id) {
  const o = service.one("SELECT o.* FROM customer_orders c JOIN bowl_orders o ON o.id=c.order_id WHERE c.customer_id=? AND o.id=?", customer.id, id);
  return o ? cancelRow(service, o) : fail("Order not found.", 404);
}

// Published water figures exist for these foods only. Anything else adds nothing, never a guess.
const WATER = { Rice: "Rice", Cheese: "Cheese", "Poultry meat": "Chicken", Tomatoes: "Tomatoes", "Wheat & rye": "Wheat", Eggs: "Eggs", Milk: "Milk", Potatoes: "Potatoes", Bananas: "Bananas", "Fish (farmed)": "Fish", "Prawns (farmed)": "Prawns", Apples: "Apples" };
export function rescued(orders) {
  const out = { bowls: 0, kg: 0, carbon: 0, litres: 0 };
  for (const o of orders) if (o.status === "Collected") {
    const share = o.qty / o.made;
    out.bowls += o.qty; out.kg += o.kg * share;
    for (const { product, unit, qty } of JSON.parse(o.ingredients)) {
      const kg = toKg(qty, unit), known = footprint({ product });
      if (!known || kg == null) continue;
      out.carbon += kg * share * known.perKg;
      out.litres += kg * share * (WATER_PER_KG[WATER[known.basis]] || 0);
    }
  }
  return { bowls: out.bowls, kg: round(out.kg), carbon: round(out.carbon), litres: Math.round(out.litres) };
}

export function state(service, c) {
  const orders = service.all("SELECT o.*,w.name bowl,w.diet,w.contains,w.closes_at,w.ingredients,w.kg,w.qty made,b.name kitchen,b.loc FROM customer_orders c JOIN bowl_orders o ON o.id=c.order_id JOIN bowls w ON w.id=o.bowl_id JOIN businesses b ON b.id=o.seller_id WHERE c.customer_id=? ORDER BY o.created_at DESC LIMIT 500", c.id);
  return {
    authed: true, authoritative: true, kind: "customer", onboarded: true, user: { id: c.id, email: c.email },
    customer: { name: c.name, diet: c.diet, avoid: JSON.parse(c.avoid), located: c.lat != null },
    menu: menu(service, c),
    myBowls: orders.filter((o, i) => i < 40 || o.status === "Reserved").map((o) => ({ id: o.id, ...orderRow(o), kg: round(o.kg * o.qty / o.made), createdAt: o.created_at, endedAt: o.status === "Reserved" ? null : o.updated_at })),
    saved: rescued(orders), syncAt: now(), syncedAt: now(), error: null,
  };
}
