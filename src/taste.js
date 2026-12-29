/* What a customer eats and what they want to be warned about. Shared by the server and the browser.
   A warning reads the kitchen's own words, so it can miss things. It is never a promise that food is safe. */
export const DIETS = ["Veg", "Egg", "Non-veg"];
export const DIET_LABEL = { Veg: "Veg only", Egg: "Veg and egg", "Non-veg": "Everything" };
/** "Egg" eats veg and egg; "Non-veg" eats everything. */
export const fits = (bowl, diet) => DIETS.indexOf(bowl.diet) <= DIETS.indexOf(diet);

// Broad on purpose: a needless warning costs a second look, a missed one costs more.
export const AVOID = {
  Milk: /milk|dairy|curd|yogh?urt|paneer|cheese|butter|ghee|cream/i,
  Egg: /\begg(?!plant)|mayonnaise/i,
  Peanut: /peanut|groundnut/i,
  Nuts: /\bnuts?\b|cashew|almond|walnut|pistachio|hazelnut/i,
  Gluten: /gluten|wheat|bread|atta|maida|barley|rava|semolina|pasta|noodle/i,
  Seafood: /fish|prawn|shrimp|crab|tuna|sardine|mackerel|salmon|squid|seafood/i,
  Soy: /\bsoya?\b|tofu/i,
  Sesame: /sesame|gingelly|\btil\b|tahini/i,
};
/** The things on their list that this bowl's name, foods or allergen note mention. */
export const warnings = (bowl, avoid = []) => {
  const words = [bowl.name, bowl.contains, ...(bowl.ingredients || [])].join(" | ");
  return avoid.filter((name) => Object.hasOwn(AVOID, name) && AVOID[name].test(words));
};

/** Best first: something they eat with no warning, then the closest, then the one that closes first. */
export function rank(menu, { diet = "Non-veg", avoid = [] } = {}) {
  return menu.filter((b) => fits(b, diet) && !warnings(b, avoid).length)
    .sort((a, b) => (a.km ?? 1e6) - (b.km ?? 1e6) || Date.parse(a.closesAt) - Date.parse(b.closesAt));
}
