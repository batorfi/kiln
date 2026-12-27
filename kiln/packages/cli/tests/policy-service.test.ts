// r61 T039, T041, T042, T044 (FR-032 to FR-034, SC-004, SC-008): the settings in the browser are the files and the checks of the terminal. A change is shown first, and only exactly that is done.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { latestModelCheckedEvents } from "#durable/record/config-events.ts";
import { withRule } from "../src/policy-words.ts";
import { kiln } from "./support/kiln.ts";
import { atDoor, ME, workshop, type Asked, type Workshop } from "./support/workshop-room.ts";

const ACT = "/policy/act", B = { factory: "billing" }, YAML = "factories/billing.yaml", page = async (a: Asked): Promise<any> => (await a.get("/policy?factory=billing")).body, change = (more: object) => ({ act: "change", ...B, ...more });
const no = async (a: Asked, body: object, status: number, words: RegExp): Promise<void> => { const r = await a.post(ACT, body); assert.equal(r.status, status, JSON.stringify(r.body)); assert.match(r.body.error, words); };
const room = (run: (w: Workshop, a: Asked) => Promise<void>, o = {}) => workshop((w) => atDoor(w, (a) => run(w, a)), o);

test("the page says what may run where, what may leave and what it may cost, also for a factory that does not run", () => room(async (_w, a) => {
  const p = await page(a); assert.deepEqual([p.profile, p.closed, p.trouble, p.budget.usd, p.budget.most, p.budget.features.map((f: any) => [f.feature, f.usd])], ["hybrid", null, undefined, 10, 25, [["r61", 2]]]);
  assert.deepEqual(p.goes.map((g: any) => [g.kind, g.remote, g.private]), [["diff", false, true], ["spec", false, false], ["design", false, false], ["source", false, true]]); assert.deepEqual(p.disk, { files: [], refused: [], first: false });
  const worker = p.roles.find((r: any) => r.role === "worker"), judge = p.roles.find((r: any) => r.role === "code-reviewer"); assert.deepEqual([worker.model, worker.place, worker.own, judge.model, judge.judge], ["team-vllm-70b", "on your own network", true, "judge-remote-strongest", true]);
  assert.doesNotMatch(JSON.stringify(p), /sk-|keychain:/); assert.equal((await a.get("/policy?factory=nope")).status, 404);
}));
test("a change is shown before and after, and done only after a yes to exactly that", () => room(async (w, a) => {
  const was = w.read(YAML), x = await a.post(ACT, change({ budgetUsd: 20, send: { diff: true } })); assert.deepEqual(x.body.seen.changes, [{ what: "Changes to the code, to a model elsewhere", before: "never", after: "may go" }, { what: "Budget of the factory", before: "$10.00", after: "$20.00" }]); assert.equal(w.read(YAML), was, "nothing is written by asking");
  w.edit(YAML, "r61: 2.00", "r61: 3.00"); const y = await a.post(ACT, { ...change({ budgetUsd: 20, send: { diff: true } }), confirmed: x.body.digest }); assert.equal(y.status, 409); assert.ok(y.body.seen); assert.match(w.read(YAML), /factory_usd: 10\.00/, "the file was another one by then");
  w.write(YAML, `# Anna: ask me first\n${was}`); await a.sure(ACT, change({ budgetUsd: 20, send: { diff: true } })); const now = w.read(YAML); assert.match(now, /^# Anna: ask me first\n/); assert.match(now, /factory_usd: 20/); assert.match(now, /category: diff, locality: remote, allow: true/);
  const p = await page(a); assert.deepEqual([p.budget.usd, p.goes[0].remote, p.disk.files.length, p.seqs[0].file, p.seqs[0].by], [20, true, 0, YAML, "anna"]); const c = (await a.get(`/policy/change?factory=billing&seq=${p.seqs[0].seq}`)).body; assert.deepEqual(c.lines.filter((l: any) => l.cls === "new" && /usd|Anna/.test(l.text)).map((l: any) => l.text.trim()), ["# Anna: ask me first", "factory_usd: 20.00"].map((t) => (t.startsWith("factory") ? now.split("\n").find((l) => l.includes("factory_usd"))!.trim() : t)));
}));
test("browser and terminal leave the same file and the same events", () => workshop(async (w) => {
  const other = join(w.dir, "other"); const two = { ...w, configDir: other, store: join(other, "factories", "billing", "store") }; cpSync(w.configDir, other, { recursive: true }); w.edit("tiers.yaml", "  worker: standard", "  worker: standard # as before"); cpSync(join(w.configDir, "tiers.yaml"), join(other, "tiers.yaml"));
  await atDoor(w, async (a) => { const s = await a.sure(ACT, change({ profile: "remote-first" })); assert.match(s.said.says.join(" "), /tiers\.yaml/, "what else comes into use is said"); });
  const r = await kiln(["factory", "set-profile", "billing", "remote-first", "--store", two.store, "--config-dir", other, "--by", ME]); assert.equal(r.code, 0, r.stdout + r.stderr); assert.equal(w.read(YAML), (await import("node:fs")).readFileSync(join(other, YAML), "utf8"));
  const { configChangeLog } = await import("#durable/record/config-events.ts"), said = async (store: string) => (await configChangeLog(store)).map(({ type, subject, actor, data }) => ({ type, subject, actor, data })); assert.deepEqual(await said(w.store), await said(two.store)); assert.equal((await w.log()).at(-1)!.actor, ME);
}));
test("what the terminal refuses is refused here, with a reason, and the file stays as it was", () => room(async (w, a) => {
  const was = w.read(YAML);
  await no(a, change({ models: { "code-reviewer": "standard" } }), 422, /a judge must use the strongest model/); await no(a, change({ budgetUsd: 26 }), 422, /above the limit of the workshop, which is \$25\.00/); await no(a, change({ send: { source: true } }), 422, /rules of the workshop forbid that code and all other texts goes there/);
  await no(a, change({ profile: "local-only" }), 422, /still has rules about what may go elsewhere/); await no(a, change({ profile: "local-only", clear: true }), 422, /uses judge-remote-strongest, which does not run on this machine/); await no(a, change({ profile: "hybrid" }), 422, /already/);
  assert.equal(w.read(YAML), was); const r = await kiln(["factory", "set-profile", "billing", "local-only", "--store", w.store, "--config-dir", w.configDir]); assert.equal(r.code, 1); assert.equal(w.read(YAML), was, "nor does the terminal leave a file that it refused");
}));
test("a factory whose models all run here is closed to everything else in one step", () => room(async (w, a) => {
  w.edit("tiers.yaml", "fallbacks:\n  worker: standard\n", ""); w.edit("models.yaml", "- id: judge-remote-strongest\n  providers:\n    - { name: anthropic-direct, modelId: claude-opus-5-5 }\n  family: claude", "- id: judge-here\n  provider: ollama-local\n  family: qwen"); for (const l of ["  allowFallbacks: false\n", "  dataCollection: deny\n", "  zdr: true\n", "  requireParameters: true\n"]) w.edit("models.yaml", l, "");
  const s = await a.sure(ACT, change({ profile: "local-only", clear: true })); assert.ok(s.said.changes.some((c: any) => c.what === "Models may run" && c.after === "only on this machine")); assert.doesNotMatch(w.read(YAML), /egress|tier_overrides/); assert.match(w.read(YAML), /factory_usd: 10/); assert.equal((await page(a)).roles.find((r: any) => r.role === "worker").place, "on this machine");
}));
test("settings that were changed on disk are shown, checked and used, and the role whose version was not raised is named", () => room(async (w, a) => {
  w.edit("tiers.yaml", "worker: standard", "worker: worker-private"); let p = await page(a); assert.deepEqual(p.disk.files, [{ file: "tiers.yaml", words: "Which role uses which kind of model" }]);
  const d = (await a.get("/policy/disk?factory=billing")).body; assert.deepEqual(d.files[0].lines.filter((l: any) => l.cls).map((l: any) => [l.cls, l.text]), [["gone", "worker: standard"], ["new", "worker: worker-private"]]); await a.sure(ACT, { act: "use", ...B }); assert.equal((await page(a)).disk.files.length, 0); await no(a, { act: "use", ...B }, 422, /in use already/);
  w.edit("agents/worker.md", "Use your tools", "Take your tools"); p = await page(a); assert.match(p.disk.refused.join(), /agents\/worker\.md were changed, and their version was not raised/); await no(a, { act: "use", ...B }, 422, /version/); await no(a, change({ budgetUsd: 11 }), 422, /version/);
  w.edit("agents/worker.md", "version: 1", "version: 2"); await a.sure(ACT, { act: "use", ...B }); const r = (await a.get("/policy/role?factory=billing&role=worker")).body; assert.deepEqual([r.version, r.inUse, r.before.version, r.before.lines.filter((l: any) => l.cls).length], ["2", true, "1", 2]);
  w.write("tiers.yaml", "worker: [\n"); p = await page(a); assert.equal(p.trouble, "The settings cannot be read"); await no(a, { act: "use", ...B }, 422, /cannot be read/);
}));
test("the settings are checked again at the yes: what was changed on disk meanwhile is shown first", () => room(async (w, a) => {
  w.edit("tiers.yaml", "worker: standard", "worker: worker-private"); const x = await a.post(ACT, { act: "use", ...B }); w.edit("tiers.yaml", "worker: worker-private", "worker: strongest"); assert.equal((await a.post(ACT, { act: "use", ...B, confirmed: x.body.digest })).status, 409); assert.equal((await page(a)).disk.files.length, 1);
}));
test("a running factory records the change itself, and goes on to work", () => workshop(async (w) => {
  const f = await openFactory({ store: w.store, configDir: w.configDir, factoryId: "billing" }); await f.ready; await f.serve();
  try { await atDoor(w, async (a) => { await a.sure(ACT, change({ budgetUsd: 12 })); assert.equal((await page(a)).budget.usd, 12); assert.equal((await w.log()).at(-1)!.actor, ME); }); assert.equal((await f.commands.run("k", "test.write", {}, async () => ({ ok: true }))).status, "applied"); } finally { await f.close(); }
}));
test("a model elsewhere is asked only after its cost was named, and one that is not there is said so", () => room(async (w, a) => {
  const x = await a.post(ACT, { act: "try", ...B, model: "team-vllm-70b" }); assert.equal(x.status, 200); assert.deepEqual([x.body.seen.model.model, x.body.seen.model.left, x.body.seen.model.price], ["team-vllm-70b", true, "$0.50 for a million tokens read, $1.50 for a million written"]); assert.match(x.body.seen.says.join(" "), /nothing of your work.*They go to 10\.0\.4\.20:8000/);
  w.edit("providers/team-vllm.yaml", "10.0.4.20", "10.9.9.9"); const y = await a.post(ACT, { act: "try", ...B, model: "team-vllm-70b", confirmed: x.body.digest }); assert.equal(y.status, 409, "a key goes only to the address that was shown"); assert.match(y.body.seen.says.join(" "), /10\.9\.9\.9/);
  await no(a, { act: "try", ...B, model: "nope" }, 404, /no such model/);
}));
test("a model on this machine that answers is recorded, through a running factory too, and one that does not is not", () => workshop(async (w) => {
  let up = true; const server = createServer((q, r) => { if (!up) { r.writeHead(500).end(); return; } let body = ""; q.on("data", (d) => (body += d)); q.on("end", () => {
    const b = body ? JSON.parse(body) : {}; if (b.stream) { r.writeHead(200, { "content-type": "text/event-stream" }); r.end('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n'); return; }
    r.setHeader("content-type", "application/json"); r.end(JSON.stringify({ model_info: { "gemma.context_length": 8192 }, models: [{ name: b.model, model: b.model }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }, choices: [{ message: { content: "ok", tool_calls: [{ id: "1", type: "function", function: { name: b.tools?.[0]?.function?.name ?? "x", arguments: "{}" } }] } }] })); }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r())); const port = (server.address() as { port: number }).port, provider = w.read("providers/ollama-local.yaml"); w.write("providers/ollama-local.yaml", provider.replace(/:\d{4,5}/, `:${port}`)); const f = await openFactory({ store: w.store, configDir: w.configDir, factoryId: "billing" }); await f.ready; await f.serve();
  try { await atDoor(w, async (a) => {
    up = false; await no(a, { act: "try", ...B, model: "gemma4:4b" }, 422, /did not answer/); assert.equal((await latestModelCheckedEvents(w.store)).size, 0);
    up = true; const r = await a.post(ACT, { act: "try", ...B, model: "gemma4:4b" }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.match(r.body.says, /answers piece by piece/); const e = (await latestModelCheckedEvents(w.store)).get("gemma4:4b")!; assert.deepEqual([e.actor, (e.data as any).provider], [ME, "ollama-local"]); assert.ok((await page(a)).models.find((m: any) => m.model === "gemma4:4b").checked);
  }); assert.equal((await f.commands.run("k", "test.write", {}, async () => ({ ok: true }))).status, "applied"); } finally { await f.close(); server.close(); }
}));
test("what may leave for concepts is said in full before it is accepted, and is the choice of the terminal", () => room(async (w, a) => {
  const x = await a.post(ACT, { act: "concepts", ...B, research: "search" }); assert.equal(x.status, 200, JSON.stringify(x.body)); const said = x.body.seen.says.join("\n"); assert.match(said, /Sent: the search words/); assert.match(said, /Cost:/); assert.doesNotMatch(said, /--/, "no option of the terminal stands on the page"); assert.equal(existsSync(join(w.configDir, "policies", "research.yaml")), false);
  const y = await a.sure(ACT, { act: "concepts", ...B, research: "search" }); assert.equal(y.body.done, "concepts"); const p = await page(a); assert.deepEqual([p.concepts.research, p.disk.files.length], ["search", 0]);
  await a.sure(ACT, { act: "concepts", ...B, research: "off" }); assert.equal((await page(a)).concepts.research, "off"); await no(a, { act: "concepts", ...B }, 422, /nothing would change/); await no(a, { act: "concepts", ...B, model: "nope" }, 422, /not in models\.yaml/); rmSync(join(w.configDir, "policies", "research.yaml"));
}));
test("what is not a setting is refused before anything is read or written", () => room(async (w, a) => {
  const was = w.read(YAML);
  for (const [b, words] of [[{ budgetUsd: -1 }, /more than zero/], [{ budgetUsd: "5" }, /more than zero/], [{ profile: "constructor" }, /where models may run/], [{ send: { code: true } }, /may go/], [{ send: [] }, /not readable/], [{ features: { "../x": 1 } }, /named in its record/], [{ models: { nobody: "standard" } }, /no such role/], [{ models: { worker: "huge" } }, /no such model/], [{ clear: true }, /this machine alone/], [{ egress: {} }, /does not know egress/], [{ by: "human@mara" }, /knows who you are/]] as const) await no(a, change(b), 400, words);
  await no(a, { act: "change", factory: "../billing", budgetUsd: 5 }, 404, /no such factory/); await no(a, { act: "drop", ...B }, 400, /does not know/); assert.equal(w.read(YAML), was);
}));
test("a factory whose name in the settings nobody knows yet can only be read", () => workshop(async (w) => {
  const { openAdminWriter } = await import("#durable/admin.ts"), store = join(w.dir, "loose"); (await import("node:fs")).mkdirSync(store); await (await openAdminWriter(store)).close();
  await atDoor(w, async (a) => { await a.post("/factories/act", { act: "add", folder: store, name: "loose" }); const p = (await a.get("/policy?factory=loose")).body; assert.match(p.closed, /Start this factory once/); assert.equal((await a.post(ACT, { act: "change", factory: "loose", budgetUsd: 5 })).status, 409); });
}));
test("a rule that is said otherwise leaves the rules for single roles alone, and comes before a wider one", () => {
  const wide = { category: "diff", locality: "any", allow: false }, one = { category: "diff", locality: "remote", allow: true, roles: ["concept-maker"] };
  assert.deepEqual(withRule([one, wide], "diff", "remote", true), [one, { category: "diff", locality: "remote", allow: true }, wide]); assert.deepEqual(withRule([one], "diff", "remote", false), [one]); assert.deepEqual(withRule([], "spec", "remote", true), [{ category: "spec", locality: "remote", allow: true }]);
});
test("r63: who writes and judges at each gate is said; a sentence of an agent is changed after it was shown, with the version raised by KILN; KILN's newer file is named and taken only on a yes", () => room(async (w, a) => {
  const p = await page(a), g = Object.fromEntries(p.agents.gates.map((x: any) => [x.name, [x.writes.map((y: any) => y.role), x.judges.map((y: any) => y.role)]])); assert.equal(p.agents.gates.length, 12); assert.deepEqual([g.Architecture, g["Code review"], g["Work plan"]], [[["architecture-designer"], ["architecture-critic"]], [["worker"], ["code-reviewer"]], [["plan-writer"], []]]);
  const was = w.read("agents/worker.md"), role = async (): Promise<any> => (await a.get("/policy/role?factory=billing&role=worker")).body, r = await role(), text = `${r.text}\n\nSay when you are not sure.`, ask = { act: "role-text", ...B, role: "worker", text };
  await no(a, { ...ask, text: r.text }, 422, /nothing was changed/); await no(a, { ...ask, text: " " }, 400, /write what it should do/); await no(a, { ...ask, role: "../x" }, 404, /no such role/);
  const x = await a.post(ACT, ask); assert.equal(w.read("agents/worker.md"), was, "asking writes nothing"); assert.ok(x.body.seen.lines.some((l: any) => l.cls === "new" && l.text === "Say when you are not sure.")); await a.sure(ACT, ask);
  const now = await role(); assert.deepEqual([now.version, now.inUse, now.text, now.past.length], ["2", true, text, 2]); assert.equal(w.read("agents/worker.md").split("---")[1], was.split("---")[1]!.replace("version: 1", "version: 2"), "what it may use stays"); assert.equal((await w.log()).at(-1)!.actor, ME);
  assert.ok((await page(a)).agents.news.some((n: any) => n.role === "worker" && n.own && /You have changed yours, so nothing was replaced/.test(n.says))); assert.ok(now.kilns.lines.length > 0); await a.sure(ACT, { act: "role-take", ...B, role: "worker" }); const taken = await role(); assert.equal(taken.kilns, null); assert.match(taken.text, /^You build one task/); await no(a, { act: "role-take", ...B, role: "worker" }, 422, /nothing would change/);
}));
test("r63: a project that began with an older KILN gets the agents it lacks, after it was shown which model each would use, and nothing else changes", () => room(async (w, a) => {
  const before = (await page(a)).agents, mine = w.read("agents/verifier.md"), tiers = w.read("tiers.yaml"); assert.ok(before.missing.includes("spec-writer")); assert.ok(before.alike.every((x: any) => !/Architecture designer|UX designer/.test(x.writer)), "one that is not there is compared with nobody");
  const x = await a.post(ACT, { act: "role-add", ...B }); assert.match(x.body.seen.says.join(" "), /Spec writer: judge-remote-strongest/); assert.equal(existsSync(join(w.configDir, "agents/spec-writer.md")), false, "asking writes nothing"); const s = await a.sure(ACT, { act: "role-add", ...B }); assert.equal(s.body.added, before.missing.length);
  const p = await page(a); assert.deepEqual([p.agents.missing, p.disk.files, p.trouble], [[], [], undefined]); assert.equal(w.read("agents/verifier.md"), mine); for (const l of tiers.trim().split("\n")) assert.ok(w.read("tiers.yaml").includes(l), l); assert.ok(p.roles.find((r: any) => r.role === "spec-writer").model); await no(a, { act: "role-add", ...B }, 422, /no agent is missing/);
}));
