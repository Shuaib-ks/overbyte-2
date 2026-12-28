/* Seller listings, backed by account-owned records. */
import { jar } from "../pour.js";
import { mood, timeLeft } from "../talk.js";
import { icon, foodArt } from "../icons.js";
import { fmtINR, fmtNum, fmtShelf, esc } from "../util.js";
import { selectors, actions, store } from "../store.js";
import { pageHead, statusBadge, emptyState, toast, openModal, modalHead, closeModal } from "../ui.js";

const state = { tab: "Active", bizId: null };
const quantity = (value) => fmtNum(value, Number(value) % 1 ? 2 : 0);
const money = (value) => Number(value).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

function cards(list) {
  if (!list.length) return emptyState({
    icon: "tag", title: state.tab === "All" ? "No offers yet" : `No ${state.tab.toLowerCase()} offers`,
    sub: "Pick something with no plans and offer it to kitchens nearby. Nothing goes out until you publish it.",
    action: `<a class="btn btn-primary" href="#/app/surplus/new">${icon("plus", 14)}Offer food</a>`,
  });
  const orders = selectors.ordersFor(store.get()).filter((o) => o.seller === store.get().bizId);
  return `<div class="page-grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))">${list.map((l) => {
    const remaining = Number(l.qtyRemaining ?? l.qty);
    const listingOrders = orders.filter((o) => (o.listingId || o.listing) === l.id);
    const fulfilled = listingOrders.filter((o) => ["Picked up", "Completed"].includes(o.status)).reduce((sum, o) => sum + o.qty, 0);
    const reserved = listingOrders.filter((o) => !["Picked up", "Completed", "Cancelled"].includes(o.status)).reduce((sum, o) => sum + o.qty, 0);
    const canCancel = ["Active", "Reserved", "Draft"].includes(l.status);
    return `<article class="mate"><div style="text-align:center">${jar({ key: `list-${l.id}`, value: remaining, max: l.qty, unit: l.unit, text: `${quantity(remaining)} of ${quantity(l.qty)} ${l.unit}`, label: remaining > 0 ? "still on offer" : "all taken", product: remaining > 0 ? l.product : "", feeling: mood(l.shelfHours), size: 118 })}</div>
      <div class="mate-info" style="margin-top:14px"><b style="font-size:17px">${esc(l.product)}</b><span>${money(l.price)}/${esc(l.unit)}</span></div>
      <p class="t-sm secondary" style="margin-bottom:14px">${reserved > 0 ? `<b style="color:var(--text-primary)">${quantity(reserved)} ${esc(l.unit)} waiting for pickup</b><br>` : ""}${fulfilled > 0 ? `${quantity(fulfilled)} ${esc(l.unit)} found a home<br>` : ""}${l.shelfHours > 0 ? `${timeLeft(l.shelfHours)} left` : "Past its date"}, ${esc(l.pickup)}</p>
      ${reserved > 0 ? '<a class="btn btn-primary" href="#/app/orders?sales=1">See the pickup</a>' : `<a class="btn btn-secondary" href="#/app/surplus/${encodeURIComponent(l.id)}">View</a>`}${canCancel ? `<button class="btn btn-ghost" style="margin-top:6px" data-cancel="${esc(l.id)}">Stop offering</button>` : ""}</article>`;
  }).join("")}</div>`;
}

export function render() {
  const appState = store.get();
  if (state.bizId !== appState.bizId) Object.assign(state, { tab: "All", bizId: appState.bizId });
  const all = selectors.myActiveListings(appState);
  const tabs = ["All", "Active", "Reserved", "Sold", "Expired", "Cancelled"].map((name) => [name, name === "All" ? all.length : all.filter((l) => l.status === name).length]).filter(([name, count]) => count || name === "All" || name === state.tab);
  const list = state.tab === "All" ? all : all.filter((l) => (l.status || "Active") === state.tab);
  const revenue = selectors.ordersFor(appState).filter((o) => o.seller === appState.bizId && ["Picked up", "Completed"].includes(o.status)).reduce((sum, o) => sum + (o.total ?? o.qty * o.price), 0);
  return `${pageHead("My offers", `${all.length} ${all.length === 1 ? "offer" : "offers"} · ${fmtINR(revenue)} handed over`, `<a class="btn btn-primary" href="#/app/surplus/new">${icon("plus", 14)}Offer food</a>`)}
    <div class="chips" role="group" aria-label="Show">${tabs.map(([name, count]) => `<button class="chip" data-tab="${name}" aria-pressed="${state.tab === name}">${name} <span>${count}</span></button>`).join("")}</div>${cards(list)}`;
}

export function init(root) {
  root.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => {
    state.tab = button.dataset.tab;
    const content = root.closest(".content") || root;
    content.innerHTML = `<div class="page">${render()}</div>`;
    init(content);
  }));
  root.querySelectorAll("[data-cancel]").forEach((button) => button.addEventListener("click", () => {
    const modal = openModal(`${modalHead("Cancel this listing?")}<div class="modal-body"><p class="t-body">New purchases will stop immediately. Any existing reserved orders still need to be fulfilled or cancelled from Orders. Unreserved stock stays in your inventory.</p><p role="alert" id="cancel-error" class="t-sm" style="color:var(--danger);margin-top:10px"></p></div><div class="modal-foot"><button class="btn btn-ghost" data-close>Keep listing</button><button class="btn btn-danger" id="confirm-cancel">Cancel listing</button></div>`);
    const confirm = modal.querySelector("#confirm-cancel");
    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      try { await actions.cancelListing(button.dataset.cancel); closeModal(); toast("Listing cancelled", "The listing is no longer accepting purchases.", "info"); }
      catch (err) { modal.querySelector("#cancel-error").textContent = err.message || "Unable to cancel listing."; confirm.disabled = false; }
    });
  }));
}
