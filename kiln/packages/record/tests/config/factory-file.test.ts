// r61 T041 (FR-032, FR-033): a factory's settings are a file that a person edits. KILN writes only what became something else, and no file of a factory is a way round what holds for judges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkJudgeTier } from "#record/config/judge-tier.ts";
import { prepareFactorySettings } from "#record/config/factory-settings.ts";
import { readConfig, writeFactoryFile } from "#record/config/read.ts";
import { v2 } from "#contracts/flow/v2.ts";

const hybrid = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory", import.meta.url));
const TEXT = "# Decided by Anna.\nprofile: hybrid\negress:\n  rules:\n    # reviews need it\n    - { category: diff, locality: remote, allow: true }\n    - { category: spec, locality: remote, allow: false } # not yet\nbudget:\n  factory_usd: 10 # a month\n  rows:\n    retries: 2\n";
const inFile = (run: (dir: string, text: () => string) => void): void => { const dir = mkdtempSync(join(tmpdir(), "k61-file-")); mkdirSync(join(dir, "factories")); try { writeFileSync(join(dir, "factories", "shop.yaml"), TEXT); run(dir, () => readFileSync(join(dir, "factories", "shop.yaml"), "utf8")); } finally { rmSync(dir, { recursive: true, force: true }); } };
const rule = (category: string, allow: boolean): object => ({ category, locality: "remote", allow });

test("what a person wrote stays: only the changed value is another one", () => inFile((dir, text) => {
  const all = { profile: "hybrid", egress: { rules: [rule("diff", true), rule("spec", false)] }, budget: { factory_usd: 10, rows: { retries: 2 } } };
  writeFactoryFile(dir, "shop", all); assert.equal(text(), TEXT, "nothing changed, so not one letter does");
  writeFactoryFile(dir, "shop", { ...all, budget: { factory_usd: 25, rows: { retries: 2 } } }); assert.equal(text(), TEXT.replace("factory_usd: 10", "factory_usd: 25"));
  writeFactoryFile(dir, "shop", { ...all, egress: { rules: [rule("diff", true), rule("spec", true)] } }); assert.match(text(), /# Decided by Anna\.[^]*# reviews need it[^]*category: spec, locality: remote, allow: true \} # not yet/);
  writeFactoryFile(dir, "shop", { ...all, egress: { rules: [rule("diff", true), rule("spec", true), rule("design", true)] } }); assert.match(text(), /# reviews need it\n {4}- \{ category: diff, [^]*allow: true \} # not yet\n {4}- \{ category: design, locality: remote, allow: true \}\n/, "a rule that is added leaves the others as they stand");
  writeFactoryFile(dir, "shop", { ...all, egress: { rules: [rule("spec", true), rule("design", true)] } }); assert.match(text(), /category: spec, locality: remote, allow: true \} # not yet/);
  writeFactoryFile(dir, "shop", { profile: "local-only", budget: { factory_usd: 10 } }); assert.match(text(), /^# Decided by Anna\.\nprofile: local-only\nbudget:\n {2}factory_usd: 10 # a month\n$/);
}));
test("a new file, an empty one and one that is no mapping can be written too", () => inFile((dir) => {
  for (const before of [null, "", "# only a note\n", "- a list\n"]) { const at = join(dir, "factories", "new.yaml"); rmSync(at, { force: true }); if (before !== null) writeFileSync(at, before); writeFactoryFile(dir, "new", { profile: "hybrid", egress: { rules: [] } }); const s = readFileSync(at, "utf8"); assert.match(s, /profile: hybrid\negress:\n {2}rules: \[\]\n$/); if (before?.startsWith("#")) assert.match(s, /only a note/); }
}));
test("null takes a setting out, and a field that is left out keeps what it is", () => {
  const p = prepareFactorySettings(hybrid, "billing", { profile: "local-only", egress: null, tierOverrides: null }); assert.ok(p.ok); assert.deepEqual([p.file.profile, p.file.egress, p.file.tierOverrides, (p.file.budget as any).factory_usd], ["local-only", undefined, undefined, 10]);
  const kept = prepareFactorySettings(hybrid, "billing", { profile: "local-only" }); assert.ok(!kept.ok);
});
test("a factory's own file cannot give a judge a weaker model", () => {
  const c = readConfig(hybrid); assert.deepEqual(checkJudgeTier(c, v2.roster), []); const f = c.factories.get("billing")!;
  for (const judge of v2.roster.judges) { c.factories.set("billing", { ...f, tierOverrides: { [judge]: "standard" } }); const [x, ...more] = checkJudgeTier(c, v2.roster); assert.equal(more.length, 0); assert.equal(x!.code, "judge-tier"); assert.match(x!.detail, new RegExp(`factory "billing" binds judge role "${judge}" to "standard"`)); }
  c.factories.set("billing", { ...f, tierOverrides: { verifier: "strongest", worker: "standard" } }); assert.deepEqual(checkJudgeTier(c, v2.roster), []);
});
