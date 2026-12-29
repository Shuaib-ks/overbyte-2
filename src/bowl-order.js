/* One bowl card and one reserve sheet, for guests and for customers with an account. */
import { icon } from "./icons.js";
import { esc, money } from "./util.js";
import { openModal, modalHead, closeModal } from "./ui.js";
import { jar, showPour } from "./pour.js";
import { bowls, dietMark, until } from "./pages/bowls.js";

// Only order keys are kept on the device, never the food business's data.
const KEY = "overbyte_bowls";
export const guestKeys = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]").filter((k) => /^[a-f0-9]{64}$/.test(k)).slice(0, 20); } catch { return []; } };
export const saveKeys = (keys) => { try { localStorage.setItem(KEY, JSON.stringify(keys.slice(0, 20))); } catch { /* Private mode: the order stays valid on this screen. */ } };
const newKey = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");

const LINES = ["I could be lunch. Just saying.", "Made today. Free this evening.", "I was nearly forgotten. Rescue me.", "Bring a spoon. I will bring the rest."];
export const lineFor = (id) => LINES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % LINES.length];
export const away = (b) => b.km == null ? "" : `, ${b.km} km away`;

/** `warn` holds the things this person asked to be warned about that the kitchen's label mentions. */
export function bowlCard(b, warn = []) {
  return `<article class="dish ${b.remaining <= 2 ? "few" : ""}"><div class="dish-top"><p class="mate-say">${esc(lineFor(b.id))}</p>${jar({ key: `eat-${b.id}`, value: b.remaining, max: b.qty, unit: "bowls", text: `${b.remaining} left`, label: `until ${until(b.closesAt)}`, product: b.ingredients[0], feeling: b.remaining <= 2 ? "worried" : "calm", size: 190, shape: "bowl" })}</div>
    <div class="dish-info"><h2>${esc(b.name)}</h2><p>${esc(b.kitchen.name)}, ${esc(b.kitchen.loc)}${away(b)}</p><p>${dietMark(b.diet)} Contains: ${esc(b.contains)}</p>${warn.length ? `<p class="heads-up">${icon("alertTriangle", 16)}Mentions ${esc(warn.join(", ").toLowerCase())}</p>` : ""}
    <button class="btn btn-primary btn-lg btn-block" data-reserve="${esc(b.id)}"><span>Reserve</span><b>${money(b.price)}</b></button></div></article>`;
}

/** `send({ key, bowlId, qty, name })` must resolve to the order. `next` is where its code can be seen. */
export function openReserve(bowl, { warn = [], askName = true, send, done, failed, next }) {
  if (!bowl) return;
  const most = Math.min(6, bowl.remaining), key = newKey(); // One key for the whole sheet, so a retry never reserves twice.
  let qty = 1;
  const modal = openModal(`${modalHead(esc(bowl.name), `${esc(bowl.kitchen.name)}${away(bowl)}, until ${until(bowl.closesAt)}`)}<form id="eat-form"><div class="modal-body"><p>${dietMark(bowl.diet)} Contains: <b>${esc(bowl.contains)}</b></p>${warn.length ? `<p class="heads-up">${icon("alertTriangle", 16)}You asked us to warn you: this mentions ${esc(warn.join(", ").toLowerCase())}.</p>` : ""}
    <div class="row gap-16" style="justify-content:center;margin:22px 0"><button type="button" class="btn btn-secondary btn-icon" id="less" aria-label="One less">${icon("minus", 18)}</button><output id="count" style="font-size:44px;font-weight:700;min-width:70px;text-align:center" aria-live="polite">1</output><button type="button" class="btn btn-secondary btn-icon" id="more" aria-label="One more">${icon("plus", 18)}</button></div>
    ${askName ? '<div class="field"><label class="label" for="eat-name">Your first name</label><input class="input" id="eat-name" required maxlength="40" autocomplete="given-name" placeholder="So they can call you"/></div>' : '<p class="small-note center">Pay at the counter. Ask them about allergies before you eat.</p>'}<p class="field-error" id="eat-error" role="alert"></p></div>
    <div class="modal-foot"><button type="button" class="btn btn-ghost" data-close>Not hungry</button><button class="btn btn-primary" id="eat-go"></button></div></form>`);
  const $ = (q) => modal.querySelector(q);
  const sync = () => { $("#count").textContent = qty; $("#less").disabled = qty <= 1; $("#more").disabled = qty >= most; $("#eat-go").textContent = `Reserve ${bowls(qty)} · ${money(qty * bowl.price)}`; };
  $("#less").addEventListener("click", () => { qty--; sync(); }); $("#more").addEventListener("click", () => { qty++; sync(); }); sync();
  $("#eat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("#eat-go");
    if (button.disabled) return;
    button.disabled = true; $("#eat-error").textContent = "";
    try {
      const order = await send({ key, bowlId: bowl.id, qty, name: $("#eat-name")?.value });
      closeModal();
      showPour({ title: "It is yours", product: bowl.ingredients[0], unit: "bowls", from: { name: bowl.kitchen.name, before: bowl.remaining, after: bowl.remaining - qty }, to: { name: "You", before: 0, after: qty, shape: "bowl" }, note: `Show code <b>${esc(order.code)}</b> before ${until(order.closesAt)} and pay ${money(order.total)} at the counter.`, next, done: "Show my code" });
      await done?.(order);
    } catch (e) { $("#eat-error").textContent = e.message; button.disabled = false; failed?.(); }
  });
}
