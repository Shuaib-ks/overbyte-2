/* Welcome page: the idea in one pour. */
import { icon, logoMark, wordmark, foodArt } from "../icons.js";
import { jar, pourScene, runPour } from "../pour.js";
import { mood, says } from "../talk.js";
import { netRescue } from "../carbon.js";
import { fmtNum } from "../util.js";

const example = { product: "Chicken Breast", unit: "kg", from: { name: "Kitchen next door", before: 8, after: 5 }, to: { name: "Your café", before: 0.5, after: 3.5 } };
const talk = (hours) => ({ id: "welcome", product: "Tomatoes", unit: "kg", shelfHours: hours });

export function render() {
  const saved = netRescue({ product: "Chicken", category: "Meat & Poultry", unit: "kg", qty: 3, distanceKm: 3 });
  const kg = (value) => `${fmtNum(value, 1)} kg`;
  return `<div class="w">
    <nav class="w-nav" aria-label="Welcome"><a href="#/" class="row gap-10">${logoMark(38)}${wordmark()}</a><div class="row gap-8"><a class="btn btn-ghost" href="#/eat">Hungry?</a><a class="btn btn-ghost" href="#/login">Sign in</a></div></nav>
    <main>
      <section class="w-hero"><div><h1>Before you buy fresh, check next door.</h1><p class="w-lead">One kitchen has too much. Another is about to buy the same thing. OverByte pours it across.</p><div class="w-doors"><a class="btn btn-primary btn-lg" href="#/signup/business">I run a kitchen ${icon("arrowRight", 17)}</a><a class="btn btn-secondary btn-lg" href="#/eat">I am hungry</a></div><p class="w-join">New here? <a href="#/signup">Create an account</a></p></div>
        <div class="w-pour">${pourScene({ ...example, size: 138 })}<button class="btn btn-primary btn-lg" id="try-pour">Pour 3 kg across</button><small>Example. In the app, every jar shows real stock.</small></div></section>
      <section class="w-band w-talk"><div class="w-slide"><h2>Food that tells you when to hurry.</h2><p class="w-lead">Every item on your shelf has a mood, set by its real use-by time. The joke is the warning.</p>
          <label for="hours">Drag the clock: <output id="hours-out" for="hours">72 hours left</output></label><input class="range" id="hours" type="range" min="0" max="300" step="1" value="72"/></div>
        <div class="w-tomato" id="tomato"></div></section>
      <section class="w-band"><h2>Three moves. That is the whole thing.</h2><div class="w-way">
        <div>${jar({ value: 5, max: 8, unit: "kg", label: "Your stock", product: "Rice", feeling: "sleepy", size: 116 })}<h3>Fill your jar</h3><p>Add what you have. Record what you sell. We work out what will be left over and what will run short.</p></div>
        <div>${jar({ value: 8, max: 8, unit: "kg", label: "3 kg has no plans", product: "Milk", feeling: "worried", size: 116, spare: 0.375 })}<h3>See who has it, who needs it</h3><p>Your list goes to kitchens nearby as an amount and a distance. Never your name.</p></div>
        <div>${jar({ value: 3, max: 8, unit: "kg", label: "Poured to you", product: "Tomatoes", feeling: "calm", size: 116 })}<h3>Pour it across</h3><p>Reserve, collect, show a 4-digit code. The food moves from their stock into yours.</p></div></div></section>
      <section class="w-band w-talk"><div><h2>Still spare? Someone is hungry.</h2><p class="w-lead">Kitchens cook what is left into bowls. You reserve one, show a code and eat. No account, no app.</p><a class="btn btn-primary btn-lg" href="#/eat">See bowls near me ${icon("arrowRight", 17)}</a></div><div style="text-align:center">${jar({ value: 6, max: 10, unit: "bowls", text: "Tomato rice bowl", label: "example", product: "Rice", feeling: "calm", size: 230, shape: "bowl" })}</div></section>
      <section class="w-band"><h2>We count the drive too.</h2><div class="w-sum"><span>${kg(saved.food)} in the food</span><span>− ${kg(saved.trip)} for the trip</span><span style="color:var(--primary)">= ${kg(saved.net)} CO₂e saved</span></div>
        <p class="secondary" style="max-width:66ch">Example: 3 kg of chicken, collected 3 km away in a diesel van. An estimate from global averages. If a trip would emit more than it saves, OverByte tells you not to go.</p></section>
      <section class="w-band"><a class="picture-card" href="#/picture"><span class="flex-1"><small>The bigger picture</small><b>Stop it at the bin, not at the hospital.</b><span>What one kitchen’s waste has to do with clean water</span></span>${icon("arrowRight", 26)}</a></section>
      <section class="w-end"><h2>Every kilo deserves a next home.</h2><a class="btn btn-lg" href="#/signup/business">Add my kitchen ${icon("arrowRight", 17)}</a></section>
    </main>
    <footer class="w-foot"><span>© ${new Date().getFullYear()} OverByte</span><span>Food finds its next home.</span></footer>
  </div>`;
}

export function init(root) {
  const button = root.querySelector("#try-pour");
  let poured = false;
  button.addEventListener("click", async () => {
    button.disabled = true;
    const scene = root.querySelector("[data-scene]");
    if (poured) { // Put it back quietly, so it can be tried again.
      scene.replaceWith(Object.assign(document.createElement("div"), { innerHTML: pourScene({ ...example, size: 138 }) }).firstChild);
    } else await runPour(scene, example);
    poured = !poured;
    button.textContent = poured ? "Do it again" : "Pour 3 kg across";
    button.disabled = false;
  });
  const slider = root.querySelector("#hours"), out = root.querySelector("#hours-out"), tomato = root.querySelector("#tomato");
  let shown = "";
  const paint = () => {
    const hours = Number(slider.value), feeling = mood(hours), line = says(talk(hours));
    out.textContent = hours ? `${hours} hour${hours === 1 ? "" : "s"} left` : "time is up";
    if (feeling !== shown) { tomato.innerHTML = `<div class="mate-say"></div><div class="mate-art">${foodArt("Tomatoes", "bare", feeling)}</div>`; shown = feeling; }
    tomato.querySelector(".mate-say").textContent = line;
  };
  slider.addEventListener("input", paint);
  paint();
}
