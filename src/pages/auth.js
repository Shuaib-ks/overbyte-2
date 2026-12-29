/* OverByte — account authentication and business onboarding. */
import { icon, logoMark, wordmark, foodArt } from "../icons.js";
import { says } from "../talk.js";
import { actions, selectors, store } from "../store.js";
import { toast } from "../ui.js";
import { currentLocation } from "../location.js";
import { esc } from "../util.js";
import { DIETS, DIET_LABEL } from "../taste.js";
import { guestKeys, saveKeys } from "../bowl-order.js";
import { homeRoute } from "../startup.js";

function shellAuth(formHtml) {
  return `<div class="auth-wrap">
    <div class="auth-left">
      <a href="#/" class="auth-brand-row">${logoMark(30)}${wordmark()}</a>
      ${formHtml}
    </div>
    <div class="auth-right"><div class="mate-side"><p class="mate-say">${esc(says({ id: "door", product: "Tomatoes", unit: "kg", shelfHours: 6 }))}</p><div class="mate-art">${foodArt("Tomatoes", "bare", "panic")}</div><p class="t-h2">Before you buy fresh, check next door.</p></div></div>
  </div>`;
}

const errorBox = () => `<p data-form-error role="alert" tabindex="-1" class="t-sm" style="color:var(--danger);margin:0" hidden></p>`;

async function submitForm(form, operation) {
  if (form.dataset.pending) return;
  const button = form.querySelector('[type="submit"]');
  const error = form.querySelector("[data-form-error]");
  const label = button.innerHTML;
  form.dataset.pending = "true";
  button.disabled = true;
  button.textContent = "Please wait…";
  error.hidden = true;
  try { await operation(); }
  catch (cause) {
    error.textContent = cause?.message || "Something went wrong. Please try again.";
    error.hidden = false;
    error.focus();
  } finally {
    delete form.dataset.pending;
    button.disabled = false;
    button.innerHTML = label;
  }
}

export function login() {
  return shellAuth(`<div class="auth-panel">
    <h1>Welcome back</h1>
    <p class="sub">Your food has been asking about you.</p>
    <form class="auth-form" id="login-form">
      <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" placeholder="you@example.com" autocomplete="username" required maxlength="254"/></div>
      <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required maxlength="128"/></div>
      ${errorBox()}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Sign In ${icon("arrowRight", 15)}</button>
    </form>
    <div class="auth-foot">New to OverByte? <a href="#/signup">Create account</a></div>
  </div>`);
}

export function loginInit(root) {
  root.querySelector("#login-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    submitForm(form, async () => {
      await actions.login({ email: form.elements.email.value.trim(), password: form.elements.password.value, keys: guestKeys() });
      const s = store.get(), eats = s.kind === "customer";
      if (eats) saveKeys([]); // Those bowls are in the account now.
      location.hash = homeRoute(s);
      toast("Welcome back", eats ? `Hungry, ${esc(s.customer.name)}?` : `Signed in to ${esc(selectors.biz()?.name || "your workspace")}.`, "success");
    });
  });
}

const TYPES = [["Restaurant", "chefHat"], ["Grocery Store", "basket"], ["Bakery", "layers"], ["Hotel", "building"], ["Café", "coffee"], ["Distributor", "truck"], ["Other", "tag"]];

/* First question: who are you? Everything after it is a different app. */
const KINDS = [
  ["customer", "Customer", "I want to eat", "Reserve bowls of spare food near me", "Rice", "Pick me. I am delicious."],
  ["business", "Business", "I buy, cook or sell food", "Track stock, share what is spare, sell bowls", "Chicken Breast", "Tell me your plans for me."],
];
export function signup() {
  return shellAuth(`<div class="auth-panel who">
    <h1>Who is joining?</h1>
    <p class="sub">Each one gets its own app.</p>
    <div class="who-cards">${KINDS.map(([kind, name, title, note, food, says]) => `<a class="who-card" href="#/signup/${kind}" data-says="${says}" data-food="${food}"><span class="who-art">${foodArt(food, "bare", "calm")}</span><span class="flex-1"><b>${name}</b><strong>${title}</strong><small>${note}</small></span>${icon("chevronRight", 22)}</a>`).join("")}</div>
    <div class="auth-foot">Already have an account? <a href="#/login">Sign in</a></div>
  </div>`);
}
export function signupInit(root) {
  // The food at the side reacts to the choice under the pointer.
  const say = root.querySelector(".mate-side .mate-say"), art = root.querySelector(".mate-side .mate-art");
  root.querySelectorAll(".who-card").forEach((card) => ["pointerenter", "focus"].forEach((type) => card.addEventListener(type, () => { say.textContent = card.dataset.says; art.innerHTML = foodArt(card.dataset.food, "bare", "calm"); })));
}

const switchTo = (kind) => `<a class="who-back" href="#/signup">${icon("chevronLeft", 18)}${kind}</a>`;
const account = (label, place) => `<div class="field"><label for="email">${label}</label><input class="input" id="email" name="email" type="email" autocomplete="username" placeholder="${place}" required maxlength="254"/></div>
      <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="new-password" placeholder="At least 10 characters" minlength="10" maxlength="128" required/></div>
      ${errorBox()}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Create Account ${icon("arrowRight", 15)}</button>`;
export function join({ params: [kind] }) {
  const foot = '<div class="auth-foot">Already have an account? <a href="#/login">Sign in</a></div>';
  if (kind === "customer") return shellAuth(`<div class="auth-panel">${switchTo("Customer")}
    <h1>Dinner is next door</h1>
    <p class="sub">Spare food, cooked by kitchens near you.</p>
    <form class="auth-form" id="join-form">
      <div class="field"><label for="name">First name</label><input class="input" id="name" name="first" autocomplete="given-name" placeholder="So they can call you" required maxlength="40"/></div>
      <fieldset class="pickset" style="margin-top:0"><legend>What do you eat?</legend><div class="seg wide picks-one">${DIETS.map((d) => `<label><input type="radio" name="diet" value="${d}" required/><span>${DIET_LABEL[d]}</span></label>`).join("")}</div></fieldset>
      ${account("Email", "you@example.com")}
    </form>${foot}</div>`);
  return shellAuth(`<div class="auth-panel">${switchTo("Business")}
    <h1>Add your kitchen</h1>
    <p class="sub">For any business that buys, cooks or sells food.</p>
    <form class="auth-form" id="signup-form">
      <div class="field"><label for="biz">Business name</label><input class="input" id="biz" name="business" autocomplete="organization" placeholder="e.g. Coastal Table" required maxlength="120"/></div>
      <div class="field"><label for="type">Business type</label><select class="select" id="type" name="type">${TYPES.map(([type]) => `<option>${type}</option>`).join("")}</select></div>
      <div class="field"><label for="loc">Location</label><input class="input" id="loc" name="location" placeholder="Area, city" required maxlength="240"/></div>
      ${account("Work email", "you@business.in")}
    </form>${foot}</div>`);
}
export function joinInit(root) {
  const value = (form, name) => form.elements[name].value.trim(), login = (form) => ({ email: value(form, "email"), password: form.elements.password.value });
  root.querySelector("#join-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    submitForm(form, async () => {
      await actions.signup({ kind: "customer", name: value(form, "first"), diet: form.elements.diet.value, keys: guestKeys(), ...login(form) });
      saveKeys([]); // Bowls reserved before joining are in the account now.
      location.hash = "#/my/home";
      toast(`Hello, ${store.get().customer.name}`, "Tap a floating bowl, or press Feed me.", "success");
    });
  });
  root.querySelector("#signup-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    submitForm(form, async () => {
      await actions.signup({ kind: "business", name: value(form, "business"), type: form.elements.type.value, loc: value(form, "location"), ...login(form) });
      location.hash = "#/onboarding";
    });
  });
}

export function onboarding() {
  const chosen = selectors.biz()?.type || "Restaurant";
  return shellAuth(`<div class="auth-panel" style="max-width:520px">
    <p class="t-sm secondary" style="margin-bottom:10px">Last step</p>
    <h1>What kind of kitchen?</h1>
    <p class="sub">Then your jar is ready to fill, ${esc(selectors.biz()?.name || "chef")}.</p>
    <div class="type-grid" id="type-grid">${TYPES.map(([type, symbol]) => `<button type="button" class="type-card ${type === chosen ? "selected" : ""}" data-type="${type}" aria-pressed="${type === chosen}">${icon(symbol, 20)}<span>${type}</span></button>`).join("")}</div>
    <form class="auth-form" id="onb-form">
      <button class="btn btn-secondary btn-block" type="button" id="onb-locate">${icon("mapPin", 15)}Use my location to find food nearby</button>
      <p class="hint center" id="onb-location" role="status">Optional. Others see only how far away you are.</p>
      ${errorBox()}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Open my kitchen ${icon("arrowRight", 15)}</button>
      <p class="hint center">You can change this later in Settings.</p>
    </form>
  </div>`);
}

export function onboardingInit(root) {
  let chosen = selectors.biz()?.type || "Restaurant";
  root.querySelectorAll(".type-card").forEach((button) => button.addEventListener("click", () => {
    root.querySelectorAll(".type-card").forEach((item) => { item.classList.remove("selected"); item.setAttribute("aria-pressed", "false"); });
    button.classList.add("selected");
    button.setAttribute("aria-pressed", "true");
    chosen = button.dataset.type;
  }));
  let place = {};
  root.querySelector("#onb-locate").addEventListener("click", async (event) => {
    const button = event.currentTarget, note = root.querySelector("#onb-location");
    button.disabled = true;
    try { place = await currentLocation(); note.textContent = "Location found. It is saved when you open your kitchen."; }
    catch (error) { note.textContent = error.message; }
    finally { button.disabled = false; }
  });
  root.querySelector("#onb-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitForm(event.currentTarget, async () => {
      await actions.completeOnboarding({ type: chosen, ...place });
      location.hash = "#/app/dashboard";
      toast("Your kitchen is open", "Next: add one food you have right now.", "success");
    });
  });
}
