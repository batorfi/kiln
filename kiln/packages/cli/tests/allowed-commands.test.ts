// r63 T030 (FR-033, FR-034, R9): what a person allowed stays on this machine, exactly as they wrote it, and only that is run. The commands are KILN's own; nothing here comes from a model, and nothing reaches the network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import type { FeatureCopy } from "#durable/types.ts";
import { isList, readAllowed, suggest, writeAllowed } from "../src/allowed-commands.ts";
import { makeFeatureWork } from "../src/feature-start.ts";

const tmp = async (fn: (d: string) => Promise<void>): Promise<void> => { const d = realpathSync(mkdtempSync(join(tmpdir(), "k63a-"))); try { await fn(d); } finally { rmSync(d, { recursive: true, force: true }); } };
const g = (at: string, ...a: string[]): void => { execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.com", ...a], { cwd: at, stdio: "ignore" }); };
test("each factory has its own file, for this person alone; a broken one allows nothing and says so", () => tmp(async (d) => {
  assert.equal(await readAllowed(d, "shop"), null); await writeAllowed(d, "shop", { commands: ["npm test"], packages: "npm ci" }, { by: "human@anna", at: 5, lists: "l" }); await writeAllowed(d, "sh/../op", { commands: [] }, { by: "human@anna", at: 5, lists: null });
  const a = (await readAllowed(d, "shop"))!; assert.deepEqual([a.commands, a.packages, a.minutes, a.variables, a.by, a.lists], [["npm test"], "npm ci", 10, [], "human@anna", "l"]); const all = readdirSync(d); assert.equal(all.length, 2); for (const f of all) assert.equal(statSync(join(d, f)).mode & 0o777, 0o600); assert.deepEqual((await readAllowed(d, "sh/../op"))!.commands, []);
  const at = join(d, all.find((f) => f.startsWith("shop"))!); for (const bad of ["{", "[]", JSON.stringify({ ...JSON.parse(readFileSync(at, "utf8")), factory: "other" }), JSON.stringify({ ...JSON.parse(readFileSync(at, "utf8")), commands: ["a\nb"] })]) { writeFileSync(at, bad); await assert.rejects(readAllowed(d, "shop"), /cannot be understood/); }
}));
test("the files that decide what is fetched are known, and the commands are suggested from what is there", async () => {
  for (const p of ["package.json", "a/b/package-lock.json", ".npmrc", "go.sum", "Cargo.toml", "src/build.rs", "requirements-dev.txt", "App.csproj", "Directory.Build.props"]) assert.ok(isList(p), p); for (const p of ["src/package.ts", "readme.md"]) assert.ok(!isList(p), p);
  const s = (files: Record<string, string>) => suggest(Object.keys(files), async (p) => (files[p] === undefined ? null : Buffer.from(files[p]))), pkg = (x: object): string => JSON.stringify(x);
  assert.deepEqual(await s({ "package.json": pkg({ scripts: { test: "node --test", build: "x" }, dependencies: { a: "1" } }), "package-lock.json": "" }), { commands: ["npm test", "npm run build"], packages: "npm ci" }); assert.deepEqual(await s({ "package.json": pkg({ scripts: { test: "echo \"Error: no test specified\" && exit 1" } }) }), { commands: [], packages: null });
  assert.deepEqual(await s({ "go.mod": "" }), { commands: ["go vet ./...", "go test ./..."], packages: null }); assert.deepEqual(await s({ "package.json": "{" }), { commands: [], packages: null }); assert.deepEqual(await s({ "readme.md": "" }), { commands: [], packages: null });
});
test("only the exact text runs, without a key of KILN's; a changed list of packages stops the command for them; what a crash left behind is ended first", { skip: means() === null }, () => tmp(async (d) => {
  const place = join(d, "copy"); mkdirSync(place); g(place, "init", "-q"); writeFileSync(join(place, "package.json"), "{}"); g(place, "add", "."); g(place, "commit", "-qm", "x"); const copy = { place, branch: "b", base: "c", baseName: "main", documents: "specs/1" } as FeatureCopy;
  const w = makeFeatureWork({ repo: d, copies: d, factory: "shop", allowed: join(d, "allowed"), config: () => ({ providers: new Map([["x", { type: "openai", credentials: "env:MY_OWN_KEY" }]]) }) as never, proof: async () => ({ contained: true, got: [] }) }), run = (text: string, kind: "check" | "packages" = "check") => w.run!(copy, { kind, text });
  await assert.rejects(run("echo a"), /not allowed/); await assert.rejects(w.allow!(copy, { commands: [], variables: ["MY_OWN_KEY"] }, "human@anna"), /is a key of KILN's/); await assert.rejects(w.allow!(copy, { commands: [], variables: ["OPENROUTER_API_KEY"] }, "human@anna"), /is a key/);
  await w.allow!(copy, { commands: ["echo hello; exit 3", "sleep 30"], packages: "echo fetched" }, "human@anna"); const now = await w.commands!(copy); assert.equal(now.packagesChanged, false); assert.equal(now.allowed!.packages, "echo fetched"); assert.equal("lists" in now.allowed!, false);
  const r = await run("echo hello; exit 3"); assert.deepEqual([r.exit, r.output, r.cut], [3, "hello\n", false]); assert.match(r.commit, /^[0-9a-f]{40}$/); for (const t of ["echo hello", "echo fetched", " echo hello; exit 3"]) await assert.rejects(run(t), /not allowed/); await assert.rejects(run("echo hello; exit 3", "packages"), /not allowed/);
  assert.equal((await run("echo fetched", "packages")).exit, 0); writeFileSync(join(place, "package.json"), '{"scripts":{"postinstall":"x"}}'); assert.equal((await w.commands!(copy)).packagesChanged, true); await assert.rejects(run("echo fetched", "packages"), /needs a new yes/);
  const first = run("sleep 30"); let pid = 0; for (let i = 0; i < 300 && !pid; i++) { await new Promise((ok) => setTimeout(ok, 10)); pid = existsSync(`${place}.run.pid`) ? Number(readFileSync(`${place}.run.pid`, "utf8")) : 0; } assert.ok(pid > 1); await run("echo hello; exit 3"); assert.notEqual((await first).exit, 0, "the one that was left running was ended"); assert.ok((await first).ms < 20_000);
}));
