/* One food, everything you can do with it. Opens from the tank and from the stock list. */
import { foodArt, icon } from "./icons.js";
import { esc, fmtNum, clamp } from "./util.js";
import { mood, says, spareOf, timeLeft } from "./talk.js";
import { openModal, modalHead, closeModal } from "./ui.js";
import { openRegisterSale, saleProducts } from "./sale-form.js";
import { openStockMovement } from "./inventory-form.js";
import { selectors } from "./store.js";
import { openCook } from "./pages/bowls.js";

const num = (value) => fmtNum(value, value % 1 ? 2 : 0);
const canSell = (item) => saleProducts(selectors.enrichedInventory()).some((p) => p.product.trim().toLowerCase() === item.product.trim().toLowerCase() && p.unit === item.unit);
/** A full bar is a week or more. */
export const freshBar = (hours) => `<span class="fresh ${mood(hours)}" aria-hidden="true"><i style="width:${clamp(hours / 168 * 100, hours > 0 ? 4 : 100, 100)}%"></i></span>`;

/** The state a person acts on, in two or three words. */
export function tagFor(item) {
  if (item.shelfHours <= 0) return ["bad", "Past its date"];
  if (spareOf(item)) return ["spare", `${num(spareOf(item))} ${item.unit} spare`];
  if (item.shortage?.qty > 0) return ["short", `${num(item.shortage.qty)} ${item.unit} short`];
  return item.forecastAvailable ? ["ok", "Has plans"] : ["quiet", "No sales yet"];
}

export function openFoodSheet(id) {
  const item = selectors.enrichedInventory().find((i) => i.id === id);
  if (!item) return;
  const over = item.shelfHours <= 0, spare = spareOf(item), short = item.shortage?.qty > 0, free = Number(item.availableToList ?? item.qty) > 0, sell = !over && canSell(item);
  const enc = encodeURIComponent(item.id), rows = [];
  const add = (show, key, symbol, title, note, href = "") => { if (show) rows.push({ key, symbol, title, note, href }); };
  add(over, "composted", "leaf", "Compost it", "Keep it out of landfill");
  add(!over && spare > 0, "offer", "tag", `Offer ${num(spare)} ${item.unit}`, "To kitchens nearby", `#/app/surplus/new?item=${enc}`);
  add(!over && short, "near", "clipboard", "Check next door", `You will be ${num(item.shortage?.qty || 0)} ${item.unit} short`, "#/app/tomorrow");
  add(sell, "sale", "receipt", "Record a sale", "The forecast learns from it");
  add(!over && free && !spare, "offer", "tag", "Offer some", "To kitchens nearby", `#/app/surplus/new?item=${enc}`);
  add(!over && free, "bowls", "bowl", "Cook it into bowls", "For anyone hungry nearby");
  add(!over && free, "donated", "user", "Donate it", "While it is still good");
  add(!over && !sell, "pickup", "truck", "It is reserved", "See the pickup", "#/app/orders?sales=1");
  const [first, ...rest] = rows;
  const row = (r, cls) => r.href ? `<a class="${cls}" href="${r.href}" data-close>${icon(r.symbol, 20)}<span><b>${esc(r.title)}</b><small>${esc(r.note)}</small></span>${icon("chevronRight", 18)}</a>` : `<button type="button" class="${cls}" data-act="${r.key}">${icon(r.symbol, 20)}<span><b>${esc(r.title)}</b><small>${esc(r.note)}</small></span>${icon("chevronRight", 18)}</button>`;
  const modal = openModal(`<div class="food-top ${mood(item.shelfHours)}"><p class="mate-say">${esc(says(item))}</p>${foodArt(item.product, "bare", mood(item.shelfHours))}</div>${modalHead(esc(item.product))}
    <div class="modal-body"><dl class="trio"><div><dt>You have</dt><dd>${num(item.qty)} <small>${esc(item.unit)}</small></dd></div><div><dt>Time left</dt><dd>${over ? "None" : timeLeft(item.shelfHours).replace(/ (\w+)$/, " <small>$1</small>")}</dd></div><div><dt>${short ? "Short by" : "No plans"}</dt><dd>${item.forecastAvailable ? `${num(short ? item.shortage.qty : spare)} <small>${esc(item.unit)}</small>` : "?"}</dd></div></dl>
      ${freshBar(item.shelfHours)}
      <div class="acts">${first ? row(first, "act main") : ""}${rest.map((r) => row(r, "act")).join("")}<a class="act" href="#/app/inventory/${enc}" data-close>${icon("chart", 20)}<span><b>Forecast and details</b><small>Edit, use or restock this batch</small></span>${icon("chevronRight", 18)}</a></div></div>`);
  modal.classList.add("food-sheet");
  modal.querySelectorAll("[data-act]").forEach((button) => button.addEventListener("click", () => {
    closeModal();
    if (button.dataset.act === "sale") openRegisterSale(item); else if (button.dataset.act === "bowls") openCook(item.id); else openStockMovement(item, button.dataset.act);
  }));
}

export function foodRow(item) {
  const [tone, label] = tagFor(item);
  return `<button type="button" class="food-row" data-food="${esc(item.id)}" aria-haspopup="dialog"><span class="food-pic">${foodArt(item.product, "", mood(item.shelfHours))}</span>
    <span class="food-main"><b>${esc(item.product)}</b><small>${item.shelfHours > 0 ? `${timeLeft(item.shelfHours)} left` : "Time is up"}${item.reservedQty ? ` · ${num(item.reservedQty)} ${esc(item.unit)} reserved` : ""}</small>${freshBar(item.shelfHours)}</span>
    <span class="food-side"><b>${num(item.qty)} <small>${esc(item.unit)}</small></b><i class="tag ${tone}">${esc(label)}</i></span></button>`;
}
