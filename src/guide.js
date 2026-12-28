/* The next best step for this business, worked out from its real records. Most urgent first. */
import { buildNeeds, planList } from "./tomorrow.js";
import { spareOf, timeLeft } from "./talk.js";

const n = (value) => String(Math.round(value * 100) / 100);
const enc = encodeURIComponent;

export function nextSteps(s) {
  const steps = [], add = (step) => steps.push(step);
  const biz = (s.businesses || []).find((b) => b.id === s.bizId);
  const inventory = s.inventory?.[s.bizId] || [], orders = s.orders || [], alerts = (s.alerts || []).filter((a) => a.status === "pending");
  if (!biz) return steps;

  for (const o of orders.filter((o) => o.seller === s.bizId)) {
    const what = `${n(o.qty)} ${o.unit} ${o.product}`;
    if (o.status === "Ready for pickup" && o.pickupStage === "Arrived") add({ id: `hand-${o.id}`, product: o.product, title: "Your buyer is at the door", why: `Ask for their 4-digit code, then hand over ${what}.`, label: "Enter the code", href: "#/app/orders?sales=1" });
    else if (o.status === "Ready for pickup") add({ id: `pack-${o.id}`, product: o.product, title: `Pack ${what}`, why: o.pickupStage ? "Your buyer is on the way." : "A kitchen nearby reserved it. They bring a 4-digit code.", label: "See the pickup", href: "#/app/orders?sales=1" });
    else if (["Confirmed", "Awaiting pickup"].includes(o.status)) add({ id: `ready-${o.id}`, product: o.product, title: `Pack ${what}`, why: "It is reserved. Tell the buyer when it is ready.", label: "Mark it ready", href: "#/app/orders?sales=1" });
    else if (o.status === "Picked up") add({ id: `close-${o.id}`, product: o.product, title: `Finish the ${o.product} order`, why: "The food has moved. Close the order once you are paid.", label: "Finish order", href: "#/app/orders?sales=1" });
  }
  const hungry = (s.bowlOrders || []).filter((o) => o.status === "Reserved");
  if (hungry.length) add({ id: "bowls", title: hungry.length === 1 ? `${hungry[0].name || "Someone"} is coming for a bowl` : `${hungry.length} people are coming for bowls`, why: "Ask for the 4-digit code, take the payment, hand it over.", label: "Serve them", href: "#/app/bowls" });
  for (const o of orders.filter((o) => o.buyer === s.bizId && o.status === "Ready for pickup"))
    add({ id: `collect-${o.id}`, product: o.product, title: o.pickupStage === "Arrived" ? "Show your pickup code" : `Collect ${n(o.qty)} ${o.unit} ${o.product}`, why: o.pickupStage === "Arrived" ? "Check the food first, then show the code." : "It is reserved for you.", label: "Open pickup", href: "#/app/orders?purchases=1" });

  if (!inventory.length) add({ id: "first-stock", title: "Fill your jar", why: "Add one food you have now. Product, amount, price and use-by date is enough.", label: "Add my first food", action: "add-stock" });
  const blind = inventory.filter((i) => !i.forecastAvailable && i.shelfHours > 0);
  const askSale = () => add({ id: "record-sale", product: blind[0].product, title: `How quickly do you sell ${blind[0].product}?`, why: "Record one sale and we can tell you what will be left over.", label: "Record a sale", action: "sale" });
  const brandNew = blind.length > 0 && blind.length === inventory.length;
  if (brandNew) askSale();
  if (biz.lat == null) add({ id: "location", title: "Tell us where your kitchen is", why: "Then we can find food nearby. Others see only the distance.", label: "Set my location", href: "#/app/tomorrow" });

  const listed = new Set();
  for (const d of s.demandNearby || []) if (d.spare > 0) {
    listed.add(d.itemId);
    add({ id: `demand-${d.itemId}`, product: d.product, title: `Next door needs ${d.product}`, why: `They need ${n(d.qty)} ${d.unit}. You may have ${n(d.spare)} ${d.unit} with no plans.`, label: "Offer it", href: `#/app/surplus/new?item=${enc(d.itemId)}` });
  }
  if (s.settings?.listingSuggestions !== false) for (const a of alerts.filter((a) => a.kind === "surplus")) {
    const item = inventory.find((i) => i.id === (a.inventoryItemId || a.item));
    if (!item || listed.has(item.id) || !spareOf(item)) continue;
    add({ id: `spare-${item.id}`, product: item.product, title: `${n(spareOf(item))} ${item.unit} of ${item.product} has no plans`, why: `It has ${timeLeft(item.shelfHours)} left. Offer it to a kitchen nearby.`, label: "Offer it", href: `#/app/surplus/new?item=${enc(item.id)}` });
  }
  const { needs } = buildNeeds(inventory, s.needs), plans = planList(needs, s.listings || []).filter((p) => p.need.source !== "forecast" || p.need.qty >= 0.5);
  for (const { need, offers } of plans) if (offers.length)
    add({ id: `pour-${need.product}`, product: need.product, title: `Someone nearby has ${need.product}`, why: `You need ${n(need.qty)} ${need.unit}. ${n(offers.reduce((sum, o) => sum + o.qty, 0))} ${need.unit} is nearby.`, label: "Pour it to me", href: "#/app/tomorrow" });
  if (biz.lat != null && plans.some((p) => p.need.source === "forecast" && !p.offers.length))
    add({ id: "ask", product: plans.find((p) => p.need.source === "forecast" && !p.offers.length).need.product, title: "Ask next door before you buy", why: `You will run short of ${plans.filter((p) => p.need.source === "forecast" && !p.offers.length).map((p) => p.need.product).slice(0, 3).join(", ")}.`, label: "Check my list", href: "#/app/tomorrow" });
  for (const item of inventory.filter((i) => i.shelfHours <= 0 && i.qty > 0))
    add({ id: `compost-${item.id}`, product: item.product, title: `${item.product}: past the date`, why: "No selling or donating now. Compost it to keep it out of landfill.", label: "Compost it", href: "#/app/impact" });
  if (blind.length && !brandNew) askSale();
  return steps;
}
