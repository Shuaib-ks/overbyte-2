/* OverByte — account authentication and business onboarding. */
import { icon, logoMark, wordmark, foodArt } from "../icons.js";
import { says } from "../talk.js";
import { actions, selectors, store } from "../store.js";
import { toast } from "../ui.js";
import { currentLocation } from "../location.js";
import { esc } from "../util.js";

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
      <div class="field"><label for="email">Email</label><input class="input" id="email" name="email" type="email" placeholder="you@business.in" autocomplete="username" required maxlength="254"/></div>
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
      await actions.login({ email: form.elements.email.value.trim(), password: form.elements.password.value });
      location.hash = store.get().onboarded ? "#/app/dashboard" : "#/onboarding";
      toast("Welcome back", `Signed in to ${esc(selectors.biz()?.name || "your workspace")}.`, "success");
    });
  });
}

const TYPES = [["Restaurant", "chefHat"], ["Grocery Store", "basket"], ["Bakery", "layers"], ["Hotel", "building"], ["Café", "coffee"], ["Distributor", "truck"], ["Other", "tag"]];

export function signup() {
  return shellAuth(`<div class="auth-panel">
    <h1>Add your kitchen</h1>
    <p class="sub">For any business that buys, cooks or sells food.</p>
    <form class="auth-form" id="signup-form">
      <div class="field"><label for="biz">Business name</label><input class="input" id="biz" name="business" autocomplete="organization" placeholder="e.g. Coastal Table" required maxlength="120"/></div>
      <div class="field"><label for="type">Business type</label><select class="select" id="type" name="type">${TYPES.map(([type]) => `<option>${type}</option>`).join("")}</select></div>
      <div class="field"><label for="loc">Location</label><input class="input" id="loc" name="location" placeholder="Area, city" required maxlength="240"/></div>
      <div class="field"><label for="email">Work email</label><input class="input" id="email" name="email" type="email" autocomplete="username" placeholder="you@business.in" required maxlength="254"/></div>
      <div class="field"><label for="password">Password</label><input class="input" id="password" name="password" type="password" autocomplete="new-password" placeholder="At least 10 characters" minlength="10" maxlength="128" required/></div>
      ${errorBox()}
      <button class="btn btn-primary btn-lg btn-block" type="submit">Create Account ${icon("arrowRight", 15)}</button>
    </form>
    <div class="auth-foot">Already have an account? <a href="#/login">Sign in</a></div>
  </div>`);
}

export function signupInit(root) {
  root.querySelector("#signup-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    submitForm(form, async () => {
      await actions.signup({ name: form.elements.business.value.trim(), type: form.elements.type.value, loc: form.elements.location.value.trim(), email: form.elements.email.value.trim(), password: form.elements.password.value });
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
