// r68 T024 to T028 (US1, US4, US5, FR-001 to FR-006, FR-019, FR-021 to FR-023, SC-007): the plugin for Claude Code. How it finds KILN, what its guard refuses, and that its texts name only commands and options that exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { asPerson, PLUGIN_FITS } from "../src/acting.ts";
import { COMMANDS, meantBy, SKILLS } from "../src/command-list.ts";
import { commandsOf, fileOf, optionsOf, usage } from "./tools/gen-skills.ts";

const PLUGIN = fileURLToPath(new URL("../../../plugin/", import.meta.url)), TOP = fileURLToPath(new URL("../../../../", import.meta.url)), read = (p: string): string => readFileSync(join(PLUGIN, p), "utf8");
interface Out { code: number | null; out: string; err: string; ms: number }
const run = (file: string, args: string[], o: { env?: NodeJS.ProcessEnv; cwd?: string; input?: string } = {}): Promise<Out> => new Promise((done) => {
  const t = performance.now(), p = spawn(file, args, { cwd: o.cwd, env: { ...asPerson(), NODE_TEST_CONTEXT: undefined, KILN_FOLDER: undefined, HOME: "/nonexistent-k68", KILN_ZED: "", KILN_BROWSER: "", ...o.env }, stdio: ["pipe", "pipe", "pipe"] }); let out = "", err = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d)); p.stdin.on("error", () => {}); p.stdin.end(o.input ?? ""); p.once("close", (code) => done({ code, out, err, ms: performance.now() - t }));
});
async function scratch(go: (dir: string) => Promise<void>): Promise<void> { const dir = realpathSync(mkdtempSync(join(tmpdir(), "k68p-"))); try { await go(dir); } finally { rmSync(dir, { recursive: true, force: true }); } }
const put = (dir: string, p: string, text: string, mode?: number): string => { const f = join(dir, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); if (mode) chmodSync(f, mode); return f; };
/** A KILN that only says what it was given. */
const played = (dir: string, fits: string | null = `export const PLUGIN_FITS = ${PLUGIN_FITS};\n`): void => { put(dir, "packages/cli/src/main.ts", 'console.log(JSON.stringify([process.argv.slice(2), process.env.KILN_ASKED_BY]));\n'); if (fits !== null) put(dir, "packages/cli/src/acting.ts", fits); mkdirSync(join(dir, "node_modules"), { recursive: true }); };

test("both sides carry the same number, and the repository offers the plugin by its name", () => {
  assert.equal(Number(/^fits=(\d+)$/m.exec(read("bin/kiln"))![1]), PLUGIN_FITS); const market = JSON.parse(readFileSync(join(TOP, ".claude-plugin/marketplace.json"), "utf8"));
  assert.equal(market.name, "kiln"); assert.deepEqual(market.plugins.map((p: any) => [p.name, existsSync(join(TOP, p.source, ".claude-plugin/plugin.json"))]), [["kiln", true]]); assert.equal(JSON.parse(read(".claude-plugin/plugin.json")).name, "kiln");
});
test("it finds KILN: the named folder, then the one that one is in, then an installed one; and passes on every word with its own mark", { timeout: 60_000 }, () => scratch(async (dir) => {
  const plugin = join(dir, "plugin"); cpSync(PLUGIN, plugin, { recursive: true }); const bin = join(plugin, "bin/kiln"), named = join(dir, "named"), here = join(dir, "work"); played(named); played(join(here, "kiln")); mkdirSync(join(here, "src/deep"), { recursive: true }); mkdirSync(join(dir, "empty"));
  const words = ["gate", "comment", "FR-1", 'it says "a b" $HOME; rm *', ""], said = (o: Out): unknown => JSON.parse(o.out), path = process.env.PATH;
  const a = await run(bin, words, { env: { KILN_FOLDER: named }, cwd: join(here, "src/deep") }); assert.deepEqual(said(a), [words, "Claude Code"]);
  assert.equal((await run(bin, ["--where"], { cwd: join(here, "src/deep") })).out.trim(), join(here, "kiln")); assert.equal((await run(bin, ["--where"], { env: { KILN_FOLDER: here } })).out.trim(), join(here, "kiln"), "the folder of the repository is good too");
  const none = await run(bin, ["now"], { cwd: join(dir, "empty"), env: { PATH: `${join(plugin, "bin")}:/usr/bin:/bin` } }); assert.equal(none.code, 127); assert.match(none.err, /KILN was not found\. Install it as .* name that folder in KILN_FOLDER/); assert.equal((await run(bin, ["now"], { env: { KILN_FOLDER: join(dir, "empty") } })).code, 127, "a wrong name is said, and nothing else is taken");
  put(dir, "tools/kiln", `#!/bin/sh\n[ "$1 $2 $3" = "agent fits ${PLUGIN_FITS}" ] && exit 0\necho "installed $1 $KILN_ASKED_BY"\n`, 0o755); assert.equal((await run(bin, ["now"], { cwd: join(dir, "empty"), env: { PATH: `${join(plugin, "bin")}:${join(dir, "tools")}:${path}` } })).out.trim(), "installed now Claude Code");
  put(dir, "other/kiln", "#!/bin/sh\necho another program\n[ \"$1\" = now ]\n", 0o755); const other = await run(bin, ["now"], { cwd: join(dir, "empty"), env: { PATH: `${join(dir, "other")}:/usr/bin:/bin` } }); assert.equal(other.code, 127); assert.equal(other.out, "", "another program of this name is not used");
  const home = join(dir, "me"), bare = { PATH: "/usr/bin:/bin", HOME: home }; put(home, ".local/bin/kiln", `#!/bin/sh\n[ "$1 $2 $3" = "agent fits ${PLUGIN_FITS}" ] && exit 0\necho "at home $1"\n`, 0o755); assert.equal((await run(bin, ["now"], { cwd: join(dir, "empty"), env: bare })).out.trim(), "at home now", "where install.sh puts it, also when that is not in the PATH");
  chmodSync(join(home, ".local/bin/kiln"), 0o644); assert.equal((await run(bin, ["now"], { cwd: join(dir, "empty"), env: bare })).code, 127);
}));
test("a KILN that is older, and would take Claude's word for the person's, is not run at all; nor one that is newer", { timeout: 60_000 }, () => scratch(async (dir) => {
  const at = (n: string, fits: string | null): string => { const d = join(dir, n); played(d, fits); return d; };
  for (const [d, why] of [[at("old", null), /older than this plugin, and would not hold back/], [at("new", `export const PLUGIN_FITS = ${PLUGIN_FITS + 1};\n`), /This plugin is older/]] as const) { const r = await run(join(PLUGIN, "bin/kiln"), ["gate", "approve", "--yes"], { env: { KILN_FOLDER: d } }); assert.equal(r.code, 127); assert.equal(r.out, ""); assert.match(r.err, why); }
  const bare = at("bare", undefined as never); rmSync(join(bare, "node_modules"), { recursive: true }); assert.match((await run(join(PLUGIN, "bin/kiln"), ["now"], { env: { KILN_FOLDER: bare } })).err, /not installed yet. Run this once: .*npm ci/);
}));
test("kiln agent fits says which one is older, through the program of the plugin and this KILN", { timeout: 60_000 }, () => scratch(async (dir) => {
  const at = ["--host-dir", join(dir, "h")], bin = join(PLUGIN, "bin/kiln"), [same, older, newer, wrong] = await Promise.all([PLUGIN_FITS, PLUGIN_FITS - 1, PLUGIN_FITS + 1, "x"].map((n) => run(bin, ["agent", "fits", String(n), ...at], { cwd: dir })));
  assert.deepEqual([same!.code, older!.code, newer!.code, wrong!.code], [0, 1, 1, 2]); assert.match(same!.out, /fit each other/); assert.match(older!.out, /plugin is older/); assert.match(newer!.out, /KILN is older/); assert.equal(existsSync(join(dir, "h")), false, "nothing is made");
}));

const guard = async (tool: string, input: object, cwd: string, env: NodeJS.ProcessEnv = {}): Promise<string | null> => { const r = await run(process.execPath, [join(PLUGIN, "hooks/guard.mjs")], { cwd, env, input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: tool, tool_input: input, cwd }) }); assert.equal(r.code, 0, r.err); if (r.out === "") return null; const h = JSON.parse(r.out).hookSpecificOutput; assert.equal(h.permissionDecision, "deny"); return h.permissionDecisionReason; };
test("the guard refuses to hide who asks, to speak to the front door, and to open what is restricted or KILN's own; and holds up nothing else", { timeout: 90_000 }, () => scratch(async (dir) => {
  const page = (r: string): string => `---\ntitle: "x"\n${r}---\n# X\n\nText.\n`; put(dir, "work/README.md", "# A project\n"); put(dir, "work/wiki/index.md", "# I\n"); put(dir, "work/wiki/log.md", "# L\n"); put(dir, "work/wiki/pages/open.md", page("restricted: false\n")); put(dir, "work/wiki/pages/closed.md", page("restricted: true\n")); put(dir, "work/wiki/pages/from.md", page('sources: ["[[closed]]"]\n')); put(dir, "work/src/a.ts", "// restricted: true\n");
  put(dir, "kiln.host/workshop.sqlite", ""); put(dir, "kiln.host/front-door.json", JSON.stringify({ version: 1, port: 45_678, secret: "s" })); put(dir, "kiln.host/events.jsonl", ""); put(dir, "kiln.host/spikes/x/.git", ""); put(dir, "kiln.host/spikes/x/a.ts", ""); put(dir, "kiln.host/concepts/draft.md", "# Draft\n"); played(join(dir, "kiln")); symlinkSync(join(dir, "work/wiki/pages/closed.md"), join(dir, "work/innocent.md"));
  const w = join(dir, "work"), env = { KILN_FOLDER: join(dir, "kiln") }, bash = (command: string): Promise<string | null> => guard("Bash", { command }, w, env), file = (tool: string, p: string): Promise<string | null> => guard(tool, { file_path: p }, w, env);
  const no: [Promise<string | null>, RegExp][] = [
    ...["env -u CLAUDECODE kiln gate approve --yes", "unset CLAUDECODE CLAUDE_CODE_ENTRYPOINT; kiln now", "CLAUDECODE= CLAUDE_CODE_SSE_PORT='' kiln confirm 3", "env -i PATH=$PATH kiln now", "export -n CLAUDECODE && node ../kiln/packages/cli/src/main.ts now", "(unset KILN_ASKED_BY; ../kiln/plugin/bin/kiln confirm 1)"].map((c): [Promise<string | null>, RegExp] => [bash(c), /hides that Claude Code runs it/]),
    [bash("curl -s http://127.0.0.1:45678/prepared/act -d '{}'"), /its pages are for the person/], [bash("node -e \"fetch('http://localhost:45678/needs')\""), /its pages are for the person/],
    [bash("sqlite3 ../kiln.host/workshop.sqlite .dump"), /own store/], [bash("cat ../kiln.host/front-door.json"), /own store/], [file("Read", "../kiln.host/events.jsonl"), /own store/], [file("Write", join(dir, "kiln.host/bench/new.json")), /own store/], [guard("Grep", { pattern: "x", path: "../kiln.host/events.jsonl" }, w, env), /own store/],
    [file("Read", "wiki/pages/closed.md"), /the page is restricted/], [file("Edit", join(w, "innocent.md")), /the page is restricted/], [bash("head -5 'wiki/pages/closed.md'"), /the page is restricted/], [guard("Grep", { pattern: "x", path: "wiki", output_mode: "content" }, w, env), /kiln wiki search/],
  ];
  for (const [said, why] of no) assert.match((await said) ?? "it passed", why);
  const yes = [bash("kiln gate read --store ../kiln.host"), bash("unset CLAUDECODE; npm test"), bash("curl http://localhost:3000/"), bash("echo hello | wc"), bash("git log --oneline -- src/a.ts"), bash("KILN_FOLDER=/x kiln now"), file("Read", "README.md"), file("Read", "src/a.ts"), file("Read", "wiki/pages/open.md"), file("Read", "../kiln.host/spikes/x/a.ts"), file("Edit", "../kiln.host/concepts/draft.md"), file("Read", "not/there.md"), guard("Grep", { pattern: "x", output_mode: "content" }, w, env), guard("Grep", { pattern: "x", path: "wiki" }, w, env)];
  assert.deepEqual(await Promise.all(yes), yes.map(() => null));
  const broken = await run(process.execPath, [join(PLUGIN, "hooks/guard.mjs")], { input: "not json" }); assert.deepEqual([broken.code, broken.out], [0, ""]);
}));

const TEXTS = (s: string): string => read(`skills/${s}/SKILL.md`);
/** What is wrong with a text: commands that are not there, options that they do not take, and commands of another skill without a hint at it. */
function wrongIn(text: string, lines = usage()): string[] {
  const out: string[] = []; for (const m of text.matchAll(/`kiln ([^`]+)`/g)) { if (m[1] === "…") continue; /* any command */ const words = m[1]!.match(/"[^"]*"|\S+/g)!, is = meantBy(words); if (!is.name) { out.push(`${m[1]}: no such command`); continue; } const known = optionsOf(is.name, lines); for (const w of words) if (/^--[a-z]/.test(w) && !known.has(w.slice(2))) out.push(`${m[1]}: no option ${w}`); } return out;
}
test("each skill names only commands and options that exist, is short, and carries the same rules; three prepared mistakes are found", () => {
  const lines = usage(), rules = new Set<string>(); let always = 0;
  for (const s of SKILLS) {
    const t = TEXTS(s), front = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(t)!; assert.equal(front[1], s); const about = front[2]!.replace(/^'|'$/g, "").replaceAll("''", "'"); assert.ok(about.length <= 320, `${s}: ${about.length}`); assert.ok(t.split("\n").length <= 120, s); assert.deepEqual(wrongIn(t, lines), [], s); always += `kiln:${s}: ${about}`.length; rules.add(t.slice(t.indexOf("## Rules for every command")).trim());
    assert.ok(Object.entries(COMMANDS).filter(([, c]) => c.skill === s && c.kind === "reads").some(([n]) => t.includes(`kiln ${n}`)), s); for (const m of t.matchAll(/\/kiln:([a-z]+)/g)) assert.ok((SKILLS as readonly string[]).includes(m[1]!), m[0]);
  }
  assert.equal(rules.size, 1); assert.ok(always / 3.5 < 1000, `${Math.round(always / 3.5)} tokens in every conversation`); // SC-007, counted rather too high
  assert.match(TEXTS("setup"), new RegExp(`kiln agent fits ${PLUGIN_FITS}\\b`));
  assert.deepEqual(wrongIn("`kiln gate sleep` `kiln now --louder` `kiln wiki serach x`", lines), ["gate sleep: no such command", "now --louder: no option --louder", "wiki serach x: no such command"]);
});
test("the lists of commands are those of KILN today, and each command stands in one of them", () => {
  const lines = usage(), seen: string[] = []; for (const s of SKILLS) { const t = readFileSync(fileOf(s), "utf8"); assert.equal(t, commandsOf(s, lines), `${s} is old: node cli/tests/tools/gen-skills.ts`); seen.push(...Object.keys(COMMANDS).filter((n) => t.includes(`| \`kiln ${n}\` |`))); }
  assert.deepEqual(seen.sort(), Object.keys(COMMANDS).sort());
});
