/* Reads plain typing: "tommorow 1:30" becomes a day and a time, "10 kg chicken, ₹20" becomes an offer.
   Rules only, so the same words always give the same answer, and it works offline. */
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SHORT = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const NEXT = new Set(["tmrw", "tmr", "tmrow", "tmw", "tmmrw", "tom", "tomo", "2moro", "2morrow"]);
const PARTS = { morning: [480, 660], noon: [720, null], afternoon: [720, 960], evening: [960, 1140], tonight: [1140, 1260], night: [1140, 1260] };
const midnight = (date, add = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + add);

/** Edits needed to turn one word into another; swapped neighbours count once. */
function typos(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const near = (word, target, most) => word[0] === target[0] && Math.abs(word.length - target.length) <= most && typos(word, target) <= most;

function dayIn(text, now) {
  const dated = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/) || text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!:)/);
  if (dated) {
    const flip = Number.isNaN(Number(dated[1])), day = Number(dated[flip ? 2 : 1]), month = MONTHS.indexOf(dated[flip ? 1 : 2]);
    let date = new Date(now.getFullYear(), month, day);
    if (date < midnight(now)) date = new Date(now.getFullYear() + 1, month, day);
    if (date.getDate() === day) return { date, rest: text.replace(dated[0], " ") };
  }
  for (const word of text.match(/[a-z0-9]+/g) || []) {
    const rest = text.replace(word, " ");
    if (NEXT.has(word) || (word.length > 5 && near(word, "tomorrow", 3))) return { date: midnight(now, /day after/.test(text) ? 2 : 1), rest };
    if (word.length > 3 && (near(word, "today", 1) || near(word, "tonight", 1))) return { date: midnight(now), rest: word.includes("n") ? `${rest} tonight` : rest };
    const index = Object.hasOwn(SHORT, word) ? SHORT[word] : word.length > 4 ? DAYS.findIndex((day) => near(word, day, 1)) : -1;
    if (index >= 0) return { date: midnight(now, (index - now.getDay() + 7) % 7), weekday: true, rest };
  }
  return { date: null, rest: text };
}

const TIME = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*([ap])?\\.?(?:m\\b)?\\.?";
function timeIn(text, bare) {
  const part = Object.keys(PARTS).find((name) => new RegExp(`\\b${name}\\b`).test(text)), late = /evening|night/.test(part || ""), early = part === "morning";
  const minutes = (hour, minute, half) => {
    if (hour > 24 || minute > 59 || (half && (hour > 12 || !hour))) return null;
    if (half) return (hour % 12 + (half === "p" ? 12 : 0)) * 60 + minute;
    if (hour > 12 || !hour) return hour % 24 * 60 + minute;
    // No am or pm: kitchens hand food over between 8 in the morning and 7 in the evening.
    return (hour === 12 ? 12 : hour + (!early && (late || hour < 8) ? 12 : 0)) * 60 + minute;
  };
  const range = text.match(new RegExp(`${TIME}\\s*(?:-|to|till|until|and)\\s*${TIME}`));
  if (range) {
    const [, h1, m1, a, h2, m2, b] = range, m = [Number(m1 || 0), Number(m2 || 0)];
    let to = minutes(Number(h2), m[1], b), from = minutes(Number(h1), m[0], a || b);
    if (from != null && to != null && !a && b && from >= to) from = minutes(Number(h1), m[0], b === "p" ? "a" : "p");
    if (from != null && to != null && !b && to <= from && to + 720 < 1440) to += 720;
    if (from != null && to != null && to > from) return { from, to, sure: Boolean(a || b || early || late) };
  }
  const one = [...text.matchAll(new RegExp(`(\\b(?:at|by|from|after|around|before)\\s+)?${TIME}`, "g"))].find((m) => m[1] || m[3] || m[4] || (bare && text.replace(m[0], "").trim().length < 12));
  if (one) {
    const from = minutes(Number(one[2]), Number(one[3] || 0), one[4]);
    if (from != null) return { from, to: null, sure: Boolean(one[4] || early || late || Number(one[2]) > 12) };
  }
  return part ? { from: PARTS[part][0], to: PARTS[part][1], sure: true } : null;
}

/** Returns { day, from, to } with times as minutes after midnight, or null when no day or time was found. */
export function readWhen(input, now = new Date(), bare = true) {
  const text = String(input || "").toLowerCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim(), clock = now.getHours() * 60 + now.getMinutes();
  const soon = text.match(/\bin\s+(\d+(?:\.\d+)?|an?|half an)\s*(hours?|hrs?|h|minutes?|mins?|m)\b/);
  if (soon) {
    const amount = /^half/.test(soon[1]) ? 0.5 : /^an?$/.test(soon[1]) ? 1 : Number(soon[1]);
    const at = new Date(now.getTime() + amount * (soon[2][0] === "h" ? 60 : 1) * 60_000);
    return { day: midnight(at), from: Math.ceil((at.getHours() * 60 + at.getMinutes()) / 5) * 5 % 1440, to: null };
  }
  const { date, rest, weekday } = dayIn(text, now), time = timeIn(rest, bare);
  if (!date && !time) return null;
  let day = date || midnight(now), from = time?.from ?? null, to = time?.to ?? null;
  const today = +day === +midnight(now);
  // "9" said at noon means 9 tonight, when am or pm was not given.
  if (today && time && !time.sure && (to ?? from) <= clock && (to ?? from) + 720 < 1440) { from += 720; if (to != null) to += 720; }
  if (today && from != null && (to ?? from) <= clock) { if (!date) day = midnight(now, 1); else if (weekday) day = midnight(now, 7); }
  return { day, from, to };
}

const clockText = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, "0")}`, half = (m) => m % 1440 < 720 ? "AM" : "PM";
export const dayText = (day) => `${DAYS[day.getDay()].slice(0, 3).replace(/^./, (c) => c.toUpperCase())} ${day.getDate()} ${MONTHS[day.getMonth()].replace(/^./, (c) => c.toUpperCase())}`;
/** A real date, because "tomorrow" is wrong by the next morning. */
export function whenText({ day, from, to }) {
  if (from == null) return dayText(day);
  return `${dayText(day)}, ${clockText(from)}${to == null ? ` ${half(from)}` : `${half(from) === half(to) ? "" : ` ${half(from)}`}–${clockText(to)} ${half(to)}`}`;
}
/** The first and last moments of the pickup. */
export const whenSpan = ({ day, from, to }) => { const at = (m) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, m); return { start: at(from ?? 0), end: at(to ?? from ?? 1439) }; };

const UNITS = [[/^(kgs?|kilos?|kilograms?)$/, "kg", 1], [/^(g|gms?|grams?)$/, "kg", 0.001], [/^(l|ltrs?|litres?|liters?)$/, "L", 1], [/^ml$/, "L", 0.001], [/^(pcs?|pieces?|nos?)$/, "pcs", 1], [/^(packs?|packets?)$/, "packs", 1]];
const UNIT = "(kgs?|kilos?|kilograms?|gms?|grams?|g|ltrs?|litres?|liters?|ml|l|pcs?|pieces?|nos?|packs?|packets?)";
const baseOf = (unit) => { const hit = UNITS.find(([words]) => words.test(unit.toLowerCase())); return hit && { unit: hit[1], factor: hit[2] }; };

/** "10 kg chicken, 20 rs, tomorrow 1:30". Returns only what it understood. */
export function readOffer(input, items, now = new Date()) {
  let text = ` ${String(input || "").toLowerCase().replace(/[–—]/g, "-").replace(/(\d),(?=\d{3}\b)/g, "$1")} `;
  const found = {}, take = (pattern) => { const hit = text.match(pattern); if (hit) text = text.replace(hit[0], " , "); return hit; };
  const number = "(\\d+(?:\\.\\d+)?)", per = `(?:\\s*(?:\\/|per|a|each)\\s*${UNIT}\\b)`;
  const price = take(new RegExp(`(?:₹|\\brs\\.?|\\binr)\\s*${number}${per}?`)) || take(new RegExp(`${number}\\s*(?:₹|rs\\b\\.?|rupees?\\b|\\/-)${per}?`)) || take(new RegExp(`${number}${per}`));
  if (price && Number(price[1]) > 0) found.price = Number(price[1]);
  const amount = take(new RegExp(`${number}\\s*${UNIT}\\b`));
  const words = (text.match(/[a-z]+/g) || []).filter((word) => word.length > 2);
  let best = 0;
  for (const item of items) {
    const names = item.product.toLowerCase().match(/[a-z]+/g) || [];
    const hits = names.filter((name) => name.length > 2 && words.some((word) => word === name || `${word}s` === name || `${word}es` === name || word === `${name}s` || (word.length > 4 && near(word, name, word.length > 6 ? 2 : 1)))).length;
    if (hits > best) { best = hits; found.item = item; }
  }
  if (amount) {
    const said = baseOf(amount[2]);
    found.amount = (unit) => { const own = baseOf(unit); return own?.unit === said.unit ? Math.round(Number(amount[1]) * said.factor / own.factor * 100) / 100 : null; };
  } else if (/\b(all|everything)\b/.test(text)) found.share = 1;
  else if (/\bhalf\b(?! an)/.test(text)) found.share = 0.5;
  found.when = readWhen(text, now, false);
  return found;
}
