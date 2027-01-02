// r32 T019, T020 (FR-011, FR-012, FR-013, design p6): what a person sees first, a wrong word, and the factory that is meant.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { WorkshopStore } from "#server/factory-registry.ts";
import { COMMANDS } from "../src/command-list.ts";
import { apart, helpText, nearest, notKnown } from "../src/help.ts";
import { usageOf } from "../src/usage-lines.ts";
import { NEEDS_STORE, withFactoryNamed } from "../src/pick-factory.ts";
import { allowClaude } from "./support/allow-claude.ts";
import { AS_CLAUDE, kiln, startKilnOwner } from "./support/kiln.ts";
import { made } from "./support/made-factory.ts";
import { usage } from "./tools/gen-skills.ts";

test("kiln alone is one screen with the first steps, and every command that it names exists", async () => {
  const all = await Promise.all([[], ["help"], ["--help"], ["-h"]].map((a) => kiln(a))); for (const r of all) { assert.equal(r.code, 0, r.stderr); assert.equal(r.stdout, all[0]!.stdout); assert.equal(r.stderr, ""); }
  const lines = all[0]!.stdout.trimEnd().split("\n"); assert.ok(lines.length <= 24 && lines.every((l) => l.length <= 80), "it fits in a terminal of 80 by 24");
  for (const m of all[0]!.stdout.matchAll(/^(?:\S+(?: day)?)? +kiln ([a-z]+(?: [a-z]+)?) {2,}/gm)) assert.ok(Object.hasOwn(COMMANDS, m[1]!), m[1]);
  for (const m of all[0]!.stdout.matchAll(/kiln help ([a-z]+)/g)) assert.ok(helpText(m[1]), m[1]);
});
test("help about a word, about a group, about all; and about what is not there", async () => {
  assert.match(helpText("gate")!, /kiln gate read +/); assert.doesNotMatch(helpText("gate")!, /kiln roadmap/); assert.match(helpText("gate read")!, /kiln gate read/); assert.doesNotMatch(helpText("gate read")!, /kiln gate approve/);
  const all = helpText("all")!; for (const n of Object.keys(COMMANDS)) assert.ok(all.includes(`kiln ${n}`), n); assert.doesNotMatch(all, /\{|\}|\[[^\]]*\]/, "a sentence with a hole in it");
  const no = await kiln(["help", "gaet"]); assert.equal(no.code, 2); assert.match(no.stderr, /There is no "gaet"\. Did you mean {2}kiln help gate \?/);
});
test("kiln … --help says how a command is written, for each one, and does not run it", async () => {
  for (const n of Object.keys(COMMANDS)) { const text = usageOf(n.split(" ")); assert.ok(text, n); assert.ok(text.split("\n").every((l, i) => i > 0 || l.startsWith("kiln ")), n); assert.doesNotMatch(text, /\$\{/, n); }
  assert.match(usageOf(["feature", "limit"])!, /^kiln feature limit /); assert.ok(usageOf(["feature", "limit"])!.split("\n").length < 4); for (const w of ["read", "commands", "approve"]) assert.match(usageOf(["gate"])!, new RegExp(`^kiln gate ${w}`, "m")); assert.equal(usageOf(["bananas"]), null);
  for (const a of [["gate", "approve", "--help"], ["gate", "--help"], ["uninstall", "--help"], ["now", "-h"]]) { const r = await kiln(a); assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /^kiln /); assert.equal(r.stderr, ""); }
});
test("a wrong word gets the nearest one, and one that is near to nothing gets no guess", async () => {
  assert.equal(apart("nedes", "needs"), 1); assert.equal(apart("gate", "gate"), 0); assert.equal(nearest("xy", ["now", "gate"]), null);
  assert.equal(notKnown(["nedes"]), 'There is no "nedes". Did you mean  kiln needs ?'); assert.equal(notKnown(["gate", "raed"]), 'There is no "gate raed". Did you mean  kiln gate read ?'); assert.equal(notKnown(["bananas"]), 'There is no "bananas". kiln help shows what there is.');
  for (const n of Object.keys(COMMANDS)) assert.equal(notKnown(n.split(" ")), null, n); assert.equal(notKnown(["_try"]), null); assert.equal(notKnown([]), null); assert.doesNotMatch(notKnown(["\u001b[31mred"])!, /\u001b/);
  const r = await kiln(["nedes"]); assert.equal(r.code, 2); assert.match(r.stderr, /Did you mean/); assert.equal(r.stdout, "");
});
test("kiln --version says the version, the commit and where it came from, in one line", async () => { for (const a of ["--version", "-v", "version"]) { const r = await kiln([a]); assert.equal(r.code, 0); assert.match(r.stdout, /^kiln \d+\.\d+\.\d+\S* \([0-9a-f]{7}, (from source|installed)\)\n$/); } });
test("no text of help names a row of our roadmap", () => {
  const bad = usage().map((l) => l.text).filter((l) => /\br\d{2}\b|\b(?:US|SETUP-|HOST-|WEB-|HITL-)\d/.test(l)).map((l) => l.trim().slice(0, 120));
  assert.deepEqual(bad, []); assert.doesNotMatch(helpText("all")!, /\br\d{2}\b/);
});

/** These say in their usage that they need a factory, and are not in the list: with the reason. */
const OTHERWISE = ["needs" /* without it, in words over every factory */, "feature journey", "record at", "flow list" /* they find it themselves */, "note promote", "feed route", "check config" /* only with some of their words */, "feed share", "team init", "team join" /* --store stands in the line of another */, "workshop register" /* it makes one known */];
test("every command that needs a factory is one that finds it", () => {
  const lines = usage(), needs = Object.keys(COMMANDS).filter((n) => /--store/.test(lines.filter((l) => l.names.includes(n)).map((l) => l.text).join("\n").replace(/\[[^\[\]]*\]/g, "").replace(/\[[^\[\]]*\]/g, "")));
  assert.deepEqual(needs.filter((n) => !NEEDS_STORE.has(n)).sort(), [...OTHERWISE].sort()); assert.deepEqual([...NEEDS_STORE].filter((n) => !Object.hasOwn(COMMANDS, n)), []);
});
test("the only factory is meant, --in names one, several are named, and what needs none is left alone", () => made(async ({ root, config, host, factory }) => {
  const at = ["--host-dir", host, "--config-dir", config], pick = (...a: string[]) => withFactoryNamed([...a, ...at]), store = ["--store", factory.storePath];
  assert.match(withFactoryNamed(["roadmap", "rows", "--host-dir", join(root, "none"), "--config-dir", join(root, "none")]) as string, /no factory yet\. kiln init makes one/);
  assert.deepEqual(pick("roadmap", "rows"), ["roadmap", "rows", ...at, ...store]); assert.deepEqual(pick("roadmap", "rows", "--in", "shop"), ["roadmap", "rows", ...at, ...store]); assert.deepEqual(pick("roadmap", "rows", "--in=SHOP"), ["roadmap", "rows", ...at, ...store]);
  assert.match(pick("roadmap", "rows", "--in", "moon") as string, /no factory "moon"\. It has: Shop/);
  for (const same of [["now"], ["roadmap", "rows", "--store", "x"], ["roadmap", "rows", "--help"], ["roadmap"], ["concept", "check", "a", "--from-space", "s"], ["note", "promote", "--confirm", "p"], ["feed", "route", "--id", "1", "--destination", "note"]]) assert.deepEqual(pick(...same), [...same, ...at], same.join(" "));
  assert.deepEqual(withFactoryNamed(["spike", "ask", "s", ...at, "--", "--in"]), ["spike", "ask", "s", ...at, ...store, "--", "--in"], "what stands after -- is not KILN's");
  for (const w of [["wiki", "search", "late"], ["wiki", "read", "Loans"], ["wiki", "for-zed"]]) { assert.deepEqual(pick(...w), [...w, ...at, ...store], "the pages of the one factory are meant"); assert.deepEqual(pick(...w, "--vault", "workshop"), [...w, "--vault", "workshop", ...at]); const none = [...w, "--host-dir", join(root, "none"), "--config-dir", join(root, "none")]; assert.deepEqual(withFactoryNamed(none), none, "without a factory it reads what there is"); }
  // r70: a workshop that is set up and was never started has no folder `host` yet. Its factories stand beside the settings, and are there all the same
  const fresh = join(root, "fresh"); mkdirSync(join(fresh, "workshop"), { recursive: true }); const w = new WorkshopStore(join(fresh, "workshop")); try { w.registerFactory("till", join(root, "till"), "Till", 1); } finally { w.close(); }
  for (const c of ["now", "needs"]) { const r = await kiln([c, "--host-dir", join(fresh, "host"), "--config-dir", fresh]); assert.doesNotMatch(r.stdout + r.stderr, /no factory yet/, c); assert.match(r.stdout + r.stderr, /Till/, c); }
  mkdirSync(host, { recursive: true }); const s = new WorkshopStore(host); try { s.registerFactory("till", join(root, "till"), "Till", 1); } finally { s.close(); }
  assert.match(pick("roadmap", "rows") as string, /This workshop has 2 factories\. Say which one with --in: /); assert.deepEqual(pick("roadmap", "rows", "--in", "shop"), ["roadmap", "rows", ...at, ...store]);
  assert.deepEqual(withFactoryNamed(["roadmap", "rows", ...at], true), ["roadmap", "rows", ...at], "another agent hears no names");
  const said = await kiln(["roadmap", "rows", ...at]); assert.equal(said.code, 2); assert.match(said.stderr, /^This workshop has 2 factories\. Say which one with --in: [^\n]+\.\n$/);
}));
test("kiln needs says in words what waits, and which factory was not asked; Claude hears only what it may", () => made(async ({ root, config, host, factory }) => {
  mkdirSync(host); mkdirSync(join(root, "me")); const at = ["--host-dir", host, "--config-dir", config], ask = (...a: string[]) => kiln(["needs", ...a, ...at], { HOME: join(root, "me") });
  const still = await ask(); assert.equal(still.code, 3); assert.match(still.stdout, /^Shop +is not running: what waits there is not on this list\. kiln owner --in "Shop" starts it$/m);
  const own = startKilnOwner(factory.storePath, {}, 60_000, undefined, ["--host-dir", host]);
  try {
    await own.ready; const r = await ask(); assert.equal(r.code, 0, r.stderr); assert.doesNotMatch(r.stdout, /[{}]|gate:|unreachable/);
    const j = JSON.parse((await ask("--json")).stdout); assert.ok(Array.isArray(j.items)); assert.deepEqual(j.silent, []); if (j.items.length === 0) assert.match(r.stdout, /^Nothing waits for you\.$/m);
    const raw = await kiln(["needs", "--store", factory.storePath]); assert.ok(Array.isArray(JSON.parse(raw.stdout)), "for scripts it is as it was"); assert.match((await ask("--in", "moon")).stderr, /no factory "moon"/);
    const claude = () => kiln(["needs", ...at], { ...AS_CLAUDE, HOME: join(root, "me") }); const no = await claude(); assert.notEqual(no.code, 0); assert.match(no.stderr, /may not ask about/); assert.equal(no.stdout, "");
    await allowClaude(host, config, factory.storePath); const yes = await claude(); assert.equal(yes.code, 0, yes.stderr);
  } finally { own.kill("SIGTERM"); await own.exited; }
}));
