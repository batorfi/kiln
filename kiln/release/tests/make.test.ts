import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listIn } from "#record/release.ts";
import { partStays, sorted, wrongIn } from "../look.ts";
import { make, oldestOf, partsOf, sha256, stamped } from "../make.ts";
import { tar } from "../tar.ts";
import { git, put, small } from "./support/shop.ts";

const REPO = join(import.meta.dirname, "../../.."), unpacked = (file: string): string => { const to = mkdtempSync(join(tmpdir(), "k32-un-")); execFileSync("tar", ["-xzf", file, "-C", to]); return to; };
test("the package holds what KILN needs to run and nothing else, with a list that names each file", () => {
  const s = small("1.0.0"); try {
    const m = make(s.how), top = join(unpacked(m.file), "kiln-1.0.0"), list = JSON.parse(readFileSync(join(top, "release.json"), "utf8")); assert.equal(m.list.package.sha256, sha256(readFileSync(m.file)));
    assert.deepEqual(Object.keys(list.files), ["LICENSE", "NOTICE", "PARTS.md", "kiln.config/tiers.yaml", "kiln/node_modules/tea/LICENSE", "kiln/node_modules/tea/index.js", "kiln/package.json", "kiln/packages/cli/src/main.ts"]);
    for (const [f, sum] of Object.entries(list.files)) assert.equal(sha256(readFileSync(join(top, f))), sum, f);
    assert.equal(listIn(top)!.commit, git(s.repo, "rev-parse", "HEAD")); assert.deepEqual(list.parts, [{ name: "tea", version: "2.0.0", licence: "MIT" }]); assert.match(readFileSync(join(top, "PARTS.md"), "utf8"), /\| tea \| 2\.0\.0 \| MIT \|/);
    assert.equal(execFileSync("tar", ["-tvzf", m.file], { encoding: "utf8" }).split("\n").filter(Boolean).some((l) => !/^-rw-r--r--\s+0\s+0\s+0/.test(l)), false, "no name of an account, and nothing that may be started");
  } finally { rmSync(s.root, { recursive: true, force: true }); }
});
test("made again from the same commit in another folder it is the same file", () => {
  const s = small("1.0.0"); try { const a = make(s.how), copy = join(s.root, "copy"); execFileSync("git", ["clone", "-q", s.repo, copy]); assert.equal(make({ ...s.how, repo: copy, out: join(s.root, "out-2") }).list.package.sha256, a.list.package.sha256); assert.throws(() => make(s.how), /is there already/); } finally { rmSync(s.root, { recursive: true, force: true }); }
});
test("a key, an address, a folder of a machine and an unknown file each stop it, and what was found is never said", () => {
  const key = `sk-or-v1-${"a1b2c3d4".repeat(5)}`, mail = ["mara", "tea-shop.eu"].join("@"), home = ["", "Users", "mjones", "x"].join("/");
  for (const [text, says] of [[`const k = "${key}";\n`, /main\.ts:1: what looks like a key/], [`// ${mail}\n`, /an email address/], [`const d = "${home}";\n`, /a folder of a machine/]] as const) {
    const s = small("1.0.0", { "kiln/packages/cli/src/main.ts": text }); try { assert.throws(() => make(s.how), (e: Error) => says.test(e.message) && !e.message.includes(key) && !e.message.includes(mail)); } finally { rmSync(s.root, { recursive: true, force: true }); }
  }
  const s = small("1.0.0", { "kiln/notes.txt": "x\n" }); try { assert.throws(() => make(s.how), /kiln\/notes\.txt/); } finally { rmSync(s.root, { recursive: true, force: true }); }
});
test("a folder with changes, another number and a part without a licence stop it", () => {
  const s = small("1.0.0"); try {
    assert.throws(() => make({ ...s.how, version: "1.0.1" }), /says 1\.0\.0/); assert.throws(() => make({ ...s.how, version: "one" }), /no number/);
    writeFileSync(join(s.repo, "new.txt"), "x"); assert.throws(() => make(s.how), /in no commit: new\.txt/); rmSync(join(s.repo, "new.txt")); put(s.repo, { NOTICE: "other\n" }); assert.throws(() => make(s.how), /NOTICE/);
    assert.throws(() => partsOf({ packages: { "node_modules/x": { version: "1" } } }), /no licence or version for x/);
  } finally { rmSync(s.root, { recursive: true, force: true }); }
});
test("of this repository every file is known, and none holds a key, an address or a folder", () => {
  const { take, unknown } = sorted(git(REPO, "ls-files").split("\n")); assert.deepEqual(unknown, []); assert.ok(take.length > 700);
  for (const f of ["kiln/packages/cli/src/main.ts", "kiln/packages/web/public/health.html", "kiln/packages/server/src/setup/delivered-roles.json", "kiln.config/agents/worker.md", "kiln/packages/contracts/schemas/roadmap.schema.json"]) assert.ok(take.includes(f), f);
  assert.deepEqual(take.flatMap((f) => wrongIn(f, readFileSync(join(REPO, f), "utf8"))), []); assert.ok(!partStays("openai/src/x.ts") && !partStays(".bin/x") && partStays("openai/x.mjs"));
});
test("a long path is kept, and one that leads out is refused", () => {
  const long = `${"folder-of-a-part/".repeat(9)}${"n".repeat(80)}.js`, to = mkdtempSync(join(tmpdir(), "k32-tar-")); writeFileSync(join(to, "a.tar"), tar([{ path: long, data: Buffer.from("x") }], 1_700_000_000)); mkdirSync(join(to, "u")); execFileSync("tar", ["-xf", join(to, "a.tar"), "-C", join(to, "u")]); assert.equal(readFileSync(join(to, "u", long), "utf8"), "x");
  for (const path of ["../x", "/x", "a/../../x", ""]) assert.throws(() => tar([{ path, data: Buffer.alloc(0) }], 0), /no path/); rmSync(to, { recursive: true });
});
test("which Node is needed is said in the one form that the installer and the update read, also for what KILN really asks for", () => {
  const real = (JSON.parse(readFileSync(join(import.meta.dirname, "../../package.json"), "utf8")) as { engines: { node: string } }).engines.node; assert.match(oldestOf(real), /^\d+\.\d+\.\d+$/); assert.equal(oldestOf("^22.19.0 || >=24.1.0"), "22.19.0"); assert.equal(oldestOf(">=9.1.0 || ^22.0.0"), "9.1.0"); assert.throws(() => oldestOf("latest"), /nobody can read/);
  for (const [v, runs] of [["22.18.9", false], ["22.19.0", true], ["23.5.0", false], ["24.0.2", false], ["24.1.0", true], ["26.4.0", true]] as const) { const sh = readFileSync(join(import.meta.dirname, "../install.sh"), "utf8"), dir = mkdtempSync(join(tmpdir(), "k32node-")); try { writeFileSync(join(dir, "node"), `#!/bin/sh\necho ${v}\n`, { mode: 0o755 }); writeFileSync(join(dir, "uname"), '#!/bin/sh\ntest "$1" = -s && echo Darwin || echo arm64\n', { mode: 0o755 }); const r = spawnSync("/bin/sh", ["-s"], { input: stamped(sh, { version: "1.0.0", needs: { node: `>=${oldestOf(real)}`, system: "darwin", chip: "arm64" }, package: { name: "", bytes: 1, sha256: "ab" } }), encoding: "utf8", env: { HOME: dir, PATH: `${dir}:/usr/bin:/bin`, KILN_RELEASES: "http://127.0.0.1:9" } }); assert.equal(/Node \S+ +✓/.test(r.stdout), runs, `${v}\n${r.stdout}${r.stderr}`); } finally { rmSync(dir, { recursive: true, force: true }); } }
});
test("the installer of a release knows its version, its checksum, its size and the Node that it needs", () => { assert.equal(stamped("#!/bin/sh\nversion=\nsum=\nsize=\nneeds=\necho $sum\n", { version: "1.0.0", needs: { node: ">=22.19.0", system: "darwin", chip: "arm64" }, package: { name: "", bytes: 19_400_000, sha256: "ab" } }), "#!/bin/sh\nversion=1.0.0\nsum=ab\nsize=\"19 MB\"\nneeds=22.19.0\necho $sum\n"); });
