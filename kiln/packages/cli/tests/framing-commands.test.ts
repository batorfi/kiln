// r29 (T013, FR-002..FR-008): the brief and the constitution/charter/design-system commands — real files, a real
// store, a real workshop.yaml and wiki vault; only the planner drafting step (a model) is not exercised here (it
// is `director/tests/framing.test.ts`'s own concern).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { openAdminWriter } from "#durable/admin.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord } from "#durable/record/tools.ts";
import { readRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { writeRoster } from "#record/config/read.ts";
import { createKilnHome, commitConstitutionApproved } from "#server/setup/registry.ts";
import { BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { briefCommand } from "#cli/brief-commands.ts";
import { framingCommand, nextVersion, withVersion } from "#cli/framing-commands.ts";
import { approvedSources } from "#cli/framing-common.ts";
import { conceptCommand } from "#cli/concept-commands.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";
import { openGateSubjects } from "#cli/amendment-guard.ts";

const BRIEF = BRIEF_HEADINGS.map((h) => `## ${h}\n- ${h} item\n`).join("\n");
const CHARTER = ["Users", "Principles", "Journeys", "Screen map", "Voice", "Accessibility floor"].map((h) => `## ${h}\ntext\n`).join("\n");
const DESIGN = "## Foundations\nx\n## Tokens\nprimitive, semantic, component\n## Core components\nx\n## Specimen page\nx\n";
const CONSTITUTION = "# Project Constitution\n\n## Core Principles\n\n### Principle 1\nTest first\n*Cited from:* Quality attributes\n";

async function world() {
  const dir = mkdtempSync(join(tmpdir(), "k29-framing-cmd-"));
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir);
  createKilnHome({ configDir, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
  const store = join(dir, "store");
  const f = await openFactory({ store });
  await f.ready;
  await f.close();
  const worktree = join(dir, "wt");
  mkdirSync(worktree);
  const vault = join(dir, "vault");
  mkdirSync(vault);
  const briefFile = join(dir, "brief.md");
  writeFileSync(briefFile, BRIEF);
  const file = (name: string, text: string) => {
    const p = join(dir, name);
    writeFileSync(p, text);
    return p;
  };
  const common = ["--store", store, "--worktree", worktree, "--config-dir", configDir, "--by", "zsolt"];
  const events = async (type: string) => (await showRecord(store)).filter((e) => e.type === type);
  const approveBrief = (iface: "true" | "false") => briefCommand("approve", ["--file", briefFile, "--interface", iface, "--store", store, "--vault-path", vault, "--config-dir", configDir, "--by", "zsolt"]);
  const silent = async <T>(fn: () => Promise<T>) => {
    const [log, err] = [console.log, console.error];
    console.log = () => {};
    console.error = () => {};
    try {
      return await fn();
    } finally {
      console.log = log;
      console.error = err;
    }
  };
  return { dir, configDir, store, worktree, vault, file, common, events, approveBrief, silent, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("brief approve: refuses an empty part and a missing --interface; approves, writes a from-a-person page, and feeds the roadmap brief", async () => {
  const w = await world();
  try {
    const empty = w.file("empty.md", BRIEF.replace("- Users item", ""));
    const base = ["--store", w.store, "--vault-path", w.vault, "--config-dir", w.configDir, "--by", "zsolt"];
    assert.equal(await w.silent(() => briefCommand("approve", ["--file", empty, "--interface", "true", ...base])), 1);
    assert.equal(await w.silent(() => briefCommand("approve", ["--file", w.file("ok.md", BRIEF), ...base])), 2);
    assert.equal((await w.events("brief.approved")).length, 0);

    assert.equal(await w.silent(() => w.approveBrief("true")), 0);
    const [ev] = await w.events("brief.approved");
    assert.deepEqual({ ...(ev.data as object), digest: "x" }, { by: "human@zsolt", origin: "written", digest: "x", hasInterface: true });
    const page = readFileSync(join(w.vault, "pages", "product-brief.md"), "utf8");
    assert.match(page, /approved-by: human@zsolt[\s\S]*origins: \["human research"\]/); // r59 T035: a page of the concept set now; still a person's
    assert.deepEqual((await w.events("concept.approved")).map((e) => (e.data as { conceptId: string }).conceptId), ["brief"]);
    const rb = readRoadmapBrief(w.configDir);
    assert.deepEqual(rb.goals, ["Outcomes item"]);
    assert.deepEqual(rb.mustNots, ["Non-goals item"]);
    assert.deepEqual(rb.constraints, ["Constraints item"]);
  } finally {
    w.cleanup();
  }
});

test("a draft starts from the approved set: nothing, then the brief alone, then the vision too; a long page comes as its one sentence and says so (r59)", async () => {
  const w = await world();
  try {
    const names = async () => (await approvedSources(w.store, w.vault)).map((s) => s.name);
    assert.deepEqual(await names(), []);
    assert.equal(await w.silent(() => w.approveBrief("false")), 0);
    const [brief] = await approvedSources(w.store, w.vault);
    assert.equal(brief.name, "Product brief");
    for (const h of BRIEF_HEADINGS) assert.ok(brief.text.includes(`${h} item`), h);

    const start = ["--store", w.store, "--config-dir", w.configDir, "--host-dir", join(w.dir, "host"), "--factory", "f", "--vault-path", w.vault, "--by", "zsolt"];
    const add = async (name: string, text: string) => {
      const said: string[] = [];
      const run = async (...args: string[]) => { const log = console.log; console.log = (x: unknown) => void said.push(String(x)); try { assert.equal(await conceptCommand([...args, ...start]), 0, said.join("\n")); } finally { console.log = log; } };
      await run("start", name, "--from", w.file(`${name}.md`, text));
      assert.deepEqual((await names()).filter((n) => n.toLowerCase().startsWith(name)), [], "a draft is not a source");
      await run("check", name);
      await run("approve", name, "--digest", /--digest ([0-9a-f]+)/.exec(said.join("\n"))![1]);
    };
    await add("vision", `# Vision\n\n${OUTLINE.vision.sections.map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n")}\n**In one sentence:** Inspections go on anywhere.\n`);
    assert.deepEqual(await names(), ["Vision", "Product brief"]);
    await add("syncing", `# Syncing\n\n${OUTLINE.doc.sections.map((h) => `## ${h}\n\n${"Records wait on the phone. ".repeat(200)}\n`).join("\n")}\nIt serves the [[vision]].\n\n**In one sentence:** Records are sent when there is a signal.\n`);
    const long = (await approvedSources(w.store, w.vault)).at(-1)!;
    assert.match(long.name, /^Syncing \(only its one-sentence summary/);
    assert.equal(long.text, "Records are sent when there is a signal.");
  } finally {
    w.cleanup();
  }
});

test("charter and design-system drafts are refused before a brief exists and for a brief that names no interface", async () => {
  const w = await world();
  try {
    const draftArgs = [...w.common, "--vault-path", w.vault, "--factory-id", "f", "--model", "m"];
    assert.equal(await w.silent(() => framingCommand("charter", "draft", draftArgs)), 1);
    assert.equal(await w.silent(() => w.approveBrief("false")), 0);
    assert.equal(await w.silent(() => framingCommand("charter", "draft", draftArgs)), 1);
    assert.equal(await w.silent(() => framingCommand("design-system", "draft", draftArgs)), 1);
  } finally {
    w.cleanup();
  }
});

test("charter approve needs a Decider; the solo owner is one; approval writes the file at 1.0.0 and commits charter.approved", async () => {
  const w = await world();
  try {
    await w.silent(() => w.approveBrief("true"));
    const charter = w.file("charter.md", CHARTER);
    writeRoster(w.configDir, [{ person: "zsolt", roles: ["Operator"] }, { person: "anna", roles: ["Decider"] }]);
    assert.equal(await w.silent(() => framingCommand("charter", "approve", ["--file", charter, ...w.common])), 1, "zsolt lost the Decider role in this roster");
    assert.equal((await w.events("charter.approved")).length, 0);
    writeRoster(w.configDir, [{ person: "zsolt", roles: ["Decider"] }]);
    assert.equal(await w.silent(() => framingCommand("charter", "approve", ["--file", charter, ...w.common])), 0);
    assert.match(readFileSync(join(w.worktree, ".specify", "memory", "experience-charter.md"), "utf8"), /^---\nversion: 1\.0\.0\n---/);
    assert.equal((await w.events("charter.approved")).length, 1);
    assert.equal(await w.silent(() => framingCommand("charter", "approve", ["--file", charter, ...w.common])), 1, "a second first-approval is refused: use amend");
  } finally {
    w.cleanup();
  }
});

test("a charter amendment is refused unless the Roadmap gate is open; the same event type lands at the next version", async () => {
  const w = await world();
  try {
    await w.silent(() => w.approveBrief("true"));
    const charter = w.file("charter.md", CHARTER);
    await w.silent(() => framingCommand("charter", "approve", ["--file", charter, ...w.common]));
    assert.equal(await w.silent(() => framingCommand("charter", "amend", ["--file", charter, ...w.common])), 1, "no gate0 is open");
    const writer = await openAdminWriter(w.store);
    await writer.run("open-gate0", "test.gate", {}, async (tx) => {
      await appendEvent(tx, { type: "gate.opened", subject: "gate:fa:gate0:1", at: 1, actor: "system", data: { briefRef: "b", gateKey: "gate0", flow: "v2", round: 1 } });
      return { ok: true };
    });
    await writer.close();
    assert.equal(await w.silent(() => framingCommand("charter", "amend", ["--file", charter, ...w.common])), 0);
    assert.deepEqual((await w.events("charter.approved")).map((e) => (e.data as { version: string }).version), ["1.0.0", "1.1.0"]);
    assert.equal(await w.silent(() => framingCommand("charter", "amend", ["--file", charter, "--major", ...w.common])), 0);
    assert.equal((await w.events("charter.approved")).pop()!.data && ((await w.events("charter.approved")).pop()!.data as { version: string }).version, "2.0.0");
  } finally {
    w.cleanup();
  }
});

test("design system: a drafted-from-brief document needs its tiers; an addition is allowed at that feature's Experience design gate", async () => {
  const w = await world();
  try {
    await w.silent(() => w.approveBrief("true"));
    await w.silent(() => framingCommand("charter", "approve", ["--file", w.file("c.md", CHARTER), ...w.common]));
    const bad = w.file("bad.md", DESIGN.replace("primitive, semantic, component", "colours"));
    assert.equal(await w.silent(() => framingCommand("design-system", "approve", ["--file", bad, ...w.common])), 1);
    const ds = w.file("ds.md", DESIGN);
    assert.equal(await w.silent(() => framingCommand("design-system", "approve", ["--file", ds, ...w.common])), 0);
    assert.equal(await w.silent(() => framingCommand("design-system", "amend", ["--file", ds, "--add", "--feature", "fa", ...w.common])), 1);
    const writer = await openAdminWriter(w.store);
    await writer.run("open-2a", "test.gate", {}, async (tx) => {
      await appendEvent(tx, { type: "gate.opened", subject: "gate:fa:2a-experience:1", at: 1, actor: "system", data: { briefRef: "b", gateKey: "2a-experience", flow: "v2", round: 1 } });
      return { ok: true };
    });
    await writer.close();
    assert.equal(await w.silent(() => framingCommand("design-system", "amend", ["--file", ds, "--add", "--feature", "fa", ...w.common])), 0);
    assert.equal(await w.silent(() => framingCommand("design-system", "amend", ["--file", ds, ...w.common])), 1, "a non-addition still needs the Roadmap gate");
  } finally {
    w.cleanup();
  }
});

test("constitution: every principle must cite; a placeholder approved at init is amended to a higher version, never replaced", async () => {
  const w = await world();
  try {
    await commitConstitutionApproved(w.store, { by: "human@zsolt", origin: "drafted", version: "1.0.0" });
    const uncited = w.file("u.md", CONSTITUTION.replace("*Cited from:* Quality attributes\n", ""));
    assert.equal(await w.silent(() => framingCommand("constitution", "amend", ["--file", uncited, ...w.common])), 1);
    assert.equal(await w.silent(() => framingCommand("constitution", "approve", ["--file", w.file("c.md", CONSTITUTION), ...w.common])), 1, "already approved at 1.0.0: that is an amendment");
    assert.equal(await w.silent(() => framingCommand("constitution", "amend", ["--file", w.file("c.md", CONSTITUTION), ...w.common])), 0, "constitution amendments are versioned, not time-gated");
    writeRoster(w.configDir, [{ person: "zsolt", roles: ["Operator"] }, { person: "anna", roles: ["Decider"] }]);
    assert.equal(await w.silent(() => framingCommand("constitution", "amend", ["--file", w.file("c.md", `${CONSTITUTION}\n### Principle 9\nNobody asked.\n*Cited from:* zsolt\n`), ...w.common])), 1, "only a Decider changes the constitution");
    assert.doesNotMatch(readFileSync(join(w.worktree, ".specify", "memory", "constitution.md"), "utf8"), /Nobody asked/, "what was refused is not in the file either");
    assert.deepEqual((await w.events("constitution.approved")).map((e) => (e.data as { version: string }).version), ["1.0.0", "1.1.0"]);
    assert.ok(existsSync(join(w.worktree, ".specify", "memory", "constitution.md")));
  } finally {
    w.cleanup();
  }
});

test("small pure helpers: version bumps, front-matter versioning, open-gate detection", () => {
  assert.equal(nextVersion(undefined, false), "1.0.0");
  assert.equal(nextVersion("1.4.0", false), "1.5.0");
  assert.equal(nextVersion("1.4.0", true), "2.0.0");
  assert.equal(withVersion("# T\n", "1.0.0"), "---\nversion: 1.0.0\n---\n\n# T\n");
  assert.equal(withVersion("---\nversion: 1.0.0\nx: y\n---\n# T\n", "2.0.0"), "---\nversion: 2.0.0\nx: y\n---\n# T\n");
  const ev = [
    { type: "gate.opened", subject: "gate:a:gate0:1", data: { gateKey: "gate0" } },
    { type: "gate.opened", subject: "gate:b:gate0:1", data: { gateKey: "gate0" } },
    { type: "gate.settled", subject: "gate:a:gate0:1", data: {} },
  ];
  assert.deepEqual(openGateSubjects(ev, "gate0"), ["gate:b:gate0:1"]);
});
