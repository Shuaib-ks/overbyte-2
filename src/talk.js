/* Talking food. The joke is also the warning: mood comes only from real hours left and real spare stock. */
import { fmtNum } from "./util.js";

export function mood(hours) {
  if (!Number.isFinite(hours)) return "calm";
  return hours <= 0 ? "gone" : hours <= 12 ? "panic" : hours <= 48 ? "worried" : hours <= 24 * 10 ? "calm" : "sleepy";
}
const count = (value, word) => `${value} ${word}${value === 1 ? "" : "s"}`;
export const timeLeft = (hours) => hours <= 0 ? "no time" : hours < 1 ? "under an hour" : hours < 48 ? count(Math.floor(hours), "hour") : count(Math.floor(hours / 24), "day");

const LINES = {
  gone: ["My time is up. Compost me with dignity.", "I am past it. Please do not serve me."],
  panic: ["I have {t}. No pressure.", "{t} left. I am calm. THIS IS CALM.", "{t}. Someone please make a curry."],
  worried: ["{t} left. I am fine. Totally fine.", "{t}. I have started writing my will.", "{t} to go. Any lunch plans?"],
  calm: ["{t} left. Living my best life.", "{t}. I have options.", "{t} left. Still got it."],
  sleepy: ["{t} left. Wake me later.", "{t}. I will outlive this meeting."],
};
const SPARE = ["{q} of me has no plans. Ask next door?", "Nobody here needs {q} of me. Rude."];

/** Spare stock worth acting on. A few grams of rounding is not an offer. */
const TINY = { kg: 0.5, L: 0.5, g: 200, ml: 200 };
export function spareOf(item) {
  const spare = Math.min(Number(item.surplus?.mid) || 0, item.availableToList ?? Infinity);
  return spare >= (TINY[item.unit] || 1) ? Math.round(spare * 100) / 100 : 0;
}

/** The same item says the same thing until its situation changes, so the screen never flickers. */
export function says(item = {}) {
  const { id = "", product = "", unit = "", shelfHours } = item;
  const feeling = mood(shelfHours);
  const seed = [...String(id || product)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
  const spare = spareOf(item);
  const pool = spare > 0 && (feeling === "worried" || feeling === "calm") ? SPARE : LINES[feeling];
  const line = pool[seed % pool.length].replace("{t}", timeLeft(shelfHours)).replace("{q}", `${fmtNum(spare, spare % 1 ? 1 : 0)} ${unit}`);
  return line[0].toUpperCase() + line.slice(1);
}
