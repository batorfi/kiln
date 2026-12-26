// r44 T011 to T014 (FR-001, FR-002, FR-006, design 1): what a judge found, with its places, in the brief on the page and in the terminal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describeFindings } from "../src/brief-text.ts";
import { FactoryPlaces, PlaceService } from "../src/place-service.ts";
import { FOUND, gateRoom } from "./support/gate-room.ts";

const items = (v: any): any[] => v.parts.flatMap((p: any) => p.blocks).filter((b: any) => b.kind === "items").flatMap((b: any) => b.items);
test("a finding opens in the factory's copy at its line, though no commit holds it; a wrong place is told and does not open", () => gateRoom(FOUND, async (x) => {
  const v = await x.read(), of = (t: string): any => items(v).find((i) => i.text === t), first = of(FOUND[0]!.text).places[0];
  assert.deepEqual([first.file, first.from, first.copy], ["loans.ts", 2, "work"]); assert.deepEqual(of(FOUND[1]!.text).places, [{ missing: "The judge named no place." }]);
  const wrong = of(FOUND[2]!.text).places.map((p: any) => p.missing); assert.match(wrong[0], /named nowhere\.ts:3\. There is no such file/); assert.match(wrong[1], /named loans\.ts:90\. The file has \d lines, so/); assert.match(JSON.stringify(v), /It has 3 findings\. For 1 of them KILN found the place/);
  assert.deepEqual(await x.places.open(first.seal), { state: "opened", line: 2, copy: "work" }); assert.deepEqual(x.zed.starts(), [[x.ws, join(x.ws, "loans.ts") + ":2"]]);
  assert.match(JSON.stringify(v.parts.find((p: any) => p.n === 3)), /1 file, 2 lines added, 1 removed, and 1 new file that no commit holds yet/); assert.equal(v.folder.file, "");
  assert.equal(JSON.stringify((await x.read()).parts), JSON.stringify(v.parts), "read again, nothing has changed"); assert.ok(!JSON.stringify(v).includes(x.ws), "no path of this machine");
  writeFileSync(join(x.ws, "loans.ts"), "// agreed\n// and more\nexport const DAYS = 14;\n"); assert.deepEqual(await x.places.open(first.seal), { state: "moved", line: 3 });
}));
test("the terminal shows the same places, and what is wrong with the others", () => {
  const v = { verdict: "objection", note: "n", basisNamed: true, findings: [{ text: "a", basis: ["specification"], places: [{ file: "a.ts", from: 2, to: 4, found: true }, { file: "b\u001b[31m.ts", from: 1, to: 1, found: false, why: "no file" }] }] }, said = describeFindings(v as never).join("\n");
  assert.match(said, /\n {4}at a\.ts:2-4\n {4}The judge named b.*There is no such file/); assert.ok(!said.includes("\u001b"));
});
test("what a concept was read from is a place, if its commit is here", () => gateRoom([], async (x) => {
  const { gitIn } = await import("../../scan/tests/support/repo.ts"), at = gitIn(x.own, "rev-parse", "HEAD").trim().slice(0, 12), f = new FactoryPlaces(new PlaceService({ hostDir: join(x.own, "../host"), me: () => "human@anna", zed: () => x.zed.command }), "shop", x.ws);
  const r = await f.inParts({ parts: [{ text: "a", cites: [{ ref: "loans.ts:2", at }] }, { text: "b", cites: [{ ref: "loans.ts:2", at: "0123456789ab" }] }, { text: "c" }] }) as any; assert.deepEqual([r.parts[0].places[0].file, r.parts[0].places[0].copy, r.parts[1], r.parts[2]], ["loans.ts", "own", { text: "b" }, { text: "c" }]);
  assert.equal((await f.service.open(r.parts[0].places[0].seal)).state, "opened"); assert.deepEqual(x.zed.starts().at(-1), [x.own, join(x.own, "loans.ts") + ":2"], "in the person's copy");
}));
test("every page that can name a place has the part that opens it, and none shows one by itself", () => {
  const web = new URL("../../web/public/", import.meta.url), read = (f: string): string => readFileSync(new URL(f, web), "utf8"), bad: string[] = [];
  for (const f of readdirSync(web).filter((x) => x.endsWith(".html"))) { const t = read(f); if (t.includes("/screen-kit.js") && !t.includes("/place.js")) bad.push(`${f} has no place.js`); }
  // a script that puts a file and a line together by itself shows a place that does not open
  for (const f of readdirSync(web).filter((x) => x.endsWith(".js") && x !== "place.js")) for (const m of read(f).matchAll(/(?<!e)\.(?:file|source|path) \+ ":" \+|\be\.file \+ ":" \+ (?!e\.line \+ "\)")|\/explore\/place/g)) bad.push(`${f}: ${m[0]}`);
  assert.deepEqual(bad, []); assert.ok(existsSync(new URL("place.js", web)));
});
