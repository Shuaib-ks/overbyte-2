/* Purchases and sales with explicit seller-controlled stock handover. */
import { showPour } from "../pour.js";
import { icon, foodArt } from "../icons.js";
import { fmtINR, fmtNum, esc, agoFromMins } from "../util.js";
import { selectors, actions, store } from "../store.js";
import { netRescue } from "../carbon.js";
import { pageHead, statusBadge, verifiedBadge, emptyState, toast, openModal, modalHead, closeModal } from "../ui.js";

const state = { tab: "purchases", context: null, bizId: null };
const money = (value) => Number(value).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const quantity = (value) => fmtNum(value, Number(value) % 1 ? 2 : 0);
const fulfilled = (order) => ["Picked up", "Completed"].includes(order.status);
const canCancel = (order) => ["Confirmed", "Awaiting pickup", "Ready for pickup"].includes(order.status);

function carbonLine(order) {
  const r = order.status === "Cancelled" ? null : netRescue(order);
  if (!r) return "";
  return `<p style="color:${r.net != null && r.net <= 0 ? "var(--danger)" : "var(--success)"}">${icon("leaf", 15)}${r.net == null ? `${fmtNum(r.food, 1)} kg CO₂e in this food · pickup distance unknown` : `${fmtNum(r.net, 1)} kg CO₂e net ${fulfilled(order) ? "saved" : "if collected"}`}</p>`;
}

/* One card, one next move: whose turn it is and the single button for it. */
const TRACK = ["Reserved", "Ready", "Handed over", "Finished"];
const place = (status) => ({ "Ready for pickup": 1, "Picked up": 2, Completed: 4 }[status] ?? 0);
function track(status) {
  if (status === "Cancelled") return "";
  const at = place(status);
  return `<ol class="track">${TRACK.map((name, i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}" ${i === at ? 'aria-current="step"' : ""}>${name}</li>`).join("")}</ol>`;
}
function doNext(order, isPurchase) {
  const box = (title, text, button = "") => `<div class="do-next"><p><b>${title}</b>${text}</p>${button}</div>`;
  const advance = (label) => `<button class="btn btn-primary" data-advance="${esc(order.id)}">${label}</button>`;
  const arrived = order.pickupStage === "Arrived";
  if (["Confirmed", "Awaiting pickup"].includes(order.status)) return isPurchase
    ? box("Waiting for the kitchen", "They are packing it. You will see it here when it is ready.")
    : box("Your move: pack it", "Then tell the buyer it is ready.", advance("It is packed"));
  if (order.status === "Ready for pickup") {
    if (!isPurchase) return box(arrived ? "Your buyer is here" : order.pickupStage === "On my way" ? "Your buyer is on the way" : "Pack it. The buyer is coming", order.hasCode ? "Ask for their 4-digit code when you hand it over." : "Confirm when you hand it over.", advance(order.hasCode ? "Enter the code" : "Hand it over"));
    const next = { "": "On my way", "On my way": "Arrived" }[order.pickupStage];
    return `<div class="do-next"><p><b>${arrived ? "Check the food, then show this code" : order.pickupStage ? "Tell them when you arrive" : "It is yours. Off you go"}</b><span class="code">${esc(order.code)}</span></p><div class="row gap-8 wrap">${next ? `<button class="btn btn-primary" data-step="${next}" data-order="${esc(order.id)}">${icon("truck", 16)}${next === "Arrived" ? "I’ve arrived" : next}</button>` : ""}<button type="button" class="btn btn-ghost" data-new-code="${esc(order.id)}">New code</button></div></div>`;
  }
  if (order.status === "Picked up") return isPurchase ? box("It is in your stock", "The kitchen will close the order.") : box("Your move: finish", "Close the order once you are paid.", advance("Finish order"));
  if (order.status === "Completed") return box("Done", isPurchase ? "This food found its next home. Yours." : "This food found its next home.");
  return `<p class="t-sm secondary" style="margin-top:12px">Cancelled. The food went back to the kitchen’s stock.</p>`;
}

function orderCard(order) {
  const isPurchase = order.buyer === store.get().bizId;
  const other = selectors.business(isPurchase ? order.seller : order.buyer) || { name: "Business", type: "Business" };
  const date = order.createdAt ? new Date(order.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : agoFromMins(order.placedMins ?? 0);
  const over = ["Completed", "Cancelled"].includes(order.status);
  return `<article class="pass ${over ? "over" : ""}"><div class="pass-top"><span class="pass-art">${foodArt(order.product, "bare", order.status === "Cancelled" ? "gone" : "calm")}</span><div class="flex-1"><h2>${quantity(order.qty)} ${esc(order.unit)} ${esc(order.product)}</h2><p>${isPurchase ? "From" : "To"} ${esc(other.name)}${other.verified ? verifiedBadge() : ""}</p>${statusBadge(order.status)}</div><b class="pass-price">${money(order.total ?? order.qty * order.price)}</b></div>
    <div class="pass-stub">${track(order.status)}${doNext(order, isPurchase)}
      <details class="adjust" data-keep="order-${esc(order.id)}"><summary>Details</summary><div class="t-sm secondary pass-more"><p>${icon("clock", 15)}Collect: ${esc(order.pickup)}</p>${isPurchase && other.loc ? `<p>${icon("mapPin", 15)}${esc(other.loc)}</p>` : ""}${order.counterpartyContact ? `<p>${icon("mail", 15)}<a href="mailto:${encodeURIComponent(order.counterpartyContact)}">${esc(order.counterpartyContact)}</a></p>` : ""}<p>${icon("receipt", 15)}Reserved ${esc(date)} at ${money(order.price)} per ${esc(order.unit)}</p><p>${icon("wallet", 15)}${order.status === "Cancelled" ? "Nothing was paid or moved." : "Paid in person at pickup, not in the app."}</p>${carbonLine(order)}</div>
      ${canCancel(order) ? `<button class="btn btn-ghost btn-sm" data-cancel="${esc(order.id)}">Cancel order</button>` : ""}</details></div></article>`;
}

export function render() {
  if (state.bizId !== store.get().bizId) Object.assign(state, { tab: "", context: null, bizId: store.get().bizId });
  if (state.context !== location.hash) {
    state.context = location.hash;
    if (new URLSearchParams(location.hash.split("?")[1] || "").has("sales")) state.tab = "sales";
    if (new URLSearchParams(location.hash.split("?")[1] || "").has("purchases")) state.tab = "purchases";
  }
  const appState = store.get();
  const orders = selectors.ordersFor(appState);
  const live = (o) => !["Completed", "Cancelled"].includes(o.status);
  const newestFirst = (a, b) => b.createdAt && a.createdAt ? Date.parse(b.createdAt) - Date.parse(a.createdAt) : (a.placedMins || 0) - (b.placedMins || 0);
  const purchases = orders.filter((o) => o.buyer === appState.bizId).sort(newestFirst);
  const sales = orders.filter((o) => o.seller === appState.bizId).sort(newestFirst);
  // Open on the side that has something to do.
  if (!state.tab) state.tab = !purchases.some(live) && (sales.some(live) || !purchases.length && sales.length) ? "sales" : "purchases";
  const list = state.tab === "purchases" ? purchases : sales;
  const total = (rows) => rows.filter(fulfilled).reduce((sum, o) => sum + (o.total ?? o.qty * o.price), 0);
  const paid = [total(purchases) ? `Bought ${fmtINR(total(purchases))}.` : "", total(sales) ? `Sold ${fmtINR(total(sales))}.` : ""].filter(Boolean).join(" ");
  return `${pageHead("Pickups", `Every card shows whose move it is. ${paid}`)}
    <div class="chips" role="group" aria-label="Direction">${[["purchases", "Coming to you", purchases], ["sales", "Leaving you", sales]].map(([id, label, rows]) => `<button class="chip" data-tab="${id}" aria-pressed="${state.tab === id}">${label} <span>${rows.length}</span></button>`).join("")}</div>
    ${list.length ? `<div class="passes">${list.map(orderCard).join("")}</div>` : emptyState({ icon: "receipt", title: state.tab === "purchases" ? "Nothing coming in yet" : "Nothing going out yet", sub: state.tab === "purchases" ? "Check what is nearby, then pour some to yourself." : "When a kitchen reserves your food, it shows up here.", action: state.tab === "purchases" ? `<a class="btn btn-primary" href="#/app/surplus">${icon("search", 16)}Find food</a>` : `<a class="btn btn-primary" href="#/app/surplus/new">${icon("plus", 16)}Offer food</a>` })}`;
}

function confirmChange(order, cancel) {
  const pickup = order.status === "Ready for pickup";
  const title = cancel ? "Cancel order?" : pickup ? "Hand it over?" : order.status === "Picked up" ? "Finish this order?" : "Is it packed?";
  const body = cancel ? "This releases the reservation back to the seller. Both businesses will see the cancellation." : pickup ? `${quantity(order.qty)} ${esc(order.unit)} of ${esc(order.product)} moves from your stock to theirs. This cannot be undone.` : order.status === "Picked up" ? "The food has already moved. This closes the order." : "The buyer will be told it is ready to collect.";
  const modal = openModal(`${modalHead(title)}<div class="modal-body"><p class="t-body">${body}</p>${pickup && !cancel && order.hasCode ? `<div class="field" style="margin-top:16px"><label for="pickup-code">Buyer’s 4-digit pickup code</label><input class="input input-mono" id="pickup-code" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="0000" style="font-size:22px;letter-spacing:.2em"/></div>` : ""}<p id="order-action-error" role="alert" class="t-sm" style="color:var(--danger);margin-top:12px"></p></div><div class="modal-foot"><button class="btn btn-ghost" data-close>Go back</button><button class="btn ${cancel ? "btn-danger" : "btn-primary"}" id="order-action-confirm">${cancel ? "Cancel order" : pickup ? "Hand it over" : order.status === "Picked up" ? "Finish order" : "Yes, it is packed"}</button></div>`);
  const stock = selectors.enrichedInventory().filter((i) => i.product.toLowerCase() === order.product.toLowerCase() && i.unit === order.unit).reduce((sum, i) => sum + i.qty, 0);
  const button = modal.querySelector("#order-action-confirm");
  modal.querySelector("#pickup-code")?.addEventListener("keydown", (event) => { if (event.key === "Enter") button.click(); });
  modal.querySelector("#pickup-code")?.focus();
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      if (cancel) await actions.cancelOrder(order.id); else await actions.advanceOrder(order.id, modal.querySelector("#pickup-code")?.value.trim());
      closeModal();
      if (pickup && !cancel) showPour({ title: "It found its next home", product: order.product, unit: order.unit, from: { name: "Your stock", before: stock, after: Math.max(0, Math.round((stock - order.qty) * 100) / 100) }, to: { name: (selectors.business(order.buyer) || { name: "Your buyer" }).name, before: 0, after: order.qty }, note: "Your stock and theirs are both up to date. Finish the order once you are paid.", next: { label: "See the carbon saved", href: "#/app/impact" } });
      else toast(cancel ? "Order cancelled" : order.status === "Picked up" ? "Order finished" : "The buyer has been told", cancel ? "The food is back in the kitchen’s stock." : order.status === "Picked up" ? "Nicely done." : "Next: they come with a 4-digit code.", cancel ? "info" : "success");
    } catch (err) { modal.querySelector("#order-action-error").textContent = err.message || "Unable to update this order. Please try again."; button.disabled = false; }
  });
}

export function init(root) {
  root.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
    state.tab = button.dataset.tab;
    const content = root.closest(".content") || root;
    content.innerHTML = `<div class="page">${render()}</div>`;
    init(content);
  }));
  root.querySelectorAll("[data-step], [data-new-code]").forEach((button) => button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      if (button.dataset.step) await actions.pickupStep(button.dataset.order, { stage: button.dataset.step });
      else await actions.pickupStep(button.dataset.newCode, { newCode: true });
    } catch (err) { button.disabled = false; toast("Could not update pickup", esc(err.message || "Please try again."), "error"); }
  }));
  root.querySelectorAll("[data-advance], [data-cancel]").forEach((button) => button.addEventListener("click", () => {
    const order = selectors.ordersFor(store.get()).find((o) => o.id === (button.dataset.advance || button.dataset.cancel));
    if (order) confirmChange(order, !!button.dataset.cancel);
  }));
}
