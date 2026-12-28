/* Me: the business, what it adds up to, and everything that is not daily work. */
import { store, selectors, actions } from "../store.js";
import { icon } from "../icons.js";
import { esc, fmtNum } from "../util.js";
import { avatar, toast, closeModal } from "../ui.js";

const row = (href, symbol, title, note) => `<a class="row-link" href="${href}"><span class="row-ic">${icon(symbol, 20)}</span><span class="flex-1"><b>${title}</b>${note ? `<small>${note}</small>` : ""}</span>${icon("chevronRight", 20)}</a>`;

export function render() {
  const s = store.get(), biz = selectors.biz(s) || {}, unread = selectors.unreadCount(s), net = Number(s.impact?.net) || 0;
  return `<header class="me-head">${avatar(biz, "lg")}<div style="min-width:0"><h1 class="t-h1">${esc(biz.name)}</h1><p class="secondary">${esc(biz.type)}, ${esc(biz.loc || "no location yet")}</p></div></header>
    <h2 class="group-title">What it adds up to</h2><div class="rows">${row("#/app/impact", "leaf", "Net zero", `${fmtNum(net, Math.abs(net) < 100 ? 1 : 0)} kg CO₂e saved after every trip`)}${row("#/app/picture", "droplet", "The bigger picture", "From one bin to clean water")}</div>
    <h2 class="group-title">Look closer</h2><div class="rows">${row("#/app/predictions", "trending", "Forecast", "What will be left over")}${row("#/app/insights", "eye", "Insights", "")}${row("#/app/analytics", "chart", "Reports", "")}</div>
    <h2 class="group-title">Your account</h2><div class="rows">${row("#/app/notifications", "bell", "Notifications", unread ? `${unread} unread` : "All read")}${row("#/app/settings", "settings", "Settings", "Business, alerts and location")}<button type="button" class="row-link" id="sync-status"><span class="row-ic">${icon("refresh", 20)}</span><span class="flex-1"><b>Refresh</b><small id="sync-ticker"></small></span></button><button type="button" class="row-link danger" id="sign-out"><span class="row-ic">${icon("logout", 20)}</span><span class="flex-1"><b>Sign out</b></span></button></div>`;
}

export function init(root) {
  root.querySelector("#sign-out").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await actions.logout(); closeModal(); location.hash = "#/login"; }
    catch (error) { button.disabled = false; toast("Could not sign out", esc(error.message), "error"); }
  });
}
