// r32 T030 (FR-031, SC-009): who may publish, and what is looked at before and after. `gh` is played: nothing here reaches GitHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { sha256 } from "../make.ts";
import { nextBecomes, NOTES, notesOf, partsIn } from "../notes.ts";
import { publish, type PublishHow } from "../publish.ts";

const WORDS = "# Release notes\n\n<!-- ## Not a version -->\n\n## Next\n\nNothing yet.\n\n## 1.0.0\n\n### New\n- KILN can be installed\n\n### Checked\n- Crash tests: 186 passed\n\n### Known to be wrong\n- It was never tried on Linux\n", FILES = ["install.sh", "kiln-1.0.0.tgz", "release.json"];
interface Played { how: PublishHow; calls: string[][]; folder: string; asked: string[]; said: string[]; tried(): void }
function played(o: { types?: string | null; branch?: string; there?: boolean; breaks?: string } = {}): Played {
  const folder = mkdtempSync(join(tmpdir(), "k32pub-")), calls: string[][] = [], asked: string[] = [], said: string[] = [], sent: string[] = [];
  writeFileSync(join(folder, "release.json"), JSON.stringify({ version: "1.0.0", commit: "c".repeat(40) })); writeFileSync(join(folder, "kiln-1.0.0.tgz"), "the package"); writeFileSync(join(folder, "install.sh"), "#!/bin/sh\n");
  const tried = (): void => writeFileSync(join(folder, "tried.json"), JSON.stringify({ version: "1.0.0", at: "", steps: [], files: Object.fromEntries(FILES.map((f) => [f, sha256(readFileSync(join(folder, f)))])) })); tried();
  const gh = (a: string[]): string => { calls.push(a); if (a[0] === "api") return JSON.stringify({ status: o.branch ?? "identical" }); if (a[1] === "create") { sent.push(...a.filter((x) => x.startsWith(folder))); return ""; }
    if (a[1] === "view" && a.includes("isDraft")) { if (o.there) return "{}"; throw Object.assign(new Error("gh"), { stderr: "release not found" }); }
    if (a[1] === "view") return JSON.stringify({ assets: sent.map((f) => ({ name: basename(f), size: basename(f) === o.breaks ? 1 : statSync(f).size, digest: `sha256:${sha256(readFileSync(f))}` })) }); return ""; };
  return { how: { folder, notes: notesOf("1.0.0", WORDS), env: {}, gh, ask: async (q) => { asked.push(q); return o.types === undefined ? "1.0.0" : o.types; }, said: (l) => said.push(l) }, calls, folder, asked, said, tried };
}
const did = (p: Played, word: string): boolean => p.calls.some((c) => c[1] === word);
async function refused(p: Played, why: RegExp): Promise<void> { try { await assert.rejects(publish(p.how), (e: Error) => e.name === "NotPublished" && why.test(e.message)); assert.equal(did(p, "edit"), false, "nothing became public"); } finally { rmSync(p.folder, { recursive: true, force: true }); } }

test("the person types the number: a draft first, what arrived is compared, and then it is public, with the tag on its commit", async () => {
  const p = played(); try { await publish(p.how); const words = p.calls.map((c) => c.slice(0, 2).join(" ")); assert.deepEqual(words.slice(1), ["release view", "release create", "release view", "release edit"]);
    const made = p.calls.find((c) => c[1] === "create")!; assert.ok(made.includes("--draft")); assert.equal(made[2], "v1.0.0"); assert.equal(made[made.indexOf("--target") + 1], "c".repeat(40)); assert.deepEqual(made.filter((x) => x.startsWith(p.folder)).map((x) => basename(x)), FILES, "the list of the trial stays here"); assert.match(made[made.indexOf("--notes") + 1]!, /never tried on Linux/);
    assert.ok(p.calls.at(-1)!.includes("--draft=false")); assert.match(p.said[0]!, /makes version 1\.0\.0 public at github\.com\/batorfi\/kiln[\s\S]*kiln-1\.0\.0\.tgz[\s\S]*tag v1\.0\.0 is put on commit ccccccc[\s\S]*never tried on Linux/); assert.equal(p.asked.length, 1);
  } finally { rmSync(p.folder, { recursive: true, force: true }); }
});
test("an agent, a wrong number, nobody to ask: nothing is made, not even a draft", async () => {
  for (const mark of [{ CLAUDECODE: "1" }, { CLAUDE_CODE_ENTRYPOINT: "cli" }, { KILN_ASKED_BY: "Claude Code" }]) { const p = played(); p.how.env = mark; await refused(p, /only a person publishes KILN/); assert.equal(p.calls.length, 0); assert.equal(p.asked.length, 0); }
  for (const types of ["yes", "y", "", "1.0", "1.0.1"]) { const p = played({ types }); await refused(p, /not the version/); assert.equal(did(p, "create"), false); }
  const p = played({ types: null }); await refused(p, /nobody can be asked/); assert.equal(did(p, "create"), false);
});
test("a package that was not tried, or is another one than was tried, is refused before anybody is asked", async () => {
  const a = played(); rmSync(join(a.folder, "tried.json")); await refused(a, /was not tried/); assert.equal(a.asked.length, 0);
  const b = played(); writeFileSync(join(b.folder, "kiln-1.0.0.tgz"), "another"); await refused(b, /not the files that were tried/); const c = played(); writeFileSync(join(c.folder, "more.txt"), "x"); await refused(c, /not the files that were tried/); assert.equal(b.asked.length + c.asked.length, 0);
});
test("a commit that is not in main, a version that is there, a silent GitHub and a file that did not arrive each stop it", async () => {
  for (const branch of ["diverged", "behind"]) await refused(played({ branch }), /is not in main/); const p = played({ there: true }); await refused(p, /is a release v1\.0\.0 already/); assert.equal(did(p, "create"), false);
  const s = played(), gh = s.how.gh!; s.how.gh = (a) => { if (a[1] === "view") throw new Error("connection refused"); return gh(a); }; await refused(s, /did not say/); await refused(played({ breaks: "kiln-1.0.0.tgz" }), /did not arrive as it was sent/);
});
test("the words of a version have their parts, or there is no release", () => {
  const n = notesOf("1.0.0", WORDS); assert.deepEqual([n.news, n.checks, n.wrong, n.withdrawn], [["KILN can be installed"], [{ name: "Crash tests", said: "186 passed" }], ["It was never tried on Linux"], {}]); assert.match(n.text, /^## New\n/);
  const bad = (from: string, to: string, why: RegExp): void => { assert.ok(WORDS.includes(from)); assert.throws(() => notesOf("1.0.0", WORDS.replace(from, to)), why); };
  bad("\n### Known to be wrong\n- It was never tried on Linux\n", "", /"Known to be wrong" is missing/); bad("- It was never tried on Linux\n", "", /is empty/); bad(": 186 passed", "", /does not say what came of it/); bad("186 passed", "TODO", /does not say what came of it/); bad("### New", "### Novelties", /no part "Novelties"/); bad("- KILN can", "KILN can", /is no line of a list/); bad("KILN can be installed", "x".repeat(301), /longer than 300/); bad("## Next\n\nNothing yet.\n\n", "", /begins with "## Next"/); bad("## 1.0.0", "## soon", /is no version/);
  assert.throws(() => notesOf("1.1.0", WORDS), /says nothing of 1\.1\.0 yet/); assert.throws(() => notesOf("Next", WORDS), /says nothing/);
});
test("from one version to the next: what was gathered gets its number, what has to be done comes first, and a withdrawn one is told", () => {
  assert.throws(() => nextBecomes("1.1.0", WORDS), /nothing under "Next"/); const gathered = WORDS.replace("Nothing yet.", "### Put right\n- A page no longer stays empty\n\n### Before you update\n- End your factories").replace("## 1.0.0\n", "## 1.0.0\n\n**Withdrawn:** it could lose a comment\n");
  for (const v of ["1.0.0", "0.9.0", "1.0.0-rc.1"]) assert.throws(() => nextBecomes(v, gathered), /is not newer/); const made = nextBecomes("1.1.0", gathered); assert.deepEqual(partsIn(made).map((p) => p.version), ["Next", "1.1.0", "1.0.0"]); assert.match(made, /<!-- ## Not a version -->/); assert.throws(() => notesOf("1.1.0", made), /does not say what came of it/, "what is open stands there");
  const n = notesOf("1.1.0", made.replace("Whole suite: TODO", "Whole suite: passed").replace("- TODO", "- Nothing new")); assert.deepEqual(n.news, ["Before you update: End your factories", "A page no longer stays empty"]); assert.deepEqual(n.withdrawn, { "1.0.0": "it could lose a comment" }); assert.throws(() => notesOf("1.0.0", made), /was withdrawn/);
  assert.throws(() => partsIn(made.replace("## 1.1.0", "## 0.5.0")), /newest is at the top/);
});
test("the release notes of this repository can be read, and have a part for the version that it has", () => {
  const own = (JSON.parse(readFileSync(join(import.meta.dirname, "../../package.json"), "utf8")) as { version: string }).version, all = partsIn(readFileSync(NOTES, "utf8")); assert.equal(all[1]!.version, own, "the newest in RELEASE-NOTES.md is the one in kiln/package.json");
});
