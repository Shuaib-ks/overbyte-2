/* Marketplace and listing workflows backed by authenticated server actions. */
import { showPour, jar } from "../pour.js";
import { mood, says, timeLeft } from "../talk.js";
import { icon, foodArt } from "../icons.js";
import { fmtNum, fmtShelf, esc } from "../util.js";
import { selectors, actions, store } from "../store.js";
import { netRescue } from "../carbon.js";
import { readWhen, readOffer, whenText, whenSpan, dayText } from "../when.js";
import { pageHead, matchReasons, avatar, verifiedBadge, statusBadge, aiHeader, emptyState, toast, openModal, modalHead, closeModal, kv, confirmDialog } from "../ui.js";

const filters = { cats: new Set(), maxDist: 0, maxExpiry: 0, minMatch: 0, sort: "match", q: "", vegOnly: false, context: null, bizId: null };
const sorts = [["match", "Best Match"], ["dist", "Closest"], ["price", "Lowest Price"], ["expiry", "Expires Soon"], ["qty", "Largest Quantity"], ["carbon", "Most Carbon Saved"]];
const query = () => new URLSearchParams(location.hash.split("?")[1] || "");
const remaining = (l) => Number(l.qtyRemaining ?? l.qty);
const score = (l) => Number(l.match?.score || 0);
const knownMatch = (l) => l.match?.score != null && Number.isFinite(Number(l.match.score));
const allListings = () => selectors.allListings(store.get());
const sellerOf = (l) => l.seller || selectors.business(l.biz) || { name: "Business", type: "Business", loc: "Location not provided" };
const money = (v) => Number(v).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const quantity = (v) => fmtNum(v, Number(v) % 1 ? 2 : 0);
const knownDistance = (l) => l.dist !== null && l.dist !== undefined && Number.isFinite(Number(l.dist));
const discount = (l) => Number(l.market) > Number(l.price) ? Math.round((1 - l.price / l.market) * 100) : 0;
const rescue = (l, qty = remaining(l)) => netRescue({ ...l, qty, distanceKm: knownDistance(l) ? l.dist : null });
const carbonKg = (v) => `${fmtNum(v, Math.abs(v) < 100 && v % 1 ? 1 : 0)} kg CO₂e`;
/** Honest check before buying: the return trip can emit more than the rescued food saves. */
function carbonCheck(l, qty) {
  const r = rescue(l, qty);
  if (!r) return `<p class="t-sm secondary">Not enough data to estimate carbon for this food or unit.</p>`;
  const bad = r.net != null && r.net <= 0;
  return `<div class="t-num-lg" style="color:${bad ? "var(--danger)" : r.net == null ? "var(--text-primary)" : "var(--success)"}">${r.net == null ? carbonKg(r.food) : `${carbonKg(r.net)} ${bad ? "net" : "saved"}`}</div>
    <p class="t-sm secondary" style="margin-top:8px;line-height:1.6">${r.net == null ? "Food carbon only. Add map coordinates in Settings to include the pickup trip." : `Food ${carbonKg(r.food)} − return trip ${carbonKg(r.trip)}.`}</p>
    ${bad ? `<p class="t-sm" role="alert" style="color:var(--danger);margin-top:8px;line-height:1.6">This pickup emits more than it saves. ${r.breakEvenKg <= remaining(l) ? `Buy more than ${fmtNum(r.breakEvenKg, 1)} kg` : "Combine it with another trip"} or choose a closer seller.</p>` : ""}
    <p class="t-xs secondary" style="margin-top:8px">Estimate based on: ${esc(r.basis)}. <a href="#/app/impact" style="color:var(--primary-strong)">How it works</a></p>`;
}
const stepFor = (unit) => ["pcs", "packs", "pieces"].includes(unit) ? 1 : 0.01;
const failure = (err, title = "Couldn't save changes") => toast(title, esc(err.message || "Please try again."), "error");
let searchHandler;

function filtered(listings) {
  const out = listings.filter((l) => {
    if (filters.cats.size && !filters.cats.has(l.category)) return false;
    if (filters.maxDist && (!knownDistance(l) || l.dist > filters.maxDist)) return false;
    if (filters.maxExpiry && l.shelfHours > filters.maxExpiry) return false;
    if (score(l) < filters.minMatch) return false;
    if (filters.q && !`${l.product} ${sellerOf(l).name} ${l.category}`.toLowerCase().includes(filters.q.toLowerCase())) return false;
    if (filters.vegOnly && !["Produce", "Fruits", "Vegetables", "Dairy", "Bakery", "Grocery", "Beverages"].includes(l.category)) return false;
    return true;
  });
  const compare = {
    match: (a, b) => score(b) - score(a),
    dist: (a, b) => (knownDistance(a) ? a.dist : Infinity) - (knownDistance(b) ? b.dist : Infinity),
    price: (a, b) => a.price - b.price,
    expiry: (a, b) => a.shelfHours - b.shelfHours,
    qty: (a, b) => remaining(b) - remaining(a),
    carbon: (a, b) => (rescue(b)?.net ?? -Infinity) - (rescue(a)?.net ?? -Infinity) || 0,
  };
  return out.sort(compare[filters.sort] || compare.match);
}

const LIMITS = [["maxDist", "How far?", [[0, "Anywhere"], [3, "3 km"], [6, "6 km"], [12, "12 km"], [25, "25 km"]]], ["maxExpiry", "Use it within", [[0, "Any time"], [12, "12 hours"], [24, "24 hours"], [48, "48 hours"]]]];
const active = () => filters.cats.size + (filters.maxDist ? 1 : 0) + (filters.maxExpiry ? 1 : 0) + (filters.minMatch ? 1 : 0);

function openFilters(repaint) {
  const cats = [...new Set(selectors.marketplace(store.get()).map((l) => l.category))].filter(Boolean);
  const modal = openModal(`${modalHead("Filters")}<div class="modal-body"><div class="field"><label for="m-sort">Show first</label><select class="select" id="m-sort">${sorts.map(([id, label]) => `<option value="${id}" ${filters.sort === id ? "selected" : ""}>${label}</option>`).join("")}</select></div>
    ${LIMITS.map(([key, title, choices]) => `<fieldset class="pickset"><legend>${title}</legend><div class="chips wrap">${choices.map(([value, label]) => `<button type="button" class="chip" data-limit="${key}" data-value="${value}" aria-pressed="${filters[key] === value}">${label}</button>`).join("")}</div></fieldset>`).join("")}
    ${cats.length ? `<fieldset class="pickset"><legend>Kind of food</legend><div class="chips wrap">${cats.map((cat) => `<button type="button" class="chip" data-cat="${esc(cat)}" aria-pressed="${filters.cats.has(cat)}">${esc(cat)}</button>`).join("")}</div></fieldset>` : ""}
    <div class="field" style="margin-top:20px"><label for="f-match">How well it fits you: at least <span id="match-val">${filters.minMatch}%</span></label><input type="range" class="range" id="f-match" min="0" max="100" step="5" value="${filters.minMatch}"/></div><p class="t-sm secondary" style="margin-top:14px">Distance needs both kitchens to have set their location.</p></div>
    <div class="modal-foot"><button class="btn btn-ghost" id="f-clear">Clear</button><button class="btn btn-primary" data-close>Show food</button></div>`);
  modal.querySelector("#m-sort").addEventListener("change", (event) => { filters.sort = event.target.value; repaint(); });
  modal.querySelectorAll("[data-limit]").forEach((chip) => chip.addEventListener("click", () => {
    filters[chip.dataset.limit] = Number(chip.dataset.value);
    modal.querySelectorAll(`[data-limit="${chip.dataset.limit}"]`).forEach((other) => other.setAttribute("aria-pressed", other === chip)); repaint();
  }));
  modal.querySelectorAll("[data-cat]").forEach((chip) => chip.addEventListener("click", () => { const on = !filters.cats.has(chip.dataset.cat); filters.cats[on ? "add" : "delete"](chip.dataset.cat); chip.setAttribute("aria-pressed", on); repaint(); }));
  modal.querySelector("#f-match").addEventListener("input", (event) => { filters.minMatch = Number(event.target.value); modal.querySelector("#match-val").textContent = `${filters.minMatch}%`; repaint(); });
  modal.querySelector("#f-clear").addEventListener("click", () => { Object.assign(filters, { cats: new Set(), maxDist: 0, maxExpiry: 0, minMatch: 0, sort: "match", q: "", vegOnly: false }); closeModal(); repaint(); });
}

export function market() {
  if (filters.bizId !== store.get().bizId) Object.assign(filters, { cats: new Set(), maxDist: 0, maxExpiry: 0, minMatch: 0, sort: "match", q: "", vegOnly: false, context: null, bizId: store.get().bizId });
  if (filters.context !== location.hash) {
    filters.context = location.hash;
    filters.q = query().get("need") || query().get("q") || "";
  }
  const listings = selectors.marketplace(store.get());
  const need = query().get("need");
  const matches = filtered(listings).length;
  return `${pageHead("Find food", "Spare food from other kitchens, right now.")}
    <div class="find-row"><label class="find">${icon("search", 19)}<input id="m-search" type="search" aria-label="Search food or kitchen" placeholder="Product or seller" value="${esc(filters.q)}"/></label><button type="button" class="round solid" id="m-filters" aria-haspopup="dialog" aria-label="Filters">${icon("sliders", 20)}<b class="dot" id="m-active" ${active() ? "" : "hidden"}>${active()}</b></button></div>
    <div class="chips" role="group" aria-label="Quick filters">${[["dist", "Closest"], ["price", "Cheapest"], ["carbon", "Saves most carbon"]].map(([id, label]) => `<button type="button" class="chip" data-sort="${id}" aria-pressed="${filters.sort === id}">${label}</button>`).join("")}<button type="button" class="chip" id="f-veg" aria-pressed="${filters.vegOnly}">Vegetarian</button></div>
    ${need ? `<div class="hint-row"><p><b>${matches || "No"} ${matches === 1 ? "match" : "matches"} for ${esc(need)}</b></p><button class="btn btn-secondary btn-sm" data-watch>${icon("bell", 16)}Tell me when there is</button></div>` : ""}
    <p class="sr" aria-live="polite"><span id="m-count">${matches}</span> offers</p>
    <div id="m-results">${marketResultsHTML(listings)}</div>`;
}

function marketResultsHTML(listings) {
  const rows = filtered(listings);
  if (!rows.length) return emptyState({ icon: "search", title: "Nothing like that nearby yet", sub: "Listings appear here when other businesses publish available stock. Save a product alert to be notified when a listing appears.", action: `<button class="btn btn-secondary" data-watch>${icon("bell", 14)}Tell me when there is</button>` });
  return `<div class="offer-list">${rows.map((l) => {
    const r = rescue(l), bad = r?.net != null && r.net <= 0;
    return `<a class="offer" href="#/app/surplus/${encodeURIComponent(l.id)}"><span class="offer-pic ${mood(l.shelfHours)}">${foodArt(l.product, "bare", mood(l.shelfHours))}${discount(l) ? `<i>${discount(l)}% off</i>` : ""}</span>
      <span class="offer-main"><b>${esc(l.product)}</b><small>${esc(sellerOf(l).name)}${sellerOf(l).verified ? verifiedBadge() : ""}</small><small>${knownDistance(l) ? `${Number(l.dist).toFixed(1)} km` : "Distance unknown"} · ${l.shelfHours > 0 ? `${timeLeft(l.shelfHours)} left` : "time is up"}</small>${r ? `<small class="${bad ? "bad" : "good"}">${bad ? "Too far: the trip emits more than it saves" : r.net == null ? `${carbonKg(r.food)} in this food` : `Saves up to ${carbonKg(r.net)}`}</small>` : ""}${knownMatch(l) ? `<small>${score(l)}% match</small>` : ""}<small>${l.isNew ? "New. " : ""}${esc(l.cond)}. ${esc(l.pickup)}</small></span>
      <span class="offer-side"><b>${money(l.price)}<small>/${esc(l.unit)}</small></b>${discount(l) ? `<s>${money(l.market)}</s>` : ""}<small>${quantity(remaining(l))} ${esc(l.unit)}</small></span></a>`;
  }).join("")}</div>`;
}

function watchModal() {
  const modal = openModal(`${modalHead("Set a purchase alert", "We'll notify you in OverByte when matching stock is published.")}
    <form id="watch-form"><div class="modal-body"><div class="field"><label for="watch-product">Product</label><input class="input" id="watch-product" maxlength="120" required value="${esc(filters.q)}" placeholder="e.g. Chicken Breast"/></div><p class="t-xs muted" style="margin-top:10px">Alerts are matched by product name.</p></div><div class="modal-foot"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn btn-primary" type="submit">Save alert</button></div></form>`);
  modal.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = modal.querySelector('[type="submit"]');
    button.disabled = true;
    try { await actions.addWatch({ product: modal.querySelector("input").value.trim() }); closeModal(); toast("Purchase alert saved", "Matching new listings will appear in your notifications.", "success"); }
    catch (err) { failure(err, "Couldn't save alert"); button.disabled = false; }
  });
}

function initMarket(root) {
  const bindWatches = (container) => container.querySelectorAll("[data-watch]").forEach((button) => button.addEventListener("click", watchModal));
  const repaint = () => {
    const results = root.querySelector("#m-results");
    if (!root.isConnected || !results) return;
    const listings = selectors.marketplace(store.get());
    results.innerHTML = marketResultsHTML(listings);
    bindWatches(results);
    root.querySelector("#m-count").textContent = filtered(listings).length;
    const badge = root.querySelector("#m-active"); badge.textContent = active(); badge.hidden = !active(); root.querySelector("#m-search").value = filters.q;
    root.querySelectorAll("[data-sort]").forEach((chip) => chip.setAttribute("aria-pressed", chip.dataset.sort === filters.sort));
    root.querySelector("#f-veg").setAttribute("aria-pressed", filters.vegOnly);
  };
  bindWatches(root);
  root.querySelector("#m-search").addEventListener("input", (event) => { filters.q = event.target.value; repaint(); });
  root.querySelector("#m-filters").addEventListener("click", () => openFilters(repaint));
  root.querySelectorAll("[data-sort]").forEach((chip) => chip.addEventListener("click", () => { filters.sort = filters.sort === chip.dataset.sort ? "match" : chip.dataset.sort; repaint(); }));
  root.querySelector("#f-veg").addEventListener("click", () => { filters.vegOnly = !filters.vegOnly; repaint(); });
  if (searchHandler) window.removeEventListener("ob-search", searchHandler);
  searchHandler = (event) => { filters.q = String(event.detail || ""); const input = root.querySelector("#m-search"); if (input) input.value = filters.q; repaint(); };
  window.addEventListener("ob-search", searchHandler);
}

function purchaseBounds(l) {
  const max = remaining(l);
  const min = Math.min(max, Math.max(stepFor(l.unit), Number(l.minOrder) || stepFor(l.unit)));
  const mine = selectors.enrichedInventory(store.get()).find((i) => i.product.toLowerCase() === l.product.toLowerCase() && i.unit === l.unit);
  return { min, max, value: Math.max(min, Math.min(max, mine?.shortage?.qty || min)), step: stepFor(l.unit) };
}

export function detail({ params }) {
  const l = allListings().find((item) => item.id === params[0]);
  if (!l) return emptyState({ icon: "bag", title: "Listing unavailable", sub: "This listing is no longer available to purchase.", action: `<a class="btn btn-primary" href="#/app/surplus">Back to marketplace</a>` });
  const seller = sellerOf(l);
  const own = l.own || l.biz === store.get().bizId;
  const bounds = purchaseBounds(l);
  const buyable = !own && (l.status || "Active") === "Active" && bounds.max > 0 && l.shelfHours > 0;
  return `<div class="ld-layout"><div class="col gap-20"><div class="ld-hero">${foodArt(l.product, "", mood(l.shelfHours))}</div><p class="mate-say" style="align-self:flex-start;min-height:0">${esc(says({ ...l, surplus: null }))}</p>
      <div class="card ld-info-card"><div class="row-between wrap gap-10"><div><div class="row gap-10 wrap"><h1 class="t-h1">${esc(l.product)}</h1>${statusBadge(l.status || "Active")}<span class="badge badge-neutral">${esc(l.cond)}</span></div><p class="t-body sub" style="margin-top:4px">${quantity(remaining(l))} ${esc(l.unit)} available · ${l.shelfHours > 0 ? `${fmtShelf(l.shelfHours)} until expiry` : "Expired"}</p></div><div class="ld-price">${money(l.price)}<span class="t-body muted">/${esc(l.unit)}</span></div></div>
        <div style="height:1px;background:var(--border);margin:18px 0"></div><div class="row gap-20 wrap"><div class="flex-1" style="min-width:200px"><div class="t-cap" style="margin-bottom:8px">Product information</div>${kv([["Available", `${quantity(remaining(l))} ${esc(l.unit)}`, 1], ["Minimum order", `${quantity(bounds.min)} ${esc(l.unit)}`, 1], ["Storage", esc(l.storage)], ["Condition", esc(l.cond)], ["Pickup window", esc(l.pickup)], ["Expiry", l.expiresAt ? esc(new Date(l.expiresAt).toLocaleString()) : fmtShelf(l.shelfHours)]])}</div>
        <div class="flex-1" style="min-width:200px"><div class="t-cap" style="margin-bottom:8px">Price &amp; handling</div>${kv([["Seller price", `${money(l.price)}/${esc(l.unit)}`], ...(l.market > 0 ? [["Seller reference price", `${money(l.market)}/${esc(l.unit)}`]] : []), ...(discount(l) ? [["Below reference", `${discount(l)}%`]] : [])])}<p class="t-sm secondary" style="margin-top:14px">${esc(l.notes || "No handling notes supplied. Confirm packaging and handling with the seller at pickup.")}</p><p class="t-xs muted" style="margin-top:12px">Listing details and expiry are supplied by the seller.</p></div></div></div>
      <div class="card card-pad"><div class="t-cap" style="margin-bottom:12px">Pickup area</div><div class="row gap-12">${icon("mapPin", 24)}<div><b>${esc(seller.loc || "Location not provided")}</b><p class="t-sm muted" style="margin-top:4px">${knownDistance(l) ? `${Number(l.dist).toFixed(1)} km estimated distance` : "Distance not available"}</p></div></div><p class="t-xs muted" style="margin-top:14px">${esc(l.pickup)} · Confirm handover details before travelling.</p></div>
    </div><div class="col gap-20">
      ${own ? "" : `<section class="card card-pad" aria-live="polite"><div class="t-cap row gap-6" style="margin-bottom:12px">${icon("leaf", 12)} Net carbon check</div><div id="carbon-check">${carbonCheck(l, buyable ? bounds.value : bounds.max)}</div></section>`}
      ${!own && l.match ? `<div class="card ai-panel" style="padding:20px"><div class="row-between">${aiHeader("Why this fits you")}<span class="t-xs muted">Inventory-based ranking</span></div><div class="row gap-16" style="margin-top:14px">${knownMatch(l) ? `<div class="t-num-lg" style="font-size:34px;color:var(--primary-strong)">${score(l)}%</div>` : '<p class="t-sm muted">Add this product and its expected demand to see a personalized match score.</p>'}${l.match.reasons?.length ? matchReasons(l.match.reasons.slice(0, 6)) : ""}</div>${(l.match.parts || []).filter(p => !p.ok).map(p => `<p class="t-xs" style="color:var(--warning);margin-top:8px">${esc(p.detail)}</p>`).join("")}<p class="t-xs muted" style="margin-top:10px">Pickup availability must be confirmed with the seller.</p></div>` : ""}
      <div class="card ld-info-card">${own ? `<div class="t-cap">Your listing</div><p class="t-body secondary" style="margin-top:12px">Other businesses can discover and order this stock while your listing is active.</p><a class="btn btn-secondary btn-block" style="margin-top:18px" href="#/app/listings">Manage listings</a>` : buyable ? `<div class="t-cap" style="margin-bottom:12px">How much do you want?</div><label class="row-between t-sm secondary" for="q-val">Quantity (${esc(l.unit)})<span class="t-xs muted">${quantity(bounds.min)}–${quantity(bounds.max)} ${esc(l.unit)}</span></label>
        <div class="qty-stepper" style="margin-top:10px"><button id="q-dec" aria-label="Decrease quantity">${icon("minus", 15)}</button><input class="qs-val input" id="q-val" type="number" min="${bounds.min}" max="${bounds.max}" step="${bounds.step}" value="${bounds.value}" aria-label="Purchase quantity" style="border:0;border-radius:0;width:110px"/><button id="q-inc" aria-label="Increase quantity">${icon("plus", 15)}</button></div>
        <div class="kv" style="margin-top:16px"><span class="k">Total due at pickup</span><span class="v num" id="q-total">${money(bounds.value * l.price)}</span></div><div class="kv"><span class="k">Pickup</span><span class="v">${esc(l.pickup)}</span></div><button class="btn btn-primary btn-lg btn-block" id="buy-btn" style="margin-top:18px">${icon("cart", 15)}Pour it to me</button><p class="t-xs muted center" style="margin-top:10px">Stock is reserved on confirmation and added to your inventory after pickup.</p>` : `<div class="t-cap">${esc(l.status || "Unavailable")}</div><p class="t-body muted" style="margin-top:10px">This listing can't accept new orders.</p><a class="btn btn-secondary" style="margin-top:16px" href="#/app/surplus">Find other surplus</a>`}</div>
      <div class="card seller-card">${avatar(seller)}<div class="flex-1"><div class="row gap-6"><b class="t-sm">${esc(seller.name)}</b>${seller.verified ? verifiedBadge() : ""}</div><div class="t-xs muted">${esc(seller.type || "Business")}${seller.rating != null ? ` · ${Number(seller.rating).toFixed(1)} ★` : ""}${seller.orders != null ? ` · ${Number(seller.orders)} completed orders` : ""}</div></div>${seller.verified ? '<span class="badge badge-safe">Verified</span>' : ""}</div>
    </div></div>`;
}

function detailInit(root) {
  const id = decodeURIComponent(location.hash.split("?")[0].split("/")[3]);
  const l = allListings().find((item) => item.id === id);
  const input = root.querySelector("#q-val");
  if (!l || !input) return;
  const bounds = purchaseBounds(l);
  const paint = () => { root.querySelector("#q-total").textContent = money((Number(input.value) || 0) * l.price); root.querySelector("#carbon-check").innerHTML = carbonCheck(l, Number(input.value) || 0); };
  root.querySelector("#q-dec").addEventListener("click", () => { input.value = Math.max(bounds.min, Math.round((Number(input.value) - 1) * 100) / 100); paint(); });
  root.querySelector("#q-inc").addEventListener("click", () => { input.value = Math.min(bounds.max, Math.round((Number(input.value) + 1) * 100) / 100); paint(); });
  input.addEventListener("input", paint);
  root.querySelector("#buy-btn").addEventListener("click", () => {
    if (!input.reportValidity() || !Number(input.value)) return;
    const qty = Number(input.value);
    const idempotencyKey = crypto.randomUUID();
    const modal = openModal(`${modalHead("Confirm order", `${esc(l.product)} · ${esc(sellerOf(l).name)}`)}<div class="modal-body"><div class="row gap-14"><div style="width:54px;height:54px;border-radius:12px;overflow:hidden">${foodArt(l.product)}</div><div class="flex-1"><b>${esc(l.product)}</b><div class="t-sm muted">${quantity(qty)} ${esc(l.unit)} × ${money(l.price)}</div></div><div class="t-num-lg">${money(qty * l.price)}</div></div><div style="margin-top:18px">${kv([["Seller", esc(sellerOf(l).name)], ["Pickup", esc(l.pickup)], ["Pickup area", esc(sellerOf(l).loc)], ["Payment", "Pay seller at pickup"]])}</div><p class="t-xs muted" style="margin-top:14px">Ordering as ${esc(selectors.biz(store.get()).name)}. You can cancel until the seller records handover. Payment is arranged directly with the seller.</p><p id="order-error" class="t-sm" role="alert" style="color:var(--danger);margin-top:10px"></p></div><div class="modal-foot"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-primary" id="confirm-buy">Confirm Order</button></div>`);
    const button = modal.querySelector("#confirm-buy");
    button.addEventListener("click", async () => {
      button.disabled = true; button.textContent = "Reserving stock…";
      try {
        const order = await actions.createOrder(id, qty, { idempotencyKey });
        closeModal();
        showPour({ title: `${quantity(qty)} ${l.unit} is yours`, product: l.product, unit: l.unit, from: { name: sellerOf(l).name, before: remaining(l), after: Math.max(0, Math.round((remaining(l) - qty) * 100) / 100) }, to: { name: "Reserved for you", before: 0, after: qty }, note: `Pay ${money(order.total)} at pickup. It joins your stock when you collect it.`, next: { label: "See my pickup", href: "#/app/orders?purchases=1" } });
      } catch (err) { modal.querySelector("#order-error").textContent = err.message || "Unable to place order. Please retry."; button.disabled = false; button.textContent = "Retry confirmation"; }
    });
  });
}

function listingAvailability(item) { return Math.max(0, Number(item.availableToList ?? item.availableQty ?? item.qty)); }
function priceRange(item) {
  const cost = Number(item.cost || 0);
  const fraction = item.shelfHours <= 24 ? 0.7 : item.shelfHours <= 48 ? 0.8 : 0.9;
  return { low: Math.max(0.01, Math.round(cost * fraction * 100) / 100), high: Math.max(0.01, Math.round(cost * Math.min(1, fraction + 0.15) * 100) / 100) };
}

export function create() {
  const state = store.get();
  const inv = selectors.enrichedInventory(state).filter((i) => i.shelfHours > 0 && listingAvailability(i) > 0);
  if (!inv.length) return `${pageHead("Offer food", "Give your spare food a next home.")}${emptyState({ icon: "package", title: "No available inventory to list", sub: "Add an inventory batch with an expiry date first. Stock already committed to a listing or order can't be listed twice.", action: '<a class="btn btn-primary" href="#/app/inventory">Manage inventory</a>' })}`;
  const alert = (state.alerts || []).find((a) => a.id === query().get("alert") && a.status === "pending");
  const source = inv.find((i) => i.id === query().get("item")) || inv.find((i) => i.id === (alert?.inventoryItemId || alert?.item)) || inv.find((i) => i.product === alert?.product) || inv[0];
  const available = listingAvailability(source);
  const recommended = Number(alert?.surplus?.[1] ?? source.surplus?.mid ?? available);
  const qty = Math.max(stepFor(source.unit), Math.min(available, recommended || available));
  const rec = priceRange(source);
  const price = Math.round((rec.low + rec.high) * 50) / 100, storages = [...new Set([source.storage, "Refrigerated", "Ambient", "Frozen", "Dry storage"].filter(Boolean))];
  return `${pageHead("Offer food", "We filled this in for you. Change anything, then send it.")}
    <form class="offer-form" id="cl-form"><div class="offer-jar" aria-hidden="true">${jar({ key: "offer-form", value: qty, max: available, unit: source.unit, label: `of ${quantity(available)} ${source.unit} you can offer`, product: source.product, feeling: mood(source.shelfHours), size: 176 })}</div>
      <div class="offer-fields">
        <div class="field quick-say"><label for="c-say">Type it in one line, we fill in the rest</label><input class="input" id="c-say" maxlength="200" autocomplete="off" enterkeyhint="done" aria-describedby="say-note" placeholder="10 kg chicken, ₹200, tomorrow 1:30"/><p class="t-sm secondary" id="say-note" aria-live="polite">Or use the boxes below.</p></div>
        <div class="field"><label for="c-product">Which food?</label><select class="select" id="c-product" required>${inv.map((i) => `<option value="${esc(i.id)}" ${i.id === source.id ? "selected" : ""}>${esc(i.product)}${i.batch ? ` (${esc(i.batch)})` : ""}, ${quantity(listingAvailability(i))} ${esc(i.unit)}</option>`).join("")}</select></div>
        <div class="grid-2"><div class="field"><label for="c-qty">How much? (<span data-unit>${esc(source.unit)}</span>)</label><input class="input big" id="c-qty" type="number" inputmode="decimal" required min="${stepFor(source.unit)}" max="${available}" step="${stepFor(source.unit)}" value="${qty}"/></div>
          <div class="field"><label for="c-price">Price (₹ per <span data-unit>${esc(source.unit)}</span>)</label><input class="input big" id="c-price" type="number" inputmode="decimal" min="0.01" max="10000000" step="0.01" required value="${price}"/></div></div>
        <input type="range" class="range" id="c-slide" aria-label="How much to offer" min="${stepFor(source.unit)}" max="${available}" step="${stepFor(source.unit)}" value="${qty}"/>
        <p class="t-sm secondary">Suggested price: <b id="ps-low">${money(rec.low)}</b> to <b id="ps-high">${money(rec.high)}</b>, from what you paid and the time left.</p>
        <div class="field when"><label for="c-pickup">When can they collect?</label><input class="input" id="c-pickup" required maxlength="180" autocomplete="off" aria-describedby="when-note" placeholder="e.g. Today, 5:00–7:00 PM" value="${esc(selectors.biz(state).pickup || "")}"/>
          <div class="chips" id="when-days" role="group" aria-label="Day"></div>
          <div class="when-times"><label for="when-from">From</label><input class="input" type="time" id="when-from"/><label for="when-to">to</label><input class="input" type="time" id="when-to" aria-label="Until, optional"/></div>
          <p class="t-sm" id="when-note" aria-live="polite"></p></div>
        <details class="fold" id="c-more"><summary>Smallest order, storage and notes</summary><div class="grid-2">
          <div class="field"><label for="c-min">Smallest order (<span data-unit>${esc(source.unit)}</span>)</label><input class="input" id="c-min" type="number" required min="${stepFor(source.unit)}" max="${qty}" step="${stepFor(source.unit)}" value="${Math.min(qty, 1)}"/></div>
          <div class="field"><label for="c-shelf">Hours until it expires</label><input class="input" id="c-shelf" type="number" min="0.01" max="${source.shelfHours}" step="any" required value="${Math.floor(source.shelfHours * 100) / 100}"/></div>
          <div class="field"><label for="c-cond">Condition</label><select class="select" id="c-cond"><option>Fresh</option><option>Fresh-frozen</option><option>Packaged</option></select></div>
          <div class="field"><label for="c-storage">Storage</label><select class="select" id="c-storage">${storages.map((x) => `<option ${source.storage === x ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div></div>
          <div class="field"><label for="c-notes">Notes for the buyer</label><textarea class="textarea" id="c-notes" maxlength="2000" placeholder="Packaging, allergens, storage and handover instructions…"></textarea></div></details>
        <p id="cl-error" role="alert" class="field-error"></p>
        <button class="btn btn-primary btn-lg btn-block" type="submit" id="cl-publish"><span>Offer it nearby</span><b id="c-total">${money(qty * price)}</b></button>
        <p class="t-sm secondary" style="text-align:center">Other kitchens can see it once you send it. You can stop it any time.</p>
      </div></form>`;
}

function createInit(root) {
  const form = root.querySelector("#cl-form");
  if (!form) return;
  const field = (id) => root.querySelector(`#c-${id}`);
  const show = () => {
    const qty = Number(field("qty").value) || 0, max = Number(field("qty").max) || 1;
    field("slide").value = qty; field("min").max = field("qty").value;
    if (Number(field("min").value) > qty && qty > 0) field("min").value = qty;
    root.querySelector(".offer-jar .jar-liquid").style.setProperty("--lvl", String(Math.min(1, qty / max) * 0.8));
    root.querySelector(".offer-jar [data-jar-num]").textContent = `${quantity(qty)} ${field("product").selectedOptions[0] ? root.querySelector("[data-unit]").textContent : ""}`;
    root.querySelector("#c-total").textContent = money(qty * (Number(field("price").value) || 0));
  };
  const updateSource = () => {
    const item = selectors.enrichedInventory(store.get()).find((i) => i.id === field("product").value);
    if (!item) return;
    const available = listingAvailability(item);
    const rec = priceRange(item);
    root.querySelectorAll("[data-unit]").forEach((el) => { el.textContent = item.unit; });
    field("qty").min = field("qty").step = field("min").min = field("min").step = stepFor(item.unit);
    field("qty").max = available;
    field("qty").value = Math.min(available, item.surplus?.mid || available);
    field("min").max = field("qty").value;
    field("min").value = Math.min(1, Number(field("qty").value));
    field("shelf").max = item.shelfHours;
    field("shelf").value = Math.floor(item.shelfHours * 100) / 100;
    if (Array.from(field("storage").options).some((option) => option.value === item.storage)) field("storage").value = item.storage;
    field("price").value = Math.round((rec.low + rec.high) * 50) / 100;
    root.querySelector("#ps-low").textContent = money(rec.low);
    root.querySelector("#ps-high").textContent = money(rec.high);
    field("slide").min = field("slide").step = stepFor(item.unit); field("slide").max = available;
    root.querySelector(".offer-jar").innerHTML = jar({ value: Number(field("qty").value), max: available, unit: item.unit, label: `of ${quantity(available)} ${item.unit} you can offer`, product: item.product, feeling: mood(item.shelfHours), size: 176 });
    show();
  };
  /* Pickup time: typing moves the day and clock, and the day and clock write the text. */
  const days = root.querySelector("#when-days"), from = root.querySelector("#when-from"), to = root.querySelector("#when-to"), note = root.querySelector("#when-note");
  const minutes = (value) => value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : null;
  const clock = (value) => value == null ? "" : `${String(Math.floor(value / 60) % 24).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  let when = null;
  const showWhen = () => {
    const now = new Date(), chips = Array.from({ length: 4 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
    if (when && !chips.some((day) => +day === +when.day)) chips.push(when.day);
    days.innerHTML = chips.map((day, i) => `<button type="button" class="chip" data-day="${+day}" aria-pressed="${Boolean(when) && +day === +when.day}">${i === 0 ? "Today" : i === 1 ? "Tomorrow" : dayText(day)}</button>`).join("");
    from.value = clock(when?.from); to.value = clock(when?.to);
    let problem = "";
    if (when) {
      const { start, end } = whenSpan(when), expires = Date.now() + Number(field("shelf").value) * 3600000;
      if (when.to != null && when.to <= when.from) problem = "The end time must be after the start time.";
      else if (+end <= Date.now()) problem = "That time has already passed. Pick a later one.";
      else if (+start >= expires) problem = `The food expires before then. It has ${timeLeft(Number(field("shelf").value))} left.`;
    }
    field("pickup").setCustomValidity(problem);
    note.classList.toggle("bad", Boolean(problem));
    note.innerHTML = problem ? esc(problem) : when ? `Buyers will see: <b>${esc(whenText(when))}</b>` : field("pickup").value.trim() ? "Buyers will see this as you typed it. Pick a day above to be exact." : "Type it, or pick a day and time.";
  };
  const pickWhen = (change) => {
    const now = new Date();
    when = { day: new Date(now.getFullYear(), now.getMonth(), now.getDate()), from: null, to: null, ...when, ...change };
    if (when.from == null) when.to = null;
    field("pickup").value = whenText(when); showWhen();
  };
  field("pickup").addEventListener("input", () => { when = readWhen(field("pickup").value); showWhen(); });
  days.addEventListener("click", (event) => { const chip = event.target.closest("[data-day]"); if (!chip) return; const day = chip.dataset.day; pickWhen({ day: new Date(Number(day)) }); days.querySelector(`[data-day="${day}"]`)?.focus(); });
  from.addEventListener("change", () => pickWhen({ from: minutes(from.value) }));
  to.addEventListener("change", () => pickWhen({ to: minutes(to.value) }));
  field("shelf").addEventListener("input", showWhen);
  // Saved pickup hours such as "Today, 4–7 PM" mean the next time they come round.
  when = readWhen(field("pickup").value);
  if (when && +whenSpan(when).end <= Date.now()) { const next = new Date(); when.day = new Date(next.getFullYear(), next.getMonth(), next.getDate() + 1); field("pickup").value = whenText(when); }
  showWhen();
  /* One line fills everything it can understand and says what it did. */
  const say = root.querySelector("#c-say"), said = root.querySelector("#say-note");
  say.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); say.blur(); } });
  say.addEventListener("input", () => {
    const ids = new Set(Array.from(field("product").options, (option) => option.value)), stock = selectors.enrichedInventory(store.get()).filter((i) => ids.has(i.id));
    const heard = readOffer(say.value, stock), done = [];
    if (heard.item) { if (field("product").value !== heard.item.id) { field("product").value = heard.item.id; updateSource(); showWhen(); } done.push(esc(heard.item.product)); }
    const item = stock.find((i) => i.id === field("product").value), max = Number(field("qty").max), step = stepFor(item?.unit);
    const asked = heard.amount ? heard.amount(item?.unit || "") : heard.share ? max * heard.share : null;
    if (asked > 0) {
      const qty = Math.max(step, Math.min(max, Math.round(Math.floor(asked / step + 1e-6) * step * 100) / 100));
      field("qty").value = qty; show(); done.push(`${quantity(qty)} ${esc(item.unit)}${asked > max ? " (all you have)" : ""}`);
    } else if (heard.amount && item) done.push(`amount not changed, ${esc(item.product)} is counted in ${esc(item.unit)}`);
    if (heard.price) { field("price").value = heard.price; show(); done.push(`${money(heard.price)} per ${esc(item?.unit || "unit")}`); }
    if (heard.when) { when = heard.when; field("pickup").value = whenText(when); showWhen(); done.push(esc(whenText(when))); }
    said.innerHTML = done.length ? `Filled in: <b>${done.join(" · ")}</b>` : say.value.trim() ? "Try a food, an amount, a price or a time." : "Or use the boxes below.";
  });
  field("product").addEventListener("change", () => { updateSource(); showWhen(); });
  field("qty").addEventListener("input", show); field("price").addEventListener("input", show);
  field("slide").addEventListener("input", () => { field("qty").value = field("slide").value; show(); });
  root.querySelector("#cl-publish").addEventListener("click", () => { if (root.querySelector("#c-more :invalid")) root.querySelector("#c-more").open = true; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = root.querySelector("#cl-publish");
    const error = root.querySelector("#cl-error");
    button.disabled = true; error.textContent = "";
    const state = store.get();
    const item = selectors.enrichedInventory(state).find((i) => i.id === field("product").value);
    const values = { inventoryItemId: item?.id, qty: Number(field("qty").value), price: Number(field("price").value), minOrder: Number(field("min").value), shelfHours: Number(field("shelf").value), pickup: when ? whenText(when) : field("pickup").value.trim(), notes: field("notes").value.trim(), cond: field("cond").value, storage: field("storage").value };
    try {
      if (!item) throw new Error("This inventory batch is no longer available.");
      const suggested = priceRange(item);
      const override = values.price < suggested.low || values.price > suggested.high;
      if (state.settings.priceOverrideConfirm && override && form.dataset.confirmedPrice !== String(values.price)) {
        button.disabled = false;
        confirmDialog({ tone: "primary", title: "Use your chosen price?", body: `Your price is ${money(values.price)} per ${esc(item.unit)}, outside the suggested ${money(suggested.low)}–${money(suggested.high)} range.`, confirmLabel: "Use my price", onConfirm: () => { form.dataset.confirmedPrice = String(values.price); form.requestSubmit(); } });
        return;
      }
      const alert = (state.alerts || []).find((a) => a.id === query().get("alert") && a.status === "pending" && (a.inventoryItemId || a.item) === item.id);
      if (alert) await actions.publishFromAlert(alert.id, values); else await actions.createListing(values);
      toast("Your offer is out", `${quantity(values.qty)} ${esc(item.unit)} ${esc(item.product)}. Next: wait for a kitchen to reserve it.`, "success");
      location.hash = "#/app/listings";
    } catch (err) { error.textContent = err.message || "Unable to publish. Please try again."; button.disabled = false; }
  });
}

export function init(root, { view }) {
  if (view === "create") return createInit(root);
  if (view === "detail") return detailInit(root);
  initMarket(root);
}
