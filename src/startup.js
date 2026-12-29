import { sparkLoader } from "./spark.js";

/** Kitchens and customers have different homes. */
export const homeRoute = (state) => state.kind === "customer" ? "#/my/home" : state.onboarded ? "#/app/dashboard" : "#/onboarding";

// Remembered sessions are verified by the server, never trusted from local storage.
export function returningUserRoute(state, hash = "") {
  const path = (hash || "#/").split("?")[0];
  if (!state.authed) return null;
  const elsewhere = state.kind === "customer" ? /^#\/(app\/|eat$|onboarding$)/ : /^#\/my\//;
  return ["#/", "#/login"].includes(path) || path.startsWith("#/signup") || elsewhere.test(path) ? homeRoute(state) : null;
}

// Shown while the server checks the session: a fact and an idea, never cached private records.
export const startupView = () => `<main class="spark-page">${sparkLoader("Loading account")}</main>`;
