/* The bigger picture: from one bin to clean water, and why it is cheaper to stop it there. */
import { store } from "../store.js";
import { icon, logoMark, wordmark, foodArt } from "../icons.js";
import { esc, fmtNum } from "../util.js";
import { pageHead, toast } from "../ui.js";
import { upstream } from "../upstream.js";
import { spark, nextSpark, litres, fact } from "../spark.js";
import { askTomato } from "../helper.js";

const plan = { budget: 100, movePct: 10, savePct: 30, view: "goal" };
const crore = (n) => `₹${fmtNum(Math.abs(n), Math.abs(n) % 1 ? 1 : 0)} crore`;
const WHO_WASTE = "https://www.who.int/tools/compendium-on-health-and-environment/solid-waste", WHO_WASH = "https://www.who.int/news-room/fact-sheets/detail/sanitation", KERALA = "https://india.mongabay.com/2025/04/is-zero-waste-keralas-dream-or-dilemma-commentary/";
const src = (href, name) => `<a href="${href}" target="_blank" rel="noopener">${name}</a>`;

const CHAIN = [
  ["Good food goes in the bin", `Food and other wet waste is 70 to 80% of what Kerala’s towns throw away. ${src(KERALA, "Mongabay India")}`],
  ["Rain moves it on", `Waste nobody collects pollutes, and can block the drains. ${src(WHO_WASTE, "WHO")}`],
  ["Dirty water stands still", `Standing water helps cholera and mosquito-borne diseases spread. Children are most at risk. ${src(WHO_WASTE, "WHO")}`],
  ["People fall ill", `Unsafe water, poor toilets and poor hygiene cause about 1.4 million deaths a year worldwide. ${src(WHO_WASH, "WHO")}`],
  ["Everyone pays for treatment", "Public money treats the illness. The bin fills up again tomorrow."],
];

export async function shareSpark() {
  const s = spark(), text = `Did you know? ${fact(s)} ${s.idea} #OverByte`;
  try { if (navigator.share) { await navigator.share({ text }); return; } await navigator.clipboard.writeText(text); toast("Copied", "Paste it into a status, a story or a poster.", "success"); }
  catch (error) { if (error.name !== "AbortError") toast("Could not share", "Your browser blocked it. You can still take a screenshot.", "info"); }
}
export const pictureCard = (impact = {}) => { const kg = kept(impact); return `<a class="picture-card" href="#/app/picture"><span class="flex-1"><small>The bigger picture</small><b>${kg > 0 ? `${fmtNum(kg, kg % 1 ? 1 : 0)} kg never reached a drain.` : "Stop it at the bin, not at the hospital."}</b><span>See what your bin has to do with clean water</span></span>${icon("arrowRight", 22)}</a>`; };
const kept = (i) => (i.soldKg || 0) + (i.donatedKg || 0) + (i.compostedKg || 0) + (i.boughtKg || 0);

const vessel = (id, label) => `<div class="vessel" id="v-${id}"><span class="vessel-glass"><i></i></span><b></b><span>${label}</span></div>`;
const slider = (id, label, min, max, step) => `<div class="field"><label for="p-${id}">${label} <output id="o-${id}"></output></label><input class="range" type="range" id="p-${id}" min="${min}" max="${max}" step="${step}" value="${plan[id]}"/></div>`;
const VIEWS = [["today", "Today"], ["move", "Move a little"], ["goal", "Our goal"]];

function sparkBox(inside) {
  const s = spark();
  return `<p class="spark-fact">Save ${esc(s.amount)}, save <b>${litres(s)} litres</b> of water.</p><p class="spark-idea">${esc(s.idea)}</p><div class="row gap-8 wrap" style="margin-top:18px">${inside ? '<button class="btn btn-primary" data-spark-do="ask">Brainstorm it</button>' : ""}<button class="btn ${inside ? "btn-secondary" : "btn-primary"}" data-spark-do="share">${icon("share", 17)}Share it</button><button class="btn btn-ghost" data-spark-do="next">Another one</button></div>`;
}

function body(inside) {
  const impact = store.get().impact || {}, kg = inside ? kept(impact) : 0;
  return `<section class="chain" aria-label="How a bin becomes an illness"><i class="stream" aria-hidden="true"></i><ol>${CHAIN.map(([title, text], i) => `<li><span class="stop">${i === 0 ? foodArt("Tomatoes", "bare", "worried") : icon(["", "droplet", "timer", "thermometer", "wallet"][i], 26)}</span><div><h2>${title}</h2><p>${text}</p></div></li>`).join("")}</ol></section>
    <section class="turn"><h2>So stop it at the first step.</h2><p>${kg > 0 ? `Your kitchen has already kept <b>${fmtNum(kg, kg % 1 ? 1 : 0)} kg</b> of food out of the bin.` : "Every kilo a kitchen sells, cooks, donates or composts is a kilo that never reaches a drain."}</p></section>
    <section class="budget" aria-label="Move the money upstream"><h2>Move a little money upstream.</h2><p class="lead">Today it goes to treating illness. Put a small share into stopping the waste, and aim to spend less on treatment.</p>
      <div class="seg wide" role="group" aria-label="Show">${VIEWS.map(([id, label]) => `<button type="button" data-view="${id}">${label}</button>`).join("")}</div>
      <div class="vessels">${vessel("treat", "Treating illness")}${vessel("stop", "Stopping waste")}${vessel("free", "Free for clean water")}</div>
      <p class="verdict" id="verdict" aria-live="polite"></p>
      <div class="knobs">${slider("budget", "Spent on treatment today", 10, 500, 10)}${slider("movePct", "Share moved upstream", 1, 30, 1)}${slider("savePct", "Treatment cost we aim to avoid", 0, 60, 1)}</div>
      <p class="note"><b>30% back is our goal, not a result.</b> The budget is an example, not a real government figure. We have not measured it yet. We would test it small before asking for the full amount.</p></section>
    <section class="small"><div><h2>Small ideas do the spreading.</h2><p class="lead">One fact, one “what if”, passed from kitchen to kitchen.</p></div><div class="spark-box" aria-live="polite">${sparkBox(inside)}</div></section>
    <section class="proof"><h2>How we would prove it</h2><ol><li><b>Pick two similar wards.</b> One uses OverByte, one does not.</li><li><b>Weigh the food waste</b> in both, before and after a monsoon.</li><li><b>Compare clinic visits</b> for diarrhoea with the health department.</li><li><b>Grow it only if the numbers move.</b></li></ol>
      <details class="fold"><summary>What is known, and what is not</summary><div class="t-sm secondary" style="line-height:1.65;max-width:70ch;padding-bottom:18px"><p>Unsafe water, toilets and hygiene are the main causes of diarrhoea and cholera. Food waste is one part of the problem, through uncollected waste and blocked drains. We have not found a study showing that cutting food waste alone lowers illness by a set amount.</p><p style="margin-top:10px">Prevention can pay for itself: WHO estimates about US$14 of benefit for each US$1 put into basic sanitation. ${src(WHO_WASH, "WHO")} That figure is for toilets and sanitation, not for food waste, so it supports the idea and does not prove ours.</p></div></details></section>`;
}

const TITLE = "Stop it at the bin, not at the hospital.";
export const inside = () => `<div class="picture">${pageHead(TITLE, "One kitchen’s waste is small. A town’s waste can end up in the water.")}${body(true)}</div>`;
export function render() {
  const { authed, kind } = store.get(), home = !authed ? ["#/signup/business", "Add my kitchen"] : kind === "customer" ? ["#/my/home", "Back to my bowls"] : ["#/app/picture", "Back to my kitchen"];
  return `<div class="w"><nav class="w-nav" aria-label="Welcome"><a href="#/" class="row gap-10">${logoMark(38)}${wordmark()}</a><div class="row gap-8"><a class="btn btn-ghost" href="#/eat">Hungry?</a><a class="btn btn-primary" href="${home[0]}">${home[1]}</a></div></nav><main class="picture"><h1 class="picture-title">${TITLE}</h1><p class="w-lead">One kitchen’s waste is small. A town’s waste can end up in the water.</p>${body(false)}</main><footer class="w-foot"><span>Food finds its next home.</span><a href="#/">About OverByte</a></footer></div>`;
}

export function init(root, { view } = {}) {
  const $ = (q) => root.querySelector(q), within = view === "inside";
  const paint = () => {
    const { budget, movePct, savePct } = plan, r = upstream(plan), goal = plan.view === "goal", moved = plan.view !== "today";
    const now = { treat: !moved ? budget : goal ? r.treating : budget - r.put, stop: moved ? r.put : 0, free: goal ? r.free : 0 };
    // Treating plus stopping plus free always adds up to the same budget.
    for (const [id, value] of Object.entries(now)) { $(`#v-${id} i`).style.setProperty("--lvl", Math.max(0, value) / budget); $(`#v-${id} b`).textContent = value < 0 ? `${crore(value)} short` : crore(value); }
    $("#v-treat i").style.setProperty("--murk", goal ? Math.max(0, 1 - savePct / 60) : 1);
    root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === plan.view));
    $("#o-budget").textContent = crore(budget); $("#o-movePct").textContent = `${movePct}%`; $("#o-savePct").textContent = `${savePct}%`;
    $("#verdict").innerHTML = plan.view === "today" ? `All <b>${crore(budget)}</b> goes to treating people who are already ill.`
      : plan.view === "move" ? `Move <b>${crore(r.put)}</b> to stopping waste. It pays for itself if treatment costs fall by <b>${movePct}%</b>.`
      : r.free > 0 ? `Put in <b>${crore(r.put)}</b>, avoid <b>${crore(r.back)}</b> of treatment. <b>${crore(r.free)}</b> is free for clean water.`
      : r.free === 0 ? `Put in <b>${crore(r.put)}</b>, avoid <b>${crore(r.back)}</b>. It breaks even.` : `Put in <b>${crore(r.put)}</b>, avoid only <b>${crore(r.back)}</b>. It loses <b>${crore(r.free)}</b>.`;
  };
  root.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { plan.view = b.dataset.view; paint(); }));
  for (const id of ["budget", "movePct", "savePct"]) $(`#p-${id}`).addEventListener("input", (event) => { plan[id] = Number(event.target.value); if (id === "savePct") plan.view = "goal"; if (id === "movePct" && plan.view === "today") plan.view = "move"; paint(); });
  $(".spark-box").addEventListener("click", (event) => {
    const act = event.target.closest("[data-spark-do]")?.dataset.sparkDo;
    if (act === "ask") askTomato(`Brainstorm with me on wasting less ${spark().food.toLowerCase()}. ${spark().idea}`);
    if (act === "share") shareSpark();
    if (act === "next") { nextSpark(); $(".spark-box").innerHTML = sparkBox(within); $('[data-spark-do="next"]').focus(); }
  });
  paint();
}
