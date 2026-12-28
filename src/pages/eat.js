/* For hungry people: no account, no app. See a bowl, reserve it, show a code, eat. */
import { guest } from "../store.js";
import { icon, logoMark, wordmark } from "../icons.js";
import { esc, money } from "../util.js";
import { toast, openModal, modalHead, closeModal } from "../ui.js";
import { sparkLoader } from "../spark.js";
import { jar, showPour, settleJars } from "../pour.js";
import { bowls, dietMark, until } from "./bowls.js";

// Only order keys are kept on the device, never the food business's data.
const KEY = "overbyte_bowls";
const keys = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]").filter((k) => /^[a-f0-9]{64}$/.test(k)).slice(0, 20); } catch { return []; } };
const remember = (key) => { try { localStorage.setItem(KEY, JSON.stringify([key, ...keys().filter((k) => k !== key)].slice(0, 20))); } catch { /* Private mode: the order stays valid on this screen. */ } };
const forget = (key) => { extra = extra.filter((k) => k !== key); try { localStorage.setItem(KEY, JSON.stringify(keys().filter((k) => k !== key))); } catch { /* Nothing was saved. */ } };
const newKey = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
let data = null, error = "", diet = "All", timer = null, extra = [];
const waiting = new Set(); // Orders seen open on this visit, so their ending can be shown.

const LINES = ["I could be lunch. Just saying.", "Made today. Free this evening.", "I was nearly forgotten. Rescue me.", "Bring a spoon. I will bring the rest."];
const lineFor = (id) => LINES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % LINES.length];

function ticket(o) {
  if (o.status === "Collected") return waiting.has(o.key) ? `<article class="ticket" role="status"><div><p style="font-size:24px;font-weight:680;letter-spacing:-.03em">Enjoy. You are its next home.</p><p class="secondary">${bowls(o.qty)} of ${esc(o.bowl)} from ${esc(o.kitchen.name)}</p></div></article>` : "";
  if (o.status === "Cancelled") return `<article class="ticket" role="alert" style="background:var(--warning-dim)"><div><p><b>${esc(o.kitchen.name)} cancelled your ${esc(o.bowl)}.</b></p><p class="secondary">You have not paid anything. Try another bowl below.</p></div><button class="btn btn-secondary" data-forget="${o.key}">Got it</button></article>`;
  const over = Date.parse(o.closesAt) <= Date.now();
  return `<article class="ticket"><div><p>${bowls(o.qty)} of <b>${esc(o.bowl)}</b></p><p class="secondary">${esc(o.kitchen.name)}, ${esc(o.kitchen.loc)}<br>${over ? "Pickup time is over. Check with the kitchen." : `Collect before ${until(o.closesAt)}`} · pay ${money(o.total)} there</p><button class="btn btn-ghost btn-sm" data-cancel="${o.key}">Cancel it</button></div><div class="ticket-code"><span>Show this at the counter</span><b class="code">${esc(o.code)}</b></div></article>`;
}
function card(b) {
  return `<article class="dish ${b.remaining <= 2 ? "few" : ""}"><div class="dish-top"><p class="mate-say">${esc(lineFor(b.id))}</p>${jar({ key: `eat-${b.id}`, value: b.remaining, max: b.qty, unit: "bowls", text: `${b.remaining} left`, label: `until ${until(b.closesAt)}`, product: b.ingredients[0], feeling: b.remaining <= 2 ? "worried" : "calm", size: 190, shape: "bowl" })}</div>
    <div class="dish-info"><h2>${esc(b.name)}</h2><p>${esc(b.kitchen.name)}, ${esc(b.kitchen.loc)}</p><p>${dietMark(b.diet)} Contains: ${esc(b.contains)}</p>
    <button class="btn btn-primary btn-lg btn-block" data-reserve="${esc(b.id)}"><span>Reserve</span><b>${money(b.price)}</b></button></div></article>`;
}
function body() {
  if (!data) return error ? `<div class="hero-step"><div><h1>We cannot reach the kitchens.</h1><p class="why">${esc(error)}</p><button class="btn btn-primary btn-lg" id="again">Try again</button></div></div>` : sparkLoader("Looking for bowls");
  const list = data.bowls.filter((b) => diet === "All" || b.diet === diet), mine = data.orders.filter((o) => o.status === "Reserved"), tickets = data.orders.map(ticket).join("");
  mine.forEach((o) => waiting.add(o.key));
  const eaten = data.orders.filter((o) => o.status === "Collected").reduce((n, o) => n + o.qty, 0);
  return `${tickets ? `<section aria-label="Your bowls" class="stack" style="margin-bottom:36px">${tickets}</section>` : ""}
    <h1 class="eat-title">${mine.length ? "Room for one more?" : "Dinner is next door."}</h1><p class="w-lead" style="margin:10px 0 20px">Spare food, cooked by kitchens near you. Reserve a bowl, collect it, eat it. No account.${eaten ? ` You have rescued ${bowls(eaten)}.` : ""}</p>
    ${data.bowls.length ? `<div class="chips" role="group" aria-label="Type of food">${["All", "Veg", "Egg", "Non-veg"].map((d) => `<button class="chip" aria-pressed="${d === diet}" data-diet="${d}">${d}</button>`).join("")}</div>` : ""}
    ${list.length ? `<div class="dishes">${list.map(card).join("")}</div>` : `<div class="hero-step"><div><h2 class="t-h1">${data.bowls.length ? `No ${diet.toLowerCase()} bowls right now.` : "Every bowl found a home."}</h2><p class="why" style="margin-bottom:0">${data.bowls.length ? "Try another type." : "Kitchens add more when food is spare, usually before closing time. This page updates by itself."}</p></div>${jar({ value: 0, max: 1, unit: "bowls", text: "Empty", label: "for now", size: 130, shape: "bowl" })}</div>`}`;
}
export function render() {
  return `<div class="w eat"><nav class="w-nav" aria-label="Bowls"><a href="#/" class="row gap-10">${logoMark(38)}${wordmark()}</a><a class="btn btn-ghost" href="#/login">I run a kitchen</a></nav><main id="eat">${body()}</main><footer class="w-foot"><span>Pay the kitchen when you collect.</span><span>Ask them about allergies before you eat.</span><a href="#/picture">Why this matters</a></footer></div>`;
}

export function init(root) {
  const main = root.querySelector("#eat");
  let shown = main.innerHTML;
  const paint = () => {
    const next = body();
    if (next === shown || !main.isConnected) return;
    shown = next; main.innerHTML = next; settleJars(main);
  };
  const load = async () => {
    try { data = await guest.look([...new Set([...extra, ...keys()])].slice(0, 20)); error = ""; }
    catch (e) { error = e.message; }
    paint();
  };
  clearInterval(timer);
  timer = setInterval(() => { if (!main.isConnected) clearInterval(timer); else if (!document.hidden) load(); }, window.top === window ? 10000 : 2000);
  load();
  main.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.id === "again") { button.disabled = true; await load(); button.disabled = false; }
    if (button.dataset.diet) { diet = button.dataset.diet; paint(); main.querySelector(`[data-diet="${diet}"]`).focus(); }
    if (button.dataset.cancel) {
      button.disabled = true;
      try { await guest.cancel(button.dataset.cancel); forget(button.dataset.cancel); toast("Cancelled", "Someone else can have it now.", "info"); } catch (e) { toast("Could not cancel", e.message, "error"); button.disabled = false; }
      load();
    }
    if (button.dataset.forget) { forget(button.dataset.forget); load(); }
    if (button.dataset.reserve) order(data.bowls.find((b) => b.id === button.dataset.reserve), load, main);
  });
}

function order(bowl, reload, main) {
  if (!bowl) return;
  const most = Math.min(6, bowl.remaining), key = newKey();
  let qty = 1;
  const modal = openModal(`${modalHead(esc(bowl.name), `${esc(bowl.kitchen.name)}, until ${until(bowl.closesAt)}`)}<form id="eat-form"><div class="modal-body"><p>${dietMark(bowl.diet)} Contains: <b>${esc(bowl.contains)}</b></p>
    <div class="row gap-16" style="justify-content:center;margin:22px 0"><button type="button" class="btn btn-secondary btn-icon" id="less" aria-label="One less">${icon("minus", 18)}</button><output id="count" style="font-size:44px;font-weight:700;min-width:70px;text-align:center" aria-live="polite">1</output><button type="button" class="btn btn-secondary btn-icon" id="more" aria-label="One more">${icon("plus", 18)}</button></div>
    <div class="field"><label class="label" for="eat-name">Your first name</label><input class="input" id="eat-name" required maxlength="40" autocomplete="given-name" placeholder="So they can call you"/></div><p class="field-error" id="eat-error" role="alert"></p></div>
    <div class="modal-foot"><button type="button" class="btn btn-ghost" data-close>Not hungry</button><button class="btn btn-primary" id="eat-go"></button></div></form>`);
  const $ = (q) => modal.querySelector(q);
  const sync = () => { $("#count").textContent = qty; $("#less").disabled = qty <= 1; $("#more").disabled = qty >= most; $("#eat-go").textContent = `Reserve ${bowls(qty)} · ${money(qty * bowl.price)}`; };
  $("#less").addEventListener("click", () => { qty--; sync(); }); $("#more").addEventListener("click", () => { qty++; sync(); }); sync();
  $("#eat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("#eat-go");
    button.disabled = true; $("#eat-error").textContent = "";
    remember(key); extra = [key]; // Saved first, so a lost reply can never lose the order.
    try {
      const { result } = await guest.reserve({ key, bowlId: bowl.id, qty, name: $("#eat-name").value });
      closeModal();
      showPour({ title: "It is yours", product: bowl.ingredients[0], unit: "bowls", from: { name: bowl.kitchen.name, before: bowl.remaining, after: bowl.remaining - qty }, to: { name: "You", before: 0, after: qty, shape: "bowl" }, note: `Show code <b>${esc(result.code)}</b> before ${until(result.closesAt)} and pay ${money(result.total)} at the counter.`, done: "Show my code" });
      await reload(); main.closest(".w").scrollIntoView();
    } catch (e) { $("#eat-error").textContent = e.message; button.disabled = false; reload(); }
  });
}
