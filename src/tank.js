/* The kitchen as one tank. Real stock is the liquid; every food floats in it.
   Depth is the use-by time: the closer the date, the nearer the surface. The amber layer is the share with no plans. */
import { foodArt, icon } from "./icons.js";
import { esc, fmtNum, clamp } from "./util.js";
import { mood, says, spareOf } from "./talk.js";
import { toKg } from "./carbon.js";

const calmMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const num = (value) => fmtNum(value, value % 1 ? 1 : 0);
const MOST = 8;
const seen = new Map(); // Where each food was, so an update never makes it jump.
const fullest = {}; // The most each tank has held on this visit.
let frame = 0, talkTimer = 0;

const live = (inventory) => inventory.filter((i) => i.qty > 0);
export function tankTotals(inventory) {
  const fresh = live(inventory).filter((i) => i.shelfHours > 0), sum = (pick) => fresh.reduce((n, i) => n + (toKg(pick(i), i.unit) || 0), 0);
  return { kg: sum((i) => i.qty), spare: sum(spareOf), blind: fresh.some((i) => !i.forecastAvailable) };
}
/** 0 at the surface (no time left) to 1 at the bottom (two months or more). */
export const depthOf = (hours) => hours <= 0 ? 0 : clamp(Math.log(1 + hours) / Math.log(1 + 60 * 24), 0, 1) ** 1.6;

export function tank(inventory) {
  const all = live(inventory).sort((a, b) => a.shelfHours - b.shelfHours), foods = all.slice(0, MOST), { kg, spare, blind } = tankTotals(inventory);
  const heaviest = Math.max(1, ...foods.map((i) => toKg(i.qty, i.unit) || 1)), crowd = foods.length > 5 ? 0.8 : 1;
  const note = !all.length ? "Add your first food and it will float here." : spare > 0 ? `<i class="key"></i>${num(spare)} kg has no plans` : blind ? "Record sales to see what is spare" : "All of it has plans";
  return `<section class="tank ${all.length ? "" : "empty"} ${spare > 0 ? "has-spare" : ""}" data-tank style="--spare:${kg ? clamp(spare / kg, 0, 1).toFixed(3) : 0}" data-kg="${kg}" aria-label="Your stock. Foods near the top need you first.">
    <div class="tank-liquid"><i class="tank-wave back"></i><i class="tank-wave"></i><i class="tank-spare"></i></div>
    ${foods.map((item) => { const size = Math.round((62 + 52 * Math.sqrt((toKg(item.qty, item.unit) || 1) / heaviest)) * crowd);
      return `<button type="button" class="floaty" data-food="${esc(item.id)}" data-hours="${item.shelfHours}" data-says="${esc(says(item))}" ${spareOf(item) && item.shelfHours > 0 ? "data-spare" : ""} style="--s:${size}px" aria-label="${esc(item.product)}, ${num(item.qty)} ${esc(item.unit)}. ${esc(says(item))}">${foodArt(item.product, "bare", mood(item.shelfHours))}<span>${esc(item.product)}</span></button>`; }).join("")}
    ${foods.length ? '<p class="tank-say" aria-hidden="true"></p>' : ""}
    <div class="tank-foot"><p><b>${all.length ? kg ? `${num(kg)} kg` : `${all.length} food${all.length === 1 ? "" : "s"}` : "Empty"}</b><span>${note}</span></p><a class="glass-btn" href="#/app/inventory">${all.length > MOST ? `All ${all.length}` : "All stock"} ${icon("arrowRight", 15)}</a></div>
  </section>`;
}

/** Floats the foods. Tapping opens one; lifting spare food out of the liquid offers it. */
export function mountTank(root, { onTap, onLift }) {
  cancelAnimationFrame(frame); clearInterval(talkTimer);
  const box = root.querySelector("[data-tank]");
  if (!box) return;
  const kg = Number(box.dataset.kg), still = calmMotion(), say = box.querySelector(".tank-say");
  const most = fullest[box.dataset.tank] = Math.max(fullest[box.dataset.tank] || 0, kg);
  const drop = most ? (1 - kg / most) * 0.3 : 0; // The level falls as food leaves on this visit.
  const bodies = [...box.querySelectorAll(".floaty")].map((el, i) => ({ el, i, id: el.dataset.food, r: parseFloat(el.style.getPropertyValue("--s")) / 2, half: el.dataset.depth ? el.querySelector("span").offsetWidth / 2 : 0, depth: el.dataset.depth ? Number(el.dataset.depth) : depthOf(Number(el.dataset.hours)), vx: 0, vy: 0, held: null }));
  let W = 0, H = 0, surface = 0, speaker = 0;
  const measure = () => {
    W = box.clientWidth; H = box.clientHeight; surface = Math.max(64, H * 0.17) + drop * H;
    box.style.setProperty("--surface", `${surface}px`);
    const floor = H - 92, columns = Math.max(1, bodies.length);
    bodies.forEach((b) => {
      const slot = (b.i * 2 + (b.i >= columns / 2 ? 1 - (columns % 2) : 0)) % columns; // Neighbours in time are not neighbours in space.
      const side = Math.max(b.r, b.half); // Long names stay inside the glass.
      b.tx = side + 12 + (W - 2 * side - 24) * (columns === 1 ? 0.5 : slot / (columns - 1));
      b.ty = surface + b.r * 0.35 + Math.max(0, floor - surface - b.r * 1.5) * b.depth;
    });
  };
  measure();
  bodies.forEach((b) => { const was = seen.get(b.id); b.x = was ? was.x * W : b.tx; b.y = was ? was.y * H : still ? b.ty : H + b.r; });
  const step = (t) => {
    for (const b of bodies) if (!b.held) {
      const bob = still ? 0 : Math.sin(t / 900 + b.i * 1.9) * 5;
      b.vx = (b.vx + (b.tx - b.x) * 0.008) * 0.9; b.vy = (b.vy + (b.ty + bob - b.y) * 0.012) * 0.9;
    }
    for (const a of bodies) for (const b of bodies) if (a.i < b.i) {
      const dx = b.x - a.x || 0.1, dy = b.y - a.y || 0.1, d = Math.hypot(dx, dy), over = a.r + b.r + 10 - d;
      if (over > 0) { const push = over * 0.045; for (const [body, sign] of [[a, -1], [b, 1]]) if (!body.held) { body.vx += sign * push * dx / d; body.vy += sign * push * dy / d; } }
    }
    for (const b of bodies) if (!b.held) { b.x = clamp(b.x + b.vx, b.r + 4, W - b.r - 4); b.y = clamp(b.y + b.vy, b.r * 0.6, still ? H - 70 : H + b.r * 2); }
  };
  const paint = () => {
    for (const b of bodies) { b.el.style.transform = `translate(${(b.x - b.r).toFixed(1)}px, ${(b.y - b.r).toFixed(1)}px) rotate(${clamp(b.vx * 3, -18, 18).toFixed(1)}deg)`; seen.set(b.id, { x: b.x / W, y: b.y / H }); }
    const s = bodies[speaker];
    if (say && s) { const half = say.offsetWidth / 2, x = clamp(s.x, half + 10, W - half - 10); say.style.transform = `translate(${(x - half).toFixed(1)}px, ${Math.max(4, s.y - s.r - say.offsetHeight - 8).toFixed(1)}px)`; say.style.setProperty("--tip", `${clamp(s.x - x + half, 16, half * 2 - 16)}px`); }
  };
  const talk = () => { if (say && bodies[speaker]) { say.textContent = bodies[speaker].el.dataset.says; say.classList.remove("pop"); void say.offsetWidth; say.classList.add("pop"); } };
  const settle = () => { for (let i = 0; i < 240; i++) step(0); paint(); };
  box.classList.add("ready"); talk();
  if (still) settle();
  else {
    const loop = (t) => { if (!box.isConnected) return; step(t); paint(); frame = requestAnimationFrame(loop); };
    paint(); frame = requestAnimationFrame(loop);
    talkTimer = setInterval(() => { if (!box.isConnected) return clearInterval(talkTimer); if (bodies.some((b) => b.held)) return; speaker = (speaker + 1) % Math.min(3, bodies.length || 1); talk(); }, 5200);
  }
  new ResizeObserver(() => { if (!box.isConnected || (box.clientWidth === W && box.clientHeight === H)) return; measure(); if (still) settle(); }).observe(box);

  bodies.forEach((b) => {
    let moved = 0;
    b.el.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      const rect = box.getBoundingClientRect(), scale = rect.width / W || 1, at = (e) => [(e.clientX - rect.left) / scale, (e.clientY - rect.top) / scale], [x, y] = at(event);
      moved = 0; b.held = { dx: b.x - x, dy: b.y - y }; b.el.setPointerCapture(event.pointerId); b.el.classList.add("held");
      const move = (e) => { const [nx, ny] = at(e), px = b.x, py = b.y; b.x = clamp(nx + b.held.dx, 0, W); b.y = clamp(ny + b.held.dy, -40, H); b.vx = b.x - px; b.vy = b.y - py; moved = Math.max(moved, Math.hypot(b.x - b.held.dx - x, b.y - b.held.dy - y)); box.classList.toggle("lifting", b.el.hasAttribute("data-spare") && b.y < surface - b.r * 0.4 && moved > 8); if (still) paint(); };
      const drop = (e) => {
        b.el.removeEventListener("pointermove", move); b.el.removeEventListener("pointerup", drop); b.el.removeEventListener("pointercancel", drop);
        const lifted = e.type === "pointerup" && box.classList.contains("lifting");
        b.held = null; b.el.classList.remove("held"); box.classList.remove("lifting");
        if (lifted) onLift(b.id); else if (still) settle();
      };
      b.el.addEventListener("pointermove", move); b.el.addEventListener("pointerup", drop); b.el.addEventListener("pointercancel", drop);
    });
    b.el.addEventListener("click", () => { if (moved > 8) { moved = 0; return; } onTap(b.id); });
  });
}
