// r29 (T024, FR-010..FR-015): open choices, deciding, supersession, constitution binding — real store, vault and files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import { createKilnHome, commitConstitutionApproved } from "#server/setup/registry.ts";
import { parseOpenChoices } from "#director/framing-checks.ts";
import { decisionCommand, parseEvidence } from "#cli/decision-commands.ts";

const LIST = "## language: Language and runtime\n- TypeScript\n- Go\n\n## database: Database\n- SQLite\n- Postgres\n";
const CONSTITUTION = "# Project Constitution\n\n## Core Principles\n\n### Principle 1\nTypeScript everywhere\n*Cited from:* decision language-1\n";

async function world() {
  const dir = mkdtempSync(join(tmpdir(), "k29-decision-"));
  const configDir = join(dir, "kiln.config");
  mkdirSync(configDir);
  createKilnHome({ configDir, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
  const store = join(dir, "store");
  const f = await openFactory({ store });
  await f.ready;
  await f.close();
  const vault = join(dir, "vault");
  mkdirSync(vault);
  const worktree = join(dir, "wt");
  mkdirSync(worktree);
  const file = (n: string, t: string) => (writeFileSync(join(dir, n), t), join(dir, n));
  const run = async (sub: string, args: string[]) => {
    const [log, err] = [console.log, console.error];
    const out: string[] = [];
    console.log = (...a) => void out.push(a.join(" "));
    console.error = () => {};
    try {
      return { code: await decisionCommand(sub, args), out: out.join("\n") };
    } finally {
      console.log = log;
      console.error = err;
    }
  };
  const base = ["--store", store, "--vault-path", vault, "--by", "zsolt"];
  const events = async (t: string) => (await showRecord(store)).filter((e) => e.type === t);
  return { dir, configDir, store, vault, worktree, file, run, base, events, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("approve-list persists every choice as OPEN, with no option pre-selected; a bad list is refused", async () => {
  const w = await world();
  try {
    assert.equal((await w.run("approve-list", ["--file", w.file("bad.md", "## Bad Id: x\n- a\n"), "--store", w.store, "--by", "zsolt"])).code, 1);
    assert.equal((await w.run("approve-list", ["--file", w.file("l.md", LIST), "--store", w.store, "--by", "zsolt"])).code, 0);
    const open = await w.run("list", ["--open", "--store", w.store, "--json"]);
    assert.deepEqual(JSON.parse(open.out).map((r: { choiceId: string; decided: boolean }) => [r.choiceId, r.decided]).sort(), [["database", false], ["language", false]]);
    assert.equal((await w.run("list", ["--decided", "--store", w.store, "--json"])).out, "[]");
  } finally {
    w.cleanup();
  }
});

test("decide writes page + document + decision.recorded; a second decision supersedes the first and keeps both visible", async () => {
  const w = await world();
  try {
    await w.run("approve-list", ["--file", w.file("l.md", LIST), "--store", w.store, "--by", "zsolt"]);
    assert.equal((await w.run("decide", ["language", "--option", "TypeScript", "--consequences", "one toolchain", "--evidence", "note:team knows it", "--evidence", "bench:ref-1", ...w.base])).code, 0);
    const page = readFileSync(join(w.vault, "pages", "decision-language-1.md"), "utf8");
    assert.match(page, /origin: person/);
    assert.match(page, /- bench: ref-1/);
    assert.equal((await w.events("decision.recorded")).length, 1);
    assert.deepEqual(JSON.parse((await w.run("list", ["--decided", "--store", w.store, "--json"])).out).map((r: { choiceId: string }) => r.choiceId), ["language"]);

    assert.equal((await w.run("decide", ["language", "--option", "Go", "--consequences", "single binary", ...w.base])).code, 0);
    const sup = await w.events("decision.superseded");
    assert.deepEqual(sup.map((e) => e.data), [{ decisionId: "language-1", supersededBy: "language-2" }]);
    const shown = JSON.parse((await w.run("show", ["language", "--store", w.store, "--json"])).out);
    assert.deepEqual(shown.map((d: { decisionId: string; status: string }) => [d.decisionId, d.status]), [["language-1", "superseded"], ["language-2", "current"]]);
    assert.ok(existsSync(join(w.vault, "pages", "decision-language-1.md")), "a superseded decision's page is never deleted");
  } finally {
    w.cleanup();
  }
});

test("decide refuses a missing option, a malformed evidence entry, and a bad choice id — never defaulting", async () => {
  const w = await world();
  try {
    assert.equal((await w.run("decide", ["language", "--consequences", "c", ...w.base])).code, 2);
    assert.equal((await w.run("decide", ["language", "--option", "Go", "--consequences", "c", "--evidence", "hearsay", ...w.base])).code, 2);
    assert.equal((await w.run("decide", ["Bad Id", "--option", "x", "--consequences", "c", ...w.base])).code, 2);
    assert.equal((await w.events("decision.recorded")).length, 0);
  } finally {
    w.cleanup();
  }
});

test("--binds-constitution amends the constitution to its next version first; without it recorded, no decision is written", async () => {
  const w = await world();
  try {
    await commitConstitutionApproved(w.store, { by: "human@zsolt", origin: "drafted", version: "1.0.0" });
    const bound = ["--binds-constitution", "--worktree", w.worktree, "--config-dir", w.configDir];
    const bad = w.file("bad.md", "# C\n### P\nno citation\n");
    assert.equal((await w.run("decide", ["language", "--option", "TypeScript", "--consequences", "c", "--constitution-file", bad, ...bound, ...w.base])).code, 1);
    assert.equal((await w.events("decision.recorded")).length, 0, "the constitution could not be re-approved, so no decision exists");
    assert.equal((await w.run("decide", ["language", "--option", "TypeScript", "--consequences", "c", "--constitution-file", w.file("ok.md", CONSTITUTION), ...bound, ...w.base])).code, 0);
    assert.deepEqual((await w.events("constitution.approved")).map((e) => (e.data as { version: string }).version), ["1.0.0", "1.1.0"]);
    assert.equal(((await w.events("decision.recorded"))[0].data as { bindsConstitution: boolean }).bindsConstitution, true);
  } finally {
    w.cleanup();
  }
});

test("parseOpenChoices and parseEvidence", () => {
  const ok = parseOpenChoices(LIST);
  assert.deepEqual(ok.faults, []);
  assert.deepEqual(ok.choices[0], { choiceId: "language", title: "Language and runtime", options: ["TypeScript", "Go"] });
  assert.deepEqual(parseOpenChoices("## a: A\n").faults.map((f) => f.code), ["open-choices-no-options"]);
  assert.deepEqual(parseOpenChoices("nothing").faults.map((f) => f.code), ["open-choices-none"]);
  assert.deepEqual(parseEvidence("link:https://x.test/a"), { kind: "link", text: "https://x.test/a" });
  assert.equal(parseEvidence("rumour:x"), undefined);
});
