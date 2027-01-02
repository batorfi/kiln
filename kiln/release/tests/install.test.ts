// r32 T007, T009 (FR-001 to FR-004, FR-006): the line that gets KILN, on an empty account, against releases that are played on this machine.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launcher } from "../../packages/cli/src/settled.ts";
import { releaseAt, removed, stateOf } from "./support/installed.ts";
import { kiln, person, run, wrote } from "./support/person.ts";
import { playReleases } from "./support/played-releases.ts";

const dir = mkdtempSync(join(realpathSync(tmpdir()), "k32in-")), shop = join(dir, "shop"), [one, two] = await Promise.all([releaseAt(shop, "1.0.0"), releaseAt(shop, "1.1.0")]), web = await playReleases(shop, "1.0.0"), line = readFileSync(join(one.folder, "install.sh"), "utf8"), me = () => person(dir, web);
after(async () => { await web.close(); removed(dir); });

test("one line: it says what it puts where, and then `kiln` works from every folder", async () => {
  const p = me(), r = await run(p, [], line); assert.equal(r.code, 0, r.out + r.err); assert.equal(r.err, "");
  assert.match(r.out, /^KILN 1\.0\.0 for this Mac, \d+ MB, from github\.com\/batorfi\/kiln\n  the program   ~\/\.local\/share\/kiln\/1\.0\.0\n  the command   ~\/\.local\/bin\/kiln\n  one line      ~\/\.zshrc, so that kiln works from every folder\n  Nothing else is written\. No password is needed\.\n/); assert.match(r.out, /\nNode \d+\.[\d.]+ +✓\nSpec Kit +✓\nFetched, and it is what was published  ✓\nKILN 1\.0\.0 is installed\.\n  kiln init/);
  assert.match(r.out, /Open a new terminal window\. From then on kiln works in every folder\.\nTo use it in this window too, type:\n  export PATH="\$HOME\/\.local\/bin:\$PATH"/); assert.deepEqual(wrote(p), [".local", ".zshrc"], "nothing beside what it named"); assert.deepEqual(readdirSync(p.root).sort(), ["1.0.0", "current", "kiln"]); assert.deepEqual(readdirSync(join(p.home, ".local")).sort(), ["bin", "share"]);
  assert.equal(readlinkSync(join(p.root, "current")), "1.0.0"); assert.equal(readFileSync(p.kiln, "utf8"), launcher(p.root)); assert.equal(spawnSync("/usr/bin/touch", [join(p.root, "1.0.0/x")]).status, 1, "nobody writes into the program");
  const c = kiln(p, "check"); assert.equal(c.status, 0, c.stdout + c.stderr); assert.match(c.stdout, /There is no workshop yet\. Set yours up with: kiln init/); assert.equal(c.stderr, "");
  const v = kiln(p, "--version"); assert.match(v.stdout, /^kiln 1\.0\.0 \([0-9a-f]{7}, installed\)\n$/); assert.deepEqual(wrote(p), [".local", ".zshrc"], "asking for the version sets nothing up");
  // r32 T022: the plugin of Claude Code finds it, also when its folder is not in the PATH
  const plugin = join(p.home, "..", "plugin of 1.0.0"); cpSync(join(import.meta.dirname, "../../plugin"), plugin, { recursive: true }); const asked = (...a: string[]) => spawnSync(join(plugin, "bin/kiln"), a, { env: p.env, cwd: p.home, encoding: "utf8" });
  assert.equal(asked("--where").stdout.trim(), p.kiln); const by = asked("--version"); assert.equal(by.status, 0, by.stderr); assert.equal(by.stdout, v.stdout);
});
test("a checksum that is not the published one, a file that came in part, no answer: each is said, and nothing is there", async () => {
  const bad = join(shop, "1.0.0-rc.9"); mkdirSync(bad, { recursive: true }); cpSync(two.file, join(bad, "kiln-1.0.0-rc.9.tgz")); const script = readFileSync(join(one.folder, "install.sh"), "utf8").replace("version=1.0.0", "version=1.0.0-rc.9");
  const p = me(), r = await run(p, [], script); assert.equal(r.code, 1); assert.match(r.err, /^The file is not the one that was published\. Nothing was installed\.\nExpected [0-9a-f]{64}\n     got [0-9a-f]{64}\nTry again later/); assert.equal(existsSync(p.kiln), false); assert.deepEqual(readdirSync(p.root), []);
  const q = me(), gone = await run(q, ["--to", "9.9.9"], line); assert.equal(gone.code, 1); assert.match(gone.err, /KILN 9\.9\.9 could not be fetched\. Nothing was installed/); assert.deepEqual(wrote(q), []);
});
test("what is missing is named with the line that gets it, and only without Node it stops", async () => {
  const p = me(); rmSync(join(p.tools, "specify")); const r = await run(p, [], line); assert.equal(r.code, 0, r.err); assert.match(r.out, /Spec Kit +missing\. Get it with: +uv tool install specify-cli/);
  const q = me(); q.play("xcode-select", "exit 2"); const g = await run(q, [], line); assert.equal(g.code, 0); assert.match(g.out, /git +missing\. Get it with: +xcode-select --install/);
  const old = me(); old.play("node", "echo 22.18.9"); const o = await run(old, [], line); assert.equal(o.code, 1); assert.match(o.out, /Node 22\.18\.9 +is too old\. KILN needs 22\.19\.0 or newer/); assert.deepEqual(wrote(old), []);
  const none = me(); rmSync(join(none.tools, "node")); const m = await run(none, [], line); assert.equal(m.code, 1); assert.match(m.out, /Node +missing/); assert.deepEqual(wrote(none), []);
});
test("another system, a `kiln` of somebody else and the installer of the source: nothing is installed, and it says why", async () => {
  for (const [s, m, says] of [["Linux", "x86_64", "This is Linux on x86_64"], ["Darwin", "x86_64", "This is a Mac on x86_64"]] as const) { const p = me(); p.play("uname", `[ "$1" = -s ] && echo ${s} || echo ${m}`); p.play("sysctl", "echo 0"); const r = await run(p, [], line); assert.equal(r.code, 1); assert.match(r.err, new RegExp(`KILN is tried on Macs with Apple silicon only\\. ${says}\\. Nothing was installed`)); assert.deepEqual(wrote(p), []); }
  const t = me(); t.play("uname", '[ "$1" = -s ] && echo Darwin || echo x86_64'); t.play("sysctl", "echo 1"); assert.equal((await run(t, [], line)).code, 0, "a translated terminal on Apple silicon");
  const own = me(); mkdirSync(own.bin, { recursive: true }); writeFileSync(own.kiln, "#!/bin/sh\necho pottery\n"); const r = await run(own, [], line); assert.equal(r.code, 1); assert.match(r.err, /is there already, and it is not from KILN/); assert.equal(readFileSync(own.kiln, "utf8"), "#!/bin/sh\necho pottery\n"); assert.equal(existsSync(own.root), false);
  const source = await run(me(), [], readFileSync(join(import.meta.dirname, "../install.sh"), "utf8")); assert.equal(source.code, 1); assert.match(source.err, /Take the one of a release/);
});
test("from a file without the net, another version by its number, and the same one again", async () => {
  const p = me(), before = web.asked.length, r = await run(p, ["--file", one.file], line); assert.equal(r.code, 0, r.err); assert.equal(web.asked.length, before, "nothing was asked"); const first = await stateOf(join(p.root, "1.0.0"));
  const up = await run(p, ["--to", "1.1.0"], line); assert.equal(up.code, 0, up.err); assert.match(up.out, /KILN 1\.1\.0 is installed/); assert.equal(readlinkSync(join(p.root, "current")), "1.1.0"); assert.equal(readFileSync(join(p.root, "before"), "utf8"), "1.0.0\n"); assert.deepEqual(await stateOf(join(p.root, "1.0.0")), first);
  chmodSync(join(p.root, "1.1.0/LICENSE"), 0o644); writeFileSync(join(p.root, "1.1.0/LICENSE"), "broken"); assert.equal((await run(p, ["--to", "v1.1.0"], line)).code, 0); assert.notEqual(readFileSync(join(p.root, "1.1.0/LICENSE"), "utf8"), "broken", "a damaged one is put right"); assert.equal(readFileSync(join(p.root, "before"), "utf8"), "1.0.0\n");
});
test("a variable cannot lead the installer to another place than GitHub, only to this machine", async () => {
  const p = person(dir, web), fake = join(p.tools, "asked"); p.play("curl", `echo "$@" >> '${fake.replaceAll("'", "'\\''")}'; exit 7`); p.env.KILN_RELEASES = "https://example.com/releases"; const r = await run(p, [], line); assert.equal(r.code, 1); const asked = readFileSync(fake, "utf8"); assert.match(asked, /https:\/\/github\.com\/batorfi\/kiln\/releases\/download\//); assert.doesNotMatch(asked, /example\.com/);
});
/** What the terminals of this machine do with it: a new window, in another folder, and only the name of the command. */
const opened = (p: ReturnType<typeof me>, shell: string, args: string[], cwd: string) => spawnSync(shell, args, { cwd, encoding: "utf8", env: { HOME: p.home, PATH: `${p.tools}:/usr/bin:/bin`, TMPDIR: process.env.TMPDIR, TERM: "dumb", SHELL: shell } });
test("in a new window of the terminal `kiln` works from every folder, in zsh and in bash, and what stood in the settings stays", async () => {
  for (const [shell, file, args] of [["/bin/zsh", ".zshrc", ["-ic"]], ["/bin/zsh", ".zshrc", ["-ilc"]], ["/bin/bash", ".bash_profile", ["-lc"]], ["/bin/bash", ".profile", ["-lc"]]] as const) {
    const p = me(), rc = join(p.home, file), mine = "# mine\nexport MINE='a \"b\" $c'"; p.env.SHELL = shell; writeFileSync(rc, mine); assert.notEqual(opened(p, shell, [...args, "kiln --version"], "/").status, 0, "not before"); // no new line at its end
    const r = await run(p, [], line); assert.equal(r.code, 0, r.err); assert.ok(r.out.includes(`one line      ~/${file}, so that`), r.out); const now = readFileSync(rc, "utf8"); assert.ok(now.startsWith(`${mine}\n`)); assert.equal(now.split("\n").length, 4);
    for (const at of ["/", p.home, join(p.home, ".local/share")]) { const w = opened(p, shell, [...args, "kiln --version"], at); assert.match(w.stdout, /kiln 1\.0\.0 /, `${shell} ${args[0]} in ${at}: ${w.stderr}`); }
    assert.equal((await run(p, [], line)).code, 0); assert.equal(readFileSync(rc, "utf8"), now, "never twice"); assert.equal(kiln(p, "uninstall", "--yes").status, 0); assert.equal(readFileSync(rc, "utf8"), `${mine}\n`);
  }
});
test("the settings of fish get a file of their own; where the folder is known nothing is written; a link stays a link; a closed file is left, and the line is shown", async () => {
  const f = me(), own = join(f.home, ".config/fish/conf.d/kiln.fish"); f.env.SHELL = "/opt/homebrew/bin/fish"; assert.equal((await run(f, [], line)).code, 0); assert.match(readFileSync(own, "utf8"), /^fish_add_path --path "\$HOME\/\.local\/bin" # KILN/); kiln(f, "uninstall", "--yes"); assert.equal(existsSync(own), false);
  const k = me(); k.env.PATH = `${k.bin}:${k.env.PATH}`; const r = await run(k, [], line); assert.equal(r.code, 0); assert.doesNotMatch(r.out, /one line|new terminal window/); assert.deepEqual(wrote(k), [".local"]);
  const l = me(), kept = join(l.home, "dotfiles"); mkdirSync(kept); writeFileSync(join(kept, "zshrc"), "# mine\n"); symlinkSync(join(kept, "zshrc"), join(l.home, ".zshrc")); await run(l, [], line); assert.equal(readlinkSync(join(l.home, ".zshrc")), join(kept, "zshrc")); assert.match(readFileSync(join(kept, "zshrc"), "utf8"), /^# mine\nexport PATH=/);
  const c = me(), shut = join(c.home, ".zshrc"); writeFileSync(shut, "# mine\n"); chmodSync(shut, 0o444); const s = await run(c, [], line); assert.equal(s.code, 0); assert.match(s.out, /Put this line at the end of ~\/\.zshrc/); assert.equal(readFileSync(shut, "utf8"), "# mine\n");
});
test("another program in the same folder still needs the line: it stays when KILN goes", async () => {
  const p = me(); await run(p, [], line); writeFileSync(join(p.bin, "uv"), "theirs"); kiln(p, "uninstall", "--yes"); assert.match(readFileSync(join(p.home, ".zshrc"), "utf8"), /\.local\/bin/);
});
