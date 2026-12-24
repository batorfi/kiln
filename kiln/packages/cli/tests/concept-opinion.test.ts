// r60 stage 3 (T098, T101; FR-060, FR-061, SC-011): a second opinion through the real command and a running factory with a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import type { TurnInput } from "#durable/types.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";

const entry = (id: string, provider: string, tier: string): string => `- id: ${id}\n  provider: ${provider}\n  family: ${id}\n  version: "1"\n  tier: ${tier}\n  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192 }\n`;
const REMARK = "wombat remark on the thirty days";
test("another model is shown first and asked on --yes; what it says is private, is no part of the talk, and an approval neither needs nor mentions it", async () => {
  const w = makeWorld(), asked: TurnInput[] = [];
  writeFileSync(join(w.config, "models.yaml"), readFileSync(join(w.config, "models.yaml"), "utf8") + entry("second", "local", "other") + entry("cloud", "cloudy", "far"));
  writeFileSync(join(w.config, "providers", "cloudy.yaml"), "id: cloudy\nlocality: remote\nkind: openrouter\nendpoint: https://example.test\n");
  const o = await openResearch(w, (i) => { asked.push(i); return reply(i, [i.model === "second" ? JSON.stringify({ remarks: [{ kind: "premise", ideas: ["i1"], why: REMARK }, { kind: "premise", ideas: ["i44"], why: "x" }] }) : JSON.stringify({ say: "Noted." })]); });
  const run = (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
  try {
    writeFileSync(json(await run("start", "capture", "--json")).path, "# Capture\n\n## What it is\n\nA note is kept for thirty days.\n\n**In one sentence:** Notes are kept.\n");
    assert.equal((await run("say", "capture", "hello")).code, 0);
    const first = await run("opinion", "capture");
    assert.equal(first.code, 1, first.stderr);
    assert.match(first.stdout, /second would be asked, on this machine\.\nIt took no part in this draft: gemma-test did\.\nIt reads: your draft of "capture"\. Not the conversation\.[\s\S]*Not gemma-test: it helped with this draft\nNot cloud: the concept-maker's drafts may not be sent there[\s\S]*Nothing was asked/);
    assert.equal(asked.length, 1, "only the talk was");
    for (const m of ["gemma-test", "cloud"]) assert.match((await run("opinion", "capture", "--model", m, "--yes")).stderr, /cannot give a second opinion here/);
    const done = await run("opinion", "capture", "--yes");
    assert.equal(done.code, 0, done.stdout + done.stderr);
    assert.match(done.stdout, new RegExp(`1\\. a weak premise\\n   i1: A note is kept for thirty days\\.\\n   ${REMARK}[\\s\\S]*Left out: 1 remark`));
    assert.deepEqual([asked[1].model, asked[1].role, asked[1].brief.includes("hello")], ["second", "concept-maker", false]);
    await run("say", "capture", "and now?");
    assert.ok(!asked[2].brief.includes(REMARK), "the concept-maker is not told");
    const check = json(await run("check", "capture", "--json"));
    const approved = await run("approve", "capture", "--digest", check.digest);
    assert.equal(approved.code, 0, approved.stdout + approved.stderr);
    assert.doesNotMatch(approved.stdout + JSON.stringify(check), /opinion|wombat/);
    mkdirSync(join(w.root, "log"));
    writeFileSync(join(w.root, "log", "events.jsonl"), readFileSync(join(w.host, "events.jsonl")));
    assert.deepEqual(filesContaining(REMARK, [w.storeDir, w.repo, join(w.root, "wiki"), join(w.root, "log")]), []);
    assert.notDeepEqual(filesContaining(REMARK, [w.host]), [], "it is where it belongs");
  } finally { await o.close(); w.remove(); }
});
