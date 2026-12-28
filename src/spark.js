/* Did you know? One true number and one small idea, for the moments people wait.
   Water: litres of fresh water withdrawn per kg of food, global averages, Poore & Nemecek (2018) via Our World in Data:
   https://ourworldindata.org/grapher/water-withdrawals-per-kg-poore
   The amounts are worked out from these figures, never typed by hand. This file has no imports so it can paint first. */
export const WATER_PER_KG = {
  Rice: 2248.4, Cheese: 5605.2, Chicken: 660, Tomatoes: 369.8, Wheat: 647.5, Eggs: 577.7, Milk: 628.2, Potatoes: 59.1, Bananas: 114.5, Fish: 3691.3, Prawns: 3515.4, Apples: 180.1,
};
export const SPARKS = [
  { food: "Rice", grams: 1, amount: "1 g of rice", idea: "What if the last pot of the night was half a pot?" },
  { food: "Cheese", grams: 1, amount: "1 g of cheese", idea: "What if the trimmed ends went into tonight’s sauce?" },
  { food: "Tomatoes", grams: 10, amount: "10 g of tomato", idea: "Too soft to slice? What if it became gravy?" },
  { food: "Chicken", grams: 10, amount: "10 g of chicken", idea: "What if the bones made tomorrow’s stock?" },
  { food: "Wheat", grams: 10, amount: "10 g of wheat", idea: "What if yesterday’s bread was today’s crumbs?" },
  { food: "Eggs", grams: 50, amount: "one egg", idea: "What if every tray had its date written on the front?" },
  { food: "Milk", grams: 200, amount: "one glass of milk", idea: "Milk close to its date? What if it became paneer today?" },
  { food: "Potatoes", grams: 100, amount: "100 g of potato", idea: "What if you scrubbed them instead of peeling them?" },
  { food: "Bananas", grams: 100, amount: "one banana", idea: "Brown spots? What if it was pancake batter?" },
  { food: "Fish", grams: 10, amount: "10 g of farmed fish", idea: "What if you bought it for tonight, not for the week?" },
  { food: "Prawns", grams: 10, amount: "10 g of farmed prawns", idea: "What if the shells flavoured the curry?" },
  { food: "Apples", grams: 150, amount: "one apple", idea: "Bruised on one side? What if the other side was chutney?" },
];
export function litres({ food, grams }) {
  const l = WATER_PER_KG[food] * grams / 1000;
  return l < 10 ? String(Math.round(l * 10) / 10) : String(Math.round(l));
}
let at = Math.floor(Math.random() * SPARKS.length);
export const spark = () => SPARKS[at];
export const nextSpark = () => SPARKS[at = (at + 1) % SPARKS.length];
export const fact = (s) => `Save ${s.amount} and you save the ${litres(s)} litres of fresh water it took to make.`;
const words = (s) => `<p class="spark-fact">Save ${s.amount}, save <b>${litres(s)} litres</b> of water.</p><p class="spark-idea">${s.idea}</p>`;

/** The loading screen: a jar that fills, a fact and an idea. No private data. */
export const sparkLoader = (label = "Loading") => `<div class="spark-load" data-spark aria-busy="true" role="status" aria-label="${label}">
  <span class="spark-jar" aria-hidden="true"><i></i></span><p class="spark-kicker">Did you know?</p><div data-spark-words>${words(spark())}</div></div>`;
export const sparkLine = () => `<span class="spark-line">Did you know? ${fact(spark())}</span>`;

/** A long wait gets a new idea every six seconds. */
export function turnSparks(root) {
  const box = root.querySelector("[data-spark-words]");
  if (!box) return;
  const timer = setInterval(() => { if (box.isConnected) box.innerHTML = words(nextSpark()); else clearInterval(timer); }, 6000);
}

/** First opening in this tab stays long enough to read. A tap or a key skips it, and later loads never wait. */
export function firstLook(ms = 3000) {
  try { if (sessionStorage.getItem("overbyte_seen")) return Promise.resolve(); sessionStorage.setItem("overbyte_seen", "1"); } catch { return Promise.resolve(); }
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); removeEventListener("pointerdown", done); removeEventListener("keydown", done); resolve(); };
    const timer = setTimeout(done, ms);
    addEventListener("pointerdown", done); addEventListener("keydown", done);
  });
}
