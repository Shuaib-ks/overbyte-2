/* The helper, opened from the tomato in the top bar. It lives outside the app, so a refresh never closes it. */
import { askHelper } from "./store.js";
import { foodArt, icon } from "./icons.js";
import { esc } from "./util.js";
import { nextSpark, sparkLine } from "./spark.js";

const ASKS = {
  dashboard: ["What should I do now?", "How do I record a sale?", "What are bowls?"],
  tomorrow: ["How does this list fill itself?", "Who sees what I need?", "How do I collect the food?"],
  inventory: ["How do I add food?", "What do I do with expired food?", "What does the mood mean?"],
  surplus: ["How do I reserve food?", "Do I pay in the app?", "Why is an offer missing?"],
  bowls: ["How do I sell bowls?", "Do customers need an account?", "How do I check a code?"],
  orders: ["How does the 4-digit code work?", "The code does not work", "When do I get paid?"],
  picture: ["How does food waste make people ill?", "Is the 30% proven?", "What can my kitchen do today?"],
  "my-home": ["What can I eat tonight?", "How does this work?", "Do I pay in the app?"],
  "my-find": ["What is the cheapest bowl?", "How do I see what is near me?", "Is it safe for my allergy?"],
  "my-codes": ["Where do I show my code?", "How do I cancel a bowl?", "What if I am late to collect?"],
  "my-me": ["Who can see my location?", "How are carbon and water counted?", "How can I waste less at home?"],
  impact: ["How is carbon counted?", "Can I donate this?", "What if the trip is too long?"],
};
let host, log = [], busy = false, page = "dashboard";
const face = () => `<span class="art">${foodArt("Tomatoes", "bare", "calm")}</span>`;
const bubble = (m) => `<div class="say ${m.from}">${esc(m.text)}${(m.links || []).filter((l) => /^#\/(app|my)\//.test(l.href)).map((l) => `<br><a class="btn btn-primary btn-sm" href="${esc(l.href)}">${esc(l.label)} ${icon("arrowRight", 14)}</a>`).join("")}${m.source ? `<small>${m.source === "gemini" ? "Answered by Gemini. Check anything important." : "From the built-in guide"}</small>` : ""}</div>`;

export const openHelper = () => { if (host && host.dataset.open !== "1") open(); };

/** Opens the helper with a question already asked. */
export function askTomato(text) {
  if (!host) return;
  if (host.dataset.open !== "1") open();
  ask(text);
}

/** Shown on signed-in screens only; signing out clears the conversation. */
export function mountHelper(routeId) {
  if (!routeId) { host?.remove(); host = null; log = []; busy = false; return; }
  page = routeId;
  if (host) { if (host.dataset.open !== "1") return; if (!log.length) paint(); return; }
  host = document.createElement("div");
  document.body.append(host);
  closed();
}
function closed(focus) {
  host.dataset.open = "";
  host.innerHTML = "";
  if (focus) document.getElementById("ask-btn")?.focus();
}
function open() {
  host.dataset.open = "1";
  host.innerHTML = `<section class="helper" role="dialog" aria-label="OverByte helper"><header class="helper-head">${face()}<div class="flex-1"><h2>Stuck? Ask the tomato.</h2><p>It knows every button.</p></div><button class="btn btn-ghost btn-icon" id="helper-close" aria-label="Close help">${icon("x", 18)}</button></header>
    <div class="helper-log" id="helper-log" aria-live="polite"></div>
    <form class="helper-form"><div><input class="input" id="helper-text" maxlength="500" autocomplete="off" aria-label="Your question" placeholder="How do I…"/><button class="btn btn-primary btn-icon" aria-label="Send">${icon("arrowRight", 18)}</button></div><p>${page.startsWith("my-") ? "Your question and the bowls on offer" : "Your question and a short stock summary"} go to Google Gemini. No names or contacts, so please do not type any.</p></form></section>`;
  host.querySelector("#helper-close").addEventListener("click", () => closed(true));
  host.firstElementChild.addEventListener("keydown", (event) => { if (event.key === "Escape") closed(true); });
  host.querySelector("form").addEventListener("submit", (event) => { event.preventDefault(); const input = host.querySelector("#helper-text"); ask(input.value); });
  host.querySelector("#helper-log").addEventListener("click", (event) => {
    if (event.target.closest("[data-ask]")) ask(event.target.closest("[data-ask]").dataset.ask);
    if (event.target.closest("a") && window.innerWidth <= 820) setTimeout(() => closed(), 0);
  });
  paint();
  host.querySelector("#helper-text").focus();
}
function paint() {
  const box = host?.querySelector("#helper-log");
  if (!box) return;
  const asks = (ASKS[page] || ASKS.dashboard).filter((q) => !log.some((m) => m.text === q));
  box.innerHTML = `${bubble({ from: "bot", text: "Hello. I am a tomato with nowhere to be. What are you trying to do?" })}${log.map(bubble).join("")}${busy ? `<div class="say bot" aria-label="Thinking"><div class="dots"><i></i><i></i><i></i></div>${sparkLine()}</div>` : `<div class="helper-asks">${asks.map((q) => `<button type="button" data-ask="${esc(q)}">${esc(q)}</button>`).join("")}</div>`}`;
  box.scrollTop = box.scrollHeight;
}
async function ask(text) {
  const message = text.trim();
  if (!message || busy) return;
  const history = log.filter((m) => !m.failed).slice(-6).map(({ from, text }) => ({ from, text })), chat = log;
  log.push({ from: "you", text: message }); busy = true; nextSpark();
  const input = host.querySelector("#helper-text"); if (input) input.value = "";
  paint();
  let reply;
  try { const r = await askHelper({ message, history, page }); reply = { from: "bot", text: r.answer, links: r.links, source: r.source }; }
  catch (error) { reply = { from: "bot", text: `I could not answer that. ${error.message}`, failed: true }; }
  if (chat !== log) return; // Signed out while waiting.
  log.push(reply); busy = false; paint();
}
