/* ============================================================
   OVERBYTE: app shell. Router, tabs, top bar, sheets
   ============================================================ */

import { store, actions, selectors } from "./store.js";
import { icon, logoMark, wordmark, foodArt } from "./icons.js";
import { nextSteps } from "./guide.js";
import { runStep } from "./steps.js";
import { outlookBubble, openOutlook } from "./outlook.js";
import { settleJars } from "./pour.js";
import { mountHelper, openHelper } from "./helper.js";
import { openAddInventory } from "./inventory-form.js";
import { openSalePicker } from "./sale-form.js";
import { esc } from "./util.js";
import { homeRoute, returningUserRoute, startupView } from "./startup.js";
import { feedMe, myBar, myDepth, myTabs, noticeBowls } from "./my-shell.js";
import { firstLook, turnSparks } from "./spark.js";
import { toast, notifItem, openModal, modalHead, closeModal } from "./ui.js";

import * as landing from "./pages/landing.js";
import * as auth from "./pages/auth.js";
import * as dashboard from "./pages/dashboard.js";
import * as inventory from "./pages/inventory.js";
import * as surplus from "./pages/surplus.js";
import * as mylistings from "./pages/mylistings.js";
import * as orders from "./pages/orders.js";
import * as analytics from "./pages/analytics.js";
import * as tomorrow from "./pages/tomorrow.js";
import * as impact from "./pages/impact.js";
import * as bowls from "./pages/bowls.js";
import * as eat from "./pages/eat.js";
import * as intelligence from "./pages/intelligence.js";
import * as notificationsPage from "./pages/notifications.js";
import * as me from "./pages/me.js";
import * as picture from "./pages/picture.js";
import * as my from "./pages/my.js";
import * as settings from "./pages/settings.js";

/* ---------- Routes ---------- */
const ROUTES = [
  { re: /^#\/$/, page: landing, chrome: "public", title: "OverByte: food finds its next home" },
  { re: /^#\/eat$/, page: eat, chrome: "public", title: "Bowls near you · OverByte" },
  { re: /^#\/picture$/, page: picture, chrome: "public", title: "The bigger picture · OverByte" },
  { re: /^#\/app\/picture$/, page: picture, view: "inside", chrome: "app", navId: "picture", title: "The bigger picture · OverByte" },
  { re: /^#\/app\/me$/, page: me, chrome: "app", navId: "me", title: "Me · OverByte" },
  { re: /^#\/app\/bowls$/, page: bowls, chrome: "app", navId: "bowls", title: "Bowls · OverByte" },
  { re: /^#\/login$/, page: auth, view: "login", chrome: "public", title: "Sign in · OverByte" },
  { re: /^#\/signup$/, page: auth, view: "signup", chrome: "public", title: "Create account · OverByte" },
  { re: /^#\/signup\/(customer|business)$/, page: auth, view: "join", chrome: "public", title: "Create account · OverByte" },
  { re: /^#\/my\/home$/, page: my, view: "home", chrome: "my", navId: "my-home", title: "Bowls near you · OverByte" },
  { re: /^#\/my\/find$/, page: my, view: "find", chrome: "my", navId: "my-find", title: "Bowls · OverByte" },
  { re: /^#\/my\/codes$/, page: my, view: "codes", chrome: "my", navId: "my-codes", title: "My bowls · OverByte" },
  { re: /^#\/my\/me$/, page: my, view: "me", chrome: "my", navId: "my-me", title: "Me · OverByte" },
  { re: /^#\/onboarding$/, page: auth, view: "onboarding", chrome: "public", title: "Onboarding · OverByte" },
  { re: /^#\/app\/dashboard$/, page: dashboard, chrome: "app", navId: "dashboard", title: "Today · OverByte" },
  { re: /^#\/app\/tomorrow$/, page: tomorrow, chrome: "app", navId: "tomorrow", title: "Tomorrow’s List · OverByte" },
  { re: /^#\/app\/impact$/, page: impact, chrome: "app", navId: "impact", title: "Net zero · OverByte" },
  { re: /^#\/app\/inventory$/, page: inventory, view: "list", chrome: "app", navId: "inventory", title: "My stock · OverByte" },
  { re: /^#\/app\/inventory\/([\w-]+)$/, page: inventory, view: "detail", chrome: "app", navId: "inventory", title: "Item detail · OverByte" },
  { re: /^#\/app\/surplus$/, page: surplus, view: "market", chrome: "app", navId: "surplus", title: "Find food · OverByte" },
  { re: /^#\/app\/surplus\/new$/, page: surplus, view: "create", chrome: "app", navId: "listings", title: "New offer · OverByte" },
  { re: /^#\/app\/surplus\/([\w-]+)$/, page: surplus, view: "detail", chrome: "app", navId: "surplus", title: "Offer · OverByte" },
  { re: /^#\/app\/listings$/, page: mylistings, chrome: "app", navId: "listings", title: "My offers · OverByte" },
  { re: /^#\/app\/orders$/, page: orders, chrome: "app", navId: "orders", title: "Pickups · OverByte" },
  { re: /^#\/app\/insights$/, page: intelligence, view: "insights", chrome: "app", navId: "insights", title: "Insights · OverByte" },
  { re: /^#\/app\/predictions$/, page: intelligence, view: "predictions", chrome: "app", navId: "predictions", title: "Forecast · OverByte" },
  { re: /^#\/app\/analytics$/, page: analytics, chrome: "app", navId: "analytics", title: "Reports · OverByte" },
  { re: /^#\/app\/notifications$/, page: notificationsPage, chrome: "app", navId: "notifications", title: "Notifications · OverByte" },
  { re: /^#\/app\/settings$/, page: settings, chrome: "app", navId: "settings", title: "Settings · OverByte" },
];

const app = document.getElementById("app");
let currentRoute = null;
let ready = false;
let refreshing = false;
let refreshError = "";
let dirtyForm = false;
let renderedHash = "";
let renderedHtml = "";
let drawerEvents;

/* ---------- App shell: five tabs, and the ways to look at each ---------- */
const openOrders = (s) => s.orders.filter((o) => !["Completed", "Cancelled"].includes(o.status)).length;
const hungry = (s) => s.bowlOrders.filter((o) => o.status === "Reserved").length;
const TABS = [
  { id: "home", icon: "home", label: "Home", href: "#/app/dashboard", views: [["dashboard", "Today", "#/app/dashboard"], ["inventory", "Stock", "#/app/inventory"], ["listings", "Offers", "#/app/listings"]] },
  { id: "list", icon: "clipboard", label: "List", href: "#/app/tomorrow", count: (s) => s.demandNearby.length, views: [["tomorrow", "My list", "#/app/tomorrow"], ["surplus", "Find food", "#/app/surplus"]] },
  { id: "pickups", icon: "truck", label: "Pickups", href: "#/app/orders", count: (s) => openOrders(s) + hungry(s), views: [["orders", "Kitchens", "#/app/orders"], ["bowls", "Bowls", "#/app/bowls"]] },
  { id: "me", icon: "user", label: "Me", href: "#/app/me", views: [["me", "", "#/app/me"]] },
];
const ME = ["impact", "picture", "insights", "predictions", "analytics", "notifications", "settings"];
const tabOf = (navId) => TABS.find((tab) => tab.views.some(([id]) => id === navId)) || TABS[3];
/** Pages one level down get a way back instead of tabs. */
function parentOf(route) {
  if (route.view === "detail") return route.navId === "inventory" ? ["Stock", "#/app/inventory"] : ["Find food", "#/app/surplus"];
  if (route.view === "create") return ["Offers", "#/app/listings"];
  return ME.includes(route.navId) ? ["Me", "#/app/me"] : null;
}
const depth = (route) => TABS.indexOf(tabOf(route.navId)) * 100 + tabOf(route.navId).views.findIndex(([id]) => id === route.navId) * 10 + (parentOf(route) ? 1000 : 0);

function tabBar(route) {
  const s = store.get(), here = tabOf(route.navId).id;
  const tab = (t) => { const count = t.count?.(s); return `<a class="tab-link" href="${t.href}" ${t.id === here ? 'aria-current="page"' : ""}>${icon(t.icon, 23)}<span>${t.label}</span>${count ? `<b class="dot">${count}<span class="sr"> waiting</span></b>` : ""}</a>`; };
  return `<nav class="tabbar" aria-label="Main"><a class="rail-logo" href="#/app/dashboard" aria-label="OverByte home">${logoMark(38)}</a>${tab(TABS[0])}${tab(TABS[1])}<button type="button" class="tab-add" id="add-btn" aria-label="Add or record something" aria-haspopup="dialog"><i>${icon("plus", 26)}</i></button>${tab(TABS[2])}${tab(TABS[3])}</nav>`;
}
function topBar(route) {
  const s = store.get(), unread = selectors.unreadCount(s), back = parentOf(route), views = tabOf(route.navId).views;
  return `<header class="bar">${back ? `<a class="back" href="${back[1]}">${icon("chevronLeft", 22)}${back[0]}</a>`
    : views.length > 1 ? `<nav class="seg" aria-label="${tabOf(route.navId).label}">${views.map(([id, label, href]) => `<a href="${href}" ${id === route.navId ? 'aria-current="page"' : ""}>${label}</a>`).join("")}</nav>` : "<span></span>"}
    <div class="bar-end"><button type="button" class="offline" id="sync-bad" ${refreshError ? "" : "hidden"}>Offline. Retry</button>
      <button type="button" class="round" id="search-btn" aria-label="Find food nearby">${icon("search", 21)}</button>
      <button type="button" class="round tomato" id="ask-btn" aria-label="Ask for help">${foodArt("Tomatoes", "bare", "calm")}</button>
      <button type="button" class="round" id="bell-btn" aria-label="Notifications${unread ? `, ${unread} unread` : ""}">${icon("bell", 21)}${unread ? `<b class="dot">${unread > 99 ? "99+" : unread}</b>` : ""}</button></div></header>`;
}

/* ---------- Next step, on every screen ---------- */
function coach(route) {
  if (["dashboard", "me", "picture", "settings"].includes(route.navId) || route.view === "create") return "";
  const here = location.hash.split("?")[0];
  // Only what cannot wait. Gentle tips stay on Today.
  const step = nextSteps(store.get()).find((step) => step.id !== "record-sale" && step.href?.split("?")[0] !== here);
  if (!step) return "";
  const inner = `<span class="art">${step.product ? foodArt(step.product, "bare", "calm") : logoMark(30)}</span><span class="flex-1"><b>${esc(step.title)}</b><small>${esc(step.label)}</small></span>${icon("chevronRight", 20)}`;
  return step.href ? `<a class="coach" href="${step.href}" aria-label="Next step: ${esc(step.title)}. ${esc(step.label)}">${inner}</a>` : `<button type="button" class="coach" data-do="${step.action}">${inner}</button>`;
}

/* ---------- The + button ---------- */
function openAddSheet() {
  const modal = openModal(`${modalHead("What happened?")}<div class="modal-body"><div class="tiles">
    <button type="button" data-add="sale" class="tile main">${icon("receipt", 26)}<b>I sold something</b><small>Record a sale</small></button>
    <button type="button" data-add="stock" class="tile">${icon("package", 26)}<b>Food came in</b><small>Add stock</small></button>
    <a href="#/app/surplus/new" data-close class="tile">${icon("tag", 26)}<b>I have too much</b><small>Offer it nearby</small></a>
    <button type="button" data-add="bowls" class="tile">${icon("bowl", 26)}<b>I can cook it</b><small>Sell it as bowls</small></button></div></div>`);
  modal.querySelectorAll("[data-add]").forEach((button) => button.addEventListener("click", () => {
    closeModal();
    ({ sale: openSalePicker, stock: openAddInventory, bowls: () => bowls.openCook() })[button.dataset.add]();
  }));
}

function openSearch() {
  const modal = openModal(`${modalHead("Find food nearby")}<form><div class="modal-body"><div class="field"><label for="search-input">Product or seller</label><input class="input" id="search-input" name="query" type="search" required placeholder="Search surplus, products…" maxlength="200"></div></div><div class="modal-foot"><button class="btn btn-primary" type="submit">Search</button></div></form>`);
  modal.querySelector("input").focus();
  modal.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const query = event.currentTarget.elements.query.value.trim();
    if (query) { closeModal(); location.hash = `#/app/surplus?q=${encodeURIComponent(query)}`; }
  });
}

/* ---------- Notification drawer ---------- */
function openNotifDrawer() {
  drawerEvents?.abort();
  drawerEvents = new AbortController();
  const eventSignal = drawerEvents.signal;
  const s = store.get();
  const priorities = { critical: 0, high: 1, medium: 2, info: 3 };
  const notifs = [...selectors.notificationsFor(s)].sort((a, b) => (priorities[a.prio] ?? 3) - (priorities[b.prio] ?? 3) || (a.mins || 0) - (b.mins || 0));
  document.getElementById("drawer-veil")?.remove();
  const veil = document.createElement("div");
  veil.className = "drawer-veil"; veil.id = "drawer-veil";
  veil.innerHTML = `
    <aside class="drawer" role="dialog" aria-label="Notifications">
      <div class="drawer-head row-between">
        <div><h3 class="t-h2">Notifications</h3><p class="t-xs muted" style="margin-top:3px">${notifs.filter((n) => !n.read).length} unread · priority-ranked</p></div>
        <div class="row gap-8">
          <button class="btn btn-ghost btn-sm" id="mark-all" ${notifs.some((item) => !item.read) ? "" : "disabled"}>Mark all read</button>
          <button class="x-btn" id="drawer-close" aria-label="Close">${icon("x", 14)}</button>
        </div>
      </div>
      <div class="drawer-body">
        ${notifs.length ? notifs.map(notifItem).join("") : `<div class="empty"><div class="e-art">${icon("bell", 22)}</div><div class="e-title">You're all caught up</div><div class="e-sub">New orders and warnings will appear here.</div></div>`}
      </div>
    </aside>`;
  document.body.appendChild(veil);
  const dismiss = () => { veil.remove(); drawerEvents?.abort(); };
  veil.querySelector("#drawer-close").addEventListener("click", dismiss);
  veil.addEventListener("mousedown", (e) => { if (e.target === veil) dismiss(); });
  veil.querySelector("#mark-all").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await actions.markAllRead(); openNotifDrawer(); }
    catch (error) { button.disabled = false; toast("Could not update notifications", esc(error.message), "error"); }
  });
  veil.querySelectorAll("[data-notif]").forEach((el) =>
    el.addEventListener("click", async () => {
      if (el.dataset.pending) return;
      el.dataset.pending = "true";
      try { await actions.markRead(el.dataset.notif); openNotifDrawer(); }
      catch (error) { toast("Could not update notification", esc(error.message), "error"); }
      finally { delete el.dataset.pending; }
    }));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") dismiss(); }, { signal: eventSignal });
}

/* ---------- Server synchronization ---------- */
function syncLabel() {
  if (refreshError) return "Sync interrupted · Retry";
  if (refreshing) return "Syncing…";
  const timestamp = new Date(store.get().syncAt || store.get().syncedAt || "").getTime();
  if (!Number.isFinite(timestamp)) return "Not synced yet";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  return seconds < 60 ? `Synced ${seconds}s ago` : `Synced ${Math.floor(seconds / 60)}m ago`;
}
function updateSyncLabel() {
  const label = document.getElementById("sync-ticker");
  if (label) label.textContent = syncLabel();
  const button = document.getElementById("sync-status");
  if (button) button.disabled = refreshing;
  const bad = document.getElementById("sync-bad");
  if (bad) bad.hidden = !refreshError;
}
async function refreshWorkspace() {
  if (!ready || !store.get().authed || refreshing) return;
  refreshing = true;
  updateSyncLabel();
  try { await actions.refresh(); refreshError = ""; }
  catch (error) { refreshError = error?.message || "Unable to synchronize workspace data."; }
  finally { refreshing = false; updateSyncLabel(); }
}

/* ---------- Router ---------- */
function matchRoute() {
  const h = (location.hash || "#/").split("?")[0];
  for (const r of ROUTES) {
    const m = h.match(r.re);
    if (m) return { route: r, params: m.slice(1) };
  }
  return null;
}

function renderRoute(meta = {}) {
  if (!ready) return;
  const quiet = Boolean(meta.quiet);
  const found = matchRoute();
  const s = store.get();
  if (!found) { location.hash = s.authed ? homeRoute(s) : "#/login"; return; }
  const { route, params } = found;

  // Signed-in people skip sign-in, and customers and kitchens each stay in their own app.
  const away = route.page === landing ? null : returningUserRoute(s, location.hash);
  if (away) { location.replace(away); return; }
  if (route.chrome !== "public" && !s.authed) { location.hash = "#/login"; return; }
  if (route.view === "onboarding" && !s.authed) { location.hash = "#/signup"; return; }
  if (route.chrome === "app" && !s.onboarded) { location.hash = "#/onboarding"; return; }
  if (renderedHash !== location.hash) {
    closeModal();
    drawerEvents?.abort();
    document.getElementById("drawer-veil")?.remove();
    document.querySelectorAll(".menu").forEach((menu) => menu.remove());
  }
  const moved = renderedHash !== location.hash;
  renderedHash = location.hash;

  document.title = route.title;
  currentRoute = { ...route, params };

  if (route.chrome === "public") {
    dirtyForm = false;
    renderedHtml = "";
    mountHelper(null);
    const view = route.view || "landing";
    app.innerHTML = route.page.render
      ? route.page.render({ params, view })
      : route.page[view]({ params });
    const publicInit = route.page[`${view}Init`] || route.page.init;
    publicInit?.(app, { params, view });
    settleJars(app);
    window.scrollTo(0, 0);
    return;
  }

  /* app chrome */
  const routeId = route.navId, view = route.view || "default";
  const mine = route.chrome === "my";
  const page = `${mine ? "" : coach(route)}<div class="page">${route.page[view] ? route.page[view]({ params }) : route.page.render({ params, view })}</div>`;
  const shell = `<div class="app-shell ${quiet ? "still" : ""}">${mine ? myTabs(route) : tabBar(route)}<div class="main-col">${mine ? myBar(refreshError) : topBar(route)}<main class="content" id="content" tabindex="-1"></main></div>${mine || routeId === "dashboard" ? "" : outlookBubble(s)}</div>`;
  // A background check that changed nothing must not disturb the screen.
  const signature = shell.replace(' still"', ' "') + page;
  if (quiet && signature === renderedHtml) return;
  renderedHtml = signature;
  dirtyForm = false;
  const open = quiet || !moved ? [...app.querySelectorAll("details[data-keep]")].map((d) => [d.dataset.keep, d.open]) : [];
  app.innerHTML = shell;

  const content = document.getElementById("content");
  content.innerHTML = page;
  for (const [key, isOpen] of open) { const d = app.querySelector(`details[data-keep="${key}"]`); if (d) d.open = isOpen; }
  route.page.init?.(content, { params, view });
  settleJars(content);
  mountHelper(routeId);

  /* shell listeners */
  document.getElementById("bell-btn")?.addEventListener("click", openNotifDrawer);
  document.getElementById("ask-btn").addEventListener("click", openHelper);
  document.getElementById("search-btn")?.addEventListener("click", openSearch);
  document.getElementById("outlook-btn")?.addEventListener("click", () => openOutlook(store.get()));
  document.getElementById("feed-btn")?.addEventListener("click", feedMe);
  document.getElementById("add-btn")?.addEventListener("click", openAddSheet);
  document.getElementById("sync-bad").addEventListener("click", refreshWorkspace);
  document.getElementById("sync-status")?.addEventListener("click", refreshWorkspace);

  updateSyncLabel();
  if (moved) window.scrollTo(0, 0);
}

/* re-render on store change, preserving scroll */
store.subscribe((state, meta = {}) => {
  if (!ready) return;
  updateSyncLabel();
  if (!currentRoute || currentRoute.chrome === "public") return;
  if (state.authed && meta.background && (dirtyForm || document.querySelector(".modal-veil, .drawer-veil, .menu") || app.contains(document.activeElement) && document.activeElement.matches("input, select, textarea, [contenteditable='true']"))) return;
  const lastScroll = window.scrollY;
  renderRoute({ quiet: Boolean(meta.background) });
  requestAnimationFrame(() => window.scrollTo(0, lastScroll));
});

// After the screen is up to date, tell a customer what happened to their bowl.
store.subscribe((state) => { if (ready) noticeBowls(state); });

/* Moving between screens slides like an app: deeper goes left, back goes right. */
window.addEventListener("hashchange", () => {
  const from = currentRoute, to = matchRoute()?.route, slides = ready && from && from.chrome !== "public" && from.chrome === to?.chrome && document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !document.hidden;
  if (!slides) return renderRoute();
  const deep = to.chrome === "my" ? myDepth : depth;
  document.documentElement.dataset.nav = deep(to) >= deep(from) ? "in" : "out";
  const move = document.startViewTransition(() => renderRoute());
  move.ready.catch(() => {}); move.finished.catch(() => {}).finally(() => { delete document.documentElement.dataset.nav; });
});
app.addEventListener("submit", () => { dirtyForm = true; });
app.addEventListener("click", (event) => { const step = event.target.closest("[data-do]"); if (step) runStep(step.dataset.do); });
app.addEventListener("input", (event) => { if (event.target.closest("form") || event.target.isContentEditable) dirtyForm = true; });
app.addEventListener("change", (event) => { if (event.target.closest("form")) dirtyForm = true; });

async function bootstrap() {
  ready = false;
  if (!app.querySelector("[data-spark]")) app.innerHTML = startupView();
  turnSparks(app);
  try {
    await Promise.all([actions.bootstrap(), firstLook()]);
    ready = true;
    const destination = returningUserRoute(store.get(), location.hash);
    if (destination) history.replaceState(null, "", destination);
    renderRoute();
  } catch (error) {
    app.innerHTML = `<main class="auth-wrap"><div class="auth-left"><a href="#/" class="auth-brand-row">${logoMark(30)}${wordmark()}</a><div class="auth-panel"><h1>Connection interrupted</h1><p class="sub" role="alert">${esc(error?.message || "OverByte could not connect to your workspace. Please try again.")}</p><button type="button" class="btn btn-primary" id="retry-connection">${icon("refresh", 15)}Try again</button></div></div></main>`;
    document.getElementById("retry-connection").addEventListener("click", bootstrap);
  }
}
bootstrap();
// Only the local side-by-side demo may frame the app; there, both kitchens follow each other closely.
setInterval(() => { updateSyncLabel(); if (!document.hidden) refreshWorkspace(); }, window.top === window ? 15000 : 2000);
window.addEventListener("online", refreshWorkspace);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshWorkspace(); });
