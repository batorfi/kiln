// r63 T011 (FR-001, FR-002): what is missing is said before the approval; the copy and each step's material come from the real Git and the project's own Spec Kit. This repository's settings are read, and changed only in memory.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { rolesNeeded } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { readConfig, type ParsedConfig } from "#record/config/read.ts";
import { ensureRoadmapGate, lookAtStart, makeFeatureWork, type FeatureStartOptions } from "../src/feature-start.ts";

const HERE = join(import.meta.dirname, "../../../.."), KIT = [".specify/scripts", ".specify/templates", ".specify/integration.json", ".specify/init-options.json", ".claude/skills"];
const g = (cwd: string, ...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const settings = (): ParsedConfig => { const c = readConfig(join(HERE, "kiln.config")); return { ...c, roles: new Map(c.roles), models: new Map([...c.models].map(([k, m]) => [k, { ...m }])), tiers: { ...c.tiers }, factories: new Map(c.factories) }; };
async function project(run: (o: FeatureStartOptions & { dir: string }) => Promise<void>, o: { kit?: boolean; commitKit?: boolean } = {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k63f-"))), repo = join(dir, "shop"); mkdirSync(repo);
  try {
    g(repo, "init", "-q", "-b", "main"); writeFileSync(join(repo, "README.md"), "# Shop\n"); const kit = (): void => { for (const w of KIT) cpSync(join(HERE, w), join(repo, w), { recursive: true }); };
    if (o.kit !== false && o.commitKit !== false) kit(); g(repo, "add", "-A"); g(repo, "commit", "-qm", "begin"); if (o.commitKit === false) kit();
    await run({ dir, repo, copies: join(dir, "features"), factory: "default", config: settings, env: { OPENROUTER_API_KEY: "set" }, installed: () => [], proof: async () => ({ contained: true, got: [] }) });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("with everything there nothing is missing, and every role that a feature needs has a model", () => project(async (o) => {
  const l = await lookAtStart(o); assert.deepEqual(l.missing, []); assert.deepEqual(Object.keys(l.roles).sort(), rolesNeeded(v2).sort()); assert.equal(l.main!.name, "main");
  assert.equal(l.roles["spec-writer"]!.model, "claude-opus-5.6"); assert.equal(l.roles.worker!.model, "deepseek-v4.1-flash"); assert.equal(typeof l.roles.worker!.roleVersion, "number"); assert.equal(l.leaves.length, 4); assert.ok(l.who.every((w) => w.where === "remote"));
}));
test("each thing that is missing is said in words, and a key only by the name of its variable", () => project(async (o) => {
  const miss = async (x: Partial<FeatureStartOptions>): Promise<string> => (await lookAtStart({ ...o, ...x })).missing.join("\n"), c = (f: (c: ParsedConfig) => void) => ({ config: () => { const s = settings(); f(s); return s; } });
  assert.equal(await miss({ env: {} }), "the key for openrouter is not set (OPENROUTER_API_KEY)");
  assert.equal(await miss({ proof: async () => ({ contained: false, got: ["it reached another program"] }) }), "KILN cannot shut in the commands of a feature on this machine: it reached another program");
  assert.equal(await miss(c((s) => { s.roles.delete("worker"); })), "no model is set for: Worker");
  assert.match(await miss(c((s) => { delete (s.models.get("gemini-4-neon") as { cost?: unknown }).cost; })), /^the model gemini-4-neon has no price/);
  assert.match(await miss(c((s) => { s.factories.set("default", { ...s.factories.get("default")!, profile: "local-only" }); })), /do not let .* go to a model elsewhere, which is where these work: .*Worker/);
  assert.match(await miss({ config: () => { throw new Error("x"); } }), /settings of this factory cannot be read/);
  const local = c((s) => { s.tiers.worker = "local"; }), id = (await lookAtStart({ ...o, ...local })).roles.worker!.model; assert.equal(await miss(local), `the model ${id} is not installed on this machine`); assert.equal(await miss({ ...local, installed: () => [id] }), "");
}));
test("a project without Spec Kit, with an uncommitted one, or without a commit", async () => {
  await project(async (o) => assert.deepEqual((await lookAtStart(o)).missing, ["Spec Kit is not set up in this project"]), { kit: false });
  await project(async (o) => assert.deepEqual((await lookAtStart(o)).missing, ["Spec Kit is set up in this project, and not yet committed on main"]), { commitKit: false });
  await project(async (o) => { const empty = join(o.dir, "none"); mkdirSync(empty); g(empty, "init", "-q"); assert.match((await lookAtStart({ ...o, repo: empty })).missing[0]!, /no commit yet/); });
});
test("the copy is made once, and a step gets its command, the digests of what is there, and the hooks by name", { skip: means() === null }, () => project(async (o) => {
  const w = makeFeatureWork(o), a = await w.begin("retry", "Retry a payment"); assert.deepEqual(await w.begin("retry", "Retry a payment"), a); assert.equal(a.branch, "retry-a-payment"); assert.equal(a.documents, "specs/001-retry-a-payment"); assert.equal(g(o.repo, "status", "--porcelain"), "");
  writeFileSync(join(a.place, ".specify/extensions.yml"), "hooks:\n  after_specify:\n    - { extension: git, command: speckit.git.commit, optional: false }\n");
  mkdirSync(join(a.place, a.documents), { recursive: true }); writeFileSync(join(a.place, a.documents, "concept.md"), "C"); writeFileSync(join(o.dir, "outside"), "secret"); symlinkSync(join(o.dir, "outside"), join(a.place, a.documents, "known.md"));
  const m = await w.prepare(a, { documents: ["concept.md", "known.md", "nothing.md"].map((d) => `${a.documents}/${d}`), command: "specify", words: "Try again" });
  assert.deepEqual(m.documents.map((d) => d.path), [`${a.documents}/concept.md`], "a link is not followed"); assert.match(m.command!.text, /Try again/); assert.deepEqual(m.command!.writes, [`${a.documents}/spec.md`, `${a.documents}/checklists/**`]); assert.deepEqual(m.command!.hooks, ["after_specify: speckit.git.commit"]);
  assert.ok(existsSync(join(a.place, a.documents, "spec.md"))); assert.equal(readFileSync(join(o.repo, "README.md"), "utf8"), "# Shop\n");
}));
test("at the start a Roadmap gate is opened only when none waits and no feature runs, and once", async () => {
  const made: string[] = [], play = (list: object[]) => ({ tasks: { list: async () => list, create: async (key: string) => { made.push(key); return { status: made.filter((k) => k === key).length > 1 ? "repeat" : "created", id: 9 }; } } }) as never, t = (id: number, kind: string, status: string) => ({ id, kind, status, owner: "factory" });
  assert.equal(await ensureRoadmapGate(play([]), "f"), false); assert.equal(await ensureRoadmapGate(play([t(1, "kiln.roadmap", "waiting")]), "f"), false); assert.equal(await ensureRoadmapGate(play([t(1, "kiln.roadmap", "terminal"), t(2, "kiln.row", "running")]), "f"), false); assert.deepEqual(made, []);
  const over = [t(1, "kiln.roadmap", "terminal"), t(2, "kiln.row", "terminal")]; assert.equal(await ensureRoadmapGate(play(over), "f"), true); assert.equal(await ensureRoadmapGate(play(over), "f"), false);
});
test("documents are read from the copy alone: through no link, from nowhere outside, and a very long one only in part", async () => {
  const d = mkdtempSync(join(tmpdir(), "k63r-")), place = join(d, "copy"); try {
    mkdirSync(join(place, "specs"), { recursive: true }); writeFileSync(join(d, "secret.md"), "secret"); writeFileSync(join(place, "specs/spec.md"), "# S\n"); writeFileSync(join(place, "specs/long.md"), "x".repeat(3_000_000)); symlinkSync(join(d, "secret.md"), join(place, "specs/link.md")); symlinkSync(d, join(place, "out"));
    const w = makeFeatureWork({ repo: d, copies: d, factory: "shop", config: () => { throw new Error("not asked"); } }), got = await w.read!({ place, branch: "b", base: "c", baseName: "main", documents: "specs" }, ["specs/spec.md", "specs/link.md", "out/secret.md", "../secret.md", "specs/none.md", "specs", "specs/long.md"]);
    assert.deepEqual(got.map((g) => [g.path, g.text.length]), [["specs/spec.md", 4], ["specs/long.md", 2_000_000]]);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("r65: another model than the writer's asks, if there is one, and why nobody can is said in words", () => project(async (o) => {
  const c = (f: (c: ParsedConfig) => void) => ({ config: () => { const s = settings(); s.roles.set("spec-clarifier", { role: "spec-clarifier", kind: "author", version: 3 } as never); s.tiers["spec-clarifier"] = "standard"; f(s); return s; } }), copy = { place: o.repo, branch: "b", base: "c", baseName: "main", documents: "specs/001-retry" };
  const ask = (wrote: string | null, x: Partial<FeatureStartOptions> = {}) => makeFeatureWork({ ...o, ...c(() => {}), ...x }).clarifier!(copy, wrote);
  assert.deepEqual(await ask("claude-opus-5.6"), { model: "gemini-4-neon", roleVersion: 3, where: "remote", same: false }); assert.deepEqual(await ask("gemini-4-neon"), { model: "claude-opus-5.6", roleVersion: 3, where: "remote", same: false });
  const only = c((s) => { for (const [k, m] of s.models) if (m.id !== "gemini-4-neon") s.models.delete(k); }); assert.equal((await ask("gemini-4-neon", only) as { same: boolean }).same, true);
  assert.deepEqual(await ask(null, { env: {} }), { missing: "the key for openrouter is not set (OPENROUTER_API_KEY)" }); assert.match((await ask(null, c((s) => { s.roles.delete("spec-clarifier"); })) as { missing: string }).missing, /no agent file for the questions/);
  assert.match((await ask(null, c((s) => { s.factories.set("default", { ...s.factories.get("default")!, profile: "local-only" }); })) as { missing: string }).missing, /^the settings do not let .* go to the model gemini-4-neon$/);
  rmSync(join(o.repo, ".claude/skills/speckit-clarify"), { recursive: true }); assert.equal((await ask(null) as { missing: string }).missing, "Spec Kit's command clarify is not in this project");
}));
