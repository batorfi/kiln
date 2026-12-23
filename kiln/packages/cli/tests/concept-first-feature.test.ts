// r59 T040 (SC-001, SC-002, SC-007): from an empty repository to the first admitted feature — vision, brief, PRD, constitution, roadmap, gate — with a scripted model, and nothing leaving the machine.
import "./support/outside.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, Refusal, TurnInput, TurnResult } from "#durable/types.ts";
import { acceptFirstRoadmap, proposeFirstRoadmap } from "#director/roadmap/first-draft.ts";
import { runFramingUnit } from "#director/framing.ts";
import { renderPrinciples, BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { createFirstFactory, createKilnHome } from "#server/setup/registry.ts";
import { approvedSources, setForRoadmap } from "../src/framing-common.ts";
import { kiln, type Ran } from "./support/kiln.ts";

const GUARD = `--import=${fileURLToPath(new URL("./support/outside.ts", import.meta.url))}`;
const VISION = `# Vision\n\n${OUTLINE.vision.sections.map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n${BRIEF_HEADINGS.map((h) => `## ${h}\n\n${h} text.\n`).join("\n")}\n**In one sentence:** Inspections go on anywhere.\n`;
const PRD = "# Product requirements\n\n## Goals\n\n- No inspection waits, as the [[vision]] says.\n\n## Requirements\n\n- **CAP** (Must) Records without a signal.\n- **CAP** (Must) Keeps photos.\n- **SYNC** (Must) Sends later.\n\n**In one sentence:** What it must do.\n";

/** The model, by what it is told. */
function script(seen: string[]): (i: TurnInput) => TurnResult {
  return (i) => {
    const told = i.inputs.map((x) => x.ref).join("\n");
    seen.push(told);
    const says = (text: string): TurnResult => ({ kind: "done", result: { label: i.role, results: [text] } as never });
    if (told.startsWith("framing:constitution")) return says("# Project constitution\n\n### Principle 1\nRecording never waits.\n*Cited from:* Vision, What we believe\n");
    return says("```json\n{\"features\":[{\"title\":\"Record offline\",\"serves\":[\"CAP-1\",\"CAP-2\"],\"readinessNote\":\"ready\",\"answeredInputs\":[\"goal\"]},{\"title\":\"Send later\",\"serves\":[],\"readinessNote\":\"after the first\",\"answeredInputs\":[\"goal\"]}]}\n```");
  };
}
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };

test("the guard sees a connection to the outside, and lets this machine's own through (control)", async () => {
  await assert.rejects(new Promise((res, rej) => get("http://kiln.invalid/", res).on("error", rej)), /tried to reach kiln\.invalid/);
  await assert.rejects(new Promise((res, rej) => get("http://127.0.0.1:9/", res).on("error", rej)), /ECONNREFUSED/);
});

test("an empty repository reaches its first admitted feature", async () => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k59first-")));
  const [config, outside] = [join(root, "kiln.config"), join(root, "outside.txt")];
  const before = process.env.KILN_TEST_OUTSIDE;
  process.env.KILN_TEST_OUTSIDE = outside;
  let f: Factory | undefined;
  try {
    mkdirSync(config);
    const home = createKilnHome({ configDir: config, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "human@zsolt" });
    const made = await createFirstFactory({ home, repoSource: { kind: "new-empty", pathOrUrl: "" }, profile: "local-only", name: "Alpha", actor: "human@zsolt", checkedModels: [] });
    const env = { NODE_OPTIONS: GUARD, KILN_TEST_OUTSIDE: outside };
    const c = async (...args: string[]): Promise<Ran> => { const r = await kiln(["concept", ...args, "--store", made.storePath, "--config-dir", config, "--host-dir", join(root, "host"), "--factory", made.factoryId, "--vault-path", made.wikiPath], env); assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
    const seen: string[] = [];
    const open = async (): Promise<Factory> => { const x = await openFactory({ store: made.storePath, lane: lane(), workers: { runTurn: async (i) => script(seen)(i) }, configDir: config, factoryId: made.factoryId }); await x.ready; return x; };
    let n = 0;
    const admit = async (x: Factory) => {
      const v = (await x.walks.next("record-offline")).openGate!;
      return x.gates.submit(v.gateId, `m${++n}`, { kind: "approve", decidedBy: "human@zsolt", briefRef: v.briefRef, stateVersion: (await x.brief(v.gateId))!.stateVersion, admit: {} } as never);
    };

    // a feature that is there too early is not admitted
    f = await open();
    await f.walks.admit("k1", "record-offline", { flow: "v2", facts: { paths: ["src/a.ts"], labels: [], journeys: [] } });
    assert.match((await admit(f) as Refusal).detail!, /no approved vision, product brief and PRD yet/);
    await f.close();
    f = undefined;

    for (const [name, text, more] of [["vision", VISION, ["--interface", "false"]], ["prd", PRD, []]] as [string, string, string[]][]) {
      writeFileSync(join(root, `${name}.md`), text);
      await c("start", name, "--from", join(root, `${name}.md`), ...(name === "vision" ? ["--with-brief"] : []));
      const digest = /--digest ([0-9a-f]+)/.exec((await c("check", name, ...more)).stdout)![1];
      await c("approve", name, "--digest", digest, ...more);
    }

    // the constitution is drafted from the approved set, then the roadmap
    f = await open();
    const sources = await approvedSources(made.storePath, made.wikiPath);
    assert.deepEqual(sources.map((s) => s.name), ["Vision", "Product requirements"]);
    const constitution = await runFramingUnit(f, "c1", "m", made.worktreePath, "constitution", sources);
    assert.match(seen.at(-1)!, /Text of What we believe\.[\s\S]*\*\*CAP-1\*\* \(Must\) Records without a signal\./);
    const proposed = await proposeFirstRoadmap(f, f.commands, "r1", "m", made.worktreePath, { goal: "Inspections go on anywhere" }, await setForRoadmap(made.storePath, made.wikiPath, "m", config));
    assert.match(seen.at(-1)!, /Text of What we believe\.[\s\S]*\*\*CAP-1\*\* \(Must\) Records without a signal\.[\s\S]*Only these ids exist: CAP-1, CAP-2, SYNC-1/);
    if (proposed.status === "refused") assert.fail(proposed.detail);
    assert.equal((await acceptFirstRoadmap(f.commands, made.storePath, proposed.result, "human@zsolt")).status, "applied");
    // FR-071–FR-073: the gate shows what is left out, and is approved all the same
    const gate = (await f.walks.next("record-offline")).openGate!;
    const { concepts } = (await f.brief(gate.gateId))!.evidence as unknown as { concepts: { coverage: { covered: { id: string }[]; uncovered: string[]; rowsServingNone: string[] } } };
    assert.deepEqual([concepts.coverage.covered.map((x) => x.id), concepts.coverage.uncovered, concepts.coverage.rowsServingNone.length], [["CAP-1", "CAP-2"], ["SYNC-1"], 1]);
    const admitted = await admit(f);
    assert.equal(admitted.status, "committed", JSON.stringify(admitted));
    await f.close();
    f = undefined;
    writeFileSync(join(root, "constitution.md"), renderPrinciples(constitution.citations));
    const settled = await kiln(["constitution", "approve", "--file", join(root, "constitution.md"), "--store", made.storePath, "--worktree", made.worktreePath, "--config-dir", config, "--by", "zsolt"], env);
    assert.equal(settled.code, 0, settled.stdout + settled.stderr);
    assert.equal(existsSync(outside) ? readFileSync(outside, "utf8") : "", "", "nothing left this machine");
  } finally {
    await f?.close().catch(() => {});
    if (before === undefined) delete process.env.KILN_TEST_OUTSIDE; else process.env.KILN_TEST_OUTSIDE = before;
    rmSync(root, { recursive: true, force: true });
  }
});
