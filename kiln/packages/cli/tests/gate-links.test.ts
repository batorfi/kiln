// r35 T044, T045 (FR-065, FR-066): work linked to a gate shows in its brief only once it is a page, and focus holds back notices and never the list. Through the front door and the terminal, with a real factory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkMove, PLAIN, walkTo } from "../../durable/tests/walk/support.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { showRecord } from "#durable/record/tools.ts";
import { openDesk } from "#bench/desk.ts";
import { describeForGate, renderBrief } from "../src/brief-text.ts";
import { flagRow } from "../src/roadmap-evidence.ts";
import { forGate, mustGate, pagesFor, type ForGate } from "../src/gate-links.ts";
import { knowledgeAt } from "../src/knowledge-service.ts";
import { makeEvidencePort } from "../src/roadmap-evidence.ts";
import { decideRowProposal } from "#director/roadmap/reshape.ts";
import { change, mustCandidate, viewsOf } from "../src/candidate-service.ts";
import { promoted } from "./support/promoted.ts";
import { benchWeb, type BenchWeb } from "./support/bench-web.ts";
import { kiln } from "./support/kiln.ts";
import { join } from "node:path";

const deskOf = (x: BenchWeb) => openDesk({ hostDir: x.w.host, configDir: x.w.config, vaults: { factory: join(x.w.root, "wiki"), workshop: join(x.w.root, "shop") } });
const kOf = (x: BenchWeb) => knowledgeAt({ vaults: { factory: join(x.w.root, "wiki"), workshop: join(x.w.root, "shop") }, hostDir: x.w.host, configDir: x.w.config, repoPath: x.w.repo }, x.w.storeDir);
/** As `kiln owner` wires it. */
const shown = async (x: BenchWeb, gate: string, findings: string[] = []): Promise<ForGate | null> => (await makeEvidencePort(() => kOf(x), x.w.storeDir, (f, g) => { const d = deskOf(x); try { return pagesFor(d, x.f.factoryId, f, g); } finally { d.store.close(); } }).forGate!("r1", gate, findings)) as unknown as ForGate | null;
const FRONT = 'origins: ["research step"]\nmaturity: exploratory';
const page = (x: BenchWeb, name: string, body: string, code = "") => x.page(name, `---\n${FRONT}\n${code}---\n# About ${name}\n\n${body}\n`);
/** To a gate, with the yes of the one person who may give it. */
async function to(x: BenchWeb, feature: string, gate: string) {
  let v = await x.f.walks.next(feature);
  while (v.openGate!.gateKey !== gate) { const g = v.openGate!, r = await x.f.gates.submit(g.gateId, `m:${g.gateId}`, await mkMove(x.f, g, { decidedBy: "human@zsolt", ...(g.gateKey === "gate0" ? { admit: {} } : {}) } as never)); assert.equal(r.status, "committed", JSON.stringify(r)); v = await x.f.walks.next(feature, g.gateId); }
  return v.openGate!;
}
test("linked work stays out of the brief until it is knowledge, then stands there with its labels, and can be taken off", () => benchWeb(async (x) => {
  await x.f.walks.admit("a", "r1", PLAIN); const { id } = await x.did("note add", { text: "PRIVATE-WORD about cursors" });
  const gates = (await x.get(`/bench/note?id=${id}`)).body.gates; assert.deepEqual(gates.map((f: any) => f.id), ["r1"]); assert.ok(gates[0].gates.some((g: any) => g.key === "2-architecture") && !gates[0].gates.some((g: any) => g.key === "gate0"));
  assert.deepEqual((await x.did("note link", { id, gate: "r1:Architecture" })).pages, []); await x.did("note link", { id, gate: "r1:2-architecture" });
  const n = (await x.get(`/bench/note?id=${id}`)).body; assert.deepEqual(n.links.map((l: any) => l.to), ["gate:r1:2-architecture"], "linked twice, it is one link");
  assert.equal(await shown(x, "2-architecture"), null); assert.deepEqual(filesContaining("PRIVATE-WORD", [x.w.storeDir]), []); assert.doesNotMatch(JSON.stringify(await showRecord(x.w.storeDir)), new RegExp(id), "the record does not know of the link");
  page(x, "cursors", "A cursor reads row by row."); await promoted(x.store.dir, id, "cursors");
  const b = (await shown(x, "2-architecture"))!; assert.deepEqual(b.linked.map((p) => [p.ref, p.labels, p.says]), [["factory/cursors", "research step · exploratory", "A cursor reads row by row."]]); assert.match(describeForGate(b), /About cursors {2}\(factory\/cursors\) {2}\[research step · exploratory\]/);
  assert.equal(await shown(x, "3-spec"), null, "only the gate it was meant for");
  await x.did("note link", { id, gate: "r1:2-architecture", off: true }); assert.equal(await shown(x, "2-architecture"), null); assert.equal((await x.act("note link", { id, gate: "r1:2-architecture", off: true })).status, 422);
  for (const [gate, why] of [["r1:gate0", /to a candidate/], ["r1:nothing", /no gate "nothing"/], ["other:2-architecture", /no feature "other"/], ["r1", /name the feature and its gate/]] as const) { const a = await x.act("note link", { id, gate }); assert.equal(a.status, 422, gate); assert.match(a.body.error, why); }
  assert.equal((await x.act("note link", { id })).status, 400); assert.equal((await x.act("note link", { id, gate: "r1:2-architecture", candidate: "cd-0000000001" })).status, 400);
}));

test("the terminal links and takes off as well, and a page that was linked shows at once", () => benchWeb(async (x) => {
  await x.f.walks.admit("a", "r1", PLAIN); const { id } = await x.did("note add", { text: "a thought" }), at = ["--store", x.w.storeDir, "--host-dir", x.w.host, "--config-dir", x.w.config]; page(x, "cursors", "Row by row."); await promoted(x.store.dir, id, "cursors");
  const on = await kiln(["note", "link", id, "--gate", "r1:2-architecture", ...at]); assert.equal(on.code, 0, on.stderr); assert.match(on.stdout, /Its brief shows factory\/cursors/); assert.equal((await mustGate(x.w.storeDir, "r1:2-architecture")).gate, "2-architecture");
  const off = await kiln(["note", "link", id, "--gate", "r1:2-architecture", "--off", ...at]); assert.equal(off.code, 0, off.stderr); assert.equal((await kiln(["note", "link", id, ...at])).code, 2);
}));

test("what to look into: the judge's findings, a finding against the feature, open questions and pages about the same code; a brief without any says nothing", () => benchWeb(async (x) => {
  const cd = "cd-00000000aa", act = (c: Parameters<typeof x.f.candidate>[0], by: string) => x.f.candidate(c, by); await change(act, { kind: "propose", id: cd, name: "Fast exports", sentence: "Exports in seconds.", assumptions: [], from: "person" }, "zsolt");
  await change(act, { kind: "to-roadmap", id: cd, seen: (await viewsOf(kOf(x), [await mustCandidate(x.w.storeDir, cd)]))[0]!.digest, serves: [] }, "zsolt"); await decideRowProposal(x.f.commands, x.w.storeDir, (await mustCandidate(x.w.storeDir, cd)).row!, "accept", "human@zsolt");
  const id = (await mustCandidate(x.w.storeDir, cd)).row!, look = (linked: string[], findings: string[] = []) => forGate(kOf(x), x.w.storeDir, id, linked, findings);
  assert.equal(await look([]), null);
  const code = 'code: ["src/a.ts@abcdef1"]\n'; page(x, "report", "It works. See [[neighbour]].\n\n## What stays open\n\n- What when two run at once?", code); page(x, "same-code", "The same file.", code); page(x, "neighbour", "Beside it."); page(x, "far", "Nothing to do with it."); page(x, "limits", "20 a second.");
  await flagRow(kOf(x), (c, by) => x.f.correction(c, by), { row: id, page: "factory/limits", because: "The service allows 20 a second." }, "human@zsolt");
  const b = (await look(["factory/report"], ["No test covers a closed page."]))!;
  assert.deepEqual(b.look.map((l) => [l.why, l.text]), [["found by the judge", "No test covers a closed page."], ["a finding that speaks against this feature", "The service allows 20 a second."], ['open in "About report"', "What when two run at once?"], ["a page these link to", "About neighbour"], ["a page that speaks about the same code", "About same-code"]]);
  assert.match(b.note, /Nothing starts by itself/); assert.equal((await x.get("/bench")).body.research.length, 0, "nothing was started");
}));

test("focus: everything but judged gates and policy stops is held back, all of it stays in the list, and it is told when focus ends", () => benchWeb(async (x) => {
  await x.f.walks.admit("a", "r1", PLAIN); await x.f.walks.admit("b", "r2", PLAIN); await walkTo(x.f, "r1", "gate0" as never); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual((await x.get("/bench/focus")).body, { on: false, held: [] }); await x.did("note settings", { focus: true }); await new Promise((r) => setTimeout(r, 5));
  const judged = await to(x, "r1", "2-architecture"), plain = await to(x, "r2", "1-concept");
  const items = (await x.get("/needs")).body, of = (id: string) => items.find((i: any) => i.gateId === id); assert.equal(of(judged.gateId).held, undefined); assert.equal(of(plain.gateId).held, true, "held back, and in the list"); assert.equal(items.filter((i: any) => i.gateId).length, (await x.f.needs()).filter((i) => i.gateId).length);
  const during = (await x.get("/bench/focus")).body; assert.equal(during.on, true); assert.ok(during.held.some((h: any) => h.text.includes("r2"))); assert.ok(!during.held.some((h: any) => h.text.includes("Architecture")));
  assert.doesNotMatch(JSON.stringify(await showRecord(x.w.storeDir)), /focus/i, "nobody else learns of it");
  await x.did("note settings", { focus: true }); assert.equal((await x.get("/bench/focus")).body.since, during.since, "it began the first time");
  await x.did("note settings", { focus: false }); const after = (await x.get("/bench/focus")).body; assert.equal(after.on, false); assert.deepEqual(after.held, during.held); assert.ok(!(await x.get("/needs")).body.some((i: any) => i.held));
  await x.did("note settings", { focusSeen: true }); assert.deepEqual((await x.get("/bench/focus")).body, { on: false, held: [] });
  assert.equal((await to(x, "r1", "2-architecture")).gateId, judged.gateId, "every gate still waits");
}));

test("focus from the terminal says what was held back, and a command that waits in a spike still comes through", () => benchWeb(async (x) => {
  const at = ["--host-dir", x.w.host, "--config-dir", x.w.config], store = ["--store", x.w.storeDir]; assert.match((await kiln(["note", "settings", "--focus", "on", ...at])).stdout, /Focus is on/);
  await new Promise((r) => setTimeout(r, 5)); await x.f.walks.admit("a", "r1", PLAIN); await walkTo(x.f, "r1", "gate0" as never);
  const { id } = await x.did("spike start", { question: "Is it fast?", judgedBy: "a second", noWeb: true }).catch(async () => ({ id: await x.begin() })); await x.did("spike ask", { id, text: "Go" }); await x.until("/bench/spike?id=" + id, (b) => (b.commands ?? []).some((c: any) => c.state === "asked"));
  const c = (await x.get("/needs")).body.find((i: any) => i.bench?.command); assert.equal(c.through, "policy"); assert.equal(c.held, undefined);
  const off = await kiln(["note", "settings", "--focus", "off", ...store, ...at]); assert.equal(off.code, 0, off.stderr); assert.match(off.stdout, /While you were working:[\s\S]*r1/); assert.doesNotMatch(off.stdout, /A command in your spike/);
  assert.match((await kiln(["note", "settings", "--focus", "off", ...at])).stdout, /Focus is off/); assert.equal((await kiln(["note", "settings", "--focus", "maybe", ...at])).code, 2);
}, { steps: [{ tool: "run-command", args: { command: "echo 1", purpose: "to see" } }, "Done."] }));

test("the brief says it above its parts, and a failure stops no decision", () => {
  const b = { briefRef: "b", stateVersion: "v", headline: { gateKey: "2-architecture", feature: "r1", gateId: "g" }, evidence: { bench: { problem: "the evidence could not be read: no disk" } } };
  const t = renderBrief(b as never); assert.match(t, /From the bench, for this gate\nthe evidence could not be read: no disk\. This stops no decision\.[\s\S]*1\. Orientation/);
});
