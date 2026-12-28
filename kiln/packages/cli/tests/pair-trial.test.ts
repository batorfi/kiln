// r66 T020 (FR-009 to FR-013, SC-002): each prepared pair is said to be what it is, in a contained place, and nothing of either feature changes.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { makeFeatureWork } from "#cli/feature-start.ts";
import { hasTurn, takeTurn } from "#durable/turns.ts";
import type { FeatureCopy, TogetherApi, TrialEnd } from "#durable/types.ts";
import { branch, COMMAND, commitAll, git, newRepo, pair, PAIRS, put, type Files } from "../../workshop/tests/support/pairs.ts";

const skip = means() === null ? "commands cannot be shut in on this machine" : false;
interface World { dir: string; repo: string; main: string; api: TogetherApi; copy: FeatureCopy; allow(commands: string[], packages?: string | null): Promise<void>; go(a: string, others: string[], x?: { red?: string[]; main?: string; repo?: string; signal?: AbortSignal; began?: () => void }): Promise<TrialEnd> }
async function world(run: (w: World) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k66t-")), repo = join(dir, "shop"), host = join(dir, "host"), allowed = join(dir, "allowed"); mkdirSync(host); mkdirSync(allowed);
  try {
    const main = newRepo(repo), work = makeFeatureWork({ repo, copies: join(dir, "features"), factory: "billing", config: () => { throw new Error("no settings here"); }, allowed, board: { hostDir: host, store: join(dir, "store") } }), copy = await work.begin!("retry", "Retry");
    const w: World = { dir, repo, main, api: work.together!, copy, allow: async (commands, packages = null) => { await work.allow!(copy, { commands, packages, minutes: 1 }, "human@anna"); },
      go: (a, others, x = {}) => w.api.try(copy, { head: a, main: x.main ?? main, others: others.map((head) => ({ repo: x.repo ?? repo, head, title: "Vouchers" })), red: x.red ?? [], signal: x.signal ?? new AbortController().signal, began: x.began ?? (() => {}) }) };
    await w.allow([COMMAND]); await run(w);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const all = (repo: string): string => [git(repo, "for-each-ref"), git(repo, "worktree", "list"), git(repo, "cat-file", "--batch-all-objects", "--batch-check")].join("\n");

describe("each prepared pair is said to be what it is", { concurrency: 5 }, () => { for (const p of PAIRS) test(`${p.state}: ${p.name}`, { skip }, () => world(async (w) => {
  const a = branch(w.repo, "a", p.a), b = branch(w.repo, "b", p.b), was = all(w.repo), r = await w.go(a, [b]); assert.equal(r.state, p.state, JSON.stringify(r)); assert.equal(all(w.repo), was); assert.deepEqual(readdirSync(join(w.dir, "features")).filter((n) => n.includes(".pair")), []);
  if (p.state === "fails") { assert.equal(r.command, COMMAND); assert.ok(r.says!.length > 20); if (p.place) assert.ok(r.places?.some((x) => x.name === p.place![0] && x.by === "this" && x.at.file === p.place![1] && x.used.file === p.place![2]), JSON.stringify(r.places)); }
  if (p.state === "lines") assert.deepEqual(r.files, ["src/settings.mjs"]); if (p.name.startsWith("another list")) assert.match(r.why!, /another list of packages/); if (p.name.startsWith("the other one")) assert.match(r.why!, /fails for “Vouchers” without the other one too/);
  // the same from the other side, but for the one whose own fault it is
  if (["fails", "fits", "lines"].includes(p.state)) assert.equal((await w.go(b, [a])).state, p.state);
})); });
test("a feature of another clone, and a clone that is not there", { skip }, () => world(async (w) => {
  const two = join(w.dir, "two"), p = pair("both take the same number"); git(w.dir, "clone", "-q", w.repo, two); for (const [k, v] of [["user.name", "Ben"], ["user.email", "ben@example.com"]]) git(two, "config", k!, v!);
  const a = branch(w.repo, "a", p.a), b = branch(two, "b", p.b); assert.equal((await w.go(a, [b], { repo: two })).state, "fails"); const r = await w.go(a, [b], { repo: join(w.dir, "nowhere") }); assert.equal(r.state, "not-tried"); assert.match(r.why!, /cannot be read/); assert.match((await w.go(a, ["0".repeat(40)])).why!, /not there any more/);
}));
test("they fit, and a place is worth a look: what one changed inside and the other newly uses", { skip }, () => world(async (w) => { const p = pair("used, and changed inside only"), r = await w.go(branch(w.repo, "a", p.a), [branch(w.repo, "b", p.b)]); assert.deepEqual([r.state, r.places?.map((x) => [x.name, x.by, x.used.file])], ["fits", [["total", "this", "src/voucher.mjs"]]]); }));
test("a newest main that this feature does not fit is not laid at the other one's door", { skip }, () => world(async (w) => {
  const p = pair("a function has another name"), a = branch(w.repo, "a", p.b), b = branch(w.repo, "b", { "x.txt": "x\n" }); put(w.repo, p.a); const main = commitAll(w.repo, "main renames it"), r = await w.go(a, [b], { main }); assert.equal(r.state, "not-tried"); assert.match(r.why!, /this feature with the newest main/);
}));
test("three together, when each two of them fit", { skip }, () => world(async (w) => {
  const page = (n: number, name: string): Files => ({ [`src/pages/${name}.mjs`]: `export const id = ${n};\nexport const title = "x";\n` }), a = branch(w.repo, "a", page(2, "a")), b = branch(w.repo, "b", page(3, "b")), c = branch(w.repo, "c", { "src/pages/c.mjs": `import { existsSync } from "node:fs";\nexport const id = existsSync("src/pages/a.mjs") && existsSync("src/pages/b.mjs") ? 1 : 4;\n` });
  assert.deepEqual([(await w.go(a, [b])).state, (await w.go(a, [c])).state, (await w.go(b, [c])).state], ["fits", "fits", "fits"]); const r = await w.go(a, [b, c]); assert.equal(r.state, "fails"); assert.match(r.says!, /two pages have one id/);
}));
test("no commands, and commands that fail already", { skip }, () => world(async (w) => {
  const a = branch(w.repo, "a", { "a.txt": "a\n" }), b = branch(w.repo, "b", { "b.txt": "b\n" }); assert.match((await w.go(a, [b], { red: [COMMAND] })).why!, /for this feature alone already/); rmSync(join(w.dir, "allowed"), { recursive: true }); mkdirSync(join(w.dir, "allowed")); assert.match((await w.go(a, [b])).why!, /names no commands/);
}));
test("it cannot write to its Git data, nor anywhere else, and it runs with low priority", { skip }, () => world(async (w) => {
  const nasty: Files = { "check.mjs": `import { writeFileSync, readdirSync } from "node:fs"; import { getPriority } from "node:os";\nconst got = [];\nfor (const f of [process.cwd() + ".git/config", ".git", ${JSON.stringify(join(w.dir, "out"))}, ${JSON.stringify(join(w.repo, ".git/config"))}]) try { writeFileSync(f, "x"); got.push(f); } catch {}\nif (got.length || getPriority() < 10) { console.log("GOT", got, getPriority()); process.exit(1); }\n` };
  const r = await w.go(branch(w.repo, "a", { "a.txt": "a\n" }), [branch(w.repo, "b", nasty)]); assert.equal(r.state, "fits", JSON.stringify(r)); assert.ok(!existsSync(join(w.dir, "out")));
}));
test("one at a time on this machine; ended while it waits or while it runs, it leaves nothing", { skip }, () => world(async (w) => {
  const a = branch(w.repo, "a", { "a.txt": "a\n" }), b = branch(w.repo, "b", { "b.txt": "b\n" }), turn = join(w.dir, "host/pair-turn"); let let_go = (): void => {}, began = 0; const other = takeTurn(turn, () => new Promise<void>((r) => { let_go = r; }), { who: "shop-web" }); assert.equal(hasTurn(turn), false);
  const end = new AbortController(), waits = w.go(a, [b], { signal: end.signal, began: () => { began++; } }); await new Promise((r) => setTimeout(r, 300)); assert.equal(began, 0); end.abort(new Error("decided")); await assert.rejects(waits, /decided/); let_go(); await other;
  await w.allow(["sleep 50"]); const stop = new AbortController(), t = Date.now(), runs = w.go(a, [b], { signal: stop.signal, began: () => { began++; setTimeout(() => stop.abort(new Error("decided")), 700); } }); await assert.rejects(runs, /decided/); assert.equal(began, 1); assert.ok(Date.now() - t < 20_000);
  await takeTurn(turn, async () => {}); assert.deepEqual(readdirSync(join(w.dir, "features")).filter((n) => n.includes(".pair")), []);
}));
