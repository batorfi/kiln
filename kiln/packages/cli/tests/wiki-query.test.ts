// r56 T017, T018, T028 (FR-020 to FR-031, SC-007): a question from the terminal, as a person runs it against a running factory with a stand-in model. It stays private until it is filed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { Hooks } from "#durable/hooks.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { ensureVault, commitUnitWork } from "#knowledge/vault.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { put } from "../../knowledge/tests/support/vaults.ts";
import { realWikiPort } from "../src/wiki-port.ts";
import { json, kiln, type Ran } from "./support/kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

const Q = "PRIVATE-QUESTION how long is a lease?", A = "PRIVATE-ANSWER it lasts thirty seconds", SECRET = "ZEPPELIN-PRICE-IS-4711";
const good = JSON.stringify({ operation: "query", answer: A, citedPages: ["factory:leases"] });
interface Rig { w: World; wiki: string; o: Awaited<ReturnType<typeof openResearch>>; sent: TurnInput[]; run(...a: string[]): Promise<Ran>; events(): Promise<{ type: string; data: unknown }[]> }
type Script = (i: TurnInput, n: number) => Promise<TurnResult>;
async function rig(run: (r: Rig) => Promise<void>, o: { script?: Script; remote?: boolean; roster?: string; hooks?: Hooks } = {}): Promise<void> {
  const w = makeWorld(), wiki = join(w.root, "wiki"), shop = join(w.root, "shop"), sent: TurnInput[] = [];
  if (o.remote) writeFileSync(join(w.config, "providers", "local.yaml"), "id: local\nlocality: remote\nkind: openrouter\n");
  if (o.roster) writeFileSync(join(w.config, "workshop.yaml"), o.roster);
  await ensureVault(wiki); await ensureVault(shop);
  put(wiki, { "pages/leases.md": "# Leases\n\nA lease lasts 30 seconds.\n", "pages/price.md": `---\nrestricted: true\n---\n# Lease price\n\nA lease costs ${SECRET}.\n` }); await commitUnitWork(wiki, "u", ["pages"], "pages");
  const x = await openResearch(w, (i) => { sent.push(i); return (o.script ?? ((j) => reply(j, [good])))(i, sent.length); }, o.hooks, realWikiPort), flags = ["--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config];
  try { await run({ w, wiki, o: x, sent, run: (...a) => kiln(["wiki", ...a, ...flags]), events: () => withReader(w.storeDir, (r) => collect(readRecord(fromReader(r)))) as never }); } finally { await x.close(); w.remove(); }
}
const until = async (ok: () => boolean): Promise<void> => { for (const end = Date.now() + 8000; !ok(); await new Promise((r) => setTimeout(r, 20))) if (Date.now() > end) throw new Error("timed out"); };

test("asked, read again and deleted: nothing of it is anywhere but in the private store", () => rig(async (r) => {
  const first = await r.run("query", Q); assert.equal(first.code, 0, first.stderr);
  assert.ok(first.stdout.indexOf("gemma-test answers. It runs on this machine.") === 0, first.stdout); assert.match(first.stdout, /Drawn from:\n- Leases {2}\(this factory, leases\)/); assert.match(first.stdout, /Only you see this/);
  const id = /q-[0-9a-f]{10}/.exec(first.stdout)![0], again = await r.run("questions", id); assert.match(again.stdout, /PRIVATE-ANSWER/); assert.match((await r.run("questions")).stdout, new RegExp(`${id}  answered`));
  const types = (await r.events()).map((e) => e.type); assert.ok(!types.some((t) => t.startsWith("wiki.")), types.join());
  for (const p of ["PRIVATE-QUESTION", "PRIVATE-ANSWER"]) { assert.deepEqual(filesContaining(p, [r.w.storeDir, r.w.repo, r.wiki, join(r.w.root, "shop")]), []); assert.ok(filesContaining(p, [r.w.host]).every((f) => f.includes("/bench/bench.db")), p); }
  assert.ok(readFileSync(join(r.w.host, "events.jsonl"), "utf8").includes('"role":"keeper"')); // what it cost is told
  const gone = await r.run("forget", id); assert.equal(gone.code, 0, gone.stderr); assert.deepEqual(filesContaining("PRIVATE-QUESTION", [r.w.host]), []); assert.equal((await r.run("questions", id)).code, 1);
}));

test("who answers and where is said first; a model elsewhere never gets a restricted page, and the answer says so", () => rig(async (r) => {
  const t = await r.run("query", Q); assert.equal(t.code, 0, t.stderr); assert.match(t.stdout.split("\n")[0], /^gemma-test answers\. It runs elsewhere, not on this machine\..*Restricted pages do not\.$/); assert.match(t.stdout, /1 restricted page was not sent to gemma-test\. The answer may be incomplete\./);
  assert.ok(!JSON.stringify(r.sent).includes(SECRET)); assert.ok(r.sent.every((i) => (i as { noFallback?: boolean }).noFallback));
  const j = await r.run("query", Q, "--json", "--vault", "factory"), d = json(j); assert.match(j.stderr, /It runs elsewhere/);
  assert.deepEqual([d.state, d.answer, d.citedPages, d.filedAsPage, d.commit, d.removed, d.heldBack, d.model, d.where, d.missing], ["answered", A, ["factory:leases"], null, null, [], 1, "gemma-test", "remote", ""]); assert.deepEqual(d.read, [{ scope: "factory", page: "leases" }]);
}, { remote: true }));

test("not found and unchecked end well, with their words; a stopped model does not", () => rig(async (r) => {
  const none = await r.run("query", "How long is a lease?"); assert.equal(none.code, 0); assert.match(none.stdout, /The knowledge base does not answer this\.\nRead: .*leases/); assert.match(none.stdout, /Not found: the price/);
  const odd = await r.run("query", "How long?"); assert.equal(odd.code, 0); assert.match(odd.stdout, /not in the form KILN can check. These are its words:\n\nJust words/);
  const bad = await r.run("query", "How?"); assert.equal(bad.code, 1); assert.match(bad.stdout, /There is no answer: /);
}, { script: (i, n) => { if (n === 1) return reply(i, [JSON.stringify({ answer: "", missing: "the price" })]); if (n < 4) return reply(i, ["Just words \u001b[31m"]); throw new Error("PRIVATE-REASON broken"); } }));

test("wrong use is 2, and what cannot be done is 1 and asks nothing", () => rig(async (r) => {
  const all = await Promise.all([r.run("query"), r.run("query", Q, "--vault", "moon"), r.run("query", Q, "--colour", "x"), r.run("file", "q-1234567890"), kiln(["wiki", "query", Q, "--host-dir", join(r.w.root, "no-workshop"), "--config-dir", join(r.w.root, "no-settings")]), r.run("query", Q, "--by", "ben"), r.run("query", "x".repeat(2001)), r.run("query", Q, "--vault", "team"), r.run("stop", "q-1234567890"), r.run("query", Q, "--file-as", "leases"), r.run("query", Q, "--file-as", "../x")]);
  assert.deepEqual(all.map((x) => x.code), [2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1], all.map((x) => x.stderr.split("\n")[0]).join("\n")); assert.equal(r.sent.length, 0); assert.match(all[5].stderr, /private to them/);
}));

test("filing shows the page, needs a yes, and then gives one page, one commit and one event", () => rig(async (r) => {
  const head = (): string => execFileSync("git", ["rev-parse", "HEAD"], { cwd: r.wiki, encoding: "utf8" }), before = head();
  const seen = await r.run("query", Q, "--file-as", "lease-time", "--feature", "feat1"); assert.equal(seen.code, 1); assert.match(seen.stdout, /This would be the page "lease-time"/); assert.match(seen.stdout, /Nothing was written\. To write it: kiln wiki file q-/); assert.equal(head(), before);
  const id = /q-[0-9a-f]{10}/.exec(seen.stdout)![0], done = await r.run("file", id, "--as", "lease-time", "--yes", "--json"), d = json(done); assert.equal(done.code, 0, done.stderr + done.stdout); assert.equal(d.filedAsPage, "lease-time"); assert.equal(d.commit, head().trim());
  const page = readFileSync(join(r.wiki, "pages/lease-time.md"), "utf8"); assert.ok(page.includes(Q) && page.includes(A) && page.includes("[[leases]]")); assert.match(page, /^restricted: true$/m); // the model here had read the restricted page
  assert.match(done.stderr, /It is restricted, because a page that was read/);
  assert.equal((await r.run("file", id, "--as", "lease-time", "--yes")).code, 1); assert.equal((await r.run("file", id, "--as", "other", "--yes")).code, 1);
  const filed = (await r.events()).filter((e) => e.type === "wiki.answer-filed"); assert.equal(filed.length, 1); assert.equal((filed[0].data as { feature: string }).feature, "feat1"); assert.ok(!JSON.stringify(filed).includes("PRIVATE"));
  assert.match((await r.run("forget", id)).stdout, /The page "lease-time" stays/); assert.ok(existsSync(join(r.wiki, "pages/lease-time.md")));
}));
test("without the Curator's role nothing is filed in the factory's knowledge, and nothing is asked for it; in the workshop's it is", () => rig(async (r) => {
  const no = await r.run("query", Q, "--file-as", "lease-time", "--yes"); assert.equal(no.code, 1); assert.match(no.stderr, /only a Curator writes in this factory's knowledge: ben/); assert.equal(r.sent.length, 0);
  const text = "x", digest = "y"; assert.equal(((await r.o.f.wikiFile({ name: "a", text, digest, session: "s-0123456789" }, "human@zsolt", "factory")) as { refused: string }).refused, "not-authorized"); // nor by the back door
  const q = await r.run("query", Q); assert.equal(q.code, 0); const id = /q-[0-9a-f]{10}/.exec(q.stdout)![0], yes = await r.run("file", id, "--as", "lease-time", "--vault", "workshop", "--yes"); assert.equal(yes.code, 0, yes.stderr); assert.match(readFileSync(join(r.w.root, "shop/pages/lease-time.md"), "utf8"), /- Leases \(this factory, leases\)/);
}, { roster: "name: w\nowner: zsolt\nroster:\n  - person: human@ben\n    roles: [Curator]\n  - person: zsolt\n    roles: [Observer]\n" }));

test("a stopped question sends nothing more", () => rig(async (r) => {
  const asking = r.run("query", Q); await until(() => r.sent.length === 1); const id = `q-${r.o.store.knowledgeQuestions()[0].sessionId.slice(2)}`;
  assert.match((await r.run("forget", id)).stderr, /stop it first/); assert.equal((await r.run("stop", id)).code, 0); const t = await asking; assert.equal(t.code, 1); assert.match(t.stdout, /It was stopped/); assert.equal(r.sent.length, 1); assert.equal((await r.run("forget", id)).code, 0);
}, { script: (i) => new Promise((_r, no) => i.signal.addEventListener("abort", () => no(new Error("aborted")))) }));

for (const point of ["bench.reply-received", "bench.round-saved", "bench.round-committed", "bench.finished-privately"]) test(`the factory ends at ${point}: opened again, there is one answer, and a reply that was saved is not asked for again`, async () => {
  const w = makeWorld(), wiki = join(w.root, "wiki"); let asked = 0, reached = false, letGo = (): void => {};
  await ensureVault(wiki); await ensureVault(join(w.root, "shop")); put(wiki, { "pages/leases.md": "# Leases\n\nA lease lasts 30 seconds.\n" });
  const script = (i: TurnInput): Promise<TurnResult> => { asked++; return reply(i, [{ tool: "read-source", args: { ref: "factory:leases" } }, good]); };
  const one = await openResearch(w, script, { at: (name: string) => (name === point && !reached ? new Promise<void>((r) => { reached = true; letGo = r; }) : undefined), fault() {} } as Hooks);
  try {
    const { sessionId } = one.store.askKnowledge({ factoryId: "alpha", text: "How long is a lease?", scopes: ["factory"], model: "gemma-test", place: "local" }); await one.f.bench.start(sessionId); await until(() => reached);
    const closing = one.close(); await new Promise((r) => setTimeout(r, 20)); letGo(); await closing;
    const two = await openResearch(w, script);
    try { await until(() => two.store.session(sessionId)!.state === "complete"); assert.equal(JSON.parse(two.store.knowledgeQuestion(sessionId)!.answer!).state, "answered"); assert.equal(asked, point === "bench.reply-received" ? 3 : 2); assert.equal(two.store.knowledgeQuestions().length, 1); } finally { await two.close(); }
  } finally { w.remove(); }
});

// r56 T045
test("a provider without credit: the person is told so, and the question has a limit for its reply", () => rig(async (r) => {
  const x = await r.run("query", "How long?"); assert.equal(x.code, 1); assert.match(x.stdout + x.stderr, /not enough credit/); assert.equal(r.sent[0].longestReply, 8000);
}, { remote: true, script: () => { throw Object.assign(new Error('"m" failed before it finished its reply: the provider says there is not enough credit'), { name: "ModelUnavailableError" }); } }));
