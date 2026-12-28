// After the paid walk of r63 (US7, design g11): the technical writer brings the project's own documents up to date. The gate shows each one with its changes, approving commits them, and what was not approved is not left behind. Git is real, and only the models are played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { means } from "#bench/spike/contained.ts";
import { matches, parsePattern } from "#contracts/glob.ts";
import { moveHere } from "../../durable/tests/walk/support.ts";
import { documentOf, type DocumentView } from "../src/document-view.ts";
import { papersOf } from "../src/feature-start.ts";
import { readText } from "../src/gate-paper-commands.ts";
import { git, put, type Shop, type Turn } from "./support/real-build.ts";
import { toMerge, type Built } from "./support/merge-shop.ts";

const skip = means() === null ? "commands cannot be shut in on this machine" : false, ME = "human@anna";
const README = "# Shop\n\n## Paying\n\nA payment is tried once.\n\n- Q: Who runs this? Nobody knows.\n\n## Other\n\nNothing [TITLE] here.\n", BETTER = README.replace("tried once", "tried up to 3 times"), NOTE = "# Documentation\n\n## Changed\n\nREADME.md: how often a payment is tried.\n\n## Not described\n\nNothing.\n\n## Differs from the specification\n\nNothing.\n";
const files = { "README.md": README, "docs/pay.md": "# Pay\n\nOnce.\n", "CLAUDE.md": "Be good.\n", "knowledge/index.md": "# K\n" };
async function at(turn: (t: Turn) => object | undefined, run: (b: Built & Shop & { view(round: number): Promise<DocumentView>; move(m: object): Promise<string>; read(p: string): string }) => Promise<void>, to = "8-docs"): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k49d-"))), path = process.env.PATH; let b: (Built & Shop) | undefined, k = 0;
  try {
    b = await toMerge(dir, { files, to, turn }); const { f, copy } = b;
    await run({ ...b, view: async (n) => (await documentOf({ f, storeDir: join(dir, "s"), me: ME }, `gate:retry:8-docs:${n}`))!, read: (p) => readFileSync(join(copy, p), "utf8"), move: async (m) => { const v = await f.walks.next("retry"), was = v.openGate!.gateId, r = await moveHere(f, "retry", v, m as never, `x${++k}`); if (r.outcome.status !== "committed") return JSON.stringify(r.outcome); return (await f.walks.next("retry", was)).openGate?.gateId ?? "none"; } });
  } finally { await b?.f.close(); process.env.PATH = path; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const writer = (each: (t: Turn) => void) => (t: Turn): undefined => { if (t.role === "techwriter") { put(t.docs, { "documentation.md": NOTE }); each(t); } };

test("the gate shows the changed document with its changes, asks nothing that stands in it, and approving commits it with the note", { skip, timeout: 60_000 }, () => at(writer((t) => put(t.at, { "README.md": BETTER })), async ({ view, move, copy, turns, f }) => {
  const v = await view(1); assert.equal(v.first, "documentation.md"); assert.deepEqual(v.files.map((x) => [x.name, x.path, x.since]), [["documentation.md", "specs/001-retry-a-payment/documentation.md", null], ["README.md", "README.md", 0]]);
  const rows = v.files[1]!.rows; assert.deepEqual(rows.filter((r) => r.change === "changed").map((r) => r.title), ["Paying"]); assert.deepEqual(v.questions, { all: 0, open: 0 });
  assert.match(readText(v, { file: "README.md", changes: true }), /\[-.*once.*-\] \{\+.*3 times.*\+\}/); assert.match(turns().find((t) => t.role === "techwriter")!.brief, /you may also change the Markdown documents that the project has already[\s\S]*at most 300 words/);
  assert.deepEqual((await f.inspect()).outbox.filter((e) => e.type === "document.checked").map((e) => (e.data as { files: string[] }).files).find((x) => x.includes("documentation.md")), ["documentation.md", "README.md"]);
  assert.match(await move({ kind: "approve" }), /9-pr/); assert.deepEqual(git(copy, "show", "--format=", "--name-only", "HEAD").split("\n").sort(), ["README.md", "specs/001-retry-a-payment/documentation.md"]); assert.equal(git(copy, "show", "HEAD:README.md"), BETTER.trim());
}));
test("a comment and own words on a document of the project work as everywhere, and the next round compares with the last", { skip, timeout: 60_000 }, () => at(writer((t) => { if (t.n === 1) put(t.at, { "README.md": BETTER }); else put(t.at, { "docs/pay.md": "# Pay\n\nUp to 3 times.\n" }); }), async ({ view, move, f, read, copy }) => {
  const id = "gate:retry:8-docs:1", v = await view(1), row = v.files[1]!.rows.find((r) => r.title === "Other")!; assert.equal((await f.drafts.save(id, ME, { kind: "words", file: "README.md", part: row.key, text: "All is well." })).status, "saved"); const d = await f.drafts.save(id, ME, { kind: "comment", file: "README.md", part: row.key, text: "Say it in docs/pay.md too." }); assert.equal(d.status, "saved");
  assert.match(await move({ kind: "revise", note: "", decidedBy: ME, answers: (d as { draft: { digest: string } }).draft.digest }), /8-docs:2/); assert.match(read("README.md"), /All is well\./);
  const w = await view(2); assert.deepEqual(w.files.map((x) => [x.name, x.since]), [["documentation.md", 1], ["README.md", 1], ["docs/pay.md", 0]]);
  assert.match(await move({ kind: "approve" }), /9-pr/); assert.equal(git(copy, "status", "--porcelain", "--", "README.md", "docs"), "");
}));
test("rejected to an earlier gate, the project's documents are as they were, and what somebody changed by hand since stays", { skip, timeout: 60_000 }, () => at(writer((t) => put(t.at, { "README.md": BETTER, "docs/pay.md": "# Pay\n\nUp to 3 times.\n" })), async ({ move, read, copy }) => {
  writeFileSync(join(copy, "docs/pay.md"), "# Pay\n\nBy hand.\n"); assert.match(await move({ kind: "reject", note: "Another way.", target: "4-plan" }), /stale/, "what the gate does not show is read first");
  writeFileSync(join(copy, "docs/pay.md"), "# Pay\n\nBy hand.\n"); assert.match(await move({ kind: "reject", note: "Another way.", target: "4-plan" }), /4-plan/); assert.equal(read("README.md"), README); assert.equal(read("docs/pay.md"), "# Pay\n\nOnce.\n", "it was read at the gate before it was rejected"); 
}));
test("a note of more than 300 words goes back to the writer before a person sees it; what a person asked for may be longer", { skip, timeout: 60_000 }, () => at((t) => { if (t.role === "techwriter") put(t.docs, { "documentation.md": t.n === 2 ? NOTE : `${NOTE}${"word ".repeat(400)}\n` }); return undefined; }, async ({ view, turns, move }) => {
  const mine = () => turns().filter((t) => t.role === "techwriter"); assert.equal(mine().length, 2); assert.match(mine()[1]!.brief, /documentation\.md has 4\d\d words; write at most 300/); assert.equal((await view(1)).tries, 1);
  assert.match(await move({ kind: "revise", note: "Tell me everything." }), /8-docs:2/); assert.equal(mine().length, 3); assert.equal((await view(2)).tries, 0);
}));
test("only documents that the project has already may be changed, and none that tells an agent what to do", { skip, timeout: 60_000 }, () => at(writer((t) => {
  put(t.at, { ".github/x.md": "x", "agents/a.md": "x", "docs/AGENTS.md": "x", "notes/index.md": "x", "notes/raw/a.md": "x", "notes/b.md": "x", "docs/deep/Guide.MARKDOWN": "x" }); writeFileSync(join(t.at, "bad.md"), Buffer.from([0xff, 0xfe, 0x41])); writeFileSync(join(t.at, "long.md"), "x".repeat(400_001)); symlinkSync("README.md", join(t.at, "link.md")); git(t.at, "add", "-A", "--", ".github", "agents", "docs", "notes", "bad.md", "long.md", "link.md"); git(t.at, "commit", "-qm", "more"); put(t.at, { "docs/new.md": "x" });
}), async ({ copy }) => {
  assert.deepEqual((await papersOf(copy)).map((p) => p.path).sort(), ["README.md", "docs/deep/Guide.MARKDOWN", "docs/pay.md"]);
  const may = (p: string, x: string): boolean => matches(parsePattern(p), x); assert.ok(may("/README.md", "README.md")); assert.ok(!may("/README.md", "docs/README.md")); assert.ok(existsSync(join(copy, "docs/new.md")));
}));
test("a note at Merge reaches the writer of the pull request too, when the work comes back there; until then the old text is in no commit", { skip, timeout: 60_000 }, () => at(writer(() => {}), async ({ view, move, turns, copy }) => {
  const mine = () => turns().filter((t) => t.role === "pr-writer"); assert.equal(mine().length, 1); assert.match(mine()[0]!.brief, /pr\.md: at most 250 words/); assert.doesNotMatch(mine()[0]!.brief, /When this gate was rejected/);
  assert.match(await move({ kind: "reject", note: "Say that nobody tried it with the real bank.", target: "8-docs" }), /8-docs:2/); assert.match(turns().findLast((t) => t.role === "techwriter")!.brief, /What the person asked for[\s\S]*the real bank/);
  assert.deepEqual((await view(2)).besides, []); put(copy, { "specs/001-retry-a-payment/documentation.md": NOTE.replace("Nothing.", "All.") }); assert.match(await move({ kind: "approve" }), /stale/); assert.match(await move({ kind: "approve" }), /9-pr:2/);
  assert.deepEqual(git(copy, "show", "--format=", "--name-only", "HEAD").split("\n"), ["specs/001-retry-a-payment/documentation.md"]); assert.equal(mine().length, 2); assert.match(mine()[1]!.brief, /# When this gate was rejected\n+In round 1 [\s\S]*Say that nobody tried it with the real bank\./);
  assert.match(await move({ kind: "reject", note: "And shorter.", target: "8-docs" }), /8-docs:3/); assert.match(await move({ kind: "approve" }), /9-pr:3/); assert.match(mine()[2]!.brief, /In round 2 [\s\S]*And shorter\./); assert.doesNotMatch(mine()[2]!.brief, /real bank\.\n>>>/);
}, "9-pr"));
test("a text of the pull request with more than 250 words goes back to its writer before a person sees it", { skip, timeout: 60_000 }, () => at((t) => { if (t.role === "pr-writer" && t.n === 1) put(t.docs, { "pr.md": `# Try again\n\n${"word ".repeat(300)}\n` }); return undefined; }, async ({ turns, f }) => {
  const mine = turns().filter((t) => t.role === "pr-writer"); assert.equal(mine.length, 2); assert.match(mine[1]!.brief, /pr\.md has 303 words; write at most 250/); assert.equal((await f.walks.next("retry")).openGate!.gateId, "gate:retry:9-pr:1");
}, "9-pr"));
