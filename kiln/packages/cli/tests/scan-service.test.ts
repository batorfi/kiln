// r61 T061 (US6, FR-052, FR-054): the scan of a factory's code as a page estimates, starts, follows, stops and corrects it, with a real factory, a real repository and a model whose descriptions are written here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { json, kiln } from "./support/kiln.ts";
import { described, ME, scanRoom } from "./support/scan-room.ts";

const refused = (status: number, says: RegExp) => (e: any): boolean => { assert.equal(e.status, status, e.message); assert.match(e.message, says); return true; };
const RAW = /human@|undefined|\[object|kiln scan|\/library\b/;

test("the estimate comes before anything is read by a model, and a scan is started, followed and reported", () => scanRoom(async (x) => {
  let p = await x.page(); assert.deepEqual([p.files, p.running, p.last, p.model.model, p.model.place], [5, null, null, "gemma4:4b", "on this machine"]); assert.equal(p.commit, gitIn(x.repo, "rev-parse", "HEAD").slice(0, 7)); assert.equal((await showRecord(x.store)).length, 0, "looking writes nothing");
  const first = await x.act("start"); assert.match(first.seen.says.join(" "), /reads 5 files at commit \w{7}, in about 2 seconds\. It changes nothing/); assert.equal(first.seen.model.price, "nothing"); assert.equal(x.asked.length, 0); assert.equal((await x.page()).running, null, "asking starts nothing");
  let go!: () => void; const gate = new Promise<void>((r) => { go = r; }); x.answer = async (_i, m) => { await gate; return described(m); };
  assert.equal((await x.act("start", { confirmed: first.digest })).done, "start"); for (let i = 0; i < 400 && x.asked.length === 0; i++) await new Promise((r) => setTimeout(r, 10)); p = await x.page(); assert.deepEqual([p.running.n, p.running.of, p.running.written, p.running.model], [1, 3, 0, "gemma4:4b"]); assert.ok(p.running.module);
  await assert.rejects(x.act("start"), refused(409, /runs already/)); go(); p = await x.settled(); const r = p.last; assert.deepEqual([r.read, r.modules, r.described, r.behind, r.not], [5, 3, 3, 0, []]); assert.equal(p.ended, null); assert.ok(r.pages.some((q: any) => q.name === "Architecture map" && !q.old)); assert.equal(r.questions.length, 3); assert.doesNotMatch(JSON.stringify(p), RAW);
  await assert.rejects(x.act("start"), refused(409, /read already, with this model/)); assert.equal((await showRecord(x.store)).filter((e) => e.type === "scan.started").length, 1);
  // the terminal reads the same, and nothing was written into the repository
  const t = json(await kiln(["scan", "report", "--store", x.store, "--json"])); assert.equal(t.commit.slice(0, 7), r.commit); assert.equal(json(await kiln(["scan", "status", "--store", x.store, "--json"])).status, "terminal"); assert.equal(gitIn(x.repo, "status", "--porcelain").trim(), "");
  x.change({ "src/mail/index.js": "export const remind = () => 1;\n" }); p = await x.page(); assert.equal(p.last.behind, 1); assert.ok(p.last.pages.find((q: any) => q.name === "Architecture map").old); assert.equal((await x.act("start")).seen.title, "Start the scan?");
}));

test("a scan stops after the module that is being described, and the next one goes on from there", () => scanRoom(async (x) => {
  x.answer = (_i, m) => { x.stops.now ||= x.asked.length === 1 && !stopped; return described(m); }; let stopped = false; await assert.rejects(x.act("stop"), refused(409, /no scan runs/));
  await x.sure("start"); let p = await x.settled(); stopped = true; assert.match(p.ended, /was stopped.*goes on from there/); assert.equal(p.last, null); assert.equal(x.asked.length, 1);
  await x.sure("start"); p = await x.settled(); assert.equal(p.ended, null); assert.equal(p.last.described, 3); assert.equal(x.asked.length, 3, "the module that was described is not described again");
}));

test("without a model KILN reads by itself, and a model that fails costs its module only", () => scanRoom(async (x) => {
  const first = await x.act("start", { without: true }); assert.equal(first.seen.model, undefined); assert.match(first.seen.says.join(" "), /No model is asked/); await x.sure("start", { without: true }); let p = await x.settled(); assert.equal(x.asked.length, 0); assert.deepEqual([p.last.described, p.last.not.length], [0, 3]); assert.match(p.last.not[0].why, /without a model, as asked/);
  let n = 0; x.answer = (_i, m) => (n++ === 0 ? "I cannot." : described(m)); await x.sure("start"); p = await x.settled(); assert.equal(p.last.described, 2); assert.match(p.last.not[0].why, /no page in the model/);
  await assert.rejects(x.act("start", { model: "nobody" }), refused(422, /no such model/)); await assert.rejects(x.act("start", { path: "/etc" }), refused(400, /does not know path/)); const away = await x.act("start", { model: "judge-remote-strongest" }); assert.equal(away.seen.model.left, true); assert.match(away.seen.says.join(" "), /receives the text of each module.*does not recognise every secret/);
}));

test("a correction wins over every later reading, and an answer stands on the page of its module", () => scanRoom(async (x) => {
  let p = await x.page(); const of = (q: any, f: string): any => q.profile.find((y: any) => y.field === f); assert.deepEqual(of(p, "buildAndTest.testCommands").says, ["npm run test (node --test)"]); assert.deepEqual(of(p, "shape.interface").says, ["no"]);
  await x.act("correct", { field: "shape.interface", text: "yes, in another repository" }); x.change({ "src/loans/more.js": "export const more = 1;\n" }); p = await x.page(); assert.deepEqual([of(p, "shape.interface").corrected.text, of(p, "shape.interface").corrected.by], ["yes, in another repository", "you"]);
  const e = (await showRecord(x.store)).filter((q) => q.type === "codebase.profile-corrected"); assert.deepEqual([e.length, e[0]!.actor, (e[0]!.data as any).field], [1, ME, "shape.interface"]); assert.match((await readVaultFile(x.vault, "pages/codebase/profile.md"))!, /yes, in another repository/);
  assert.equal(json(await kiln(["scan", "profile", "--store", x.store, "--repo-path", x.repo, "--vault-path", join(x.vault, "..", "other"), "--json"])).corrections[0].correctedValue, "yes, in another repository");
  await assert.rejects(x.act("correct", { field: "anything", text: "x" }), refused(404, /nothing of that kind/)); await assert.rejects(x.act("correct", { field: "shape.modules", text: " " }), refused(400, /say what is right/));
  await x.sure("start"); p = await x.settled(); const q = p.last.questions[0]; await x.act("answer", { question: q.id, text: "The desk, **Mara** knows more." }); await x.act("answer", { question: q.id, text: "The desk, **Mara** knows more." }); p = await x.page(); assert.equal(p.last.questions[0].answer.text, "The desk, **Mara** knows more.");
  const at = `pages/${q.ref.slice("factory/".length)}.md`, page = (await readVaultFile(x.vault, at))!; assert.match(page, /The desk.*\[from a person\]/); assert.equal(page.split("The desk").length, 2, "once, also when it is sent twice"); assert.equal(gitIn(x.vault, "status", "--porcelain", "--", at).trim(), "", "it is committed");
  await assert.rejects(x.act("answer", { question: "0000", text: "x" }), refused(404, /not asked any more/)); x.change({ "src/loans/more.js": "export const more = 2;\n" }); await x.sure("start"); await x.settled(); assert.match((await readVaultFile(x.vault, at))!, /The desk/, "a later scan does not take it away");
}));
