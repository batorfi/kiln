// r70: what a feature is given of the knowledge base: what fits, little of it, and nothing that has to stay on this machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { knownFor, MOST_KNOWN, PART, ROOM } from "../src/known-pages.ts";

const LABELS = "origins: [\"external\"]\nmaturity: exploratory\n", WORDS = "Opening hours on the first page\nGuests ask for holidays";
async function with_(files: Record<string, string>, run: (ask: (elsewhere?: boolean, words?: string) => ReturnType<typeof knownFor>) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k70known-")); for (const [p, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), text); }
  try { await run((elsewhere = false, words = WORDS) => knownFor([{ scope: "factory", path: join(dir, "f") }, { scope: "workshop", path: join(dir, "w") }], { feature: "opening-hours", words, elsewhere })); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const page = (title: string, text: string, more = ""): string => `---\n${LABELS}${more}---\n# ${title}\n\n${text}\n`;

test("the pages that fit are given, from both bases, with where they come from and without what stands at their head", () => with_({
  "f/pages/holidays.md": page("Holidays", "The shop keeps its opening hours for holidays in a list."), "w/pages/hours.md": page("Opening hours", "Write hours with a zone."), "f/pages/payments.md": page("Payments", "Amounts are in cents. The page has no colour."),
}, async (ask) => {
  const got = await ask(); assert.deepEqual(got.map((p) => p.name).sort(), ["factory:holidays", "workshop:hours"]); const h = got.find((p) => p.name === "factory:holidays")!;
  assert.equal(h.title, "Holidays"); assert.equal(h.says, "external · exploratory"); assert.match(h.text, /in a list/); assert.doesNotMatch(h.text, /maturity/); assert.equal(h.cut, undefined);
}));
test("a page that shares one word only is left out, and so is what KILN wrote about this feature itself", () => with_({ "f/pages/first.md": page("First steps", "How to begin."), "f/pages/opening-hours-story.md": page("Opening hours", "The opening hours on the first page, for guests.") }, async (ask) => { assert.deepEqual(await ask(), []); }));
test("a restricted page, and one that rests on it, go to a model on this machine and to no other", () => with_({
  "f/pages/a.md": page("Opening hours", "Guests and holidays.", "restricted: true\n"), "f/pages/b.md": page("Hours of holidays", "Guests ask.", "sources: [\"[[a]]\"]\n"), "f/pages/c.md": page("Guests and hours", "Open to all."),
}, async (ask) => { assert.equal((await ask(false)).length, 3); assert.deepEqual((await ask(true)).map((p) => p.name), ["factory:c"]); }));
test("never more pages and signs than there is room for, and of a long one the part that fits best", () => with_({
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`f/pages/p${i}.md`, page(`Opening hours ${i}`, "guests and holidays. ".repeat(20))])), "w/pages/long.md": page("Long", `${"Nothing of use here.\n\n".repeat(600)}Opening hours opening hours holidays guests first page.\n`),
}, async (ask) => {
  const got = await ask(); assert.equal(got.length, MOST_KNOWN); assert.ok(got.reduce((n, p) => n + p.text.length, 0) <= ROOM); const [long] = await ask(false, "opening hours holidays guests first page long"); const l = [long, ...(await ask(false, "long opening first"))].find((p) => p!.name === "workshop:long");
  if (l) { assert.equal(l.cut, true); assert.ok(l.text.length <= PART + 200); assert.match(l.text, /Opening hours opening hours/); }
}));
test("without a knowledge base, or without words that say something, nothing is given", async () => { assert.deepEqual(await knownFor([{ scope: "factory", path: "/nowhere/at/all" }], { feature: "x", words: WORDS, elsewhere: false }), []); await with_({ "f/pages/a.md": page("The", "the and of") }, async (ask) => assert.deepEqual(await ask(false, "the and of"), [])); });
