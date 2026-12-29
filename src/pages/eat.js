/* For hungry people: no account, no app. See a bowl, reserve it, show a code, eat. */
import { guest } from "../store.js";
import { icon, logoMark, wordmark } from "../icons.js";
import { bowlCard, guestKeys, openReserve, saveKeys } from "../bowl-order.js";
import { esc, money } from "../util.js";
import { toast } from "../ui.js";
import { sparkLoader } from "../spark.js";
import { jar, settleJars } from "../pour.js";
import { bowls, until } from "./bowls.js";

const keys = guestKeys;
const remember = (key) => saveKeys([key, ...keys().filter((k) => k !== key)]);
const forget = (key) => { extra = extra.filter((k) => k !== key); saveKeys(keys().filter((k) => k !== key)); };
let data = null, error = "", diet = "All", timer = null, extra = [];
const waiting = new Set(); // Orders seen open on this visit, so their ending can be shown.

function ticket(o) {
  if (o.status === "Collected") return waiting.has(o.key) ? `<article class="ticket" role="status"><div><p style="font-size:24px;font-weight:680;letter-spacing:-.03em">Enjoy. You are its next home.</p><p class="secondary">${bowls(o.qty)} of ${esc(o.bowl)} from ${esc(o.kitchen.name)}</p></div></article>` : "";
  if (o.status === "Cancelled") return `<article class="ticket" role="alert" style="background:var(--warning-dim)"><div><p><b>${esc(o.kitchen.name)} cancelled your ${esc(o.bowl)}.</b></p><p class="secondary">You have not paid anything. Try another bowl below.</p></div><button class="btn btn-secondary" data-forget="${o.key}">Got it</button></article>`;
  const over = Date.parse(o.closesAt) <= Date.now();
  return `<article class="ticket"><div><p>${bowls(o.qty)} of <b>${esc(o.bowl)}</b></p><p class="secondary">${esc(o.kitchen.name)}, ${esc(o.kitchen.loc)}<br>${over ? "Pickup time is over. Check with the kitchen." : `Collect before ${until(o.closesAt)}`} · pay ${money(o.total)} there</p><button class="btn btn-ghost btn-sm" data-cancel="${o.key}">Cancel it</button></div><div class="ticket-code"><span>Show this at the counter</span><b class="code">${esc(o.code)}</b></div></article>`;
}
function body() {
  if (!data) return error ? `<div class="hero-step"><div><h1>We cannot reach the kitchens.</h1><p class="why">${esc(error)}</p><button class="btn btn-primary btn-lg" id="again">Try again</button></div></div>` : sparkLoader("Looking for bowls");
  const list = data.bowls.filter((b) => diet === "All" || b.diet === diet), mine = data.orders.filter((o) => o.status === "Reserved"), tickets = data.orders.map(ticket).join("");
  mine.forEach((o) => waiting.add(o.key));
  const eaten = data.orders.filter((o) => o.status === "Collected").reduce((n, o) => n + o.qty, 0);
  return `${tickets ? `<section aria-label="Your bowls" class="stack" style="margin-bottom:36px">${tickets}</section>` : ""}
    <h1 class="eat-title">${mine.length ? "Room for one more?" : "Dinner is next door."}</h1><p class="w-lead" style="margin:10px 0 20px">Spare food, cooked by kitchens near you. Reserve a bowl, collect it, eat it. No account.${eaten ? ` You have rescued ${bowls(eaten)}.` : ""}</p>
    ${data.bowls.length ? `<div class="chips" role="group" aria-label="Type of food">${["All", "Veg", "Egg", "Non-veg"].map((d) => `<button class="chip" aria-pressed="${d === diet}" data-diet="${d}">${d}</button>`).join("")}</div>` : ""}
    ${list.length ? `<div class="dishes">${list.map((b) => bowlCard(b)).join("")}</div>` : `<div class="hero-step"><div><h2 class="t-h1">${data.bowls.length ? `No ${diet.toLowerCase()} bowls right now.` : "Every bowl found a home."}</h2><p class="why" style="margin-bottom:0">${data.bowls.length ? "Try another type." : "Kitchens add more when food is spare, usually before closing time. This page updates by itself."}</p></div>${jar({ value: 0, max: 1, unit: "bowls", text: "Empty", label: "for now", size: 130, shape: "bowl" })}</div>`}`;
}
export function render() {
  return `<div class="w eat"><nav class="w-nav" aria-label="Bowls"><a href="#/" class="row gap-10">${logoMark(38)}${wordmark()}</a><a class="btn btn-ghost" href="#/login">I run a kitchen</a></nav><main id="eat">${body()}</main><a class="picture-card eat-join" href="#/signup/customer"><span class="flex-1"><small>Here often?</small><b>Get your own app.</b><span>It remembers what you eat, keeps your codes and counts what you rescue.</span></span>${icon("arrowRight", 26)}</a><footer class="w-foot"><span>Pay the kitchen when you collect.</span><span>Ask them about allergies before you eat.</span><a href="#/picture">Why this matters</a></footer></div>`;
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

const order = (bowl, reload, main) => openReserve(bowl, {
  // Saved first, so a lost reply can never lose the order.
  send: async (p) => { remember(p.key); extra = [p.key]; return (await guest.reserve(p)).result; },
  done: async () => { await reload(); main.closest(".w").scrollIntoView(); },
  failed: reload,
});
