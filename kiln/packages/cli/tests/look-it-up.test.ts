// r70 T025, T026 (FR-007, FR-016, FR-017, SC-004): what one looks up is what KILN does. The pages on commands are made again and compared, and the names on the others stand beside KILN's own.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { stepsAt } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { readConfig } from "#record/config/read.ts";
import { validateShape } from "#record/config/schema.ts";
import { reference } from "../../../release/reference.ts";
import { COMMANDS } from "../src/command-list.ts";

const REPO = fileURLToPath(new URL("../../../../", import.meta.url)), SITE = join(REPO, "docs/site"), CONFIG = join(REPO, "kiln.config"), page = (n: string): string => readFileSync(join(SITE, "look-it-up", `${n}.md`), "utf8");
/** The rows of every table below a heading, without the head. */
const rows = (text: string, heading: string): string[][] => { const part = text.split(`\n## ${heading}\n`)[1]; assert.ok(part, heading); return part.split("\n## ")[0]!.split("\n").filter((l) => l.startsWith("| ")).slice(1).map((l) => l.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim())); };
const codes = (s: string): string[] => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

test("the pages on commands are those that KILN makes, each command stands on one, and nothing is left unfilled", () => {
  const made = reference(); for (const [at, text] of Object.entries(made)) assert.equal(readFileSync(join(SITE, at), "utf8"), text, `${at} is behind: npm run release -- pages`);
  assert.deepEqual(readdirSync(join(SITE, "look-it-up/the-command-line")).map((f) => `look-it-up/the-command-line/${f}`).sort(), Object.keys(made).filter((k) => k.includes("the-command-line/")).sort());
  const all = Object.values(made).join("\n"); for (const c of Object.keys(COMMANDS)) assert.equal(all.split(`\n## kiln ${c}\n`).length, 2, c);
  assert.doesNotMatch(all.replace(/```[\s\S]*?```/g, ""), /\{(?:\d|--)[^}]*\}|undefined|<!--/); assert.doesNotMatch(made["look-it-up/release-notes.md"]!, /## Next/);
});
test("the page on gates has KILN's gates in their order, with their decisions, documents, agents and lengths", () => {
  const text = page("the-gates"), MOVES: Record<string, RegExp> = { approve: /approve/, revise: /revise/, reject: /reject/, restart: /restart/, "split+revise": /split/, "edit-rows": /change, add or drop a row/, "add-row": /add/, "drop-row": /drop/ }, WHO = { never: "never", default: "if you hand it over", explicit: "only if you say so for this gate" } as const;
  const decisions = rows(text, "Decisions"); assert.deepEqual(decisions.map((r) => [r[0]!.replace(/\*/g, "").replace(/ gate$/, ""), codes(r[1]!)[0]]), v2.gates.map((g) => [g.name.replace(/ gate$/, ""), g.key]));
  v2.gates.forEach((g, i) => { const r = decisions[i]!; for (const m of g.moves) assert.match(r[2]!, MOVES[m]!, `${g.key} ${m}`); for (const m of ["revise", "reject", "restart"]) if (!(g.moves as readonly string[]).includes(m)) assert.doesNotMatch(r[2]!, MOVES[m]!, `${g.key} has no ${m}`); assert.equal(r[3], WHO[g.delegable as keyof typeof WHO], g.key); });
  const who = new Map(rows(text, "Documents and agents").map((r) => [r[0]!.replace(/\*/g, ""), r])), words = new Map(rows(text, "How long a document may be").map((r) => [codes(r[0]!)[0] ?? r[0]!, Number(r[1]!.replace(",", "").match(/^\d+/)![0])]));
  for (const g of v2.gates.slice(1)) { const r = who.get(g.name)!; assert.ok(r, g.name); assert.deepEqual(codes(r[3]!), g.judge ? [g.judge] : [], g.name);
    for (const s of stepsAt(v2, g.key) ?? []) { if (s.place !== "judge") assert.ok(codes(r[2]!).includes(s.role), `${g.name}: ${s.role}`); for (const d of s.documents) { assert.ok(codes(r[1]!).includes(d), `${g.name}: ${d}`); assert.equal(words.get(d), s.mostTaskWords ?? s.mostWords, d); } if (s.mostNote) assert.equal(words.get("The note of a judge"), s.mostNote); } }
});
test("the page on agents has every agent that KILN brings, once, with its strength, and every field of its file", () => {
  const text = page("the-agents"), c = readConfig(CONFIG), listed = ["Agents that work on a feature", "Judges", "Agents for planning and thinking", "Agents that look after knowledge"].flatMap((h) => rows(text, h).map((r) => [codes(r[0]!)[0]!, r[2]!] as const));
  assert.deepEqual(listed.map(([n]) => n).sort(), [...c.roles.keys()].sort()); assert.match(text, new RegExp(`brings ${listed.length} agents`)); for (const [n, strength] of listed) assert.equal(strength, c.tiers[n] ?? "strongest*", n);
  assert.deepEqual(rows(text, "Judges").map((r) => codes(r[0]!)[0]!).sort(), [...v2.roster.judges].sort());
  const fields = new Set(readdirSync(join(CONFIG, "agents")).flatMap((f) => Object.keys(parse(/^---\n([\s\S]*?)\n---/.exec(readFileSync(join(CONFIG, "agents", f), "utf8"))![1]!) as object))); assert.deepEqual(rows(text, "What stands in the file of an agent").map((r) => codes(r[0]!)[0]!).sort(), [...fields].sort());
});
test("the page on settings names no field that KILN doesn't read, leaves none out, and its example is accepted", () => {
  const text = page("the-settings"), at = join(REPO, "kiln/packages/record/src/config"), read = ["read.ts", "schema.ts", "research-policy.ts"].map((f) => readFileSync(join(at, f), "utf8")).join("\n"), tables = text.split("\n## Variables")[0]!;
  const named = tables.split("\n").filter((l) => /^\| `/.test(l) && !/^\| `[^`]*(?:\.(?:yaml|md)|\/)`/.test(l)).flatMap((l) => codes(l.split("|")[1]!)).flatMap((x) => x.split(".")); assert.ok(named.length > 45); for (const n of named) assert.match(read, new RegExp(`\\b${n}\\b`), n);
  for (const [, key] of read.matchAll(/\b(?:p|f|m|web|egress|budget|caps|limits|review|handling)\.([a-z]+(?:_[a-z]+)+)\b/g)) assert.match(text + page("the-agents"), new RegExp(`\\b${key}\\b`), `${key} is on neither page`);
  const c = readConfig(CONFIG), f = parse(/```yaml\n(profile:[\s\S]*?)```/.exec(text)![1]!) as Record<string, unknown>; c.factories.set("shop", { profile: f.profile, egress: f.egress, budget: f.budget, tierOverrides: f.tier_overrides, file: "factories/shop.yaml" }); assert.deepEqual(validateShape(c), []);
  const floor = parse(/```yaml\n(rules:[\s\S]*?)```/.exec(text)![1]!) as object; c.policies = { ...c.policies, egress: floor, budgets: c.policies?.budgets }; c.factories.set("shop", { ...c.factories.get("shop")!, egress: { rules: [{ category: "diff", locality: "remote", allow: true }] } }); assert.match(validateShape(c).map((x) => x.code).join(), /looser-than-workshop-floor/);
  for (const v of rows(text, "Variables").map((r) => codes(r[0]!)[0]!)) assert.ok(["packages/cli/src", "packages/record/src", "packages/server/src"].some((d) => (readdirSync(join(REPO, "kiln", d), { recursive: true }) as string[]).some((n) => n.endsWith(".ts") && readFileSync(join(REPO, "kiln", d, n), "utf8").includes(v))), v);
});
test("each word stands once, in the order of the alphabet, with at most three sentences and a page that says more", () => {
  const text = page("terms"), parts = text.split("\n## ").slice(1).map((p) => [p.slice(0, p.indexOf("\n")), p.slice(p.indexOf("\n")).trim()] as const), names = parts.map(([w]) => w.toLowerCase()); assert.ok(parts.length >= 40); assert.deepEqual(names, [...new Set(names)].sort());
  for (const [w, says] of parts) { assert.match(says, / More: \[[^\]]+\]\([^)]+\)$/, w); assert.ok(says.split(" More: ")[0]!.split(/[.?] /).length <= 4, `${w} is long`); }
  for (const l of new Set(names.map((n) => n[0]!.toUpperCase()))) assert.ok(text.includes(`[${l}](#${names.find((n) => n[0] === l.toLowerCase())!.replaceAll(" ", "-")})`), l);
});
