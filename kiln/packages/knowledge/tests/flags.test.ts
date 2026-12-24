// r56 T003 (FR-010 to FR-013): one judgement for a page, in words, with its reason.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { WikiFindingDocData } from "#durable/types.ts";
import { flagsIn, sayFlag, type Flag, type FlagSources } from "#knowledge/flags.ts";
import { checkDrift } from "#knowledge/lint.ts";
import { commit, page, put, withVaults } from "./support/vaults.ts";

const names = (f: Flag[]): string[] => f.map((x) => `${x.flag}:${x.state}`);
const finding = (text: string, on: string | null, status: "open" | "resolved" = "open"): WikiFindingDocData => ({ id: "f", page: on, text, status });

test("each flag is said with its reason, and a page with nothing to say has none", () => withVaults(async (v) => {
  const src: FlagSources = { code: v.code, findings: [finding("contradicts [[note-3]] about the number of months", "pages/retention.md")] }, of = flagsIn(v.factory, src).of;
  assert.deepEqual(await of("pages/note-1.md"), []); assert.deepEqual(await of("pages/calm.md"), []);
  const drifted = await of("pages/billing-retries.md");
  assert.deepEqual(names(drifted), ["drifted:yes"]); assert.match(drifted[0].reason, /^src\/retry\.ts has changed since [0-9a-f]{7}$/);
  assert.deepEqual(names(await of("pages/contract.md")), ["restricted:yes"]); assert.equal((await of("pages/contract.md"))[0].reason, "it is marked so");
  assert.equal(sayFlag((await of("pages/rests-on-contract.md"))[0]), "Restricted (it rests on contract, which is)");
  assert.deepEqual(names(await of("pages/retention.md")), ["contradicted:yes"]); assert.deepEqual(names(await of("pages/note-3.md")), ["contradicted:yes"]); // both sides
  assert.deepEqual(names(await of("pages/old-and-exploratory.md")), ["due:yes"]); assert.match((await of("pages/old-and-exploratory.md"))[0].reason, /41 days ago \(limit: 30\)/);
  assert.deepEqual(names(await of("pages/lonely.md")), ["orphaned:yes"]); // a link to itself does not count
}));

test("what cannot be told is unknown, never silence and never a change", () => withVaults(async (v) => {
  const lost = await flagsIn(v.factory, { code: v.code }).of("pages/lost-commit.md");
  assert.deepEqual(names(lost), ["drifted:unknown"]); assert.match(sayFlag(lost[0]), /^Drifted: unknown \(it cannot be told whether src\/retry\.ts has changed since 0123456\)$/);
  for (const code of [null, `${v.dir}/nowhere`]) assert.deepEqual(names(await flagsIn(v.factory, { code }).of("pages/billing-retries.md")), ["drifted:unknown"]);
  assert.deepEqual(await flagsIn(v.factory, { code: null }).of("pages/note-1.md"), []); // it cites no code
  assert.equal((await checkDrift(v.factory, v.code)).find((d) => d.page === "pages/lost-commit.md")?.unknown, true); // the check says the same
}));

test("a settled contradiction is no flag, and another kind of finding is not called a contradiction", () => withVaults(async (v) => {
  const of = flagsIn(v.factory, { code: v.code, findings: [finding("contradicts note-3", "pages/retention.md", "resolved"), finding("has no citation", "pages/retention.md")] }).of;
  assert.deepEqual(await of("pages/retention.md"), []);
}));

test("a page of a scan and a concept are judged by those who can: changed, unsure, and without them unknown", () => withVaults(async (v) => {
  put(v.factory, { "pages/scan.md": page("Scan", "x", [`commit: ${v.first}`]) }); commit(v.factory);
  const by = (o: { drifted: boolean; why?: string; unsure?: true } | undefined, st = { changed: [] as string[], cannotTell: [] as string[] }): Promise<Flag[]> => flagsIn(v.factory, { code: v.code, judges: { scanned: async (p, head) => { assert.equal(p, "pages/scan.md"); assert.equal(head, v.second); return o; }, standing: async () => st } }).of("pages/scan.md").then((f) => f.filter((x) => x.flag === "drifted"));
  assert.deepEqual(await by({ drifted: true, why: "2 files changed" }), [{ flag: "drifted", state: "yes", reason: "2 files changed" }]);
  assert.deepEqual(names(await by({ drifted: true, why: "cannot be read", unsure: true })), ["drifted:unknown"]); assert.deepEqual(await by({ drifted: false }), []);
  assert.deepEqual(names(await by({ drifted: false }, { changed: ["i3"], cannotTell: ["i4"] })), ["drifted:yes"]); assert.deepEqual(names(await by({ drifted: false }, { changed: [], cannotTell: ["i4"] })), ["drifted:unknown"]);
  assert.deepEqual(names((await flagsIn(v.factory, { code: v.code }).of("pages/scan.md")).filter((x) => x.flag === "drifted")), ["drifted:unknown"]);
}));

test("a page that is not there has no flags, and broken or odd pages do no harm", () => withVaults(async (v) => {
  const of = flagsIn(v.factory, { code: v.code }).of;
  for (const p of ["nothing", "broken", "no-title", "hostile", "odd-bytes"]) assert.deepEqual(await of(`pages/${p}.md`), [], p);
}));
