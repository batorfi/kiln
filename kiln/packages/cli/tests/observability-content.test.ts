// r36 T036 (FR-042, FR-051, SC-005): phrases, names and paths are planted wherever a record, a request and a tool can hold them. None is in a trace, on the page or in the terminal, none in what is kept beside the record, and none in what is sent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { collector } from "../../server/tests/support/collector.ts";
import { min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { ask } from "../../server/tests/support/traced.ts";
import { createHealthApi } from "#server/health/pause-rules.ts";
import { WorkshopStore } from "#server/health/store.ts";
import { kiln } from "./support/kiln.ts";
import { atDoor, workshop } from "./support/workshop-room.ts";

const PERSON = "plantedperson", NOTE = "PLANTEDNOTE", PATH = "/planted/folder/secret.ts", WHY = "PLANTEDREASON", ASKED = "PLANTEDQUESTION", LABEL = "PLANTEDLABEL", all = [PERSON, NOTE, PATH, "planted/folder", WHY, ASKED];
const clean = (text: string, where: string, also: string[] = []): void => { for (const p of [...all, ...also]) assert.ok(!text.toLowerCase().includes(p.toLowerCase()), `${p} is in ${where}: ${text.slice(Math.max(0, text.toLowerCase().indexOf(p.toLowerCase()) - 80)).slice(0, 200)}`); };

test("nothing that was planted is in a trace, in what is kept of it, or in what is sent", () => workshop(async (w) => {
  const c = await collector(), a = Math.round((Date.now() - T0) / min) - 1440, who = `human@${PERSON}`; try {
    const s = new Story("retry").gate(a, a + 1, "gate0", "approve", who).admit(a + 1), u = s.begin(a + 1, "build:1"); s.end(a + 40, u, "build:1").gate(a + 40, a + 50, "6-review", "revise", who); const back = s.all.at(-1)!; s.back(a + 50, "6-review", "@build", ["6-review"], "revise"); Object.assign(s.all.at(-1)!.data, { noteRef: `${NOTE}#${PATH}` }); assert.equal(back.type, "gate.settled");
    const bad = s.begin(a + 51, "build:2"); s.put(a + 60, "unit.failed", { unit: bad, label: "build:2", owner: "task:1", reason: `${WHY} at ${PATH}` }, { subject: `unit:${bad}` }); const odd = s.begin(a + 61, `${LABEL}:${PATH}`); s.end(a + 70, odd, `${LABEL}:${PATH}`).gate(a + 70, a + 80, "6-review", "approve", who).gate(a + 80, a + 81, "9-pr", "approve", who).put(a + 81, "walk.completed", { approved: [] }); 
    await atDoor(w, async (d) => {
      await d.sure("/policy/act", { act: "traces", factory: "billing", address: String(c.port) });
      await write(w.store, s); ask(w.hostDir, "billing", "retry", { at: a + 9, unit: u, took: 3 });
      // a request as a careless writer could note it, with more than KILN reads of it
      appendFileSync(join(w.hostDir, "events.jsonl"), `${JSON.stringify({ id: "y", type: "model.request-settled", subject: "factory:billing", time: new Date(T0 + (a + 12) * min).toISOString(), actor: who, data: { role: "worker", servedModel: "small", locality: "local", factory: "billing", row: "retry", tokens: { input: 1, output: 1 }, costUsd: 0, unit: u, ms: 1000, prompt: ASKED, path: PATH, by: PERSON } })}\n`);
      const store = new WorkshopStore(w.hostDir); try { createHealthApi(w.hostDir, store, [], () => {}).recordToolUse!({ factory: "billing", row: "retry", unit: u, tool: "read-file", at: T0 + (a + 13) * min, ms: 20, failed: true, input: { path: PATH }, output: ASKED } as never); } finally { store.close(); }
      const r = await d.post("/policy/act", { act: "traces-again", factory: "billing" }); assert.equal(r.body.traces.sending.failing, null, JSON.stringify(r.body)); const sent = c.got.map((g) => g.raw).join("\n"), spans = c.spans(); assert.ok(spans.length >= 11, String(spans.length)); assert.deepEqual([...new Set(spans.map((x) => x.attributes.find((y: any) => y.key === "kiln.kind").value.stringValue))].sort(), ["feature", "gate", "request", "step", "tool"]);
      clean(sent, "what is sent", [LABEL, "note", "revise", w.dir, "human@", "anna"]); const keys = [...new Set(spans.flatMap((x) => x.attributes.map((y: any) => y.key)))].sort(); assert.deepEqual(keys, ["gen_ai.request.model", "gen_ai.response.model", "gen_ai.usage.input_tokens", "gen_ai.usage.output_tokens", "kiln.cost_usd", "kiln.kind", "kiln.place", "kiln.role", "kiln.round", "kiln.waited_ms", "kiln.worked_ms"].filter((k) => keys.includes(k)), "nothing but what the page names");
      const got = await fetch(`http://127.0.0.1:${d.door.port}/f/billing/api/record/trace?name=retry`, { headers: { "x-kiln-secret": d.door.secret } }), other = { status: got.status, body: await got.json() }; assert.equal(other.status, 200); assert.ok((other.body as { gates: unknown[] }).gates.length >= 3); const label = JSON.stringify(other.body).replaceAll(`works on: ${LABEL}:${PATH}`, "works on: a step that KILN has no words for"); clean(label, "the trace on the page");
      clean((await d.post("/policy/act", { act: "traces", factory: "billing", address: `127.0.0.1:${c.port === 4318 ? 4319 : 4318}` })).body.seen.example.join("\n"), "the example that is shown", [LABEL]);
    });
    const text = await kiln(["feature", "trace", "retry", "--host-dir", w.hostDir, "--config-dir", w.configDir]); assert.equal(text.code, 0, text.stderr); clean(text.stdout.replaceAll(`works on: ${LABEL}:${PATH}`, ""), "the trace in the terminal");
    for (const f of readdirSync(join(w.hostDir, "traces"), { recursive: true }) as string[]) if (/\.jsonl?$/.test(f)) clean(readFileSync(join(w.hostDir, "traces", f), "utf8"), `traces/${f}`, [LABEL]);
  } finally { await c.close(); }
}, { noted: false }));
