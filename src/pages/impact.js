/* Net Zero Impact: food carbon kept in use, minus the pickup trips needed to do it. */
import { icon, foodArt } from "../icons.js";
import { ringGauge } from "../charts.js";
import { fmtNum, esc } from "../util.js";
import { store, selectors } from "../store.js";
import { pageHead, emptyState } from "../ui.js";
import { foodCarbon, VAN_KG_PER_KM, ROAD_FACTOR } from "../carbon.js";
import { openStockMovement } from "../inventory-form.js";

const num = (value) => fmtNum(value, Math.abs(value) < 100 && value % 1 ? 1 : 0);

/** Batches whose projected leftover (or whole expired stock) would waste the most carbon. */
export function carbonAtRisk(inventory) {
  return inventory.map((item) => {
    const expired = item.shelfHours <= 0;
    const qty = expired ? item.qty : Math.min(item.surplus?.mid || 0, item.availableToList ?? item.qty);
    return { item, expired, qty, carbon: qty > 0 ? foodCarbon({ ...item, qty }) : null };
  }).filter((row) => row.carbon >= 0.5).sort((a, b) => b.carbon - a.carbon);
}

function route(label, detail, kg, max, color, symbol) {
  return `<div style="padding:12px 0;border-top:1px solid var(--border)"><div class="row-between gap-10"><div class="row gap-10"><span style="color:${color}">${icon(symbol, 16)}</span><div><b class="t-sm">${label}</b><div class="t-xs secondary" style="margin-top:2px">${detail}</div></div></div><span class="num">${num(kg)} kg</span></div>
    <div class="progress" style="margin-top:10px"><i style="width:${max ? kg / max * 100 : 0}%;background:${color}"></i></div></div>`;
}

export function render() {
  const s = store.get(), impact = s.impact || {};
  const risk = carbonAtRisk(selectors.enrichedInventory(s));
  const max = Math.max(impact.soldKg, impact.donatedKg, impact.compostedKg, impact.landfillKg, 0);
  const active = impact.food > 0 || max > 0 || impact.boughtKg > 0;
  const top = impact.topProducts || [], topMax = Math.max(1, ...top.map((row) => row[1]));
  const good = impact.net >= 0;
  return `${pageHead("Net zero", "What you saved, after counting every trip.")}
    <div class="dash-grid">
      <section class="span-8 card card-pad" aria-label="Net carbon result" style="border-color:color-mix(in srgb,var(--success) 35%,transparent)">
        <div class="t-cap">Net carbon saved · all time</div>
        <div style="font:640 clamp(38px,6vw,60px)/1.1 var(--font-sans);letter-spacing:-.05em;margin-top:10px;color:${good ? "var(--success)" : "var(--danger)"}">${num(impact.net || 0)} <span style="font-size:.38em;letter-spacing:0">kg CO₂e</span></div>
        <div class="row wrap" style="gap:14px;margin-top:20px;font-size:14px"><span class="row gap-6">${icon("leaf", 14)} Food kept in use <b class="num">${num(impact.food || 0)} kg</b></span><b aria-hidden="true">−</b><span class="row gap-6">${icon("truck", 14)} Pickup travel <b class="num">${num(impact.trips || 0)} kg</b></span></div>
        <p class="t-sm secondary" style="margin-top:16px;line-height:1.6">${!active ? "Your result appears after a surplus order is handed over or food is donated." : good ? `About the same as the emissions from driving a diesel van ${fmtNum(impact.net / VAN_KG_PER_KM)} km.` : "Pickup travel has emitted more than the food saved. Choose closer or larger pickups."}${impact.unknownTrips ? ` <b style="color:var(--warning)">Travel is missing for ${impact.unknownTrips} order${impact.unknownTrips === 1 ? "" : "s"}</b>; both businesses need map coordinates in Settings.` : ""}</p>
      </section>
      <section class="span-4 card card-pad" aria-label="Landfill diversion" style="display:grid;place-items:center;text-align:center">
        ${impact.divertedPct == null ? emptyState({ icon: "leaf", title: "No surplus handled yet", sub: "Sell, donate or compost to start your zero-waste score." }) : `<div>${ringGauge({ value: impact.divertedPct, size: 140, stroke: 11, color: "#1f7a4d", sub: "kept out of landfill" })}<p class="t-sm secondary" style="margin-top:10px">of surplus kept out of landfill</p></div>`}
      </section>
      <section class="span-6 card card-pad"><h2 class="card-title" style="margin-bottom:12px">Where your surplus went</h2>
        ${route("1. Sold to another business", "Best: replaces food they would buy fresh", impact.soldKg || 0, max, "var(--success)", "bag")}
        ${route("2. Donated", "Feeds people while it is still safe", impact.donatedKg || 0, max, "var(--accent)", "user")}
        ${route("3. Composted", "Avoids landfill, but the food is still lost", impact.compostedKg || 0, max, "var(--warning)", "refresh")}
        ${route("4. Sent to landfill", "Last resort", impact.landfillKg || 0, max, "var(--danger)", "trash")}
        ${impact.boughtKg ? `<p class="t-sm secondary" style="padding-top:14px;border-top:1px solid var(--border)">You also rescued <b class="num">${num(impact.boughtKg)} kg</b> by buying surplus from others.</p>` : ""}
      </section>
      <section class="span-6 card card-pad"><h2 class="card-title">Carbon at risk now</h2><p class="t-xs secondary" style="margin:4px 0 12px">Food likely to be left over, ranked by the carbon that would be wasted</p>
        ${risk.length ? risk.slice(0, 5).map(({ item, qty, carbon, expired }) => `<div class="row gap-12 wrap" style="padding:12px 0;border-top:1px solid var(--border)"><span style="width:38px;height:38px;border-radius:9px;overflow:hidden;flex:none">${foodArt(item.product, "", expired ? "gone" : "worried")}</span><div class="flex-1" style="min-width:130px"><b class="t-sm">${esc(item.product)}</b><div class="t-xs secondary">${num(qty)} ${esc(item.unit)} ${expired ? "expired" : "may be left"} · <b class="num" style="color:var(--warning)">${num(carbon)} kg CO₂e</b></div></div>
          ${expired ? `<button class="btn btn-secondary btn-sm" data-route="composted" data-item="${esc(item.id)}">Compost</button>` : `<a class="btn btn-primary btn-sm" href="#/app/surplus/new?item=${encodeURIComponent(item.id)}">Sell</a><button class="btn btn-secondary btn-sm" data-route="donated" data-item="${esc(item.id)}">Donate</button>`}</div>`).join("") : emptyState({ icon: "checkCircle", title: "Nothing at risk", sub: "No measurable leftover food is projected right now." })}
      </section>
      ${top.length ? `<section class="span-6 card card-pad"><h2 class="card-title" style="margin-bottom:12px">Biggest carbon savers</h2>${top.map(([product, value]) => `<div class="hbar-row"><span class="hb-label truncate">${esc(product)}</span><span class="hb-track"><i style="width:${value / topMax * 100}%;background:var(--success)"></i></span><span class="hb-val">${num(value)} kg</span></div>`).join("")}</section>` : ""}
      <section class="${top.length ? "span-6" : "span-12"} card card-pad"><h2 class="card-title">How this is calculated</h2>
        <ul class="t-sm secondary" style="margin:12px 0 0;padding-left:18px;line-height:1.7">
          <li>Food uses global average emissions per kg from <a href="https://ourworldindata.org/grapher/ghg-per-kg-poore" target="_blank" rel="noopener" style="color:var(--primary-strong)">Poore &amp; Nemecek (2018)</a>, not Kerala-specific measurements.</li>
          <li>Savings assume rescued food replaces food that would have been produced. Compost claims no saving.</li>
          <li>Pickup is a return trip in a diesel van: ${VAN_KG_PER_KM} kg CO₂e per km, with ${Math.round((ROAD_FACTOR - 1) * 100)}% added to straight-line distance. Donation trips are not included.</li>
          <li>Buyer and seller see the same order's saving, so do not add their totals together.</li>
          ${impact.unmeasured ? `<li><b>${impact.unmeasured} record${impact.unmeasured === 1 ? " was" : "s were"} left out</b> because the weight or food type is unknown.</li>` : ""}
        </ul></section>
    </div>`;
}

export function init(root) {
  root.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => {
    const item = selectors.enrichedInventory().find((row) => row.id === button.dataset.item);
    if (item) openStockMovement(item, button.dataset.route);
  }));
}
