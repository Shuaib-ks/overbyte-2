/* Bowls: cook stock into meals and sell them to anyone nearby. */
import { store, actions, selectors } from "../store.js";
import { icon, foodArt } from "../icons.js";
import { esc, fmtNum, money } from "../util.js";
import { pageHead, emptyState, toast, openModal, modalHead, closeModal } from "../ui.js";
import { jar, showPour } from "../pour.js";
import { mood, spareOf } from "../talk.js";

export const bowls = (n) => `${n} ${n === 1 ? "bowl" : "bowls"}`;
export const dietMark = (diet) => `<span class="diet diet-${{ Veg: "veg", Egg: "egg", "Non-veg": "non" }[diet] || "non"}"><i></i>${esc(diet)}</span>`;
export const until = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const usable = () => selectors.enrichedInventory().filter((i) => i.shelfHours > 1 && i.availableToList > 0).sort((a, b) => (spareOf(b) > 0) - (spareOf(a) > 0) || a.shelfHours - b.shelfHours);
const isMeat = (item) => /meat|poultry|seafood|fish/i.test(item.category);
const amount = (value) => String(Math.round(value * 100) / 100);
const whole = (unit) => ["pcs", "packs"].includes(unit);

export function render() {
  const s = store.get(), waiting = s.bowlOrders.filter((o) => o.status === "Reserved"), open = s.bowls.filter((b) => b.open), past = s.bowls.filter((b) => !b.open);
  return `${pageHead("Bowls", "Cook what has no plans. Hungry neighbours do the rest.", `<a class="btn btn-secondary" href="#/eat" target="_blank" rel="noopener">See what customers see</a>${usable().length ? `<button class="btn btn-primary" id="cook">${icon("plus", 16)}Cook bowls</button>` : ""}`)}
    ${waiting.length ? `<h2 class="sec-title" style="margin-top:0">Waiting at your counter</h2><div class="stack">${waiting.map((o) => `<article class="card card-pad"><div class="row gap-12 wrap"><div class="flex-1" style="min-width:180px"><b style="font-size:18px">${esc(o.name || "Guest")}</b><p class="secondary">${bowls(o.qty)} of ${esc(o.bowl)} · collect ${money(o.total)}</p>${o.late ? `<p class="t-sm" style="color:var(--warning)">Pickup time is over. Cancel it if they are not coming.</p>` : ""}</div>
      <form class="row gap-8 wrap" data-hand="${esc(o.id)}"><input class="input" name="code" aria-label="4-digit code from ${esc(o.name || "the customer")}" placeholder="4-digit code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required style="width:140px"/><button class="btn btn-primary">Hand it over</button><button type="button" class="btn btn-ghost" data-drop="${esc(o.id)}">Cancel</button></form></div><p class="field-error" role="alert" data-error="${esc(o.id)}"></p></article>`).join("")}</div>` : ""}
    ${open.length ? `<h2 class="sec-title" ${waiting.length ? "" : 'style="margin-top:0"'}>On the counter</h2><div class="shelf">${open.map((b) => `<article class="mate"><div style="text-align:center">${jar({ key: `pot-${b.id}`, value: b.remaining, max: b.qty, unit: "bowls", text: b.remaining ? `${b.remaining} of ${b.qty} left` : "All taken", label: `until ${until(b.closesAt)}`, product: b.ingredients[0]?.product, size: 118, shape: "bowl" })}</div><div class="mate-info" style="margin-top:14px"><b>${esc(b.name)}</b><span>${money(b.price)}</span></div><p class="t-sm secondary" style="margin-bottom:12px">${dietMark(b.diet)} Contains: ${esc(b.contains)}</p><button class="btn btn-ghost" data-close-bowl="${esc(b.id)}">Stop taking orders</button></article>`).join("")}</div>` : ""}
    ${!open.length && !waiting.length ? `<div class="card">${emptyState({ icon: "package", title: "No bowls on the counter", sub: usable().length ? "Pick a few foods, say how many bowls, set a price. People nearby can reserve without an account." : "Add some stock first, then turn it into bowls.", action: usable().length ? `<button class="btn btn-primary" id="cook-first">Cook your first bowls</button>` : `<a class="btn btn-primary" href="#/app/inventory">Go to my stock</a>` })}</div>` : ""}
    <p class="secondary" style="margin-top:28px"><b style="color:var(--text-primary)">${bowls(s.bowlStats.eaten)} eaten so far</b>, made from ${fmtNum(s.bowlStats.kg, 1)} kg of your stock.</p>
    ${past.length ? `<details class="fold" data-keep="past-bowls"><summary>Earlier this week</summary><div class="stack">${past.map((b) => `<p>${esc(b.name)}: ${b.qty - b.remaining} of ${b.qty} reserved, ${money(b.price)} each</p>`).join("")}</div></details>` : ""}`;
}

export function init(root) {
  root.querySelectorAll("#cook, #cook-first").forEach((button) => button.addEventListener("click", () => openCook()));
  root.querySelectorAll("[data-hand]").forEach((form) => form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const order = store.get().bowlOrders.find((o) => o.id === form.dataset.hand), button = form.querySelector("button"), error = root.querySelector(`[data-error="${CSS.escape(order.id)}"]`);
    button.disabled = true; error.textContent = "";
    try { await actions.handOverBowl(order.id, form.code.value); toast("Enjoy the meal", `${order.name || "Your guest"} has ${bowls(order.qty)}. Collect ${money(order.total)}.`, "success"); }
    catch (e) { error.textContent = e.message; button.disabled = false; form.code.select(); }
  }));
  const act = (selector, run, done) => root.querySelectorAll(selector).forEach((button) => button.addEventListener("click", async () => {
    button.disabled = true;
    try { await run(button); toast(...done); } catch (e) { toast("That did not work", e.message, "error"); button.disabled = false; }
  }));
  act("[data-drop]", (b) => actions.cancelBowlOrder(b.dataset.drop), ["Order cancelled", "Those bowls can be reserved again.", "info"]);
  act("[data-close-bowl]", (b) => actions.closeBowl(b.dataset.closeBowl), ["Orders closed", "People who already reserved can still collect.", "info"]);
}

/** Pass a food to start with it already picked. */
export function openCook(first = "") {
  const items = usable().sort((a, b) => (b.id === first) - (a.id === first));
  if (!items.length) { toast("Nothing to cook yet", "Add some stock first, then turn it into bowls.", "info"); return; }
  const modal = openModal(`${modalHead("Cook bowls", "Spare food first. Everything here comes out of your stock.")}<form id="cook-form"><div class="modal-body">
    <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="label">What goes in?</legend><div class="picks">${items.map((item) => `<div class="pick"><label><input type="checkbox" name="item" value="${esc(item.id)}"/><span class="art">${foodArt(item.product, "bare", mood(item.shelfHours))}</span><span class="flex-1"><b>${esc(item.product)}</b><small>${amount(item.availableToList)} ${esc(item.unit)} free${spareOf(item) ? `, ${amount(spareOf(item))} with no plans` : ""}</small></span></label><span class="pick-qty" hidden><input class="input" type="number" min="${whole(item.unit) ? 1 : 0.01}" step="${whole(item.unit) ? 1 : 0.01}" max="${item.availableToList}" aria-label="Total ${esc(item.product)} used, in ${esc(item.unit)}" data-qty="${esc(item.id)}"/> ${esc(item.unit)}</span></div>`).join("")}</div></fieldset>
    <div class="field"><label class="label" for="b-name">Name it</label><input class="input" id="b-name" required maxlength="60" placeholder="Tomato rice bowl"/></div>
    <div class="grid-2"><div class="field"><label class="label" for="b-qty">How many bowls?</label><input class="input" id="b-qty" type="number" min="1" max="500" step="1" required value="10"/></div><div class="field"><label class="label" for="b-price">Price each (₹)</label><input class="input" id="b-price" type="number" min="1" max="10000" step="0.01" required placeholder="80"/></div>
    <div class="field"><label class="label" for="b-diet">Type</label><select class="select" id="b-diet"><option>Veg</option><option>Egg</option><option>Non-veg</option></select></div><div class="field"><label class="label" for="b-open">Collect within</label><select class="select" id="b-open"><option value="1">1 hour</option><option value="2" selected>2 hours</option><option value="3">3 hours</option><option value="4">4 hours</option></select></div></div>
    <div class="field"><label class="label" for="b-contains">Allergens</label><input class="input" id="b-contains" required maxlength="160" placeholder="For example: milk, nuts. Write none if none."/><p class="t-sm secondary" style="margin-top:6px">People with allergies rely on this. Your kitchen name and location are shown too.</p></div>
    <p class="t-sm" id="b-each" aria-live="polite"></p><p class="field-error" id="b-error" role="alert"></p></div>
    <div class="modal-foot"><button type="button" class="btn btn-ghost" data-close>Not now</button><button class="btn btn-primary" id="b-go">Put them on the counter</button></div></form>`);
  const $ = (q) => modal.querySelector(q), picked = () => items.filter((i) => modal.querySelector(`input[name="item"][value="${CSS.escape(i.id)}"]`).checked);
  let named = false, typed = false;
  $("#b-name").addEventListener("input", () => { named = true; });
  $("#b-diet").addEventListener("change", () => { typed = true; });
  const sync = () => {
    const chosen = picked(), count = Number($("#b-qty").value);
    if (!named) $("#b-name").value = chosen.length ? `${chosen.slice(0, 2).map((i) => i.product.toLowerCase()).join(" and ").replace(/^./, (c) => c.toUpperCase())} bowl` : "";
    if (!typed || chosen.some(isMeat)) $("#b-diet").value = chosen.some(isMeat) ? "Non-veg" : chosen.some((i) => /egg/i.test(i.product)) ? "Egg" : "Veg";
    $("#b-each").textContent = chosen.length && count > 0 ? `Each bowl: ${chosen.map((i) => `${fmtNum(Number(modal.querySelector(`[data-qty="${CSS.escape(i.id)}"]`).value) / count, 2)} ${i.unit} ${i.product.toLowerCase()}`).join(" + ")}` : "Tick at least one food.";
  };
  modal.querySelectorAll('input[name="item"]').forEach((box) => box.addEventListener("change", () => {
    const wrap = box.closest(".pick").querySelector(".pick-qty"), input = wrap.querySelector("input"), item = items.find((i) => i.id === box.value);
    wrap.hidden = !box.checked; input.required = box.checked;
    if (box.checked && !input.value) { const start = spareOf(item) ? spareOf(item) : Math.min(1, item.availableToList); input.value = whole(item.unit) ? Math.max(1, Math.floor(start)) : amount(start); }
    if (!box.checked) input.value = "";
  }));
  const start = first && modal.querySelector(`input[name="item"][value="${CSS.escape(first)}"]`);
  if (start) { start.checked = true; start.dispatchEvent(new Event("change")); }
  $("#cook-form").addEventListener("input", sync); $("#cook-form").addEventListener("change", sync); sync();
  $("#cook-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const chosen = picked(), error = $("#b-error"), button = $("#b-go");
    if (!chosen.length) { error.textContent = "Tick at least one food."; return; }
    const main = chosen[0], used = Number(modal.querySelector(`[data-qty="${CSS.escape(main.id)}"]`).value), qty = Number($("#b-qty").value), name = $("#b-name").value.trim();
    button.disabled = true; error.textContent = "";
    try {
      await actions.cookBowls({ name, qty, price: $("#b-price").value, diet: $("#b-diet").value, contains: $("#b-contains").value, openHours: $("#b-open").value, ingredients: chosen.map((i) => ({ inventoryItemId: i.id, qty: modal.querySelector(`[data-qty="${CSS.escape(i.id)}"]`).value })) });
      closeModal();
      showPour({ title: `${bowls(qty)} on the counter`, product: main.product, unit: main.unit, from: { name: "Your stock", before: main.qty, after: Math.max(0, Math.round((main.qty - used) * 100) / 100) }, to: { name: name, before: 0, after: used, shape: "bowl" }, note: "People nearby can see it now. When someone reserves, it shows up under Bowls.", ...(location.hash === "#/app/bowls" ? {} : { next: { label: "See the counter", href: "#/app/bowls" } }) });
    } catch (e) { error.textContent = e.message; button.disabled = false; }
  });
}
