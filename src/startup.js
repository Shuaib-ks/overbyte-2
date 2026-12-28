import { sparkLoader } from "./spark.js";

// Remembered sessions are verified by the server, never trusted from local storage.
export function returningUserRoute(state, hash = "") {
  const path = (hash || "#/").split("?")[0];
  return state.authed && ["#/", "#/login", "#/signup"].includes(path)
    ? state.onboarded ? "#/app/dashboard" : "#/onboarding"
    : null;
}

// Shown while the server checks the session: a fact and an idea, never cached private records.
export const startupView = () => `<main class="spark-page">${sparkLoader("Loading account")}</main>`;
