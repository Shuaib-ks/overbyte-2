/* Stock forecast in plain numbers: what will be used, what will be left over, what will run short.
   Every figure comes from this kitchen's own stock, sales and dates. Nothing here is a guess dressed up as data. */
import { icon, foodArt } from "./icons.js";
import { esc, fmtINR, fmtNum } from "./util.js";
import { mood, spareOf, timeLeft } from "./talk.js";
import { openModal, modalHead } from "./ui.js";

/** Inside this many hours, food with no recorded sales counts as at risk in full. */
export const SOON_HOURS = 48;
const round = (n) => Math.round(n * 100) / 100;
const num = (n) => fmtNum(n, n % 1 ? (Math.abs(n) >= 10 ? 1 : 2) : 0).replace(/(\.\d)0$/, "$1");
const whole = (unit) => ["pcs", "packs"].includes(unit);
const BASE = { g: ["kg", 0.001], ml: ["L", 0.001] };

/** Food on offer that nobody has taken yet, per batch. It still needs a home, so it is never counted as safe. */
function onOffer(listings = []) {
  const out = new Map();
  for (const l of listings) if (l.inventoryItemId && l.status === "Active" && l.shelfHours > 0) out.set(l.inventoryItemId, (out.get(l.inventoryItemId) || 0) + l.qtyRemaining);
  return out;
}
/** One row per batch. used + left + unsure always equals what is in stock. */
export function outlook(inventory = [], listings = []) {
  const offers = onOffer(listings);
  return inventory.filter((i) => i.qty > 0 || i.shortage?.qty > 0).map((item) => {
    const { shelfHours: hours, qty, forecastAvailable: known } = item, free = item.availableToList ?? qty, listed = Math.min(offers.get(item.id) || 0, qty);
    const soon = hours <= SOON_HOURS, expired = hours <= 0;
    const tidy = whole(item.unit) ? Math.round : round; // Nobody has a third of an egg.
    const left = tidy(expired ? qty : Math.min(qty, listed + (known ? spareOf(item) : soon ? free : 0)));
    const taken = Math.max(0, round(qty - free - listed)), unsure = known || soon ? 0 : round(Math.max(0, qty - left - taken)); // Taken: a buyer has reserved it.
    const short = expired ? 0 : tidy(item.shortage?.qty || 0);
    const state = expired ? "expired" : left > 0 ? (soon ? "risk" : "extra") : short > 0 ? "short" : known ? "ok" : unsure > 0 ? "unknown" : "taken";
    return { id: item.id, product: item.product, unit: item.unit, hours, qty, known, left, short, state, listed: tidy(listed), unsure, used: round(qty - left - unsure), daily: tidy(Number(item.effectiveDailyDemand) || 0), cost: Number(item.cost) || 0 };
  }).sort((a, b) => RANK[a.state] - RANK[b.state] || a.hours - b.hours);
}
const RANK = { expired: 0, risk: 1, short: 2, extra: 3, ok: 4, taken: 4, unknown: 5 };

/** Adds amounts without mixing kilograms, litres and pieces. */
export function addUp(rows, key) {
  const sums = new Map();
  let value = 0;
  for (const row of rows) if (row[key] > 0) {
    const [unit, by] = BASE[row.unit] || [row.unit, 1];
    sums.set(unit, (sums.get(unit) || 0) + row[key] * by);
    value += row[key] * row.cost;
  }
  return { text: [...sums].map(([unit, n]) => `${num(round(n))} ${unit}`).join(" + "), value, count: rows.filter((row) => row[key] > 0).length };
}
/** Food that reached someone: sold on, bought from a neighbour, donated, or eaten as bowls. Compost is not counted. */
export const savedKg = (s) => round((s.impact?.soldKg || 0) + (s.impact?.boughtKg || 0) + (s.impact?.donatedKg || 0) + (s.bowlStats?.kg || 0));

const foods = (n) => `${n} food${n === 1 ? "" : "s"}`;
const LABEL = {
  expired: (r) => [`${num(r.left)} ${r.unit}`, "past its date"], risk: (r) => [`${num(r.left)} ${r.unit}`, "at risk"],
  extra: (r) => [`${num(r.left)} ${r.unit}`, r.left <= r.listed ? "on offer" : "too much"], short: (r) => [`${num(r.short)} ${r.unit}`, "short"],
  ok: () => ["Okay", ""], taken: () => ["Reserved", ""], unknown: () => ["Not known yet", ""],
};
function detail(r) {
  const have = `have ${num(r.qty)} ${r.unit}`;
  if (r.state === "expired") return `Time is up · ${have}`;
  const time = `${timeLeft(r.hours)} left`;
  if (r.state === "short") return `${time} · ${have}, sells ${num(r.daily)} ${r.unit} a day`;
  if (r.state === "taken") return `${time} · ${have}, a buyer is coming for it`;
  if (r.listed) return `${time} · ${have}, ${r.listed >= r.qty ? "all" : `${num(r.listed)} ${r.unit}`} on offer, no buyer yet`;
  if (!r.known) return r.left ? `${time} · ${have}, no sales recorded` : `${time} · ${have}, no sales recorded yet`;
  return `${time} · ${have}, will use ${num(r.used)} ${r.unit}`;
}
function row(r) {
  const [amount, word] = LABEL[r.state](r), all = r.qty + r.short;
  const part = (n, cls) => n > 0 ? `<i class="${cls}" style="flex-grow:${round(n / all * 100)}"></i>` : "";
  return `<li class="ol-row"><span class="ol-art">${foodArt(r.product, "bare", mood(r.hours))}</span><div class="ol-main"><p class="ol-top"><b>${esc(r.product)}</b><span class="ol-num ${r.state}"><b>${esc(amount)}</b>${word ? ` ${word}` : ""}</span></p>
    <p class="ol-sub">${esc(detail(r))}</p><div class="ol-bar" aria-hidden="true">${part(r.used, "used")}${part(r.unsure, "quiet")}${part(r.left, r.state === "expired" ? "gone" : "left")}${part(r.short, "short")}</div></div></li>`;
}
const tile = (label, value, note) => `<div><dt>${label}</dt><dd${value.length > 9 ? ' class="long"' : ""}>${esc(value)}</dd><small>${esc(note)}</small></div>`;

/** The panel. Numbers only, nothing to press. */
export function outlookPanel(s, { limit = 6, title = true } = {}) {
  const rows = outlook(s.inventory?.[s.bizId], s.listings);
  const over = addUp(rows, "left"), under = addUp(rows, "short"), net = s.impact?.net || 0, saved = savedKg(s);
  const first = rows.slice(0, limit), rest = rows.slice(limit), worry = rest.filter((r) => r.left || r.short).length;
  const soon = rows.filter((r) => r.left && r.hours > 0 && r.hours <= SOON_HOURS);
  return `<section class="outlook" aria-label="Stock forecast">${title ? `<h2>Stock forecast</h2>` : ""}
    <dl class="ol-tiles">${tile("Left over", over.text || "0 kg", over.count ? `${fmtINR(over.value)} at cost` : "Nothing at risk")}${tile("Running short", under.text || "0 kg", under.count ? `${foods(under.count)}, next 24 hours` : "Nothing short")}${tile("Saved so far", `${num(saved)} kg`, `${num(Math.round(net))} kg CO₂e after trips`)}</dl>
    ${rows.length ? `<p class="ol-key"><span><i class="used"></i>Will be used</span><span><i class="left"></i>Left over</span><span><i class="short"></i>Short</span>${rows.some((r) => r.unsure > 0) ? `<span><i class="quiet"></i>Not known yet</span>` : ""}</p>
    <ul class="ol-list">${first.map(row).join("")}</ul>
    ${rest.length ? `<p class="ol-foot">${[worry && `${worry} more with a gap`, rest.length - worry && `${rest.length - worry} more okay`].filter(Boolean).join(", ")}.</p>` : ""}
    <p class="ol-foot">${soon.length ? `<b>${foods(new Set(soon.map((r) => r.product.toLowerCase())).size)} at risk within ${SOON_HOURS} hours.</b> ` : ""}Each bar is all of that food. Worked out from your stock, sales and dates.</p>` : `<p class="ol-foot">Add your first food and its numbers appear here.</p>`}</section>`;
}

/** The same numbers, one tap away on every screen except Today, where they are already in view. */
export function outlookBubble(s) {
  const rows = outlook(s.inventory?.[s.bizId], s.listings), gaps = rows.filter((r) => r.left || r.short).length;
  if (!rows.length) return "";
  return `<button type="button" class="ol-bubble" id="outlook-btn" aria-haspopup="dialog" aria-label="Stock forecast: ${gaps ? `${foods(gaps)} with a gap` : "all okay"}">${icon("chart", 24)}${gaps ? `<b>${gaps}</b>` : ""}</button>`;
}
export function openOutlook(s) {
  openModal(`${modalHead("Stock forecast")}<div class="modal-body">${outlookPanel(s, { limit: 50, title: false })}</div>`);
}
