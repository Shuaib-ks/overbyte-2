/* Turns a guide step into a button: either a link, or a form that opens right here. */
import { esc } from "./util.js";
import { icon } from "./icons.js";
import { openAddInventory } from "./inventory-form.js";
import { openSalePicker } from "./sale-form.js";

export const stepButton = (step, cls = "btn btn-primary btn-lg") => step.href
  ? `<a class="${cls}" href="${step.href}">${esc(step.label)} ${icon("arrowRight", 16)}</a>`
  : `<button type="button" class="${cls}" data-do="${step.action}">${esc(step.label)} ${icon("arrowRight", 16)}</button>`;
export function runStep(action) {
  if (action === "add-stock") openAddInventory();
  if (action === "sale") openSalePicker();
}
