/* Food carbon estimates shared by the server and the browser.
   Food: global averages, kg CO2e per kg of product, Poore & Nemecek (2018) via Our World in Data:
   https://ourworldindata.org/grapher/ghg-per-kg-poore
   Pickup: average diesel van up to 3.5 t, UK Government conversion factors 2025, about 0.25 kg CO2e/km.
   These are not measurements of a particular farm, kitchen or vehicle. Unknown foods return null, never a guess. */
export const VAN_KG_PER_KM = 0.25;
// Straight-line distance understates road distance; this allowance is our own assumption.
export const ROAD_FACTOR = 1.3;
const round = (n) => Math.round(n * 100) / 100;

// First match wins, so specific names come before general ones.
const PRODUCTS = [
  [/\b(coconut|almond|oat|cashew) milk\b/, null, null],
  [/\bsoy(a)? milk\b/, 0.98, "Soy milk"],
  [/\b(mutton|lamb|goat)\b/, 39.72, "Lamb & mutton"],
  [/\b(beef|buffalo)\b/, 33.3, "Beef (dairy herd)"],
  [/\b(chicken|poultry|turkey|duck)\b/, 9.87, "Poultry meat"],
  [/\b(pork|bacon|ham)\b/, 12.31, "Pig meat"],
  [/\b(prawns?|shrimps?)\b/, 26.87, "Prawns (farmed)"],
  [/\b(fish|tuna|salmon|sardines?|mackerel|tilapia)\b/, 13.63, "Fish (farmed)"],
  [/\beggs?\b/, 4.67, "Eggs"],
  [/\b(cheese|paneer)\b/, 23.88, "Cheese"],
  [/\btofu\b/, 3.16, "Tofu"],
  [/\b(milk|curd|yogh?urt)\b/, 3.15, "Milk"],
  [/\brice\b/, 4.45, "Rice"],
  [/\btomato(es)?\b/, 2.09, "Tomatoes"],
  [/\bpotato(es)?\b/, 0.46, "Potatoes"],
  [/\b(onions?|leeks?)\b/, 0.5, "Onions & leeks"],
  [/\b(carrots?|beetroots?|radish(es)?)\b/, 0.43, "Root vegetables"],
  [/\b(cabbages?|cauliflowers?|broccoli)\b/, 0.51, "Brassicas"],
  [/\b(cassava|tapioca)\b/, 1.32, "Cassava"],
  [/\b(strawberr(y|ies)|grapes?|berr(y|ies))\b/, 1.53, "Berries & grapes"],
  [/\bbananas?\b/, 0.86, "Bananas"],
  [/\bapples?\b/, 0.43, "Apples"],
  [/\b(oranges?|lemons?|limes?)\b/, 0.39, "Citrus fruit"],
  [/\bpeas\b/, 0.98, "Peas"],
  [/\b(dal|lentils?|chickpeas?|chana)\b/, 1.79, "Other pulses"],
  [/\b(bread|buns?|croissants?|chapat(h)?is?|wheat|atta)\b/, 1.57, "Wheat & rye"],
];
// Where a category holds several foods, the lowest-carbon sensible match avoids over-claiming.
const CATEGORIES = {
  Produce: [0.53, "Other vegetables"], Vegetables: [0.53, "Other vegetables"], Fruits: [1.05, "Other fruit"],
  "Meat & Poultry": [9.87, "Poultry meat"], Seafood: [13.63, "Fish (farmed)"], Dairy: [3.15, "Milk"], Bakery: [1.57, "Wheat & rye"],
};
const TO_KG = { kg: 1, g: 0.001, L: 1, ml: 0.001 };

export function footprint({ product, category }) {
  const name = String(product || "").toLowerCase();
  const found = PRODUCTS.find(([pattern]) => pattern.test(name));
  if (found) return found[1] == null ? null : { perKg: found[1], basis: found[2] };
  const fallback = Object.hasOwn(CATEGORIES, category) ? CATEGORIES[category] : null;
  return fallback ? { perKg: fallback[0], basis: fallback[1] } : null;
}
/** Litres are treated as kilograms. Pieces and packs have no known weight. */
export const toKg = (qty, unit) => Object.hasOwn(TO_KG, unit) ? qty * TO_KG[unit] : null;

export function foodCarbon({ product, category, unit, qty }) {
  const factor = footprint({ product, category }), kg = toKg(qty, unit);
  return factor && kg != null ? round(kg * factor.perKg) : null;
}
export const tripCarbon = (distanceKm) =>
  distanceKm == null || !Number.isFinite(Number(distanceKm)) ? null : round(Number(distanceKm) * 2 * ROAD_FACTOR * VAN_KG_PER_KM);

/** Does collecting this food save more than the return trip emits? */
export function netRescue({ product, category, unit, qty, distanceKm }) {
  const food = foodCarbon({ product, category, unit, qty });
  if (food == null) return null;
  const trip = tripCarbon(distanceKm);
  return {
    food, trip, net: trip == null ? null : round(food - trip), basis: footprint({ product, category }).basis,
    breakEvenKg: trip == null ? null : round(trip / footprint({ product, category }).perKg),
  };
}
