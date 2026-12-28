/* Tomorrow's List: before buying fresh, check the kitchens nearby. */
import { icon } from "../icons.js";
import { fmtNum, esc, money } from "../util.js";
import { store, selectors, actions } from "../store.js";
import { pageHead, emptyState, toast } from "../ui.js";
import { PRODUCTS } from "../data.js";
import { jar, showPour } from "../pour.js";
import { mood } from "../talk.js";
import { currentLocation } from "../location.js";
import { buildNeeds, planList } from "../tomorrow.js";

const num = (value) => fmtNum(value, value % 1 ? 2 : 0);
const orderKeys = new Map(); // Retrying the same reservation must not order twice.

function current() {
  const s = store.get(), { needs, covered } = buildNeeds(selectors.enrichedInventory(s), s.needs);
  return { s, needs, covered, plans: planList(needs, s.listings) };
}

function planCard({ need, offers, skipped, nearby, fresh }, index) {
  const [first, ...others] = offers, unit = esc(need.unit);
  const max = Math.max(need.qty, first?.listing.qtyRemaining || 0);
  const reserve = (offer, i, cls) => `<button class="btn ${cls}" data-reserve="${index}:${i}">Pour ${num(offer.qty)} ${esc(offer.listing.unit)} to me · ${money(offer.qty * offer.listing.price)}</button>`;
  const facts = ({ listing, carbon }) => `${listing.dist == null ? "Distance unknown" : `${fmtNum(listing.dist, 1)} km away`} · ${esc(listing.pickup)}${carbon?.net != null ? ` · saves ${fmtNum(carbon.net, 1)} kg CO₂e after the trip` : ""}`;
  return `<section class="card need" aria-label="${esc(need.product)}">
    <div class="row-between gap-12 wrap"><h2 class="t-h2" style="font-size:22px">${esc(need.product)}</h2><span class="t-sm secondary">${need.source === "forecast" ? "From your sales and stock" : "Added by you"}</span></div>
    ${first ? `<div class="need-jars">${jar({ key: `offer-${first.listing.id}`, value: first.listing.qtyRemaining, max, unit: need.unit, label: first.listing.seller?.name || "Nearby kitchen", product: need.product, feeling: mood(first.listing.shelfHours), size: 118 })}<span class="need-arrow">${icon("arrowRight", 30)}</span>${jar({ value: 0, max, unit: need.unit, text: `needs ${num(need.qty)} ${need.unit}`, label: "You", size: 118 })}</div>
      <div style="text-align:center">${reserve(first, 0, "btn-primary btn-lg btn-block")}<p class="t-sm secondary" style="margin-top:10px"><a href="#/app/surplus/${encodeURIComponent(first.listing.id)}" style="text-decoration:underline">See the offer</a> · ${facts(first)}</p></div>
      ${others.map((offer, i) => `<div class="row gap-12 wrap" style="padding-top:14px;border-top:1px solid var(--border)"><p class="flex-1 t-sm" style="min-width:170px"><b>${esc(offer.listing.seller?.name || "Nearby kitchen")}</b><br><span class="secondary">${facts(offer)}</span></p>${reserve(offer, i + 1, "btn-secondary")}</div>`).join("")}`
    : `<div class="need-jars">${jar({ value: 0, max: need.qty, unit: need.unit, text: `needs ${num(need.qty)} ${need.unit}`, label: "You", product: need.product, feeling: "sleepy", size: 118 })}</div><p class="t-sm secondary" style="text-align:center">${skipped ? "" : "Nobody nearby has it yet. Your list is how they find out."}</p>`}
    <p class="t-sm" style="text-align:center"><b style="color:var(--success)">${num(nearby)} ${unit} nearby</b> · <b>${num(fresh)} ${unit}</b> left to buy fresh</p>
    ${skipped ? `<p class="t-sm" style="text-align:center;color:var(--warning)">${skipped} offer${skipped === 1 ? "" : "s"} left out: too far, or the trip would emit more than it saves.</p>` : ""}
    <details class="adjust" data-keep="need-${esc(need.product)}-${unit}"><summary>Change the amount</summary><form class="row gap-8 wrap" data-qty-form="${index}"><input class="input" aria-label="${esc(need.product)} needed, in ${unit}" type="number" min="0.01" step="0.01" required value="${need.qty}" style="width:110px"/><span class="t-sm">${unit}</span><button class="btn btn-secondary" type="submit">Update</button><button class="btn btn-ghost" type="button" data-remove="${index}">Remove</button></form></details>
  </section>`;
}

export function render() {
  const { s, needs, covered, plans } = current(), biz = selectors.biz(s) || {};
  const unshared = needs.filter((n) => n.source === "forecast").length;
  return `${pageHead("Tomorrow’s List", "Before you buy fresh, check next door.", unshared ? `<button class="btn btn-primary" id="ask-nearby" ${biz.lat == null ? "disabled" : ""}>${icon("bell", 16)}Ask next door</button>` : needs.length ? `<span class="t-sm row gap-6" style="color:var(--success)">${icon("check", 14)}Nearby kitchens can see this list</span>` : "")}
    ${biz.lat == null ? `<div class="card card-pad row gap-14 wrap" style="margin-bottom:20px"><span style="color:var(--primary-strong)">${icon("mapPin", 20)}</span><div class="flex-1" style="min-width:180px"><b class="t-sm">Where is your kitchen?</b><p class="t-xs secondary" style="margin-top:3px">Needed to find food nearby. Others see only the distance.</p></div><button class="btn btn-primary" style="min-height:44px" id="use-location">Use my location</button></div>` : ""}
    ${s.demandNearby.length ? `<section class="card card-pad" style="margin-bottom:20px;border-color:color-mix(in srgb,var(--primary) 45%,transparent)"><h2 class="t-h2">Next door needs this</h2>${s.demandNearby.map((d) => `<div class="row gap-12 wrap" style="padding-top:14px"><div class="flex-1" style="min-width:180px"><b class="t-sm">${num(d.qty)} ${esc(d.unit)} ${esc(d.product)}</b><div class="t-xs secondary" style="margin-top:3px">${d.kitchens} kitchen${d.kitchens === 1 ? "" : "s"} · nearest ${fmtNum(d.nearestKm, 1)} km · ${d.spare > 0 ? `you may have ${num(d.spare)} ${esc(d.unit)} spare` : d.offered ? "your spare is already offered" : "you may need all of yours"}</div></div>${d.spare > 0 ? `<a class="btn btn-primary" style="min-height:44px" href="#/app/surplus/new?item=${encodeURIComponent(d.itemId)}">Offer it</a>` : ""}</div>`).join("")}</section>` : ""}
    ${plans.length ? `<div class="page-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))">${plans.map(planCard).join("")}</div>` : `<div class="card">${emptyState({ icon: "checkCircle", title: "Nothing to buy tomorrow", sub: "This fills itself in when your sales show you will run short. You can also add something below." })}</div>`}
    <form class="card card-pad row gap-12 wrap" id="add-need" style="margin-top:20px;align-items:flex-end">
      <div class="field flex-1" style="min-width:170px"><label for="need-product">What else do you need?</label><input class="input" id="need-product" list="need-products" required maxlength="120" placeholder="e.g. Tomatoes"/><datalist id="need-products">${Object.keys(PRODUCTS).map((p) => `<option value="${esc(p)}"></option>`).join("")}</datalist></div>
      <div class="field" style="width:104px"><label for="need-qty">Quantity</label><input class="input input-mono" id="need-qty" type="number" min="0.01" step="0.01" required/></div>
      <div class="field" style="width:92px"><label for="need-unit">Unit</label><select class="select" id="need-unit">${["kg", "g", "L", "ml", "pcs", "packs"].map((u) => `<option>${u}</option>`).join("")}</select></div>
      <button class="btn btn-secondary" style="min-height:44px" type="submit">${icon("plus", 14)}Add</button>
      <p class="t-xs secondary" style="flex-basis:100%">Items you add are shown to nearby kitchens as a quantity and distance, never with your name. They clear after 24 hours.</p>
    </form>
    ${covered.length ? `<p class="t-sm secondary" style="margin-top:20px;line-height:1.6"><b style="color:var(--text-primary)">Don’t buy tomorrow:</b> you already have enough ${covered.map((c) => esc(c.product)).join(", ")}.</p>` : ""}`;
}

export function init(root) {
  const { needs, plans } = current();
  const run = (button, task) => async (event) => {
    event?.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try { await task(); }
    catch (error) { toast("That did not work", esc(error.message || "Please try again."), "error"); }
    finally { button.disabled = false; }
  };
  const save = (need, qty) => actions.shareNeeds([{ product: need.product, unit: need.unit, qty }]);
  const ask = root.querySelector("#ask-nearby");
  ask?.addEventListener("click", run(ask, async () => {
    const { told } = await actions.shareNeeds(needs.map(({ product, unit, qty }) => ({ product, unit, qty })));
    toast(told ? `${told} nearby kitchen${told === 1 ? "" : "s"} asked` : "Your list is shared", told ? "They can offer spare food before you buy fresh." : "No nearby kitchen has these items yet. New ones will see your list.", "success");
  }));
  const here = root.querySelector("#use-location");
  here?.addEventListener("click", run(here, async () => { await actions.updateProfile(await currentLocation()); toast("Location saved", "Nearby food will now appear on your list.", "success"); }));
  root.querySelectorAll("[data-qty-form]").forEach((form) => form.addEventListener("submit", run(form.querySelector("[type=submit]"), () => save(needs[form.dataset.qtyForm], Number(form.querySelector("input").value)))));
  root.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", run(button, () => save(needs[button.dataset.remove], 0))));
  root.querySelectorAll("[data-reserve]").forEach((button) => button.addEventListener("click", run(button, async () => {
    const [plan, offer] = button.dataset.reserve.split(":").map(Number), { listing, qty } = plans[plan].offers[offer];
    const slot = `${store.get().bizId}:${listing.id}:${qty}:${listing.qtyRemaining}`;
    if (!orderKeys.has(slot)) orderKeys.set(slot, crypto.randomUUID());
    const need = plans[plan].need;
    await actions.createOrder(listing.id, qty, { idempotencyKey: orderKeys.get(slot) });
    orderKeys.delete(slot);
    showPour({ title: `${num(qty)} ${listing.unit} is yours`, product: need.product, unit: listing.unit, from: { name: listing.seller?.name || "Nearby kitchen", before: listing.qtyRemaining, after: Math.max(0, Math.round((listing.qtyRemaining - qty) * 100) / 100) }, to: { name: "Reserved for you", before: 0, after: qty }, note: "They will pack it now. It joins your stock when you collect it.", next: { label: "See my pickup", href: "#/app/orders?purchases=1" } });
  })));
  const add = root.querySelector("#add-need");
  add.addEventListener("submit", run(add.querySelector("[type=submit]"), () => save({ product: add.querySelector("#need-product").value.trim(), unit: add.querySelector("#need-unit").value }, Number(add.querySelector("#need-qty").value))));
}
