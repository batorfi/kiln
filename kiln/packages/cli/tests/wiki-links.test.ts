// r64 T024 (design l6): `kiln wiki links` and `kiln wiki read`: a look with its price before, one suggestion after the other, the numbers for a script, and the page with what it is related to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { linksCommand } from "../src/links-command.ts";
import { until, withLinks, type Links } from "./support/links.ts";

const base = (x: Links): string[] => ["--store", x.w.storeDir, "--config-dir", x.w.config, "--host-dir", x.w.host, "--vault-path", x.wiki, "--by", "human@ana"];
const run = (x: Links, ...a: string[]) => x.run("wiki", "links", ...a, ...base(x)), file = (x: Links, n: string): string => readFileSync(join(x.wiki, `pages/${n}.md`), "utf8");
const list = async (x: Links): Promise<{ n: number; key: string; kind: string; a: { name: string }; b: { name: string } }[]> => JSON.parse((await run(x, "--json")).stdout);
/** The command in this process, with a person who answers. */
async function talk(x: Links, args: string[], answers: string[]): Promise<{ code: number; out: string; asked: string[] }> {
  const asked: string[] = [], out: string[] = [], [log, error] = [console.log, console.error]; console.log = console.error = (s: string) => { out.push(String(s)); };
  try { return { code: await linksCommand([...args, ...base(x)], async (q) => { asked.push(q); return answers.shift() ?? null; }), out: out.join("\n"), asked }; } finally { console.log = log; console.error = error; }
}

test("a look says its size and price and begins only after a yes; what it found is decided one after the other", () => withLinks(async (x) => {
  const no = await run(x, "look"); assert.equal(no.code, 1); assert.match(no.stdout, /KILN reads 40 pages of this factory and looks for pages that belong together\.\nWith gemma-test, on this machine\. It costs nothing/); assert.match(no.stderr, /To begin it: --yes/); assert.equal(x.linked.length, 0);
  assert.match((await talk(x, ["look"], ["n"])).out, /Nothing was begun\./); assert.equal(x.linked.length, 0);
  const l = await talk(x, ["look"], ["y"]); assert.equal(l.code, 0, l.out); assert.match(l.out, /40 of 40 pages, \d+ suggestions\nNo page was changed\. kiln wiki links decides on them\./);
  const all = await list(x), d = await talk(x, [], ["what", "y", "n", "l", "s"]); assert.equal(d.code, 0, d.out); assert.equal(d.asked.length, 5, "a word that is no answer is asked again"); assert.match(d.out, new RegExp(`1 of ${all.length}\\n`)); assert.match(d.out, /Both pages show it now\. kiln wiki links undo \d+ takes it back\./); assert.match(d.out, /it is also a finding/);
  const left = await list(x); assert.equal(left.length, all.length - 2); assert.match(file(x, all[0].a.name), /## Related\n\n- Contradicts \[\[/);
  const u = await run(x, "undo", String(all[0].n)); assert.equal(u.code, 0, u.stderr); assert.doesNotMatch(file(x, all[0].a.name), /## Related/); const b = await run(x, "bring-back", String(all[1].n)); assert.equal(b.code, 0, b.stderr); const still = (l: unknown[]) => (l as { at: number }[]).map(({ at: _at, ...k }) => k); assert.deepEqual(still(await list(x)), still(all), "everything is as it was, with the same numbers");
  const again = await run(x, "look", "--yes"); assert.equal(again.code, 0); assert.match(again.stdout, /No page is new or changed/);
}));

test("in a script: numbers, more than one at once, an unknown one changes nothing, and wrong use is told apart from a refusal", () => withLinks(async (x) => {
  assert.equal((await run(x, "look", "--yes")).code, 0); const all = await list(x), pair = all.find((r) => r.a.name === "payment-retries")!, other = all.find((r) => r.kind === "see also")!;
  const bad = await run(x, "accept", String(pair.n), "9999"); assert.equal(bad.code, 1); assert.match(bad.stderr, /No suggestion has this number: 9999\. Nothing was changed\./); assert.equal((await list(x)).length, all.length);
  const two = await run(x, "accept", String(pair.n), String(other.n)); assert.equal(two.code, 0, two.stderr); assert.match(two.stdout, /2 accepted\./);
  const r = await x.run("wiki", "read", "payment-retries", ...base(x).slice(0, -2)); assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /^# Trying a payment again\n/); assert.match(r.stdout, /\nRelated\n  Rests on  Card payments: what the bank allows  \(bank-rules\)\n            They belong together\./); assert.doesNotMatch(r.stdout, /## Related|origins:/); assert.equal((await x.run("wiki", "read", "nothing", ...base(x).slice(0, -2))).code, 1);
  assert.equal((await run(x, "remove", String(pair.n))).code, 0); assert.doesNotMatch(file(x, "bank-rules"), /payment-retries/); assert.equal((await run(x, "remove", String(pair.n))).code, 1);
  const kind = JSON.parse((await run(x, "--kind", "replaces", "--json")).stdout); assert.ok(kind.length > 0 && kind.every((k: { kind: string }) => k.kind === "replaces"));
  for (const w of [["accept"], ["accept", "x"], ["undo", "1", "2"], ["burn"], ["--kind", "odd"], ["stop", "--most", "1"], ["look", "--most", "much", "--yes"], ["accept", "1", "--yes"]]) assert.equal((await run(x, ...w)).code, 2, w.join(" "));
  const shown = await run(x); assert.equal(shown.code, 0); assert.match(shown.stdout, /^\d+  /, "without a terminal it lists and asks nothing");
}));

test("a look is stopped, goes on and is left; who may not write reads and decides nothing", async () => {
  let slow = true; await withLinks(async (x) => {
    const going = run(x, "look", "--yes"); await until(async () => x.linked.length, (n) => n > 3); const s = await run(x, "stop"); assert.equal(s.code, 0, s.stderr); const first = await going; assert.equal(first.code, 1); assert.match(first.stderr, /What was found stays\. kiln wiki links go-on reads the rest/);
    assert.equal((await run(x, "stop")).code, 1); assert.match((await run(x, "look", "--yes")).stderr, /A look has stopped/); slow = false; const on = await run(x, "go-on"); assert.equal(on.code, 0, on.stderr); assert.match(on.stdout, /40 of 40 pages/); assert.equal((await run(x, "leave")).code, 1);
  }, { says: async (t) => { const { plays } = await import("../../knowledge/tests/support/look-play.ts"); if (slow) await new Promise((r) => setTimeout(r, 200)); return plays(t); } });
  await withLinks(async (x) => { const r = await run(x, "look", "--yes"); assert.equal(r.code, 1); assert.match(r.stderr, /ben/); assert.equal(x.linked.length, 0); assert.equal((await run(x)).code, 0); }, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ben\n    roles: [Curator]\n  - person: human@ana\n    roles: [Observer]\n" });
});
