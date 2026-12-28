// r64 T008, T009 (FR-006, FR-009, FR-016, FR-017, research R4): a person decides, both files and the store follow, and every step back is letter for letter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Found } from "#knowledge/related/ask.ts";
import { asChange, change, decideRelated, digestOfRelation, follow, standOf, type Decided, type Doing, type NotDecided, type Place } from "#knowledge/related/decide.ts";
import { readRelated } from "#knowledge/related/section.ts";
import { pairOf, placesFor, relationKey, whyNotAsked, type Own } from "#knowledge/related/view.ts";
import { listFindings } from "#knowledge/operations.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { otherWay, type RelationPhrase } from "#knowledge/related/section.ts";
import { relatedBase } from "../support/related-base.ts";
import { room, type Room } from "../support/related-room.ts";
import { commit, git, page } from "../support/vaults.ts";

const ANNA = "human@anna", BEN = "human@ben";
const place = (r: Room, scope: Own = "factory"): Place => ({ f: r.f, vaults: r.vaults, scope, storeDir: r.store });
let n = 0;
const act = async (r: Room, what: Doing, by = ANNA, key = `k${++n}`, scope: Own = "factory"): Promise<Decided & NotDecided> => (await decideRelated(place(r, scope), key, by, what)) as Decided & NotDecided;
/** As a look leaves it: a suggestion, or with `atOnce` a line on the page that was just added. */
async function suggest(r: Room, x: string, kind: RelationPhrase, y: string, quotes: [string, string], atOnce?: string, scope: Own = "factory"): Promise<string> {
  const v = await follow(place(r, scope)), [a, b] = pairOf(x, y), key = relationKey(scope, x, y), f: Found = { key, a, b, kind: a === x ? kind : otherWay(kind), reason: `Because of ${x}.`, quotes: a === x ? { a: quotes[0], b: quotes[1] } : { a: quotes[1], b: quotes[0] }, places: placesFor(v, x, y) };
  await change(place(r, scope), v, { decision: `t${++n}`, what: "found", by: "factory", person: false, summary: "related: found" }, [asChange(f, "look-1", atOnce ? [atOnce] : [])]);
  return key;
}
const bank = (r: Room, atOnce?: string): Promise<string> => suggest(r, "payment-retries", "rests on", "bank-rules", ["tried again after 1, 5", "at most three times"], atOnce);
const back = (r: Room): Promise<string> => suggest(r, "refunds", "see also", "returns", ["Money goes back the way", "They print the slip"]);
const stand = async (r: Room, key: string, scope: Own = "factory") => standOf((await r.view(scope)).docs.get(key)!);
const FILES = relatedBase(), was = (name: string): string => FILES[`pages/${name}.md`];
const says = (r: Room, name: string): string[] => readRelated(r.page(name)).lines.map((l) => `${l.phrase} ${l.link}`);
const events = async (r: Room, type: string) => (await withReader(r.store, (x) => collect(readRecord(fromReader(x))))).filter((e) => e.type === type);

test("a suggestion changes no page; accepted, both pages say it the right way round, in one commit under the person's name; undone, both are as before", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r); assert.equal(r.page("bank-rules"), was("bank-rules")); assert.deepEqual(await stand(r, key), { state: "open", lines: [], wants: ["payment-retries", "bank-rules"], down: [] });
  const commits = r.log().length, done = await act(r, { do: "accept", relations: [{ key }] });
  assert.deepEqual([done.done, done.left], [[key], []]); assert.deepEqual(says(r, "payment-retries"), ["rests on bank-rules"]); assert.deepEqual(says(r, "bank-rules"), ["is the ground for payment-retries"]);
  assert.ok(r.page("bank-rules").startsWith(was("bank-rules"))); assert.equal(r.log().length, commits + 1); assert.equal(git(r.vaults.factory, ["log", "-1", "--format=%ae"]), ANNA); assert.equal(git(r.vaults.factory, ["status", "--porcelain"]), "");
  const undone = await act(r, { do: "undo", decision: done.decision }, BEN); assert.deepEqual(undone.done, [key]);
  for (const p of ["payment-retries", "bank-rules"]) assert.equal(r.page(p), was(p)); assert.equal((await stand(r, key)).state, "open");
  assert.match((await act(r, { do: "undo", decision: done.decision })).detail, /cannot be undone any more/);
  const told = await events(r, "wiki.related-decided"); assert.deepEqual(told.map((e) => (e.data as { what: string }).what), ["accepted", "undone"]); assert.doesNotMatch(JSON.stringify(told), /Because of|payment-retries/, "no name, no reason (FR-020)");
}));

test("several are one change; one that cannot be done is left with its reason, and the others go on", () => room({ factory: FILES }, async (r) => {
  const a = await bank(r), b = await back(r), c = await suggest(r, "bank-rules", "replaces", "card-rules-2024", ["The amount may not change", "up to ten times"]);
  writeFileSync(join(r.vaults.factory, "pages/returns.md"), `${was("returns")}Not committed.\n`);
  const commits = r.log().length, done = await act(r, { do: "accept", relations: [a, b, c, a, "nothing"].map((key) => ({ key })) });
  assert.deepEqual(done.done, [a, c]); assert.deepEqual(done.left.map((l) => l.relation), ["nothing", b]); assert.match(done.left[1].why, /pages\/returns\.md has changes that are not committed/); assert.equal(r.log().length, commits + 1);
  assert.deepEqual(says(r, "bank-rules"), ["is the ground for payment-retries", "replaces card-rules-2024"]); assert.equal(r.page("refunds"), was("refunds")); assert.equal((await stand(r, b)).state, "open");
  await act(r, { do: "undo", decision: done.decision }); for (const p of ["payment-retries", "bank-rules", "card-rules-2024"]) assert.equal(r.page(p), was(p));
}));

test("turned down it is not asked about again, until a person brings it back", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r), commits = r.log().length; assert.deepEqual((await act(r, { do: "turn-down", relations: [{ key }] })).done, [key]);
  assert.equal(whyNotAsked(await r.view(), "bank-rules", "payment-retries"), "turned-down"); assert.equal(r.log().length, commits, "no file changes");
  const late = await act(r, { do: "accept", relations: [{ key }] }, BEN); assert.deepEqual([late.done, late.left[0].why], [[], "anna has turned this down already"]);
  await act(r, { do: "bring-back", relations: [{ key }] }, BEN); assert.equal((await stand(r, key)).state, "open"); assert.equal((await act(r, { do: "accept", relations: [{ key }] })).done.length, 1);
}));

test("two people: the first counts, the second hears who it was; what changed since it was shown is not done", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r), digest = digestOfRelation((await r.view()).docs.get(key)!);
  const [one, two] = await Promise.all([act(r, { do: "accept", relations: [{ key, digest }] }, ANNA), act(r, { do: "turn-down", relations: [{ key, digest }] }, BEN)]);
  assert.equal(one.done.length, 1); assert.deepEqual(two.left, [{ relation: key, why: "anna has accepted this already" }]);
  const other = await back(r); assert.match((await act(r, { do: "accept", relations: [{ key: other, digest: "0".repeat(16) }] })).left[0].why, /has changed since you saw it/);
}));

test("the same key gives the same answer and changes nothing again", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r), one = await act(r, { do: "accept", relations: [{ key }] }, ANNA, "same"), commits = r.log().length, two = await act(r, { do: "accept", relations: [{ key }] }, ANNA, "same");
  assert.deepEqual([two.done, two.commit], [one.done, one.commit]); assert.equal(r.log().length, commits);
}));

test("after an addition the new page has its line and the older one is asked; turning it down there leaves the line; removing takes both", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r, "bank-rules"); assert.deepEqual(says(r, "bank-rules"), ["is the ground for payment-retries"]); assert.equal(r.page("payment-retries"), was("payment-retries"));
  assert.deepEqual(await stand(r, key), { state: "set", lines: ["bank-rules"], wants: ["payment-retries"], down: [] });
  await act(r, { do: "turn-down", relations: [{ key }] }); assert.deepEqual(await stand(r, key), { state: "set", lines: ["bank-rules"], wants: [], down: ["payment-retries"] }); assert.equal(says(r, "bank-rules").length, 1);
  await act(r, { do: "bring-back", relations: [{ key }] }); await act(r, { do: "accept", relations: [{ key }] }); assert.equal(says(r, "payment-retries").length, 1);
  const gone = await act(r, { do: "remove", relations: [{ key }] }, BEN); for (const p of ["payment-retries", "bank-rules"]) assert.equal(r.page(p), was(p)); assert.equal((await stand(r, key)).state, "turned-down");
  await act(r, { do: "undo", decision: gone.decision }); assert.equal(says(r, "payment-retries").length, 1); assert.equal(says(r, "bank-rules").length, 1);
}));

test("a line that a person wrote can be removed too, and only it goes", () => room({ factory: { ...FILES, "pages/refunds.md": `${was("refunds")}\n## Related\n\n- See also [[returns]]: mine\n- ask Mara\n` } }, async (r) => {
  const key = relationKey("factory", "refunds", "returns"); assert.deepEqual((await act(r, { do: "remove", relations: [{ key }] })).done, [key]);
  assert.equal(r.page("refunds"), `${was("refunds")}\n## Related\n\n- ask Mara\n`); assert.equal((await stand(r, key)).state, "turned-down");
}));

test("a line taken out in an editor is a relation that was turned down, and goes from the other page as well", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r); await act(r, { do: "accept", relations: [{ key }] });
  writeFileSync(join(r.vaults.factory, "pages/bank-rules.md"), was("bank-rules")); await follow(place(r)); assert.equal((await stand(r, key)).state, "set", "not while it is not committed");
  commit(r.vaults.factory, "by hand"); await follow(place(r));
  assert.equal((await stand(r, key)).state, "turned-down"); assert.equal(r.page("payment-retries"), was("payment-retries")); assert.equal((await events(r, "wiki.related-decided")).at(-1)!.actor, "fixture@kiln.test");
}));

test("a reason that a person wrote anew stays theirs, and the relation stands", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r); await act(r, { do: "accept", relations: [{ key }] });
  writeFileSync(join(r.vaults.factory, "pages/bank-rules.md"), r.page("bank-rules").replace("Because of payment-retries.", "In my own words.")); commit(r.vaults.factory, "by hand"); await follow(place(r));
  assert.equal((await stand(r, key)).state, "set"); assert.equal(readRelated(r.page("bank-rules")).lines[0].reason, "In my own words.");
}));

test("a renamed page keeps its relations, also turned down and waiting ones, and no line leads nowhere", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r), other = await suggest(r, "bank-rules", "replaces", "card-rules-2024", ["The amount may not change", "up to ten times"]); await act(r, { do: "accept", relations: [{ key }] });
  renameSync(join(r.vaults.factory, "pages/bank-rules.md"), join(r.vaults.factory, "pages/zz-card-limits.md")); commit(r.vaults.factory, "rename"); await follow(place(r));
  assert.deepEqual(says(r, "payment-retries"), ["rests on zz-card-limits"]); assert.deepEqual(says(r, "zz-card-limits"), ["is the ground for payment-retries"]);
  const next = relationKey("factory", "zz-card-limits", "payment-retries"), waits = relationKey("factory", "zz-card-limits", "card-rules-2024"), v = await r.view();
  assert.equal(v.docs.get(next)!.kind, "rests on"); assert.equal((await stand(r, next)).state, "set"); assert.equal(v.docs.get(waits)!.kind, "is replaced by"); assert.deepEqual((await act(r, { do: "accept", relations: [{ key: waits }] })).done, [waits]); assert.equal((await stand(r, other)).state, "dropped");
  await act(r, { do: "remove", relations: [{ key: next }] }); assert.equal(r.page("payment-retries"), was("payment-retries"));
}));

test("a deleted page takes its relations along, letter for letter", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r); await act(r, { do: "accept", relations: [{ key }] }); rmSync(join(r.vaults.factory, "pages/bank-rules.md")); commit(r.vaults.factory, "gone"); await follow(place(r));
  assert.equal(r.page("payment-retries"), was("payment-retries")); assert.equal((await stand(r, key)).state, "dropped"); assert.equal((await act(r, { do: "accept", relations: [{ key }] })).done.length, 0);
}));

test("a suggestion stays while both places stand, and is dropped when one is gone; then the pair may be asked about again", () => room({ factory: FILES }, async (r) => {
  const key = await bank(r), edit = (text: string): void => { writeFileSync(join(r.vaults.factory, "pages/bank-rules.md"), text); commit(r.vaults.factory, "edit"); };
  edit(was("bank-rules").replace("From the meeting", "After the meeting")); await follow(place(r)); assert.equal((await stand(r, key)).state, "open");
  edit(was("bank-rules").replace("at most three times", "at most twice")); assert.match((await act(r, { do: "accept", relations: [{ key }] })).left[0].why, /is not there any more/);
  assert.equal((await stand(r, key)).state, "dropped"); assert.equal(whyNotAsked(await r.view(), "bank-rules", "payment-retries"), null);
}));

test("a contradiction is also a finding for as long as the relation stands", () => room({ factory: FILES }, async (r) => {
  const key = await suggest(r, "image-sizes", "contradicts", "mobile-budget", ["each is shown in full size", "at most 600 KB"]); assert.equal((await listFindings(r.store)).length, 0);
  await act(r, { do: "accept", relations: [{ key }] }); const [f] = await listFindings(r.store); assert.deepEqual([f.kind, f.status, f.page], ["contradiction", "open", "pages/image-sizes.md"]); assert.match(f.text!, /“Pictures of products” and “How heavy a page may be” cannot both be true/);
  await act(r, { do: "remove", relations: [{ key }] }); assert.equal((await listFindings(r.store))[0].status, "resolved");
}));

test("a page of the workshop, a concept and a restricted page: only the other or the closed one gets a line", () => room({ factory: { ...FILES, "pages/concept/billing.md": page("Billing", "The bill is paid by card."), "pages/salaries.md": page("Salaries", "Staff are paid on the last day.", ["restricted: true"]) }, workshop: { "pages/try-again.md": page("Trying again", "Never try again without a limit.") } }, async (r) => {
  const w = await suggest(r, "payment-retries", "example of", "workshop/try-again", ["tried again after 1, 5", "without a limit"]), c = await suggest(r, "refunds", "part of", "concept/billing", ["Money goes back the way", "is paid by card"]), s = await suggest(r, "salaries", "see also", "refunds", ["on the last day", "Money goes back the way"]);
  const done = await act(r, { do: "accept", relations: [w, c, s].map((key) => ({ key })) }); assert.equal(done.done.length, 3);
  assert.deepEqual(says(r, "payment-retries"), ["example of try-again"]); assert.deepEqual(says(r, "refunds"), ["part of billing"], "it does not name the restricted one"); assert.deepEqual(says(r, "salaries"), ["see also refunds"]);
  assert.equal(r.page("try-again", "workshop"), page("Trying again", "Never try again without a limit.")); assert.equal(git(r.vaults.workshop, ["status", "--porcelain"]), "");
}));

test("a page that becomes restricted later: the open page loses the line that names it, and the restricted one keeps its own", () => room({ factory: FILES }, async (r) => {
  const was = r.page("payment-retries"), k = await bank(r); await act(r, { do: "accept", relations: [{ key: k }] }); assert.deepEqual([says(r, "payment-retries").length, says(r, "bank-rules").length], [1, 1]);
  writeFileSync(join(r.vaults.factory, "pages/bank-rules.md"), r.page("bank-rules").replace(/^---\n/, "---\nrestricted: true\n")); commit(r.vaults.factory, "closed"); assert.ok((await r.view()).closed.has("bank-rules"));
  await follow(place(r)); assert.deepEqual(says(r, "payment-retries"), []); assert.equal(r.page("payment-retries"), was); assert.equal(says(r, "bank-rules").length, 1); assert.deepEqual((await stand(r, k)).lines, ["bank-rules"]);
  assert.doesNotMatch(r.log()[0], /bank-rules/);
}));

test("nothing at all, and more than fifty at once, are refused", () => room({ factory: FILES }, async (r) => { for (const relations of [[], Array.from({ length: 51 }, (_, i) => ({ key: String(i) }))]) assert.match((await act(r, { do: "accept", relations })).detail, /between 1 and 50/); }));
