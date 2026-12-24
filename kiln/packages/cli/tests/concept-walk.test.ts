// r60 T010–T013, T019 (SC-001, SC-002, SC-007, SC-013; FR-002–FR-004, FR-010–FR-013): a whole feature beside a concept set that goes on changing — a real knowledge base, a real factory, and a stand-in for the model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { runConceptCommand, type ConceptWriter } from "#durable/concept/commands.ts";
import type { ConceptContext, GateMarks } from "#durable/concept/brief.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { WalkInput } from "#durable/walk/input.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { approveConcept, reviewDraft, type Draft } from "#knowledge/concepts/approve.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { createLane } from "#lane/lane-task.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers } from "#workers/conversation.ts";
import { renderBrief } from "../src/brief-text.ts";
import { ANA, doc, draft, VISION } from "../../knowledge/tests/support/concepts.ts";
import { mkMove } from "../../durable/tests/walk/support.ts";

const CONFIG = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));
loadConfigRoster(fileURLToPath(new URL("../../../../kiln.config", import.meta.url)), v2.roster); // the roles KILN ships: a judge there gives its verdict with a tool
const PRD = (photo = "A photo is kept too.") => `# PRD\n\n## Goals\n\n- Inspections go on. [[vision]]\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **CAP-1** (Must) A note is kept without a signal. → [[capture]]\n- **CAP-2** (Should) ${photo} → [[photos]]\n\n**In one sentence:** Capture.\n`;
const PLANTED = "Zebrafinch inspectors never wait for a signal.";
type Evidence = { conceptContext?: ConceptContext; concepts?: GateMarks; judgeVerdict: { verdict: string; note?: string; basisNamed?: boolean; findings?: { text: string; restsOnlyOnBackground: boolean }[] } | null };

interface World { f: Factory; store: string; sent: string[]; findings: { now: unknown }; put(d: Draft): Promise<void>; admit(id: string): Promise<void>; at(id: string): Promise<{ key: string; gateId: string; evidence: Evidence; yardstick: string; stateVersion: string; text: string } | undefined>; approve(id: string): Promise<void> }
async function world(run: (w: World) => Promise<void>): Promise<void> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k60walk-")));
  const [store, vault, workspace, configDir] = ["store", "vault", "ws", "config"].map((x) => join(root, x));
  mkdirSync(workspace); cpSync(CONFIG, configDir, { recursive: true });
  const sent: string[] = [], findings: World["findings"] = { now: undefined };
  const lane = createLane();
  const complete = async (_m: unknown, c: { messages: { content: unknown }[]; tools?: { name: string }[] }) => {
    sent.push(JSON.stringify(c.messages));
    const content = c.tools?.some((x) => x.name === "submit-verdict") ? [{ type: "toolCall", id: "t", name: "submit-verdict", arguments: { verdict: "objection", note: "look again", ...(findings.now === undefined ? {} : { findings: findings.now }) } }] : [{ type: "text", text: "done" }];
    return { role: "assistant", content, api: "openai-completions", provider: "kiln-ollama", model: "fake-model", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason: content[0].type === "text" ? "stop" : "toolUse", timestamp: Date.now() };
  };
  const workers = createWorkers({ kilnProvider: createKilnProvider(lane.api), complete: complete as never });
  const f = await openFactory({ store, configDir, lane: lane.api, tasks: lane.kinds, workers, concepts: makeConceptsPort(vault) });
  const writer: ConceptWriter = { snapshot: (n, k) => withReader(store, (r) => r.snapshot(n, k)), record: (key, command, by) => runConceptCommand(f.commands, key, command, by) };
  const role = (r: string) => ({ role: r, model: "fake-model" });
  const input = { flow: "v2", facts: { paths: ["src/a.ts"], labels: [], journeys: [] }, script: { real: { workspace, roles: { author: role("worker"), workers: role("worker"), judge: role("code-reviewer") } } } } as unknown as WalkInput;
  const seen = new Map<string, string>();
  const w: World = {
    f, store, sent, findings,
    put: async (d) => { await approveConcept({ vault, writer }, d, ANA, (await reviewDraft({ vault, writer }, d, ANA.by)).digest); },
    admit: async (id) => { const r = await f.walks.admit(`a-${id}`, id, input); assert.equal(r.status, "created", JSON.stringify(r)); },
    at: async (id) => {
      const g = (await f.walks.next(id, seen.get(id))).openGate;
      if (!g) return undefined;
      const b = (await f.brief(g.gateId))!;
      return { key: g.gateKey as string, gateId: g.gateId, evidence: b.evidence as unknown as Evidence, yardstick: JSON.stringify(b.yardstick), stateVersion: b.stateVersion, text: renderBrief(b as never) };
    },
    approve: async (id) => {
      const g = (await f.walks.next(id, seen.get(id))).openGate!;
      const out = await f.gates.submit(g.gateId, `m:${g.gateId}`, await mkMove(f, g, g.gateKey === "gate0" ? { admit: {} } : {}));
      assert.equal(out.status, "committed", JSON.stringify(out));
      seen.set(id, g.gateId);
    },
  };
  try { await f.ready; await run(w); } finally { await f.close().catch(() => {}); rmSync(root, { recursive: true, force: true }); }
}
const CAPTURE = (text: string, baseVersion = 0) => draft("capture", doc("Capture", text), { baseVersion });
async function filled(w: World): Promise<void> {
  await w.put(draft("vision", VISION));
  await w.put(CAPTURE(PLANTED));
  await w.put(draft("photos", doc("Photos", "A photo counts as a note.")));
  await w.put(draft("prd", PRD()));
  await editRoadmapRow(w.f.commands, w.store, "one", { short: "Notes", deps: [], serves: ["CAP-1"] }, ANA.by);
  await editRoadmapRow(w.f.commands, w.store, "two", { short: "Photos", deps: [], serves: ["CAP-2"] }, ANA.by);
}

test("a feature keeps its versions through every step and gate while its concept goes on; adopting reaches later steps only", () => world(async (w) => {
  await filled(w);
  await w.admit("one");
  await w.approve("one");
  const parts: Record<string, string[]> = {};
  let version = 1, adopted = false;
  for (let g = await w.at("one"); g; g = await w.at("one")) {
    const c = g.evidence.conceptContext!;
    assert.match(c.note, /Background/);
    assert.doesNotMatch(g.yardstick, /Zebrafinch|conceptContext/, "never in the yardstick");
    assert.equal(c.versions.find((v) => v.id === "capture")!.version, adopted ? 3 : 1, `at ${g.key}`);
    parts[g.key] = c.concepts.map((x) => `${x.id}@${x.version}`);
    if (version > 1 && !adopted) {
      assert.deepEqual(c.newer.map((n) => [n.id, n.from, n.to, n.requirements]), [["capture", 1, version, ["CAP-1"]]], `the notice at ${g.key}`);
      assert.match(g.text, /Newer: capture is at version \d; this feature has 1/);
    } else assert.deepEqual(c.newer, [], `at ${g.key}`);
    if (version < 3) {
      await w.put(CAPTURE(`Revision ${++version} of the text.`, version - 1));
      const again = (await w.at("one"))!;
      assert.equal(again.stateVersion, g.stateVersion, "a concept makes no move stale");
    } else if (!adopted) {
      const gates = async () => (await w.f.walks.state("one"))!.history.filter((h) => h.type.startsWith("gate.")).length;
      const before = await gates();
      const out = await runConceptCommand(w.f.commands, "adopt", { kind: "adopt", conceptId: "", feature: "one", ids: [], reason: "the text is clearer" }, ANA.by);
      assert.equal(out.status, "applied", JSON.stringify(out));
      assert.equal(await gates(), before, "no settled gate opens again");
      adopted = true;
      w.sent.length = 0;
    }
    await w.approve("one");
  }
  assert.ok(adopted, "the feature had gates left to adopt before");
  assert.deepEqual(parts["1-concept"], ["prd@1", "capture@1", "vision@1"]);
  assert.deepEqual(parts["3-spec"].map((x) => x.split("@")[0]), ["prd"]);
  assert.deepEqual(parts["4-plan"] ?? [], []);
  assert.doesNotMatch(w.sent.join("\n"), /Zebrafinch/, "steps after the adoption no longer get the old text");
  assert.match(w.sent.join("\n"), /Revision 3 of the text/, "they get the adopted one");
}));

test("a step is sent the pinned text, word for word, and no store of the factory ever holds it", () => world(async (w) => {
  await filled(w);
  await w.admit("one");
  await w.approve("one");
  await w.at("one");
  assert.match(w.sent.join("\n"), /BACKGROUND[\s\S]*Zebrafinch inspectors never wait/);
  await w.approve("one");
  await w.at("one");
  const holds = (dir: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && readFileSync(join(e.parentPath, e.name)).includes("Zebrafinch")).map((e) => e.name);
  assert.deepEqual(holds(w.store), []);
}));

test("a change marks the waiting rows it reaches, at the next Roadmap gate, and stops nothing", () => world(async (w) => {
  await filled(w);
  await w.admit("one");
  assert.deepEqual((await w.at("one"))!.evidence.concepts!.marked, [], "before any approval there is nothing to compare with");
  await w.approve("one");
  await w.at("one");
  await w.put(draft("photos", doc("Photos", "A photo is a note with a picture."), { baseVersion: 1 }));
  await w.put(CAPTURE("Notes, said better.", 1));
  await w.admit("two");
  const g = (await w.at("two"))!;
  assert.equal(g.key, "gate0");
  assert.deepEqual(g.evidence.concepts!.changed.map((x) => [x.id, x.from, x.to]).sort(), [["capture", 1, 2], ["photos", 1, 2]]);
  assert.deepEqual(g.evidence.concepts!.marked.map((m) => [m.rowId, m.because]), [["two", [{ concept: "photos", version: 2, requirements: ["CAP-2"] }]]], "the admitted row keeps its version, and is not marked");
  assert.match(g.text, /Waiting rows to look at again:\n {2}Photos \(two\): photos version 2 \(CAP-2\)/);
  await w.approve("two");
  assert.deepEqual((await w.at("two"))!.evidence.conceptContext!.versions.find((v) => v.id === "photos"), { id: "photos", version: 2 });
}));

test("a finding that rests only on a concept is marked for the person; the verdict and its words stay the judge's", () => world(async (w) => {
  await filled(w);
  const judged = async (id: string, findings: unknown) => {
    w.findings.now = findings;
    await w.admit(id);
    for (let g = await w.at(id); g; g = await w.at(id)) { if (g.evidence.judgeVerdict) return g; await w.approve(id); }
    throw new Error("no judge");
  };
  const a = await judged("one", [{ text: "Not as the concept says.", basis: ["concept"] }, { text: "Against both.", basis: ["concept", "specification"] }]);
  assert.deepEqual([a.evidence.judgeVerdict!.verdict, a.evidence.judgeVerdict!.note], ["objection", "look again"]);
  assert.deepEqual(a.evidence.judgeVerdict!.findings!.map((x) => x.restsOnlyOnBackground), [true, false]);
  assert.match(a.text, /- Not as the concept says\. \[rests on: concept\] {2}← only on a concept/);
  assert.doesNotMatch(a.text, /Against both\..*←/);
  const b = await judged("two", undefined);
  assert.deepEqual([b.evidence.judgeVerdict!.verdict, b.evidence.judgeVerdict!.basisNamed], ["objection", false]);
  assert.match(b.text, /did not say what its findings rest on/);
}));

test("without a concept set nothing is added: not to a brief, and not to what a model is sent", () => world(async (w) => {
  await w.admit("one");
  for (let g = await w.at("one"); g; g = await w.at("one")) {
    assert.ok(!("conceptContext" in g.evidence), g.key);
    assert.ok(!g.evidence.judgeVerdict || !("basisNamed" in g.evidence.judgeVerdict), g.key);
    assert.doesNotMatch(g.text, /What this product is meant to be|rest on/);
    await w.approve("one");
  }
  assert.doesNotMatch(w.sent.join("\n"), /BACKGROUND/);
}));
