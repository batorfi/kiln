// r68 T009, T012, T013 (FR-010 to FR-016): what is for the person does not happen by Claude's hand, whatever the command says. The person confirms it, once, and only as long as things are as they were.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readEvents } from "#durable/record/simple-log.ts";
import type { Factory } from "#durable/factory.ts";
import type { GateDraftDocData } from "#durable/gate/answers.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { personHere } from "../src/web-operator.ts";
import { allowClaude } from "./support/allow-claude.ts";
import { AS_CLAUDE, kiln, type Ran } from "./support/kiln.ts";
import { GOOD, openPlayed, type Writes } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../durable/tests/walk/support-child/roadmap.ts";

const FIRST = `${GOOD["concept.md"]}\n## Open questions\n\n- Q: Cards only? → suggested: Yes | Invoices too\n`, G = "gate:retry:1-concept:1";
const writesOf = (concept: string): Writes => (role) => (role === "feature-researcher" ? { "known.md": "# Known\n\nShort.\n" } : role === "concept-writer" ? { "concept.md": concept } : { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" });
interface X { f: Factory; host: string; store: string; me: string; claude(...a: string[]): Promise<Ran>; person(...a: string[]): Promise<Ran> }
async function atGate(go: (x: X) => Promise<void>, concept = FIRST): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k68g-"))), host = join(dir, "host"), store = join(dir, "s"), home = join(dir, "me"); mkdirSync(host); mkdirSync(home); const f = await openPlayed(dir, { writes: writesOf(concept) });
  const at = ["--host-dir", host, "--config-dir", join(dir, "conf")], x: X = { f, host, store, me: personHere(host, join(dir, "conf")), claude: (...a) => kiln([...a, ...at], { ...AS_CLAUDE, HOME: home }, 60_000, dir), person: (...a) => kiln([...a, ...at], { HOME: home }, 60_000, dir) };
  try { await f.ready; await f.serve(); await withRows(f, [{ id: "retry", short: "Retry" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await f.walks.next("retry"); await allowClaude(host, join(dir, "conf"), store); await go(x); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const number = (r: Ran): number => { assert.equal(r.code, 0, r.stdout + r.stderr); return Number(/kiln confirm (\d+)/.exec(r.stdout)![1]); };
const steps = async (host: string): Promise<typeof import("../src/prepared.ts")> => { assert.ok(statSync(host)); return import("../src/prepared.ts"); };

test("a gate: Claude writes the answers, prepares the approval and cannot confirm it. The person does, and the record says both", () => atGate(async (x) => {
  const at = ["--store", x.store], open = await x.claude("gate", "approve", ...at, "--yes"); assert.equal(open.code, 0, open.stderr); // the open question is the factory's to refuse, at the yes
  const early = number(open); const a = await x.claude("gate", "answer", "Q1", "a", ...at); assert.equal(a.code, 0, a.stderr);
  const draft = await withReader(x.store, (r) => r.snapshot("kiln.gate-draft", `${G}|${x.me}`)) as GateDraftDocData; assert.equal(draft.answers![0]!.with, "Claude Code");
  const p = await x.claude("gate", "approve", ...at, "--yes"), n = number(p); assert.notEqual(n, early); assert.match(p.stdout, /Nothing is done yet[\s\S]*Approve Concept, round 1, of Retry/); assert.equal((await x.f.walks.next("retry")).openGate?.gateId, G);
  assert.equal(number(await x.claude("gate", "approve", ...at, "--yes")), n, "the same once more is the same step");
  const no = await x.claude("confirm", String(n)); assert.equal(no.code, 3); assert.match(no.stderr, /Only the person/); assert.equal((await x.claude("confirm", String(n), "--drop")).code, 3); assert.match((await x.claude("confirm", "--list")).stdout, new RegExp(`${n}  Approve Concept`));
  const alone = await x.person("confirm", String(n)); assert.equal(alone.code, 2); assert.match(alone.stdout, /Q1\. Cards only\?:\n  Yes/); assert.match(alone.stderr, /still waits/);
  const { carryOut, stepsOf } = await steps(x.host), all = await stepsOf(x.host), of = (k: number) => all.find((s) => s.number === k)!;
  assert.deepEqual(await carryOut(x.host, of(early), x.me), { how: "older-state" }, "an answer was written since");
  const two = await Promise.all([carryOut(x.host, of(n), x.me), carryOut(x.host, of(n), x.me)]); assert.deepEqual(two.map((r) => r.how).sort(), ["done", "gone"], JSON.stringify(two));
  const events = await withReader(x.store, (r) => collect(readRecord(fromReader(r)))) as any[], settled = events.find((e) => e.type === "gate.settled" && e.subject === G); assert.deepEqual([settled.data.decidedBy, settled.data.preparedWith], [x.me, "Claude Code"]);
  assert.deepEqual(readEvents(join(x.host, "events.jsonl")).filter((e) => ["client.dropped", "client.confirmed"].includes(e.type)).map((e) => [e.type, e.actor, (e.data as any).why ?? (e.data as any).outcome]), [["client.dropped", "system", "older-state"], ["client.confirmed", x.me, "done"]]);
}));
test("what cannot be kept: a gate that does not wait, a factory that does not run, words that look like a key, a file that is not there", () => atGate(async (x) => {
  const at = ["--store", x.store], no = async (say: RegExp, ...a: string[]): Promise<void> => { const r = await x.claude(...a); assert.notEqual(r.code, 0, r.stdout); assert.match(r.stderr, say); };
  await no(/does not say which one is meant/, "spike", "pause", ...at, "--yes"); assert.doesNotMatch((await x.claude("spike", "take", ...at)).stdout, /Nothing is done yet/);
  await no(/does not wait/, "gate", "approve", ...at, "--gate", "gate:retry:2-experience:1"); await no(/looks like a key/, "gate", "revise", ...at, "--note", `use ${"sk-"}${"abcdefghij0123456789"}`); await no(/cannot be read/, "gate", "move", ...at, "--gate", G, "--kind", "approve", "--admit", "nowhere.json");
  const p = number(await x.claude("gate", "revise", ...at, "--note", "Say why.")); assert.equal((await x.person("confirm", String(p), "--drop")).code, 0); assert.match((await x.person("confirm", String(p))).stderr, /thrown away/); assert.match((await x.person("confirm", "--list", "--all")).stdout, /thrown away/);
  await x.f.close(); await no(/does not run/, "gate", "approve", ...at, "--gate", G);
}));
test("the person runs the same command as always, and nothing is prepared", () => atGate(async (x) => {
  assert.equal((await x.person("gate", "answer", "Q1", "a", "--store", x.store)).code, 0); const r = await x.person("gate", "approve", "--store", x.store, "--yes"); assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /Concept is approved/); assert.equal((await x.person("confirm", "--list")).stdout.trim(), "Nothing that was prepared waits for you.");
}));
test("a gate whose document is restricted is not shown to Claude Code, and it cannot prepare a decision on it. The person reads it as always", () => atGate(async (x) => {
  const at = ["--store", x.store]; assert.match((await x.person("gate", "read", "--all", ...at)).stdout, /Most failures are short/);
  for (const a of [["gate", "read", "--all"], ["gate", "read", "--json"], ["gate", "brief", "--gate", G], ["gate", "changes"], ["gate", "approve"], ["record", "show"]]) { const r = await x.claude(...a, ...at); assert.doesNotMatch(`${r.stdout}${r.stderr}`, /Most failures are short/, a.join(" ")); }
  const r = await x.claude("gate", "read", ...at); assert.notEqual(r.code, 0); assert.match(r.stderr, /this feature is restricted, so the person reads it in KILN/);
}, `---\nrestricted: true\n---\n${FIRST}`));
