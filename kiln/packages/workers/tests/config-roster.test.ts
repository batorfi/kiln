// `packages/workers/src/config-roster.ts` (r17 T027) — resolution against the real, checked `kiln.config/` tree
// (T006's fixture), replacing `roster.ts`'s PROVISIONAL_ROSTER wholesale. Matches every field data-model.md
// §1/§2/§8 describes; an unknown role name throws, matching `roster.ts`'s old UnknownRoleError shape (same
// class name, now exported from this module instead). Order matters in this file (node:test runs one file's
// own tests serially by default): the "never loaded" proof runs FIRST, before any other test here calls
// loadConfigRoster — each *.test.ts file is its own process (confirmed directly), so no other file's state can
// leak in, but within this one file, later tests deliberately build on an earlier load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { TierPolicyError } from "#contracts/roles.ts";
import {
  bindConversationRole,
  loadConfigRoster,
  resolveToolNames,
  toolsFor,
  ConfigDirectoryMissingError,
  ConfigInvalidError,
  UnknownRoleError,
  UnknownToolError,
} from "#workers/config-roster.ts";

const roster = v2.roster;
const fixture = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

test("bindConversationRole/toolsFor before any loadConfigRoster call fail by name, never resolving against nothing", () => {
  assert.throws(() => bindConversationRole("worker", roster), ConfigInvalidError);
  assert.throws(() => toolsFor("worker"), ConfigInvalidError);
});

test("loadConfigRoster against the valid fixture returns the parsed tree (and caches it for the tests below)", () => {
  const parsed = loadConfigRoster(fixture("kiln.config-valid"), roster);
  assert.equal(parsed.roles.size, 7); // r18: agents/planner.md joins the six r17 roles
});

test("every one of the seven configured roles resolves: tier from tiers.yaml (or, for the planner alone, r18's own default), systemPrompt verbatim from the role file's body", () => {
  const expectedTiers: Record<string, string> = {
    "architecture-critic": "strongest",
    "design-critic": "strongest",
    "code-reviewer": "strongest",
    "ui-reviewer": "strongest",
    verifier: "strongest",
    worker: "standard",
    // r18 T015/research R2: the fixture's own tiers.yaml names no "planner" entry at all — this is the
    // real, shared "valid" fixture proving the default-to-strongest path holds even here, not just in a
    // bespoke scratch test.
    planner: "strongest",
  };
  for (const [role, tier] of Object.entries(expectedTiers)) {
    const bound = bindConversationRole(role, roster);
    assert.equal(bound.tier, tier, `role "${role}" should bind tier "${tier}"`);
    assert.ok(bound.timeoutMs > 0);
    const raw = readFileSync(fileURLToPath(new URL(`../../../fixtures/kiln.config-valid/agents/${role}.md`, import.meta.url)), "utf8");
    const body = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
    assert.equal(bound.systemPrompt, body, `role "${role}"'s systemPrompt must be the file's body, verbatim`);
  }
});

test("toolsFor resolves each role's declared tools against contracts/src/tools.ts's declared set", () => {
  assert.deepEqual(toolsFor("worker").map((t) => t.name).sort(), ["edit-file", "find-in-files", "list-files", "read-file", "write-file"]);
  for (const judge of roster.judges) {
    assert.deepEqual(toolsFor(judge).map((t) => t.name), judge === "code-reviewer" ? ["read-file", "list-files", "find-in-files", "submit-verdict"] : ["read-file"]);
  }
});

test("resolveToolNames (toolsFor's underlying guard) refuses an undeclared tool name, naming it and the role", () => {
  assert.throws(() => resolveToolNames(["shell-exec"], "worker"), (e: unknown) => {
    assert.ok(e instanceof UnknownToolError);
    assert.match((e as Error).message, /shell-exec/);
    assert.match((e as Error).message, /worker/);
    return true;
  });
  assert.deepEqual(resolveToolNames(["read-file"]).map((t) => t.name), ["read-file"]);
});

test("an unknown role name throws UnknownRoleError, matching roster.ts's old shape", () => {
  assert.throws(() => bindConversationRole("nonexistent-role", roster), UnknownRoleError);
  assert.throws(() => toolsFor("nonexistent-role"), UnknownRoleError);
});

test("loadConfigRoster against a missing directory throws ConfigDirectoryMissingError, naming the directory", () => {
  assert.throws(
    () => loadConfigRoster("/nonexistent/kiln.config-does-not-exist", roster),
    (e: unknown) => e instanceof ConfigDirectoryMissingError && /config-directory-missing/.test((e as Error).message) && /nonexistent/.test((e as Error).message),
  );
});

test("loadConfigRoster against an invalid fixture (a judge bound weaker than strongest) throws ConfigInvalidError naming the failure", () => {
  assert.throws(
    () => loadConfigRoster(fixture("kiln.config-invalid/judge-weak-tier"), roster),
    (e: unknown) => e instanceof ConfigInvalidError && /judge-tier/.test((e as Error).message),
  );
});

test("after an invalid load throws, the LAST successfully loaded (valid) tree is still what resolves — a failed reload never half-applies", () => {
  loadConfigRoster(fixture("kiln.config-valid"), roster); // restore a known-good cache after the invalid-fixture test above
  const bound = bindConversationRole("worker", roster);
  assert.equal(bound.tier, "standard");
});

test("TierPolicyError still fires through config-roster's own call path for a judge resolved weaker than strongest — proven with a real roster whose own judges list adds a role bound standard in the fixture", () => {
  loadConfigRoster(fixture("kiln.config-valid"), roster);
  const rosterTreatingWorkerAsJudge = { ...roster, judges: [...roster.judges, "worker"] };
  assert.throws(() => bindConversationRole("worker", rosterTreatingWorkerAsJudge), TierPolicyError);
  // the same role, same tree, under the real roster (worker is not actually a judge) binds fine
  assert.doesNotThrow(() => bindConversationRole("worker", roster));
});

test("r18 FR-031/research R6: a planner's resolved tier is whatever tiers.yaml says AT THE MOMENT loadConfigRoster runs — never a value carried over from an earlier load", () => {
  // the default fixture names no explicit "planner" entry — confirmed, explicitly, before changing anything
  loadConfigRoster(fixture("kiln.config-valid"), roster);
  assert.equal(bindConversationRole("planner", roster).tier, "strongest");

  const scratch = mkdtempSync(join(tmpdir(), "k18-config-roster-"));
  try {
    cpSync(fixture("kiln.config-valid"), scratch, { recursive: true });
    writeFileSync(join(scratch, "tiers.yaml"), `${readFileSync(join(scratch, "tiers.yaml"), "utf8")}\nplanner: standard\n`);
    loadConfigRoster(scratch, roster);
    assert.equal(bindConversationRole("planner", roster).tier, "standard", "a FRESH load resolves the NEW binding — never the earlier, already-cached default");
  } finally {
    rmSync(scratch, { recursive: true, force: true });
    loadConfigRoster(fixture("kiln.config-valid"), roster); // restore a known-good cache for any test that runs after this one
  }
});

test("a planner on this machine gets six minutes; a planner elsewhere, and a judge, keeps the time of its tier", () => {
  const time = (role: string, here: boolean): number => bindConversationRole(role, roster, here).timeoutMs;
  assert.equal(time("planner", true), 360_000);
  assert.ok(time("planner", false) <= 180_000);
  assert.equal(time("code-reviewer", true), time("code-reviewer", false));
});

test("r43 T043, T055: a researcher's reply, and a module's description, gets the time of the strongest tier, whatever tier the role is given", () => {
  const dir = mkdtempSync(join(tmpdir(), "k43r-"));
  try {
    cpSync(fixture("kiln.config-valid"), dir, { recursive: true });
    cpSync(fileURLToPath(new URL("../../../../kiln.config/agents/explorer.md", import.meta.url)), join(dir, "agents", "explorer.md"));
    const tiers = readFileSync(join(dir, "tiers.yaml"), "utf8");
    cpSync(fileURLToPath(new URL("../../../../kiln.config/agents/codebase-understanding.md", import.meta.url)), join(dir, "agents", "codebase-understanding.md"));
    cpSync(fileURLToPath(new URL("../../../../kiln.config/agents/concept-maker.md", import.meta.url)), join(dir, "agents", "concept-maker.md"));
    writeFileSync(join(dir, "tiers.yaml"), `${tiers.trimEnd()}\nexplorer: standard\ncodebase-understanding: standard\n`);
    loadConfigRoster(dir, roster);
    assert.deepEqual([bindConversationRole("explorer", roster).tier, bindConversationRole("explorer", roster).timeoutMs], ["standard", 180_000]);
    assert.equal(bindConversationRole("codebase-understanding", roster).timeoutMs, 180_000);
    assert.equal(bindConversationRole("worker", roster).timeoutMs, 120_000);
    assert.deepEqual([true, false].map((here) => bindConversationRole("concept-maker", roster, here).timeoutMs), [360_000, 180_000], "r60 T076: a small model on this machine needs it to draw a picture");
    assert.equal(bindConversationRole("explorer", roster, true).timeoutMs, 180_000);
  } finally {
    loadConfigRoster(fixture("kiln.config-valid"), roster);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("r63 T048: a writer on a model elsewhere gets eight minutes for a reply, which can be a whole document; on this machine it keeps the time of its tier", () => {
  assert.equal(bindConversationRole("worker", roster, false).timeoutMs, 480_000); assert.equal(bindConversationRole("worker", roster, true).timeoutMs, 120_000); assert.equal(bindConversationRole("code-reviewer", roster, false).timeoutMs, 180_000);
});
