// r63 T045 (US8, FR-060, research R21): a new project gets every agent that KILN has, and loses nothing of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rolesNeeded } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { checkConfig } from "#record/config/check.ts";
import { readConfig } from "#record/config/read.ts";
import { ensureOllamaProvider, registerRemoteProvider, writeModelBindings, type CheckedModel } from "#server/setup/models.ts";
import { digestOfRole, ensureRoles, newsInWords, roleNews, sameModel, shippedRole, shippedRoles, versionIn } from "#server/setup/roles.ts";

const LIST = JSON.parse(readFileSync(new URL("../../src/setup/delivered-roles.json", import.meta.url), "utf8")) as Record<string, [number, string][]>;
const tried = (id: string, more = {}): CheckedModel => ({ id, provider: "ollama-local", family: id, version: "1", capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 32768, checkedAt: "2026-12-26T00:00:00Z", checkedVersion: "1" }, ...more }) as CheckedModel;
const at = (run: (dir: string, file: (name: string) => string) => void): void => { const dir = mkdtempSync(join(tmpdir(), "k63-roles-")); try { run(dir, (n) => join(dir, "agents", `${n}.md`)); } finally { rmSync(dir, { recursive: true, force: true }); } };
const two = (dir: string): void => { ensureOllamaProvider(dir); writeModelBindings(dir, [tried("big"), tried("small")], [{ role: "judge", modelId: "big", tier: "strongest" }, { role: "worker", modelId: "small", tier: "standard" }]); };

test("each file that KILN delivers is on the list of what it has delivered; after a change: raise its version, then node tests/tools/list-delivered-roles.ts", () => {
  for (const role of shippedRoles()) { const text = shippedRole(role); assert.deepEqual(LIST[role]?.at(-1), [versionIn(text), digestOfRole(text)], role); }
});
test("a new project has every agent as KILN has it, each with a tier, and its settings are in order", () => at((dir, file) => {
  two(dir); for (const role of shippedRoles()) assert.equal(readFileSync(file(role), "utf8"), shippedRole(role), role);
  const c = readConfig(dir), check = checkConfig(dir, v2.roster); assert.deepEqual(check.failures, []); for (const role of rolesNeeded(v2)) assert.ok(c.roles.has(role) && (["strongest", "standard"].includes(String(c.tiers[role])) || c.roles.get(role)!.kind === "researcher"), role); // a researcher that nobody bound has the strongest
  assert.deepEqual([c.tiers["spec-writer"], c.tiers.verifier, c.tiers.worker, c.tiers["feed-sorter"]], ["strongest", "strongest", "standard", "standard"]); assert.equal(c.tiers.judge, undefined); assert.equal(sameModel(c), null); assert.deepEqual(roleNews(dir), []); assert.deepEqual(ensureRoles(dir), { added: [], bound: [] });
}));
test("the worker gets the cheap model where there is one, and else the standard one, never the dearest while there is another", () => at((dir) => {
  ensureOllamaProvider(dir); const judge = { role: "judge", modelId: "big", tier: "strongest" }; writeModelBindings(dir, [tried("big"), tried("small"), tried("tiny")], [judge, { role: "planner", modelId: "small", tier: "standard" }, { role: "helper", modelId: "tiny", tier: "cheap" }] as Parameters<typeof writeModelBindings>[2]);
  const c = readConfig(dir); assert.deepEqual([c.tiers.worker, c.tiers["spec-writer"], c.tiers.techwriter], ["cheap", "strongest", "standard"]);
}));
test("with one model it does everything, and that is said", () => at((dir) => {
  ensureOllamaProvider(dir); writeModelBindings(dir, [tried("only")], [{ role: "judge", modelId: "only", tier: "strongest" }, { role: "worker", modelId: "only", tier: "strongest" }]);
  const c = readConfig(dir); assert.deepEqual([...new Set(Object.values(c.tiers))], ["strongest"]); assert.equal(sameModel(c), "only"); assert.deepEqual(checkConfig(dir, v2.roster).failures, []);
}));
test("what reads private notes never gets a model elsewhere for want of one here", () => at((dir) => {
  registerRemoteProvider(dir, { name: "away", type: "openrouter", credentials: "env:OPENROUTER_API_KEY", dataHandling: { training: false, retentionDays: 0, region: "EU" } });
  const far = tried("far", { provider: "away", pinning: { providers: [{ name: "away", modelId: "far" }], allowFallbacks: false, dataCollection: "deny", zdr: true, requireParameters: true } });
  writeModelBindings(dir, [far], [{ role: "judge", modelId: "far", tier: "strongest" }]); const c = readConfig(dir); assert.deepEqual([c.tiers["notebook-keeper"], c.tiers["feed-sorter"], c.tiers.worker, c.tiers["wiki-lint"]], ["local", "local", "strongest", "strongest"], "the check of the knowledge reads nothing private, so it gets the model there is");
}));
test("a project's own files stay as they are, and KILN names those that are older than its own", () => at((dir, file) => {
  mkdirSync(join(dir, "agents")); const mine = shippedRole("verifier").replace(/^version: \d+/m, "version: 4").replace("You ask for proof.", "You ask for proof, and for numbers."); writeFileSync(file("verifier"), mine);
  const old = "---\nrole: worker\nkind: work\ntools: [read-file, write-file]\njudges_gate: null\nversion: 1\n---\nYou are a KILN worker. Use your tools to complete the step you are given, then report what you did.\n"; writeFileSync(file("worker"), old); two(dir);
  assert.equal(readFileSync(file("verifier"), "utf8"), mine); assert.equal(readFileSync(file("worker"), "utf8"), old);
  const news = roleNews(dir); assert.deepEqual(news.map((n) => [n.role, n.yours, n.own, n.newer]), [["verifier", 4, true, true], ["worker", 1, false, true]]); assert.match(newsInWords(news[0]!), /^KILN has a newer verifier\.md \(\d+, yours is 4\)\. You have changed yours, so nothing was replaced\.$/);
  writeFileSync(file("verifier"), mine.replace("version: 4", "version: 99")); assert.equal(roleNews(dir)[0]!.newer, false, "a person who is ahead is not told of an older one");
}));
test("tiers that a person wrote stay, with their comments, and only what is missing is added; settings that would not be in order are left alone", () => at((dir) => {
  two(dir); const path = join(dir, "tiers.yaml"), own = "worker: strongest # Anna: it has time\nverifier: strongest\nfallbacks:\n  worker: standard\n"; writeFileSync(path, own); const r = ensureRoles(dir), now = readFileSync(path, "utf8"); assert.ok(now.startsWith(own)); assert.ok(r.bound.includes("spec-writer") && !r.bound.includes("worker"));
  const c = readConfig(dir); assert.deepEqual([c.tiers.worker, c.tiers["spec-writer"], c.fallbacks], ["strongest", "strongest", { worker: "standard" }]);
  for (const odd of ["{ worker: standard }\n", "worker: [\n"]) { writeFileSync(path, odd); ensureRoles(dir); assert.equal(readFileSync(path, "utf8"), odd); } rmSync(join(dir, "models.yaml")); rmSync(path); assert.deepEqual(ensureRoles(dir).bound, []); assert.equal(existsSync(path), false);
}));
