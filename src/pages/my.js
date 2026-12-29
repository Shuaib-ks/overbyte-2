/* The customer's app: what is floating nearby, one bowl to reserve, one code to show, and what it adds up to. */
import { store, actions } from "../store.js";
import { icon, foodArt } from "../icons.js";
import { esc, fmtNum, money, clamp } from "../util.js";
import { avatar, toast, openModal, modalHead, closeModal, confirmDialog, emptyState, pageHead } from "../ui.js";
import { currentLocation } from "../location.js";
import { mountTank } from "../tank.js";
import { settleJars } from "../pour.js";
import { AVOID, DIETS, DIET_LABEL, fits, rank, warnings } from "../taste.js";
import { away, bowlCard, lineFor, openReserve } from "../bowl-order.js";
import { feedMe, mineToEnd } from "../my-shell.js";
import { bowls, dietMark, until } from "./bowls.js";

const hoursLeft = (iso) => Math.round((Date.parse(iso) - Date.now()) / 360000) / 10;
const reserved = (s) => s.myBowls.filter((o) => o.status === "Reserved");
const num = (value, digits = 1) => fmtNum(value, value % 1 ? digits : 0);
const hello = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

/** Opens the reserve sheet for one bowl. */
export function take(id) {
  const { menu, customer } = store.get(), bowl = menu.find((b) => b.id === id);
  if (!bowl) return toast("That bowl just went", "Someone was hungrier. Try another.", "info");
  openReserve(bowl, {
    warn: warnings(bowl, customer.avoid), askName: false, next: { href: "#/my/codes", label: "Show my code" },
    send: async (p) => { const { id: order } = await actions.eatBowl(p); return store.get().myBowls.find((o) => o.id === order); },
    failed: () => actions.refresh().catch(() => {}),
  });
}

/* ---------- Home ---------- */
function pot(list) {
  const shown = [...list].sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt)).slice(0, 8), total = list.reduce((n, b) => n + b.remaining, 0);
  const crowd = shown.length > 5 ? 0.8 : 1, most = Math.max(1, ...shown.map((b) => b.remaining));
  return `<section class="tank eatery ${shown.length ? "" : "empty"}" data-tank="bowls" data-kg="${total}" style="--spare:0" aria-label="Bowls near you. The ones near the top close first.">
    <div class="tank-liquid"><i class="tank-wave back"></i><i class="tank-wave"></i><i class="tank-spare"></i></div>
    ${shown.map((b) => { const hours = hoursLeft(b.closesAt);
      return `<button type="button" class="floaty" data-spare data-food="${esc(b.id)}" data-depth="${clamp(hours / 6, 0, 1).toFixed(2)}" data-says="${esc(hours < 1 ? "I close within the hour. No pressure." : lineFor(b.id))}" style="--s:${Math.round((84 + 34 * Math.sqrt(b.remaining / most)) * crowd)}px" aria-label="${esc(b.name)}, ${money(b.price)}, ${b.remaining} left, until ${until(b.closesAt)}. Reserve">${foodArt(b.ingredients[0], "bare", hours < 1 ? "panic" : hours < 2 ? "worried" : "calm")}<span>${esc(b.name)}</span><em>${money(b.price)}</em></button>`; }).join("")}
    ${shown.length ? '<p class="tank-say" aria-hidden="true"></p>' : ""}
    <div class="tank-foot"><p><b>${total ? bowls(total) : "Empty"}</b><span>${total ? "Tap one, or lift it out to reserve" : "New bowls will float up here"}</span></p><a class="glass-btn" href="#/my/find">All bowls ${icon("arrowRight", 15)}</a></div></section>`;
}
/* Real collected bowls only. Water and carbon come from published averages for foods we know. */
function rescuedPanel(s) {
  const { bowls: count, kg, litres, carbon } = s.saved;
  const week = 7 * 86400000, weeks = Array.from({ length: 6 }, (_, i) => s.myBowls.filter((o) => { const age = Math.floor((Date.now() - Date.parse(o.endedAt || 0)) / week); return o.status === "Collected" && age === 5 - i; }).reduce((n, o) => n + o.qty, 0)), top = Math.max(1, ...weeks);
  const name = (i) => i === 5 ? "This week" : i === 4 ? "Last week" : `${5 - i} weeks ago`, from = (i) => new Date(Date.now() - (6 - i) * week).toLocaleDateString([], { day: "numeric", month: "short" });
  return `<section class="outlook rescued" aria-label="What you have rescued"><h2>What you have rescued</h2>
    <dl class="ol-tiles"><div><dt>Eaten</dt><dd>${count}</dd><small>${count === 1 ? "bowl" : "bowls"}</small></div><div><dt>Food</dt><dd>${num(kg)}</dd><small>kg rescued</small></div><div><dt>Carbon</dt><dd>${num(carbon)}</dd><small>kg CO₂e to make it</small></div></dl>
    ${count ? `<figure class="weeks"><figcaption>Bowls a week</figcaption><ol>${weeks.map((n, i) => `<li title="${name(i)}: ${bowls(n)}"><b>${n || ""}</b><i style="height:${n ? Math.round(n / top * 100) : 0}%"></i><span aria-hidden="true">${i === 5 ? "Now" : from(i)}</span><span class="sr">${name(i)}: ${bowls(n)}</span></li>`).join("")}</ol></figure>
      <p class="ol-foot">Making this food took about <b>${fmtNum(litres)} litres</b> of fresh water. Water and carbon are estimates from global averages, for foods we have figures for.</p>` : '<p class="ol-foot">Nothing yet. Your first bowl starts the count.</p>'}</section>`;
}
const line = (b) => `<button type="button" class="row-link" data-take="${esc(b.id)}"><span class="art">${foodArt(b.ingredients[0], "bare", hoursLeft(b.closesAt) < 1 ? "panic" : "calm")}</span><span class="flex-1"><b>${esc(b.name)}</b><small>Until ${until(b.closesAt)}${away(b)}, ${b.remaining} left</small></span><strong class="row-price">${money(b.price)}</strong>${icon("chevronRight", 20)}</button>`;

export function home() {
  const s = store.get(), c = s.customer, picks = rank(s.menu, c), [order] = reserved(s).sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt)), [best] = picks;
  const others = order ? picks : picks.slice(1), late = order && Date.parse(order.closesAt) <= Date.now();
  const [title, why, button] = order
    ? [late ? "Pickup time is over." : `${esc(order.bowl)} is waiting.`, late ? `Check with ${esc(order.kitchen.name)} before you go.` : `Collect ${bowls(order.qty)} from ${esc(order.kitchen.name)} before ${until(order.closesAt)}.`, `<a class="btn btn-primary btn-lg" href="#/my/codes">Show code ${esc(order.code)} ${icon("arrowRight", 16)}</a>`]
    : best ? [`${esc(best.name)} needs a home.`, `${money(best.price)} at ${esc(best.kitchen.name)}${away(best)}. Collect before ${until(best.closesAt)}.`, `<button type="button" class="btn btn-primary btn-lg" data-take="${esc(best.id)}">Reserve it ${icon("arrowRight", 16)}</button>`]
    : s.menu.length ? ["Nothing that fits you yet.", `${s.menu.length === 1 ? "One kind of bowl is" : `${s.menu.length} kinds of bowl are`} on offer, but not one you eat.`, `<a class="btn btn-primary btn-lg" href="#/my/find">See all bowls ${icon("arrowRight", 16)}</a>`]
    : ["Every bowl found a home.", "Kitchens add more when food is spare, usually before closing time.", `<a class="btn btn-primary btn-lg" href="#/my/me">Set what you eat ${icon("arrowRight", 16)}</a>`];
  return `<div class="home my-home"><section class="now" aria-label="Your next step"><p class="hello">${hello()}, ${esc(c.name)}</p><h1>${title}</h1><p class="why">${why}</p>${button}</section>
    ${pot(picks)}
    <div class="after"><div class="quick"><button type="button" class="qa-btn primary" id="qa-feed">${icon("utensils", 18)}Feed me</button><a class="qa-btn" href="#/my/find">${icon("search", 18)}Search</a>${c.located ? "" : `<button type="button" class="qa-btn" data-locate>${icon("mapPin", 18)}Use my location</button>`}</div>
    ${others.length ? `<h2 class="sec-title">${order ? "Room for one more?" : "Also near you"}</h2><div class="rows">${others.slice(0, 3).map(line).join("")}</div>` : ""}</div>
    ${rescuedPanel(s)}</div>`;
}

/* ---------- Bowls ---------- */
const view = { show: "me", sort: "soon", q: "" };
const SORTS = { soon: ["Soonest", (a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt)], near: ["Nearest", (a, b) => (a.km ?? 1e6) - (b.km ?? 1e6)], cheap: ["Cheapest", (a, b) => a.price - b.price] };
function results() {
  const { menu, customer: c } = store.get(), q = view.q.trim().toLowerCase();
  const list = menu.filter((b) => (view.show === "all" || (view.show === "me" ? fits(b, c.diet) : b.diet === view.show)) && (!q || [b.name, b.kitchen.name, b.kitchen.loc, ...b.ingredients].join(" ").toLowerCase().includes(q))).sort(SORTS[view.sort][1]);
  return list.length ? `<div class="dishes">${list.map((b) => bowlCard(b, warnings(b, c.avoid))).join("")}</div>`
    : emptyState({ icon: "bowl", title: menu.length ? "No bowl matches that" : "Every bowl found a home", sub: menu.length ? "Try All, or another word." : "Kitchens add more when food is spare, usually before closing time.", action: menu.length ? '<button type="button" class="btn btn-secondary" id="show-all">Show all bowls</button>' : "" });
}
export function find() {
  const s = store.get(), chips = [["me", "For me"], ["all", "All"], ...DIETS.map((d) => [d, d])];
  return `${pageHead("Bowls near you", "Spare food, cooked today. Reserve one, collect it, eat it.")}
    <div class="find-row"><label class="find">${icon("search", 19)}<input id="b-search" type="search" aria-label="Search bowls or kitchens" placeholder="Rice, or a kitchen" value="${esc(view.q)}"/></label><select class="select find-cat" id="b-sort" aria-label="Sort bowls">${Object.entries(SORTS).map(([id, [label]]) => `<option value="${id}" ${id === view.sort ? "selected" : ""}>${label}</option>`).join("")}</select></div>
    <div class="chips" role="group" aria-label="Type of food">${chips.map(([id, label]) => `<button type="button" class="chip" data-show="${id}" aria-pressed="${id === view.show}">${label}</button>`).join("")}</div>
    ${view.sort === "near" && !s.customer.located ? `<div class="hint-row"><p class="secondary">Share your location once to sort by distance.</p><button type="button" class="btn btn-secondary" data-locate>${icon("mapPin", 16)}Use my location</button></div>` : ""}
    <div id="b-list" aria-live="polite">${results()}</div>`;
}

/* ---------- My bowls ---------- */
function pass(o) {
  const live = o.status === "Reserved", late = live && Date.parse(o.closesAt) <= Date.now(), day = new Date(o.endedAt || o.createdAt).toLocaleDateString([], { day: "numeric", month: "short" });
  return `<article class="pass ${live ? "" : "over"}"><div class="pass-top"><span class="pass-art">${foodArt(o.ingredients[0], "bare", o.status === "Cancelled" ? "gone" : "calm")}</span><div class="flex-1"><h2>${esc(o.bowl)}</h2><p>${bowls(o.qty)} from ${esc(o.kitchen.name)}</p></div><b class="pass-price">${money(o.total)}</b></div>
    <div class="pass-stub">${live ? `<div class="do-next"><p><b>${late ? "Pickup time is over" : "Show this at the counter"}</b><span class="code">${esc(o.code)}</span></p><p class="secondary">${late ? "Check with the kitchen before you go." : `Before ${until(o.closesAt)} at ${esc(o.kitchen.loc)}. Pay ${money(o.total)} there.`}</p></div>
      <details class="adjust" data-keep="bowl-${esc(o.id)}"><summary>Details</summary><div class="t-sm secondary pass-more"><p>${dietMark(o.diet)}</p><p>${icon("info", 15)}Contains: ${esc(o.contains)}. Ask them about allergies before you eat.</p></div><button type="button" class="btn btn-ghost btn-sm" data-cancel="${esc(o.id)}">Cancel this bowl</button></details>`
      : `<p class="secondary" style="padding:4px 0 10px">${o.status === "Collected" ? `Eaten ${day}. ${o.kg ? `${num(o.kg, 2)} kg of food rescued.` : ""}` : `Cancelled ${day}. Nothing was paid.`}</p>`}</div></article>`;
}
export function codes() {
  const all = store.get().myBowls, now = all.filter((o) => o.status === "Reserved"), past = all.filter((o) => o.status !== "Reserved");
  return `${pageHead("My bowls", now.length ? "Your code is your ticket. Keep it to yourself until the counter." : "Reserve a bowl and its code appears here.")}
    ${now.length ? `<div class="passes">${now.map(pass).join("")}</div>` : emptyState({ icon: "bowl", title: "Nothing to collect", sub: "Something nearby would like to change that.", action: '<button type="button" class="btn btn-primary" id="qa-feed">Feed me</button>' })}
    ${past.length ? `<h2 class="group-title">Before</h2><div class="passes">${past.map(pass).join("")}</div>` : ""}`;
}

/* ---------- Me ---------- */
export function me() {
  const s = store.get(), c = s.customer, r = s.saved;
  const row = (symbol, title, note, extra) => `<span class="row-ic">${icon(symbol, 20)}</span><span class="flex-1"><b>${title}</b>${note ? `<small>${note}</small>` : ""}</span>${extra || ""}`;
  return `<header class="me-head">${avatar({ name: c.name, hue: 2 }, "lg")}<div style="min-width:0"><h1 class="t-h1">${esc(c.name)}</h1><p class="secondary">${r.bowls ? `${bowls(r.bowls)} rescued, ${num(r.kg)} kg of food` : "Your first rescue is waiting"}</p></div></header>
    <h2 class="group-title">What you eat</h2><div class="seg wide" role="group" aria-label="What you eat">${DIETS.map((d) => `<button type="button" data-diet="${d}" aria-pressed="${d === c.diet}">${DIET_LABEL[d]}</button>`).join("")}</div>
    <h2 class="group-title">Warn me about</h2><div class="chips wrap" role="group" aria-label="Warn me about">${Object.keys(AVOID).map((a) => `<button type="button" class="chip" data-avoid="${a}" aria-pressed="${c.avoid.includes(a)}">${a}</button>`).join("")}</div>
    <p class="small-note">We look for these words in what the kitchen wrote. It can miss things, so always ask the kitchen before you eat.</p>
    <h2 class="group-title">Near you</h2><div class="rows"><button type="button" class="row-link" data-locate>${row("mapPin", c.located ? "Update my location" : "Use my location", c.located ? "On. Kitchens never see where you are." : "See how far away each bowl is", icon("chevronRight", 20))}</button>${c.located ? `<button type="button" class="row-link" id="unlocate">${row("x", "Forget my location", "Distances disappear")}</button>` : ""}</div>
    <h2 class="group-title">Why it matters</h2><div class="rows"><a class="row-link" href="#/picture">${row("droplet", "The bigger picture", "From one bin to clean water", icon("chevronRight", 20))}</a></div>
    <h2 class="group-title">Your account</h2><div class="rows"><button type="button" class="row-link" id="rename">${row("edit", "Change my name", "Kitchens call this at the counter", icon("chevronRight", 20))}</button><button type="button" class="row-link" id="sync-status">${row("refresh", "Refresh", '<span id="sync-ticker"></span>')}</button><button type="button" class="row-link danger" id="sign-out">${row("logout", "Sign out", esc(s.user.email))}</button></div>`;
}
function rename() {
  const modal = openModal(`${modalHead("What should they call you?")}<form><div class="modal-body"><div class="field"><label for="my-name">First name</label><input class="input" id="my-name" required maxlength="40" autocomplete="given-name" value="${esc(store.get().customer.name)}"/></div><p class="field-error" role="alert"></p></div><div class="modal-foot"><button type="button" class="btn btn-ghost" data-close>Close</button><button class="btn btn-primary">Save</button></div></form>`);
  modal.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = modal.querySelector(".btn-primary"); button.disabled = true;
    try { await actions.updateMe({ name: modal.querySelector("input").value }); closeModal(); toast("Saved", "Kitchens will use your new name next time."); }
    catch (error) { modal.querySelector(".field-error").textContent = error.message; button.disabled = false; }
  });
}

/* ---------- What the buttons do ---------- */
/** Runs one change; the button stays off until the server answers. */
async function run(button, work, failure) {
  button.disabled = true;
  try { await work(); } catch (error) { toast(failure, esc(error.message), "error"); } finally { button.disabled = false; }
}
export function init(root, { view: page }) {
  if (page === "home") mountTank(root, { onTap: take, onLift: take });
  const list = root.querySelector("#b-list"), paint = () => { list.innerHTML = results(); settleJars(list); };
  root.querySelector("#b-search")?.addEventListener("input", (event) => { view.q = event.target.value; paint(); });
  root.querySelector("#b-sort")?.addEventListener("change", (event) => { view.sort = event.target.value; root.innerHTML = `<div class="page">${find()}</div>`; settleJars(root); init(root, { view: page }); root.querySelector("#b-sort").focus(); });
  // One listener per screen: a new screen brings a new element inside the same root.
  root.querySelector(".page").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { take: wanted, reserve, show, diet, avoid, cancel } = button.dataset, c = store.get().customer;
    if (wanted || reserve) return take(wanted || reserve);
    if (button.id === "qa-feed") return feedMe();
    if (show || button.id === "show-all") {
      view.show = show || "all"; if (!show) { view.q = ""; root.querySelector("#b-search").value = ""; }
      root.querySelectorAll("[data-show]").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.show === view.show)));
      return paint();
    }
    if ("locate" in button.dataset) return run(button, async () => { await actions.updateMe(await currentLocation()); toast("Got it", "Every bowl now shows how far away it is."); }, "No location yet");
    if (button.id === "unlocate") return run(button, () => actions.updateMe({ lat: null, lng: null }), "Could not save");
    if (diet) return run(button, () => actions.updateMe({ diet }), "Could not save");
    if (avoid) return run(button, () => actions.updateMe({ avoid: c.avoid.includes(avoid) ? c.avoid.filter((a) => a !== avoid) : [...c.avoid, avoid] }), "Could not save");
    if (button.id === "rename") return rename();
    if (button.id === "sign-out") return run(button, async () => { await actions.logout(); closeModal(); location.hash = "#/login"; }, "Could not sign out");
    if (cancel) return confirmDialog({ title: "Give this bowl up?", body: "You have not paid anything. Someone else can have it.", confirmLabel: "Give it up", onConfirm: async () => {
      mineToEnd.add(cancel);
      try { await actions.cancelMyBowl(cancel); toast("Cancelled", "Someone else can have it now.", "info"); }
      catch (error) { mineToEnd.delete(cancel); toast("Could not cancel", esc(error.message), "error"); }
    } });
  });
}
