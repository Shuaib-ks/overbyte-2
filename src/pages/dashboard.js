/* Inventory health, current alerts and actual business activity. */
import { icon, foodArt } from "../icons.js";
import { ringGauge, sparkline, barChart } from "../charts.js";
import { fmtINR, fmtNum as formatNumber, esc, agoFromMins, RISK_META } from "../util.js";
import { selectors, actions, store } from "../store.js";
import { metricCard, riskPill, statusBadge, aiHeader, aiRec, toast, confirmDialog, emptyState } from "../ui.js";
import { openAddInventory, openStockMovement } from "../inventory-form.js";
import { mood, says, spareOf } from "../talk.js";
import { tank, mountTank } from "../tank.js";
import { openFoodSheet } from "../food-sheet.js";
import { nextSteps } from "../guide.js";
import { outlookPanel } from "../outlook.js";
import { stepButton } from "../steps.js";
import { spark, nextSpark, litres } from "../spark.js";
import { askTomato } from "../helper.js";
import { carbonAtRisk } from "./impact.js";
import { pictureCard, shareSpark } from "./picture.js";
import { openSalePicker, openRegisterSale, saleProducts } from "../sale-form.js";
const fmtNum = (value, decimals) => formatNumber(value, decimals ?? (Number.isInteger(Number(value)) ? 0 : 2));

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
const shelf = hours => hours <= 0 ? "Expired" : hours >= 48 ? `${fmtNum(hours / 24, 1)}d` : `${fmtNum(hours, 1)}h`;
const quantity = (value, unit) => `${fmtNum(value || 0)} ${esc(unit || "")}`;
const range = (values, unit) => Array.isArray(values) ? `${fmtNum(values[0])}–${fmtNum(values[1])} ${esc(unit)}` : values && typeof values === "object" ? quantity(values.mid, unit) : quantity(values, unit);
const alertRisk = alert => alert.wasteProb >= 55 ? "high" : alert.wasteProb >= 30 ? "medium" : "low";

/* The next step on top, the whole kitchen underneath. */
function home(biz, inventory, steps) {
  const [step, ...rest] = steps;
  return `<div class="home"><section class="now" aria-label="Your next step"><p class="hello">${greeting()}, ${esc(biz?.name || "your kitchen")}</p>
      <h1>${step ? esc(step.title) : "All good. Go and cook."}</h1><p class="why">${step ? esc(step.why) : "Nothing is about to be wasted and nothing is running short."}</p>
      ${step ? stepButton(step) : `<a class="btn btn-primary btn-lg" href="#/app/tomorrow">See tomorrow’s list ${icon("arrowRight", 16)}</a>`}</section>
    ${tank(inventory)}
    <div class="after"><div class="quick"><button class="qa-btn primary" id="qa-sale">${icon("receipt", 18)}Register Sale</button><button class="qa-btn" id="qa-add">${icon("plus", 18)}Add stock</button><a class="qa-btn" href="#/app/surplus/new">${icon("tag", 18)}Offer food</a><a class="qa-btn" href="#/app/bowls">${icon("bowl", 18)}Cook bowls</a></div>
    ${rest.length ? `<h2 class="sec-title">After that</h2><div class="rows">${rest.slice(0, 3).map((next) => {
      const inner = `<span class="art">${next.product ? foodArt(next.product, "bare", "calm") : icon("mapPin", 26)}</span><span class="flex-1"><b>${esc(next.title)}</b><small>${esc(next.label)}</small></span>${icon("chevronRight", 20)}`;
      return next.href ? `<a class="row-link" href="${next.href}">${inner}</a>` : `<button type="button" class="row-link" data-do="${next.action}">${inner}</button>`;
    }).join("")}</div>` : ""}</div>
    ${outlookPanel(store.get())}</div>`;
}

/* One true number, one what-if, and somewhere to think it through. */
function sparkCard() {
  const s = spark();
  return `<section class="spark-card" aria-label="Did you know"><div class="flex-1" aria-live="polite"><p class="spark-kicker">Did you know?</p><p class="spark-fact">Save ${esc(s.amount)}, save <b>${litres(s)} litres</b> of water.</p><p class="spark-idea">${esc(s.idea)}</p></div>
    <div class="row gap-8 wrap"><button class="btn btn-primary" id="spark-ask">Brainstorm it</button><button class="btn btn-ghost btn-icon" id="spark-share" aria-label="Share this idea">${icon("share", 19)}</button><button class="btn btn-ghost" id="spark-next">Another one</button></div></section>`;
}

/* Everyone on the shelf, most worried first, each with the one action that suits it. */
function shelfTalk(inventory, sellable) {
  if (!inventory.length) return "";
  const rows = [...inventory].filter((i) => i.qty > 0).sort((a, b) => a.shelfHours - b.shelfHours);
  const act = (item) => {
    if (item.shelfHours <= 0) return `<button class="btn btn-secondary" data-compost="${esc(item.id)}">Compost it</button>`;
    if (spareOf(item)) return `<a class="btn btn-primary" href="#/app/surplus/new?item=${encodeURIComponent(item.id)}">Offer ${fmtNum(spareOf(item), spareOf(item) % 1 ? 2 : 0)} ${esc(item.unit)}</a>`;
    if (item.shortage?.qty > 0) return `<a class="btn btn-secondary" href="#/app/tomorrow">Check next door</a>`;
    return sellable.some((p) => p.product.trim().toLowerCase() === item.product.trim().toLowerCase() && p.unit === item.unit) ? `<button class="btn btn-secondary" data-sale="${esc(item.id)}" aria-label="Record a sale of ${esc(item.product)}">Record a sale</button>` : `<a class="btn btn-secondary" href="#/app/orders?sales=1">Reserved. See pickup</a>`;
  };
  return `<h2 class="sec-title">What your food is saying</h2><div class="shelf">${rows.slice(0, 8).map((item) => `<article class="mate"><p class="mate-say">${esc(says(item))}</p><div class="mate-art">${foodArt(item.product, "bare", mood(item.shelfHours))}</div>
      <div class="mate-info"><a href="#/app/inventory/${encodeURIComponent(item.id)}">${esc(item.product)}</a><span>${quantity(item.qty, item.unit)}</span></div>${act(item)}</article>`).join("")}</div>
    ${rows.length > 8 ? `<p style="margin-top:14px"><a class="btn btn-ghost" href="#/app/inventory">See all ${rows.length} foods ${icon("arrowRight", 15)}</a></p>` : ""}`;
}

function alertItem(alert) {
  const shortage = alert.kind === "shortage";
  const suggestions = store.get().settings.listingSuggestions !== false;
  const expired = alert.kind === "expiry" || alert.shelfHours <= 0;
  const risk = alertRisk(alert);
  const itemLink = `#/app/inventory/${encodeURIComponent(alert.item || alert.itemId || alert.inventoryItemId || "")}`;
  const recommendation = expired ? "This batch has expired and cannot be sold or donated. Compost it to keep it out of landfill."
    : shortage ? `You may need <b>${quantity(alert.shortage, alert.unit)}</b> more ${esc(alert.product)}. Check nearby kitchens before buying fresh.`
    : !suggestions ? "Surplus risk detected. Review your stock and demand. Listing suggestions are off in Settings." : `Review a surplus listing for <b>${range(alert.surplus, alert.unit)}</b> of ${esc(alert.product)}. You control the final quantity and price.`;
  return `<div class="ai-alert-item" data-alert="${esc(alert.id)}">
    <div class="a-art">${foodArt(alert.product)}</div>
    <div class="flex-1" style="min-width:0"><div class="a-title">${esc(alert.product)} ${riskPill(expired ? "high" : shortage ? "medium" : risk)}<span class="badge badge-neutral">${expired ? "EXPIRED" : shortage ? "SHORTAGE" : "SURPLUS"}</span></div>
      <div class="a-meta">
        <span class="am">Current stock <b>${quantity(alert.stock ?? alert.qty, alert.unit)}</b></span>
        ${expired ? "" : `<span class="am">Expected demand <b>${range(alert.expectedDemand ?? alert.demand, alert.unit)}</b></span>`}
        ${shortage ? `<span class="am">Projected shortage <b style="color:var(--warning)">${quantity(alert.shortage, alert.unit)}</b></span><span class="am">Expected <b>${esc(alert.byLabel || "In the next demand window")}</b></span>` : `<span class="am">Expiry <b>${shelf(alert.shelfHours)}</b></span>${alert.wasteProb != null ? `<span class="am">Risk score <b style="color:${RISK_META[risk].color}">${alert.wasteProb}/100</b></span>` : ""}`}
      </div>${aiRec(recommendation)}
    </div><div class="a-actions">
      ${expired ? `<a class="btn btn-secondary btn-sm" href="${itemLink}">Review Batch</a>` : shortage ? `<a class="btn btn-primary btn-sm" href="#/app/tomorrow">${icon("search", 13)}Check nearby first</a>` : !suggestions ? `<a class="btn btn-secondary btn-sm" href="${itemLink}">Review Batch</a>` : `<a class="btn btn-primary btn-sm" href="#/app/surplus/new?alert=${encodeURIComponent(alert.id)}">${icon("tag", 13)}Review Listing</a>`}
      <button class="btn btn-ghost btn-sm" data-dismiss="${esc(alert.id)}">Dismiss</button>
    </div></div>`;
}

function commandCenter(alerts, inventory) {
  const ready = inventory.filter(item => item.forecastAvailable).length;
  return `<div class="card ai-panel" style="padding:0">
    <div class="card-head" style="padding:18px 20px 14px"><div class="row gap-10">${aiHeader("Alerts")}</div><span class="badge badge-violet">${alerts.length} alert${alerts.length === 1 ? "" : "s"} to review</span></div>
    <div class="row gap-8" style="padding:0 20px 12px;color:var(--text-muted);font-size:12px"><span class="pulse-dot"></span>${ready} of ${inventory.length} batches have a demand forecast · rule-based estimates</div>
    <div class="col gap-10" style="padding:4px 20px 20px">${alerts.length ? alerts.map(alertItem).join("") : emptyState({ icon: inventory.length ? "checkCircle" : "package", title: !inventory.length ? "Connect your first inventory batch" : ready < inventory.length ? "Add demand data to see more" : "No alerts to review", sub: !inventory.length ? "Add stock and expected daily use. OverByte will calculate surplus, expiry risk and supply gaps." : ready < inventory.length ? "Set expected daily use or record consumption on each batch to enable forecasting." : "Your current inventory and demand do not require a new action.", action: !inventory.length ? `<button class="btn btn-primary btn-sm" id="cc-add">Add Inventory</button>` : ready < inventory.length ? `<a class="btn btn-secondary btn-sm" href="#/app/inventory">Review inventory</a>` : "" })}</div>
  </div>`;
}

function watchlist(inventory) {
  const rows = [...inventory].sort((a, b) => (b.risk?.probability ?? -1) - (a.risk?.probability ?? -1)).slice(0, 5);
  const available = saleProducts(inventory);
  return `<div class="card" style="padding:0"><div class="card-head"><span class="card-title">Inventory watchlist</span><a class="btn btn-ghost btn-sm" href="#/app/inventory">All stock ${icon("arrowRight", 13)}</a></div>
    ${!rows.length ? emptyState({ icon: "package", title: "No inventory yet", sub: "Your highest-priority batches will appear here." }) : `<div style="overflow-x:auto;padding:14px 8px 8px"><table class="tbl" style="min-width:640px"><thead><tr><th>Product</th><th class="td-right">Stock</th><th class="td-right">Demand to expiry</th><th class="td-right">Expiry</th><th>Status</th></tr></thead><tbody>${rows.map(item => `<tr class="clickable" data-go="#/app/inventory/${encodeURIComponent(item.id)}">
      <td><div class="prod"><span class="p-art">${foodArt(item.product)}</span><div><a class="p-name" href="#/app/inventory/${encodeURIComponent(item.id)}">${esc(item.product)}</a><div class="p-sub">${esc(item.category)}</div></div></div></td>
      <td class="td-right num">${quantity(item.qty, item.unit)}</td><td class="td-right num">${item.forecastAvailable ? quantity(item.demand, item.unit) : "—"}</td><td class="td-right num">${shelf(item.shelfHours)}</td>
      <td>${item.shelfHours <= 0 ? statusBadge("Expired") : !item.forecastAvailable ? statusBadge("Needs demand data") : item.shortage ? statusBadge("Shortage") : riskPill(item.risk.risk)}
      ${available.some(product => product.product.trim().toLowerCase() === item.product.trim().toLowerCase() && product.unit === item.unit) ? `<button type="button" class="btn btn-ghost btn-sm" data-sale="${esc(item.id)}" aria-label="Register sale of ${esc(item.product)}" style="margin-left:8px">${icon("receipt", 13)}Sell</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`}</div>`;
}

function activityFeed(s) {
  const feed = selectors.notificationsFor(s).slice(0, 6);
  return `<div class="card" style="padding:20px 20px 8px"><div class="row-between" style="margin-bottom:10px"><span class="card-title">Recent activity</span><a class="btn btn-ghost btn-sm" href="#/app/notifications">View all</a></div>
    ${feed.length ? feed.map(notification => `<div class="feed-item"><span class="f-dot" style="background:${notification.kind === "AI ALERT" ? "var(--primary)" : notification.kind === "SHORTAGE" ? "var(--warning)" : notification.kind === "ORDER" ? "var(--success)" : "var(--info)"}"></span><div class="flex-1" style="min-width:0"><div class="f-title truncate">${esc(notification.title)}</div><div class="f-sub">${esc(notification.kind === "AI ALERT" ? "Alert" : notification.kind[0] + notification.kind.slice(1).toLowerCase())}</div></div><span class="f-time">${agoFromMins(notification.createdAt ? Math.max(0, (Date.now() - new Date(notification.createdAt).getTime()) / 60000) : notification.mins || 0)}</span></div>`).join("") : emptyState({ icon: "bell", title: "Ready for your first update", sub: "Inventory changes, marketplace activity and orders will appear here." })}</div>`;
}

export function render() {
  const s = store.get();
  const biz = selectors.biz(s);
  const inventory = selectors.enrichedInventory(s);
  const alerts = selectors.pendingAlerts(s);
  const analytics = s.analytics?.[s.bizId] || {};
  const known = inventory.filter(item => item.risk?.probability != null);
  const safeValue = known.filter(item => item.risk.risk === "low" && !item.shortage && item.shelfHours > 0).reduce((sum, item) => sum + item.value, 0);
  const atRisk = known.filter(item => item.risk.risk !== "low").reduce((sum, item) => sum + item.value, 0);
  const predictedSurplus = inventory.filter(item => item.forecastAvailable && item.shelfHours > 0).reduce((sum, item) => sum + (item.surplus?.mid || 0) * item.cost, 0);
  const lastRisk = Array.isArray(analytics.wasteRisk) ? analytics.wasteRisk.at(-1) : analytics.wasteRisk;
  const wasteRisk = known.length ? lastRisk ?? Math.round(known.reduce((sum, item) => sum + item.risk.probability, 0) / known.length) : null;
  const counts = Object.fromEntries(["high", "medium", "low"].map(risk => [risk, known.filter(item => item.risk.risk === risk).length]));
  const impact = s.impact || {};
  const carbonRisk = carbonAtRisk(inventory).reduce((sum, row) => sum + row.carbon, 0);
  const created = analytics.created || [];
  const sold = analytics.sold || [];
  return `${home(biz, inventory, nextSteps(s))}
    ${shelfTalk(inventory, saleProducts(inventory))}
    <div id="spark">${sparkCard()}</div>
    ${pictureCard(impact)}
    <a class="card card-hover row gap-20 wrap" href="#/app/impact" style="margin-top:28px;padding:20px 24px;color:inherit">
      <span style="color:var(--success)">${icon("leaf", 26)}</span>
      <span class="flex-1" style="min-width:160px"><b style="display:block;font-size:26px;letter-spacing:-.03em;color:${(impact.net || 0) >= 0 ? "var(--success)" : "var(--danger)"}">${fmtNum(impact.net || 0, 0)} kg CO₂e saved</b><span class="t-sm secondary">after counting every pickup trip</span></span>
      <span class="flex-1" style="min-width:160px"><b style="display:block;font-size:26px;letter-spacing:-.03em">${fmtNum(carbonRisk, 0)} kg CO₂e at risk</b><span class="t-sm secondary">in food likely to be left over</span></span>
      <span class="row gap-6" style="color:var(--primary);font-weight:620">See where it went ${icon("arrowRight", 15)}</span></a>
    <details class="fold" data-keep="numbers"><summary>All the numbers</summary>
    <div class="dash-grid" style="margin:4px 0 24px">
      <div class="span-8 dashboard-metrics stagger">
        ${metricCard({ label: "Total inventory", value: fmtINR(selectors.totalInventoryValue(s)), foot: "at purchase cost", spark: analytics.invValue?.length > 1 ? sparkline(analytics.invValue, "#1f7a4d", 96, 28) : "", icon: "package" })}
        ${metricCard({ label: "Safe inventory", value: fmtINR(safeValue), foot: "forecast available · low risk", icon: "checkCircle" })}
        ${metricCard({ label: "At-risk inventory", value: fmtINR(atRisk), foot: "batches requiring attention", icon: "flame", accent: "var(--warning)" })}
        ${metricCard({ label: "Predicted surplus", value: fmtINR(predictedSurplus), foot: "projected remaining stock at cost", icon: "sparkles", accent: "var(--primary-strong)" })}
      </div><div class="card span-4 risk-block card-hover"><div style="position:relative">
        ${ringGauge({ value: wasteRisk || 0, size: 132, stroke: 10, color: wasteRisk > 30 ? "#d98a2b" : "#1f7a4d", sub: "risk score", showValue: wasteRisk != null })}${wasteRisk == null ? `<span class="t-num-lg" style="position:absolute;left:50%;top:37%;transform:translateX(-50%);color:var(--text-muted)">—</span>` : ""}
      </div><div class="risk-legend"><div class="row gap-8"><span class="t-xs muted">${known.length ? `${known.length} batches assessed` : "Awaiting inventory and demand"}</span></div>
        ${["high", "medium", "low"].map(risk => `<div class="rl-row"><span class="sq" style="background:${RISK_META[risk].color}"></span>${risk === "low" ? "Low risk" : risk === "high" ? "High risk" : "Medium risk"}<span class="rl-val">${counts[risk]} items</span></div>`).join("")}
        <div class="t-xs muted" style="line-height:1.5">${inventory.length - known.length} batches need demand data. Rule-based risk scores reflect current inventory and expiry.</div>
      </div></div><div class="span-12">${commandCenter(alerts, inventory)}</div><div class="span-7">${watchlist(inventory)}</div><div class="span-5">${activityFeed(s)}</div>
      <div class="span-12"><div class="card chart-card"><div class="ch-head"><div><div class="card-title">Surplus activity</div><div class="t-xs muted" style="margin-top:3px">Published listings and handed-over sales · last 14 days</div></div><div class="chart-legend"><span><i style="background:#1f7a4d"></i>Listings</span><span><i style="background:#d98a2b"></i>Sales</span></div></div>
        ${created.some(value => value > 0) || sold.some(value => value > 0) ? barChart({ height: 190, seriesNames: ["Listings", "Sales"], colors: ["#1f7a4d", "#d98a2b"], data: created.map((count, index) => ({ label: esc(analytics.labels?.[index] || ""), values: [count, sold[index] || 0] })) }) : emptyState({ icon: "trending", title: "Your surplus activity will appear here", sub: "Publish a listing and complete a sale to start tracking value recovered." })}
      </div></div></div></details>`;
}

export function init(root) {
  mountTank(root, { onTap: openFoodSheet, onLift: id => { location.hash = `#/app/surplus/new?item=${encodeURIComponent(id)}`; } });
  root.querySelector("#qa-sale")?.addEventListener("click", openSalePicker);
  root.querySelector("#spark")?.addEventListener("click", (event) => {
    if (event.target.closest("#spark-ask")) askTomato(`Brainstorm with me on wasting less ${spark().food.toLowerCase()}. ${spark().idea}`);
    if (event.target.closest("#spark-share")) shareSpark();
    if (event.target.closest("#spark-next")) { nextSpark(); root.querySelector("#spark").innerHTML = sparkCard(); root.querySelector("#spark-next").focus(); }
  });
  root.querySelectorAll("[data-sale]").forEach(button => button.addEventListener("click", () => {
    const item = selectors.enrichedInventory().find(item => item.id === button.dataset.sale);
    if (item) openRegisterSale(item);
  }));
  root.querySelectorAll("[data-compost]").forEach(button => button.addEventListener("click", () => {
    const item = selectors.enrichedInventory().find(item => item.id === button.dataset.compost);
    if (item) openStockMovement(item, "composted");
  }));
  root.querySelector("#qa-add")?.addEventListener("click", openAddInventory);
  root.querySelector("#cc-add")?.addEventListener("click", openAddInventory);
  root.querySelectorAll("[data-go]").forEach(row => row.addEventListener("click", event => { if (!event.target.closest("a,button")) location.hash = row.dataset.go; }));
  root.querySelectorAll("[data-dismiss]").forEach(button => button.addEventListener("click", () => {
    const alert = store.get().alerts.find(item => item.id === button.dataset.dismiss);
    if (!alert) return;
    confirmDialog({ title: "Dismiss this alert?", body: `Dismiss the current alert for <b>${esc(alert.product)}</b>. Inventory tracking continues.`, confirmLabel: "Dismiss", onConfirm: async () => {
      try { await actions.dismissAlert(alert.id); toast("Alert dismissed", `${esc(alert.product)} alert dismissed.`, "info"); }
      catch (error) { toast("Unable to dismiss alert", esc(error.message || "Please try again."), "error"); }
    } });
  }));
}
