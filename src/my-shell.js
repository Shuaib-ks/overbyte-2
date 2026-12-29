/* The frame around the customer's app: four tabs, one big button that picks dinner. */
import { store } from "./store.js";
import { icon, foodArt, logoMark, wordmark } from "./icons.js";
import { esc, money } from "./util.js";
import { openModal, modalHead, closeModal } from "./ui.js";
import { rank } from "./taste.js";
import { away, lineFor } from "./bowl-order.js";
import { bowls, dietMark, until } from "./pages/bowls.js";
import { take } from "./pages/my.js";

const waiting = (s) => s.myBowls.filter((o) => o.status === "Reserved").length;
const TABS = [["my-home", "home", "Home", "#/my/home"], ["my-find", "bowl", "Bowls", "#/my/find"], ["my-codes", "receipt", "My bowls", "#/my/codes"], ["my-me", "user", "Me", "#/my/me"]];
export const myDepth = (route) => TABS.findIndex(([id]) => id === route.navId);

export function myTabs(route) {
  const count = waiting(store.get());
  const tab = ([id, symbol, label, href]) => `<a class="tab-link" href="${href}" ${id === route.navId ? 'aria-current="page"' : ""}>${icon(symbol, 23)}<span>${label}</span>${id === "my-codes" && count ? `<b class="dot">${count}<span class="sr"> to collect</span></b>` : ""}</a>`;
  return `<nav class="tabbar" aria-label="Main"><a class="rail-logo" href="#/my/home" aria-label="OverByte home">${logoMark(38)}</a>${tab(TABS[0])}${tab(TABS[1])}<button type="button" class="tab-add" id="feed-btn" aria-label="Feed me: pick a bowl for me" aria-haspopup="dialog"><i>${icon("utensils", 26)}</i></button>${tab(TABS[2])}${tab(TABS[3])}</nav>`;
}
export const myBar = (offline) => `<header class="bar"><a class="row gap-10 my-brand" href="#/my/home" aria-label="OverByte home">${logoMark(32)}${wordmark()}</a>
  <div class="bar-end"><button type="button" class="offline" id="sync-bad" ${offline ? "" : "hidden"}>Offline. Retry</button><button type="button" class="round tomato" id="ask-btn" aria-label="Ask for help">${foodArt("Tomatoes", "bare", "calm")}</button></div></header>`;

/* Feed me: shuffles, then lands on the bowl that suits them best. Ask again and it moves to the next one. */
let timer = 0;
export function feedMe() {
  const { menu, customer } = store.get(), picks = rank(menu, customer);
  clearInterval(timer);
  if (!picks.length) {
    openModal(`${modalHead(menu.length ? "Nothing that fits you" : "Every bowl found a home")}<div class="modal-body"><p>${menu.length ? "There are bowls right now, but none match what you eat. You can still look, or change it in Me." : "Kitchens add more when food is spare, usually before closing time. This app updates by itself."}</p></div><div class="modal-foot"><button class="btn btn-ghost" data-close>Close</button>${menu.length ? '<a class="btn btn-primary" href="#/my/find" data-close>See all bowls</a>' : ""}</div>`);
    return;
  }
  let at = 0;
  const modal = openModal(`${modalHead("Feed me")}<div class="modal-body"><div class="feed" id="feed" aria-live="polite"></div></div><div class="modal-foot"><button type="button" class="btn btn-ghost" id="feed-next">Something else</button><button type="button" class="btn btn-primary" id="feed-go">Reserve</button></div>`);
  const box = modal.querySelector("#feed"), go = modal.querySelector("#feed-go"), next = modal.querySelector("#feed-next");
  const land = () => {
    const b = picks[at];
    box.innerHTML = `<p class="mate-say">${esc(lineFor(b.id))}</p><div class="plate landed">${foodArt(b.ingredients[0], "bare", "calm")}</div><h3>${esc(b.name)}</h3><p>${esc(b.kitchen.name)}${away(b)}, until ${until(b.closesAt)}</p><p>${dietMark(b.diet)} Contains: ${esc(b.contains)}</p>`;
    go.disabled = false; go.textContent = `Reserve · ${money(b.price)}`;
    next.hidden = picks.length < 2; next.disabled = false;
  };
  const shuffle = () => {
    if (picks.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return land();
    let turns = 0; go.disabled = next.disabled = true; clearInterval(timer);
    timer = setInterval(() => {
      if (!box.isConnected) return clearInterval(timer);
      if (++turns > 7) { clearInterval(timer); return land(); }
      box.innerHTML = `<p class="mate-say" aria-hidden="true">Hmm.</p><div class="plate spin" aria-hidden="true">${foodArt(picks[turns % picks.length].ingredients[0], "bare", "calm")}</div>`;
    }, 95);
  };
  next.addEventListener("click", () => { at = (at + 1) % picks.length; shuffle(); });
  go.addEventListener("click", () => { closeModal(); take(picks[at].id); });
  shuffle();
}

/* Tells them when the kitchen hands the bowl over, or cannot. Only changes seen while the app is open. */
let owner = "", known = new Map();
export function noticeBowls(state) {
  if (state.kind !== "customer") { owner = ""; known = new Map(); return; }
  const first = owner !== state.user.id, before = known;
  owner = state.user.id; known = new Map(state.myBowls.map((o) => [o.id, o.status]));
  if (first) return;
  const moved = state.myBowls.find((o) => before.get(o.id) === "Reserved" && o.status !== "Reserved" && !mineToEnd.delete(o.id));
  if (!moved || document.querySelector(".modal-veil form")) return;
  const eaten = moved.status === "Collected";
  openModal(`${modalHead(eaten ? "Enjoy. You are its next home." : `${esc(moved.kitchen.name)} cancelled your bowl`)}<div class="modal-body"><div class="feed"><div class="plate ${eaten ? "landed" : ""}">${foodArt(moved.ingredients[0], "bare", eaten ? "calm" : "gone")}</div><p>${eaten ? `${bowls(moved.qty)} of ${esc(moved.bowl)}. That makes ${bowls(state.saved.bowls)} you have rescued.` : "You have not paid anything. There may be another bowl near you."}</p></div></div><div class="modal-foot">${eaten ? '<button class="btn btn-primary" data-close>Time to eat</button>' : '<button class="btn btn-ghost" data-close>Close</button><a class="btn btn-primary" href="#/my/find" data-close>Find another</a>'}</div>`);
}
/** Bowls they cancelled themselves need no announcement. */
export const mineToEnd = new Set();
