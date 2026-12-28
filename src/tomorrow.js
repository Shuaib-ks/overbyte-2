/* Tomorrow's List: fill the next 24 hours of shopping from nearby kitchens before buying fresh. */
import { netRescue } from "./carbon.js";
export const NEARBY_KM = 25;
const round = (n) => Math.round(n * 100) / 100;
export const needKey = (product, unit) => `${String(product).trim().toLowerCase()}|${unit}`;

/** Forecast shortages, replaced by any quantity the kitchen has set itself. */
export function buildNeeds(inventory, saved = []) {
  const needs = new Map(), covered = new Map();
  for (const item of inventory) {
    const key = needKey(item.product, item.unit);
    if (item.shortage?.qty > 0) needs.set(key, { product: item.product, unit: item.unit, category: item.category, qty: item.shortage.qty, source: "forecast" });
    else if (item.forecastAvailable && item.shelfHours > 0) covered.set(key, { product: item.product, unit: item.unit });
  }
  for (const row of saved) {
    const key = needKey(row.product, row.unit);
    if (row.qty > 0) needs.set(key, { category: inventory.find((i) => needKey(i.product, i.unit) === key)?.category, ...row, source: "saved" });
    else needs.delete(key);
  }
  for (const key of needs.keys()) covered.delete(key);
  return { needs: [...needs.values()], covered: [...covered.values()] };
}

/** Nearest food first. Skips food that will not last the day and trips that emit more than they save. */
export function planList(needs, listings) {
  return needs.map((need) => {
    let left = need.qty, skipped = 0;
    const offers = [];
    const candidates = listings
      .filter((l) => !l.own && l.status === "Active" && l.qtyRemaining > 0 && l.shelfHours >= 24 && needKey(l.product, l.unit) === needKey(need.product, need.unit))
      .sort((a, b) => (a.dist ?? Infinity) - (b.dist ?? Infinity) || a.price - b.price);
    for (const listing of candidates) {
      if (left <= 0) break;
      const qty = round(Math.min(left, listing.qtyRemaining));
      if (qty < listing.minOrder && qty !== listing.qtyRemaining) continue;
      if (["pcs", "packs"].includes(listing.unit) && qty % 1) continue;
      const carbon = netRescue({ ...listing, qty, distanceKm: listing.dist });
      if (listing.dist > NEARBY_KM || (carbon?.net != null && carbon.net <= 0)) { skipped++; continue; }
      offers.push({ listing, qty, carbon });
      left = round(left - qty);
    }
    return { need, offers, skipped, nearby: round(need.qty - left), fresh: left };
  });
}
