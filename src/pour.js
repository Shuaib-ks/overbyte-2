/* The jar and the pour. A jar's level is always a real share of a real quantity. */
import { foodArt } from "./icons.js";
import { esc, fmtNum } from "./util.js";
import { openModal, modalHead } from "./ui.js";

const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const amount = (value, unit) => unit === "bowls" && value === 1 ? "1 bowl" : `${fmtNum(value, value % 1 ? 2 : 0).replace(/(\.\d)0$/, "$1")} ${unit}`;
const level = (value, max) => max > 0 ? Math.min(0.8, Math.max(0, value / max) * 0.8) : 0;

/** `spare` (0..1) tints the top of the liquid: the share that has nowhere to go. */
export function jar({ key = "", value = 0, max = 1, unit = "", label = "", product = "", feeling = "calm", size = 150, spare = 0, text, shape = "" }) {
  const shown = text ?? amount(value, unit);
  return `<figure class="jar ${shape}" style="--jar:${size}px" role="img" aria-label="${esc(label)}: ${esc(shown)}">
    <span class="jar-lid"></span>
    <span class="jar-glass"><span class="jar-liquid ${spare > 0 ? "has-spare" : ""}" ${key ? `data-jar="${esc(key)}"` : ""} style="--lvl:${level(value, max).toFixed(4)};--spare:${Math.min(1, spare).toFixed(4)}"><i class="jar-wave"></i><i class="jar-spare"></i>${product ? `<span class="jar-food">${foodArt(product, "bare", feeling)}</span>` : ""}</span></span>
    <figcaption><b data-jar-num>${esc(shown)}</b><span>${esc(label)}</span></figcaption>
  </figure>`;
}

// Levels survive a re-render, so the liquid moves from the old amount to the new one.
const seen = new Map();
export function settleJars(root) {
  root.querySelectorAll("[data-jar]").forEach((liquid) => {
    const next = liquid.style.getPropertyValue("--lvl"), before = seen.get(liquid.dataset.jar);
    seen.set(liquid.dataset.jar, next);
    if (calmMotion() || before === next) return;
    liquid.style.transition = "none";
    liquid.style.setProperty("--lvl", before ?? 0);
    liquid.getBoundingClientRect();
    liquid.style.transition = "";
    liquid.style.setProperty("--lvl", next);
  });
}

function countTo(element, from, to, unit, ms) {
  if (calmMotion()) { element.textContent = amount(to, unit); return; }
  const start = performance.now();
  const step = (now) => {
    if (!element.isConnected) return;
    const p = Math.min(1, (now - start) / ms), eased = p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2;
    element.textContent = amount(p === 1 ? to : Math.round((from + (to - from) * eased) * 10) / 10, unit);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Moves the liquid inside a rendered [data-scene] by exactly the quantity given. */
export function runPour(scene, { from, to, unit }) {
  const max = Math.max(from.before, to.after, from.after, to.before);
  const [a, b] = scene.querySelectorAll(".jar"), quick = calmMotion();
  const set = (j, value) => j.querySelector(".jar-liquid").style.setProperty("--lvl", level(value, max));
  set(a, from.before); set(b, to.before);
  a.querySelector("[data-jar-num]").textContent = amount(from.before, unit);
  b.querySelector("[data-jar-num]").textContent = amount(to.before, unit);
  const later = (fn, ms) => setTimeout(() => { if (scene.isConnected) fn(); }, quick ? 0 : ms);
  scene.classList.add("tilting");
  later(() => {
    scene.classList.add("pouring");
    set(a, from.after); set(b, to.after);
    countTo(a.querySelector("[data-jar-num]"), from.before, from.after, unit, 1300);
    countTo(b.querySelector("[data-jar-num]"), to.before, to.after, unit, 1300);
  }, 420);
  return new Promise((resolve) => {
    later(() => {
      scene.classList.remove("pouring", "tilting");
      const food = a.querySelector(".jar-food"); // The food moves house too.
      if (food) b.querySelector(".jar-liquid").append(food);
    }, 1750);
    setTimeout(resolve, quick ? 0 : 2100);
  });
}

export function pourScene({ product, unit, from, to, size = 150 }) {
  const max = Math.max(from.before, to.after, from.after, to.before);
  return `<div class="pour-scene" data-scene>${jar({ value: from.before, max, unit, label: from.name, product, size })}<span class="pour-stream" aria-hidden="true"></span>${jar({ value: to.before, max, unit, label: to.name, size, shape: to.shape })}</div>`;
}

/** Shown after the server has confirmed a move. */
export function showPour({ title, note, next, done = "Done", ...move }) {
  const modal = openModal(`${modalHead(esc(title))}<div class="modal-body">${pourScene(move)}<p class="pour-note">${note}</p></div>
    <div class="modal-foot">${next ? `<button class="btn btn-ghost" data-close>Stay here</button><a class="btn btn-primary" href="${next.href}" data-close>${esc(next.label)}</a>` : `<button class="btn btn-primary" data-close>${esc(done)}</button>`}</div>`);
  runPour(modal.querySelector("[data-scene]"), move);
  return modal;
}
