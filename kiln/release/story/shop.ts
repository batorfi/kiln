// r32 T023 (FR-016, FR-019): the invented tea shop, before the feature and what the feature adds. Everybody and everything in it is made up.
export const FEATURE = "Opening hours on the first page";
export const GOAL = "A small tea shop whose page answers what guests ask on the phone";

const CSS = `body { margin: 0 auto; max-width: 40rem; padding: 1rem; font: 1.05rem/1.5 Georgia, serif; color: #26302b; background: #fbfaf6; }
h1 { font-size: 1.8rem; }
`;
export const BEFORE: Record<string, string> = {
  "README.md": "# Tea shop\n\nThe page of a small tea shop. Plain JavaScript modules, no packages.\n\n- `src/page.mjs` writes the first page.\n- `src/serve.mjs` serves it: `npm start`, then open the address that it says.\n- `site/shop.css` is how it looks.\n\nTests: `npm test`.\n\nThe opening hours are a sentence in `src/page.mjs`. Ask somebody who writes code to change them.\n",
  "package.json": `${JSON.stringify({ name: "tea-shop", private: true, type: "module", scripts: { start: "node src/serve.mjs", test: "node --test tests/" } }, null, 2)}\n`,
  "site/shop.css": CSS,
  "src/page.mjs": "/** The first page, as text. */\nexport function firstPage() {\n  return `<!doctype html>\n<html lang=\"en\">\n<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><title>The tea shop</title><link rel=\"stylesheet\" href=\"/shop.css\"></head>\n<body>\n<h1>The tea shop</h1>\n<p>Forty teas, two tables and a window seat.</p>\n<p>Open most days from ten.</p>\n</body>\n</html>\n`;\n}\n",
  "src/serve.mjs": "import { createServer } from \"node:http\";\nimport { readFileSync } from \"node:fs\";\nimport { firstPage } from \"./page.mjs\";\n\nconst css = readFileSync(new URL(\"../site/shop.css\", import.meta.url), \"utf8\");\nconst server = createServer((request, response) => {\n  if (request.url === \"/shop.css\") return response.writeHead(200, { \"content-type\": \"text/css\" }).end(css);\n  response.writeHead(200, { \"content-type\": \"text/html; charset=utf-8\" }).end(firstPage());\n});\nserver.listen(8080, \"127.0.0.1\", () => console.log(\"http://127.0.0.1:8080\"));\n",
  "tests/page.test.mjs": "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { firstPage } from \"../src/page.mjs\";\n\ntest(\"the first page names the shop\", () => {\n  assert.match(firstPage(), /<h1>The tea shop<\\/h1>/);\n});\n",
};

const DATA = `{
  "zone": "Europe/Vienna",
  "week": {
    "monday": null,
    "tuesday": ["10:00", "18:00"],
    "wednesday": ["10:00", "18:00"],
    "thursday": ["10:00", "20:00"],
    "friday": ["10:00", "18:00"],
    "saturday": ["09:00", "14:00"],
    "sunday": null
  },
  "holidays": {
    "2027-01-01": { "name": "New Year's Day", "hours": null },
    "2027-01-06": { "name": "Epiphany", "hours": ["12:00", "16:00"] },
    "2027-05-01": { "name": "Labour Day", "hours": null }
  }
}
`;
const HOURS_1 = `export const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const TIME = /^([01]\\d|2[0-3]):[0-5]\\d$/;

/** Says which day in the file is wrong, so that whoever wrote it finds it. */
export class HoursError extends Error {}

function checkOne(where, hours) {
  if (hours === null) return;
  const right = Array.isArray(hours) && hours.length === 2 && hours.every((t) => TIME.test(t)) && hours[0] < hours[1];
  if (!right) throw new HoursError(\`The hours for \${where} are wrong. Write two times, such as ["10:00", "18:00"], or null for closed.\`);
}

/** The hours as they stand in the file, or an error that names the day. */
export function checked(hours) {
  for (const day of DAYS) {
    if (!(day in (hours.week ?? {}))) throw new HoursError(\`There are no hours for \${day}. Write null if the shop is closed.\`);
    checkOne(day, hours.week[day]);
  }
  for (const [date, holiday] of Object.entries(hours.holidays ?? {})) {
    if (!holiday.name) throw new HoursError(\`The holiday on \${date} has no name.\`);
    checkOne(date, holiday.hours);
  }
  return hours;
}

/** The hours of one date, such as "2027-01-06". A holiday counts more than its day of the week. */
export function hoursOn(date, hours) {
  const day = DAYS[(new Date(\`\${date}T12:00:00Z\`).getUTCDay() + 6) % 7];
  const holiday = hours.holidays?.[date];
  return { date, day, hours: holiday ? holiday.hours : hours.week[day], holiday: holiday?.name ?? null };
}
`;
const HOURS_2 = `${HOURS_1}
/** Date and time on the clock in the shop, wherever the guest or the server is. */
export function shopClock(now, zone) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const of = (type) => parts.find((p) => p.type === type).value;
  return { date: \`\${of("year")}-\${of("month")}-\${of("day")}\`, time: \`\${of("hour")}:\${of("minute")}\` };
}

export function dayAfter(date) {
  return new Date(Date.parse(\`\${date}T12:00:00Z\`) + 86_400_000).toISOString().slice(0, 10);
}

/** Whether the shop is open at this moment, until when, or when it opens next. */
export function standing(now, hours) {
  const { date, time } = shopClock(now, hours.zone);
  const today = hoursOn(date, hours);
  if (today.hours && time >= today.hours[0] && time < today.hours[1]) return { open: true, until: today.hours[1] };
  if (today.hours && time < today.hours[0]) return { open: false, next: { ...today, today: true } };
  let next = hoursOn(dayAfter(date), hours);
  for (let i = 0; i < 30 && !next.hours; i++) next = hoursOn(dayAfter(next.date), hours);
  return { open: false, next: next.hours ? { ...next, today: false } : null };
}
`;
const VIEW = `import { DAYS, dayAfter, hoursOn, shopClock, standing } from "./hours.mjs";

const named = (day) => day[0].toUpperCase() + day.slice(1);
const safe = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const span = (hours) => (hours ? \`\${hours[0]} to \${hours[1]}\` : "Closed");

function now(state) {
  if (state.open) return \`We are open now, until \${state.until}.\`;
  if (!state.next) return "We are closed. We do not know yet when we open again.";
  return \`We are closed now. We open \${state.next.today ? "today" : \`on \${named(state.next.day)}\`} at \${state.next.hours[0]}.\`;
}

/** The hours of this week, from Monday, as a part of the page. */
export function hoursView(moment, hours) {
  const today = shopClock(moment, hours.zone).date;
  const row = ({ date, day, hours: open, holiday }) => {
    const words = [named(day), date === today ? "today" : "", holiday ? safe(holiday) : ""].filter(Boolean).join(", ");
    return \`<tr\${date === today ? ' class="today"' : ""}><th scope="row">\${words}</th><td>\${span(open)}</td></tr>\`;
  };
  let date = today;
  while (hoursOn(date, hours).day !== DAYS[0]) date = new Date(Date.parse(\`\${date}T12:00:00Z\`) - 86_400_000).toISOString().slice(0, 10);
  const rows = DAYS.map(() => { const r = row(hoursOn(date, hours)); date = dayAfter(date); return r; });
  return \`<section aria-labelledby="hours">
<h2 id="hours">Opening hours</h2>
<p class="now">\${now(standing(moment, hours))}</p>
<table>
\${rows.join("\\n")}
</table>
</section>\`;
}
`;
const css = (today: string): string => `${CSS}
/* opening hours */
.now { font-weight: bold; }
table { border-collapse: collapse; width: 100%; }
th, td { padding: 0.35rem 0.5rem; text-align: left; border-bottom: 1px solid #d9d5c7; }
th { font-weight: normal; }
.today th, .today td { background: #e4eadf; color: ${today}; font-weight: bold; }
`;
const PAGE = "import { hoursView } from \"./hours-view.mjs\";\n\n/** The first page at this moment, as text. */\nexport function firstPage(now, hours) {\n  return `<!doctype html>\n<html lang=\"en\">\n<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><title>The tea shop</title><link rel=\"stylesheet\" href=\"/shop.css\"></head>\n<body>\n<h1>The tea shop</h1>\n<p>Forty teas, two tables and a window seat.</p>\n${hoursView(now, hours)}\n</body>\n</html>\n`;\n}\n";
const SERVE = "import { createServer } from \"node:http\";\nimport { readFileSync } from \"node:fs\";\nimport { firstPage } from \"./page.mjs\";\nimport { readHours } from \"./read-hours.mjs\";\n\nconst css = readFileSync(new URL(\"../site/shop.css\", import.meta.url), \"utf8\");\nconst hours = readHours(new URL(\"../data/hours.json\", import.meta.url));\nconst server = createServer((request, response) => {\n  if (request.url === \"/shop.css\") return response.writeHead(200, { \"content-type\": \"text/css\" }).end(css);\n  response.writeHead(200, { \"content-type\": \"text/html; charset=utf-8\" }).end(firstPage(new Date(), hours));\n});\nserver.listen(8080, \"127.0.0.1\", () => console.log(\"http://127.0.0.1:8080\"));\n";
const READ = "import { readFileSync } from \"node:fs\";\nimport { checked, HoursError } from \"./hours.mjs\";\n\n/** The hours from the file. A mistake in it ends the start, so the page never shows wrong hours. */\nexport function readHours(file) {\n  let found;\n  try {\n    found = JSON.parse(readFileSync(file, \"utf8\"));\n  } catch {\n    throw new HoursError(\"The file with the hours cannot be read. Compare it with the last one that worked.\");\n  }\n  return checked(found);\n}\n";

const TEST_1 = `import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checked, hoursOn } from "../src/hours.mjs";

const HOURS = JSON.parse(readFileSync(new URL("../data/hours.json", import.meta.url), "utf8"));
const changed = (change) => { const h = structuredClone(HOURS); change(h); return h; };

test("each day of the week has the hours of the file", () => {
  assert.deepEqual(hoursOn("2027-01-05", HOURS), { date: "2027-01-05", day: "tuesday", hours: ["10:00", "18:00"], holiday: null });
  assert.deepEqual(hoursOn("2027-01-07", HOURS).hours, ["10:00", "20:00"]);
});
test("a day without hours is closed", () => {
  assert.equal(hoursOn("2027-01-04", HOURS).hours, null);
});
test("a holiday counts more than its day of the week, and has its name", () => {
  assert.deepEqual(hoursOn("2027-01-06", HOURS), { date: "2027-01-06", day: "wednesday", hours: ["12:00", "16:00"], holiday: "Epiphany" });
});
test("a mistake in the file is said with its day", () => {
  assert.equal(checked(HOURS), HOURS);
  assert.throws(() => checked(changed((h) => { h.week.friday = ["18:00", "10:00"]; })), /friday/);
  assert.throws(() => checked(changed((h) => { h.week.friday = ["10", "18:00"]; })), /friday/);
  assert.throws(() => checked(changed((h) => { delete h.week.sunday; })), /sunday/);
  assert.throws(() => checked(changed((h) => { h.holidays["2027-01-06"].name = ""; })), /2027-01-06/);
});
`;
const TEST_2 = `${TEST_1.replace("checked, hoursOn }", "checked, hoursOn, standing }")}
const at = (time) => standing(new Date(time), HOURS);
test("it is open from the first minute until just before the last", () => {
  assert.equal(at("2027-01-05T08:59:00Z").open, false);
  assert.deepEqual(at("2027-01-05T09:00:00Z"), { open: true, until: "18:00" });
  assert.equal(at("2027-01-05T16:59:00Z").open, true);
  assert.equal(at("2027-01-05T17:00:00Z").open, false);
});
test("before it opens, the next time is today", () => {
  const { next } = at("2027-01-05T06:00:00Z");
  assert.deepEqual([next.today, next.day, next.hours[0]], [true, "tuesday", "10:00"]);
});
test("after it closed, the next time skips the days on which it is closed", () => {
  const { next } = at("2027-01-09T15:00:00Z");
  assert.deepEqual([next.today, next.day, next.hours[0]], [false, "tuesday", "10:00"]);
});
test("the clock is the one in the shop, also when summer time begins", () => {
  assert.equal(at("2027-07-06T08:00:00Z").open, true);
  assert.equal(at("2027-01-05T08:30:00Z").open, false);
});
`;
const TEST_3 = `import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hoursView } from "../src/hours-view.mjs";

const HOURS = JSON.parse(readFileSync(new URL("../data/hours.json", import.meta.url), "utf8"));
const at = (time) => hoursView(new Date(time), HOURS);

test("the week begins with Monday, and today is marked in words", () => {
  const rows = [...at("2027-01-05T10:00:00Z").matchAll(/<th scope="row">([^<]+)<\\/th><td>([^<]+)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows, [["Monday", "Closed"], ["Tuesday, today", "10:00 to 18:00"], ["Wednesday, Epiphany", "12:00 to 16:00"], ["Thursday", "10:00 to 20:00"], ["Friday", "10:00 to 18:00"], ["Saturday", "09:00 to 14:00"], ["Sunday", "Closed"]]);
});
test("it says whether the shop is open now, and when it opens next", () => {
  assert.match(at("2027-01-05T10:00:00Z"), /We are open now, until 18:00\\./);
  assert.match(at("2027-01-05T06:00:00Z"), /We are closed now\\. We open today at 10:00\\./);
  assert.match(at("2027-01-09T15:00:00Z"), /We are closed now\\. We open on Tuesday at 10:00\\./);
});
`;
const TEST_PAGE = "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { readHours } from \"../src/read-hours.mjs\";\nimport { firstPage } from \"../src/page.mjs\";\n\nconst HOURS = readHours(new URL(\"../data/hours.json\", import.meta.url));\n\ntest(\"the first page names the shop\", () => {\n  assert.match(firstPage(new Date(), HOURS), /<h1>The tea shop<\\/h1>/);\n});\ntest(\"the first page shows the hours of the file\", () => {\n  assert.match(firstPage(new Date(), HOURS), /<h2 id=\"hours\">Opening hours<\\/h2>/);\n});\n";
const TEST_READ = "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { readHours } from \"../src/read-hours.mjs\";\n\ntest(\"a file that cannot be read ends the start with a sentence\", () => {\n  assert.throws(() => readHours(new URL(\"./none.json\", import.meta.url)), /cannot be read/);\n});\n";
/** What the worker writes for each task, and after the UI review. */
export const TASKS: Record<string, Record<string, string>> = {
  T001: { "tests/hours.test.mjs": TEST_1 }, T002: { "data/hours.json": DATA, "src/hours.mjs": HOURS_1 }, T003: { "tests/hours.test.mjs": TEST_2 }, T004: { "src/hours.mjs": HOURS_2 },
  T005: { "src/read-hours.mjs": READ, "tests/read-hours.test.mjs": TEST_READ }, T006: { "src/hours-view.mjs": VIEW, "src/page.mjs": PAGE, "src/serve.mjs": SERVE, "site/shop.css": css("#8a9b84"), "tests/hours-view.test.mjs": TEST_3, "tests/page.test.mjs": TEST_PAGE },
};
export const REPAIR: Record<string, string> = { "site/shop.css": css("#26302b") };
export const DOCUMENTED = { "README.md": BEFORE["README.md"]!.replace("- `site/shop.css`", "- `data/hours.json` holds the opening hours.\n- `site/shop.css`").replace(/The opening hours are a sentence[\s\S]*$/, "## Change the opening hours\n\nOpen `data/hours.json`. Each day has the time when the shop opens and when it closes, or `null` when it is closed:\n\n```json\n\"tuesday\": [\"10:00\", \"18:00\"]\n```\n\nA holiday stands under `holidays`, with its date, its name and its hours. It counts more than the day of the week.\n\nStart the page again. If something in the file is wrong, it does not start, and says which day it is.\n") };

const mock = (state: string, today: number, holiday: boolean): string => {
  const rows = [["Monday", "Closed"], ["Tuesday", "10:00 to 18:00"], [holiday ? "Wednesday, today, Epiphany" : "Wednesday", holiday ? "12:00 to 16:00" : "10:00 to 18:00"], ["Thursday", "10:00 to 20:00"], ["Friday", "10:00 to 18:00"], ["Saturday", "09:00 to 14:00"], ["Sunday", "Closed"]];
  return `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>The tea shop</title><style>\n${css("#26302b")}</style></head>\n<body>\n<h1>The tea shop</h1>\n<p>Forty teas, two tables and a window seat.</p>\n<section aria-labelledby="hours">\n<h2 id="hours">Opening hours</h2>\n<p class="now">${state}</p>\n<table>\n${rows.map(([d, h], i) => `<tr${i === today ? ' class="today"' : ""}><th scope="row">${i === today && !holiday ? `${d}, today` : d}</th><td>${h}</td></tr>`).join("\n")}\n</table>\n</section>\n</body>\n</html>\n`;
};
export const MOCKUPS = { "mockups/first-page-open.html": mock("We are open now, until 18:00.", 1, false), "mockups/first-page-closed.html": mock("We are closed now. We open on Tuesday at 10:00.", 5, false), "mockups/first-page-holiday.html": mock("We are open now, until 16:00.", 2, true) };
