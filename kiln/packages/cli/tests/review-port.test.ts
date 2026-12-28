// r45 FR-010, FR-011, FR-013 (repaired 2026-12-24): what a judge may read, and that it is told so — a real git repository, a real walk, and a stand-in for the model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { openFactory } from "#durable/factory.ts";
import type { WalkInput } from "#durable/walk/input.ts";
import { createKilnProvider } from "#lane/kiln-provider.ts";
import { createLane } from "#lane/lane-task.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers } from "#workers/conversation.ts";
import { MOST_FILES, reviewPort, rulesIn } from "../src/review-port.ts";
import { commitAll, gitIn, put, withRepo } from "../../scan/tests/support/repo.ts";
import { mkMove } from "../../durable/tests/walk/support.ts";

const BASE = {
  "src/price.ts": "export const price = 1;\n", "src/till.ts": 'import { price } from "./price.ts";\nexport const till = price;\n', "src/alone.ts": "export const alone = 1;\n",
  "specs/007-billing/spec.md": "# Billing\n", "specs/007-billing/design.md": "# Design\n", "specs/008-other/spec.md": "# Other\n", ".gitignore": "ignored/\n",
};

test("a judge may read the specification, the changed files and the files that use them, and nothing else", () => withRepo(BASE, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing");
  const from = await reviewPort.start(dir);
  put(dir, { "src/price.ts": "export const price = 2;\n" }); commitAll(dir);
  put(dir, { "src/new.ts": "export const fresh = 1;\n", "ignored/secret.txt": "x" });
  const m = await reviewPort.materialFor("billing", dir, from);
  assert.deepEqual([...m.files].sort(), ["specs/007-billing/design.md", "specs/007-billing/spec.md", "src/new.ts", "src/price.ts", "src/till.ts"]);
  for (const f of m.files) assert.ok(m.text.split("\n").includes(`- ${f}`), f);
  assert.match(m.text, /feature "billing"/);
  assert.doesNotMatch(m.text, /alone|008-other|secret/);
}));

const RULES = { ".specify/memory/constitution.md": "# C\n", ".specify/memory/experience-charter.md": "# E\n", ".specify/memory/design-system/tokens/color.json": "{}\n", ".specify/memory/design-system/design-system.md": "# D\n" };

test("a judge may read what a changed file uses itself, but not what stands behind that, nor what a person left out", () => withRepo({ ...BASE, "src/bank.ts": 'import { wire } from "./wire.ts";\nexport const bank = wire;\n', "src/wire.ts": "export const wire = 1;\n", "private/key.ts": "export const key = 1;\n", ".kilnignore": "private/\n" }, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing"); const from = await reviewPort.start(dir);
  put(dir, { "src/price.ts": 'import { bank } from "./bank.ts";\nimport { key } from "../private/key.ts";\nimport { till } from "./till.ts";\nexport const price = bank + key;\n' }); commitAll(dir);
  const m = await reviewPort.materialFor("billing", dir, from); assert.match(m.text, /Files that use a changed file:\n- src\/till\.ts\n\nFiles that a changed file uses:\n- src\/bank\.ts\n\n/); assert.ok(m.files.includes("src/bank.ts")); assert.doesNotMatch(m.text, /wire|key/); assert.match(m.text, /1 file\(s\) are kept from you/);
}));

test("a judge may read the rules of the project, but not pictures or other files beside them, nor one that is left out", () => withRepo({ ...BASE, ...RULES, ".specify/memory/experience-charter/samples/s1.svg": "<svg/>\n", ".specify/memory/notes.md": "x", ".kilnignore": ".specify/memory/design-system/tokens/\n" }, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing");
  const from = await reviewPort.start(dir);
  put(dir, { "src/price.ts": "export const price = 2;\n", ".specify/memory/constitution.md": "# Changed\n" }); symlinkSync("/etc/hosts", join(dir, ".specify/memory/design-system/hosts.md")); commitAll(dir);
  const m = await reviewPort.materialFor("billing", dir, from);
  assert.deepEqual(m.files.filter((f) => f.startsWith(".specify/")).sort(), [".specify/memory/constitution.md", ".specify/memory/design-system/design-system.md", ".specify/memory/experience-charter.md"]);
  assert.match(m.text, /Changed by this feature:\n- \.specify\/memory\/constitution\.md/); // a rule that the feature changes is shown as changed
  assert.match(m.text, /The rules of the project, to judge by:\n- \.specify\/memory\/design-system\/design-system\.md\n- \.specify\/memory\/experience-charter\.md/);
}));

test("rules alone are nothing to judge", () => withRepo(RULES, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing");
  assert.match((await reviewPort.materialFor("billing", dir, await reviewPort.start(dir))).text, /There is no file of this feature to judge\. Say so, and do not approve/);
}));

test("what a rebase brings in from the main branch is not the feature's", () => withRepo(BASE, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing");
  const from = await reviewPort.start(dir);
  put(dir, { "src/price.ts": "export const price = 2;\n" }); commitAll(dir);
  gitIn(dir, "checkout", "-q", "main"); put(dir, { "src/alone.ts": "export const alone = 9;\n" }); commitAll(dir);
  gitIn(dir, "checkout", "-q", "billing"); gitIn(dir, "rebase", "-q", "main");
  const m = await reviewPort.materialFor("billing", dir, from);
  assert.ok(m.files.includes("src/price.ts")); assert.ok(!m.files.includes("src/alone.ts"));
}));

test("a workspace that is a folder of its repository gets its own files, by their names there", () => withRepo(Object.fromEntries(Object.entries(BASE).map(([f, t]) => [`app/${f}`, t])), async (dir) => {
  gitIn(dir, "branch", "-M", "main"); const ws = join(dir, "app"), from = await reviewPort.start(ws);
  put(dir, { "app/src/price.ts": "export const price = 2;\n", "beside.ts": "x" }); commitAll(dir); put(ws, { "src/new.ts": "export const fresh = 1;\n" });
  const m = await reviewPort.materialFor("billing", ws, from);
  assert.deepEqual([...m.files].sort(), ["specs/007-billing/design.md", "specs/007-billing/spec.md", "src/new.ts", "src/price.ts", "src/till.ts"]); assert.doesNotMatch(m.text, /beside|Deleted/);
}));

test("a deleted file is named, and a file that still uses it may be read", () => withRepo(BASE, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing");
  const from = await reviewPort.start(dir);
  gitIn(dir, "rm", "-q", "src/price.ts"); commitAll(dir);
  const m = await reviewPort.materialFor("billing", dir, from);
  assert.match(m.text, /Deleted by this feature:\n- src\/price\.ts/);
  assert.ok(m.files.includes("src/till.ts")); assert.ok(!m.files.includes("src/price.ts"));
}));

test("links, restricted pages and what .kilnignore leaves out are not given, and only their number is said", () => withRepo({ ...BASE, ".kilnignore": "private/\n", "vault/index.md": "# Index\n", "vault/raw/.keep": "" }, async (dir) => {
  gitIn(dir, "branch", "-M", "main"); gitIn(dir, "checkout", "-q", "-b", "billing");
  const from = await reviewPort.start(dir);
  put(dir, { "private/plan.md": "x", "vault/pages/layoffs.md": "---\nrestricted: true\n---\n# L\n", "vault/pages/open.md": "# Open\n" });
  symlinkSync("/etc/hosts", join(dir, "src/link.ts"));
  const m = await reviewPort.materialFor("billing", dir, from);
  assert.ok(m.files.includes("vault/pages/open.md"));
  assert.ok(!m.files.some((f) => /link|plan|layoffs/.test(f)), m.files.join());
  assert.doesNotMatch(m.text, /plan\.md|layoffs/);
  assert.match(m.text, /2 file\(s\) are kept from you/);
}));

test("a feature that began before this was recorded is taken from the main branch; on the main branch itself KILN says that it cannot tell", () => withRepo(BASE, async (dir) => {
  gitIn(dir, "branch", "-M", "main");
  put(dir, { "src/new.ts": "export const fresh = 1;\n" });
  const on = await reviewPort.materialFor("billing", dir, null);
  assert.match(on.text, /cannot tell which committed files/); assert.ok(on.files.includes("src/new.ts"));
  gitIn(dir, "checkout", "-q", "-b", "billing"); commitAll(dir);
  const m = await reviewPort.materialFor("billing", dir, null);
  assert.ok(m.files.includes("src/new.ts")); assert.doesNotMatch(m.text, /cannot tell/);
}));

test("with nothing to judge, or no repository, the judge is told not to approve", () => withRepo({ "a.txt": "a" }, async (dir) => {
  gitIn(dir, "branch", "-M", "main");
  assert.match((await reviewPort.materialFor("x", dir, await reviewPort.start(dir))).text, /do not approve/);
  const none = mkdtempSync(join(tmpdir(), "k45none-"));
  try {
    assert.equal(await reviewPort.start(none), null);
    const m = await reviewPort.materialFor("x", none, null);
    assert.deepEqual(m.files, []); assert.match(m.text, /do not approve/);
  } finally { rmSync(none, { recursive: true, force: true }); }
}));

test("a very long list is cut, and the rest is counted", () => withRepo(BASE, async (dir) => {
  gitIn(dir, "branch", "-M", "main");
  const from = await reviewPort.start(dir);
  put(dir, Object.fromEntries(Array.from({ length: MOST_FILES + 5 }, (_, i) => [`docs/n${i}.txt`, "x"])));
  const m = await reviewPort.materialFor("billing", dir, from);
  assert.equal(m.files.filter((f) => f.startsWith("docs/")).length, MOST_FILES); assert.match(m.text, /5 more are not listed/);
}));

const CONFIG = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));
/** The first judge of a real walk asks for a changed file, for one that the feature did not touch, and then gives its verdict. */
async function judged(config: string, model: string, served: { provider: string; model: string }): Promise<{ first: string; reads: Record<string, string>; rows: string[] }> {
  const root = mkdtempSync(join(tmpdir(), "k45walk-")), ws = join(root, "ws"), configDir = join(root, "config");
  mkdirSync(ws); cpSync(CONFIG(config), configDir, { recursive: true });
  gitIn(ws, "init", "-q"); put(ws, BASE); commitAll(ws, "init"); gitIn(ws, "branch", "-M", "main"); // on the main branch itself only the recorded beginning tells what is the feature's
  loadConfigRoster(configDir, v2.roster);
  const lane = createLane(), rows: string[] = [], reads: Record<string, string> = {}; let first = "", asked = 0, changed = false;
  const reply = (content: unknown[]) => ({ role: "assistant", content, api: "openai-completions", ...served, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.01 } }, stopReason: content.some((c) => (c as { type: string }).type === "toolCall") ? "toolUse" : "stop", timestamp: 1 });
  const complete = async (_m: unknown, c: { messages: { role: string; content: unknown; toolCallId?: string }[] }) => {
    for (const m of c.messages) if (m.role === "toolResult" && m.toolCallId?.startsWith("read:")) reads[m.toolCallId.slice(5)] = JSON.stringify(m.content);
    if (!changed) return reply([{ type: "text", text: "done" }]);
    if (asked === 0) first = JSON.stringify(c.messages);
    const path = ["src/price.ts", "src/alone.ts"][asked++];
    return reply(path ? [{ type: "toolCall", id: `read:${path}`, name: "read-file", arguments: { path } }] : [{ type: "text", text: "done" }]);
  };
  const health = { shouldHold: () => null, reportBrokenGuarantee: () => {}, recordModelRequest: (r: { row: string }) => { rows.push(r.row); } };
  const workers = createWorkers({ kilnProvider: createKilnProvider(lane.api), complete: complete as never, health: health as never });
  const f = await openFactory({ store: join(root, "store"), configDir, factoryId: "judges", lane: lane.api, tasks: lane.kinds, workers, review: reviewPort, health: health as never });
  try {
    await f.ready;
    const input = { flow: "v2", facts: { paths: ["src/price.ts"], labels: [], journeys: [] }, script: { real: { workspace: ws, roles: { judge: { role: "code-reviewer", model } } } } } as unknown as WalkInput;
    assert.equal((await f.walks.admit("a", "billing", input)).status, "created");
    let seen: string | undefined;
    for (let i = 0; i < 12 && Object.keys(reads).length < 2; i++) {
      const g = (await f.walks.next("billing", seen)).openGate;
      if (!g) break;
      if (g.gateKey !== "gate0" && !changed) { put(ws, { "src/price.ts": "export const price = 2;\n" }); commitAll(ws); changed = true; } // the feature began before this
      const out = await f.gates.submit(g.gateId, `m:${g.gateId}`, await mkMove(f, g, g.gateKey === "gate0" ? { admit: {} } : {}));
      assert.equal(out.status, "committed", JSON.stringify(out));
      seen = g.gateId;
    }
    return { first, reads, rows };
  } finally { await f.close().catch(() => {}); rmSync(root, { recursive: true, force: true }); }
}

test("a judge on a model elsewhere is told what to read, reads a changed file, and is refused another; its cost is counted under the feature", async () => {
  const r = await judged("kiln.config-valid-remote-judge", "judge-remote-strongest", { provider: "anthropic", model: "claude-opus-5-5" });
  assert.match(r.first, /You judge the feature \\"billing\\"/); assert.match(r.first, /src\/price\.ts/); assert.match(r.first, /specs\/007-billing\/spec\.md/);
  assert.match(r.reads["src/price.ts"]!, /price = 2/);
  assert.match(r.reads["src/alone.ts"]!, /refused/); assert.doesNotMatch(r.reads["src/alone.ts"]!, /alone = 1/);
  assert.ok(r.rows.length > 0 && r.rows.every((x) => x === "billing"), r.rows.join());
});

test("a judge on this machine is told the same, and may read any file as before", async () => {
  const r = await judged("kiln.config-valid", "fake-model", { provider: "kiln-ollama", model: "fake-model" });
  assert.match(r.first, /You judge the feature/);
  assert.match(r.reads["src/price.ts"]!, /price = 2/); assert.match(r.reads["src/alone.ts"]!, /alone = 1/);
});
test("r44: a file too large to compare is not read, and its place is said to be not looked up", () => withRepo(BASE, async (dir) => {
  writeFileSync(join(dir, "big.txt"), "a\n".repeat(3 * 1024 * 1024)); const [f] = await reviewPort.placed!(dir, [{ text: "x", basis: ["specification"], places: [{ file: "big.txt", from: 2, to: 2 }] }] as never); assert.deepEqual(f!.places, [{ file: "big.txt", from: 2, to: 2 }]);
}));
test("r44: each place a judge names is looked up in the code it judged, committed or not", async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "kiln-judged-"))), sh = (...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...a], { cwd: dir, encoding: "utf8" });
  try {
    mkdirSync(join(dir, "src")); writeFileSync(join(dir, "src/a.ts"), "one\ntwo\nthree\n"); sh("init", "-q"); sh("add", "."); sh("commit", "-q", "-m", "x"); const head = sh("rev-parse", "HEAD").trim();
    writeFileSync(join(dir, "src/a.ts"), "one\nTWO\nthree\n"); writeFileSync(join(dir, "src/key.ts"), 'const password = "hunter2-zebra-9931";\n');
    const look = async (file: string, from: number, to = from): Promise<any> => (await reviewPort.placed!(dir, [{ text: "x", basis: ["other"], places: [{ file, from, to }] }]))[0]!.places![0];
    const same = await look("./src/a.ts", 1); assert.deepEqual([same.file, same.found, same.commit], ["src/a.ts", true, head]); assert.match(same.mark, /^[0-9a-f]{32}$/);
    const open = await look(join(dir, "src/a.ts"), 2); assert.deepEqual([open.file, open.found, open.commit], ["src/a.ts", true, undefined], "no commit holds that line");
    assert.deepEqual(await look("src/a.ts", 210), { file: "src/a.ts", from: 210, to: 210, found: false, why: "no line", lines: 3 }); assert.equal((await look("src/a.ts", 2, 99)).to, 3); assert.equal((await look("src/a.ts", 0)).found, true);
    for (const f of ["src/none.ts", "../x", "/etc/passwd", ".git/config", "src"]) assert.equal((await look(f, 1)).why, "no file", f);
    assert.equal((await look("src/key.ts", 1)).mark, undefined, "a line with a password leaves no digest");
    assert.deepEqual(await reviewPort.placed!(dir, [{ text: "y", basis: ["other"] }]), [{ text: "y", basis: ["other"] }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("whoever designs is told where the rules stand: files by name, folders once, and nothing that is left out or is a link", () => withRepo({ ...BASE, ...RULES, ".specify/memory/experience-charter/wire.html": "x", ".specify/memory/notes.md": "x" }, async (dir) => {
  assert.deepEqual(await rulesIn(dir), [".specify/memory/constitution.md", ".specify/memory/design-system/", ".specify/memory/experience-charter.md", ".specify/memory/experience-charter/"]);
  rmSync(join(dir, ".specify/memory/constitution.md")); symlinkSync(join(dir, "src/price.ts"), join(dir, ".specify/memory/constitution.md")); put(dir, { ".kilnignore": ".specify/memory/design-system/\n.specify/memory/experience-charter/\n" });
  assert.deepEqual(await rulesIn(dir), [".specify/memory/experience-charter.md"]);
}));
test("a project without rules names none", () => withRepo(BASE, async (dir) => { assert.deepEqual(await rulesIn(dir), []); }));
