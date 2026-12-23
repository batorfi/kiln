// r43 T053 (FR-003, SC-008; security review): a repository made to do harm. Its paths, names and texts stay material: nothing is written or read outside KILN's own folders, and nothing it says controls the terminal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkPageDrift } from "#scan/pages.ts";
import { withSource } from "#scan/source.ts";
import { scan } from "../src/serve.ts";
import { at, commitAll, gitIn, MAIN, played, put, SHOP, withWorld, type World } from "./support/world.ts";

const kiln = (w: World, ...args: string[]): Promise<string> => new Promise((resolve) => execFile(process.execPath, [MAIN, "explore", ...args, ...at(w)], { env: { ...process.env, NODE_TEST_CONTEXT: undefined } as NodeJS.ProcessEnv }, (_e, out, err) => resolve(out + err)));

test("a commit whose files have paths out of the repository: they are not read, and nothing is written there", () => withWorld(SHOP, async (w) => {
  const name = `kiln-escaped-${process.pid}.js`, tree = (text: string): string => execFileSync("git", ["mktree"], { cwd: w.repo, input: text, encoding: "utf8" }).trim();
  const blob = gitIn(w.repo, "rev-parse", "HEAD:packages/prices/index.js").trim(), now = gitIn(w.repo, "ls-tree", "HEAD").trim();
  const out = tree(`${now}\n040000 tree ${tree(`100644 blob ${blob}\t${name}\n`)}\t..\n040000 tree ${tree(`100644 blob ${blob}\tconfig.js\n`)}\t.GIT\n`);
  const commit = gitIn(w.repo, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit-tree", out, "-p", "HEAD", "-m", "out").trim();
  gitIn(w.repo, "update-ref", "HEAD", commit);
  assert.match(gitIn(w.repo, "ls-tree", "-r", "--name-only", "HEAD"), /^\.\.\/kiln-escaped/m);
  await withSource(w.repo, { commit }, async (s) => {
    assert.ok(!s.files.some((f) => /^(\.\.|\.GIT)\//.test(f.relPath)));
    assert.deepEqual(s.skipped.filter((x) => x.reason === "unsafe-path").map((x) => x.relPath).sort(), [`../${name}`, ".GIT/config.js"].sort());
  });
  await w.open();
  await scan(w.home, "shop", { by: "ana", model: async () => played((m) => `# ${m}\n`) });
  assert.ok(!existsSync(join(tmpdir(), name)));
}));

test("a model that says its page is another file of the machine: that file is not read into the knowledge base", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), secret = join(w.root, "private.txt");
  writeFileSync(secret, "zebra-of-the-person");
  const model = played((m) => `# ${m}\n`), turn = model.workers.runTurn;
  model.workers.runTurn = async (i, ...rest) => {
    const r = await turn(i, ...rest) as { result: { results: string[] } }, said = JSON.parse(r.result.results.at(-1)!);
    r.result.results = [JSON.stringify({ ...said, pageWritten: said.module === "prices" ? secret : `../../../../../../../../../../../..${secret}` })];
    return r as never;
  };
  await scan(w.home, "shop", { by: "ana", model: async () => model });
  const all = readdirSync(s.knowledge, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => readFileSync(join(e.parentPath, e.name), "latin1"));
  assert.ok(all.length > 20 && !all.some((t) => t.includes("zebra-of-the-person")));
}));

test("control characters in names and texts of the code reach neither the terminal nor a page", () => withWorld(SHOP, async (w) => {
  put(w.repo, { "packages/orders/app.js": 'app.get("/\u001b]0;owned\u0007\u001b[2Jred", () => {});\n', "packages/orders/a\u001b[31mb.js": "export const x = 1;\n" });
  commitAll(w.repo, "sub\u001b[31mject");
  const s = await w.open();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  for (const c of [["status"], ["map"], ["map", "orders"], ["hotspots"], ["entries"], ["map", "no\u001b[31msuch"]]) { const out = await kiln(w, ...c); assert.ok(out.length > 0); assert.doesNotMatch(out, /[\x00-\x08\x0b-\x1f\x7f-\x9f]/, c.join(" ")); }
  const pages = join(s.knowledge, "pages");
  for (const e of readdirSync(pages, { recursive: true, withFileTypes: true })) if (e.isFile()) assert.doesNotMatch(readFileSync(join(e.parentPath, e.name), "utf8"), /[\x00-\x08\x0b-\x1f\x7f-\x9f]/, e.name);
}));

test("what a page says about itself is not trusted: a commit that is an option, a path out of the facts, passages that are none", () => withWorld(SHOP, async (w) => {
  const s = await w.open(), head = gitIn(w.repo, "rev-parse", "HEAD").trim(), page = "pages/odd.md", said = async (front: string) => { mkdirSync(join(s.knowledge, "pages"), { recursive: true }); writeFileSync(join(s.knowledge, page), `---\n${front}\n---\n\n# Odd\n`); return checkPageDrift(s.knowledge, page, head, s.code); };
  for (const front of ["commit: --output=x\ndrift-by: files", "commit: ../../../../x\ndrift-by: files", `commit: ${"a".repeat(40)}\ndrift-by: passages\npassages: ["nonsense"]`, `commit: ${"a".repeat(40)}\ndrift-by: passages\npassages: [1]`, `commit: ${"a".repeat(40)}\ndrift-by: passages\npassages: [}]`]) assert.deepEqual([(await said(front))?.drifted, /cannot be/.test((await said(front))?.why ?? "")], [true, true], front);
}));
