// r32 (FR-030, FR-016): a person's whole way with KILN, played: from an empty home over setup and twelve gates to the merge, by the commands that a person types. The program is the one that is named; the models, GitHub and the person are played.
import { spawn, type ChildProcess } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { playOllama, type PlayedOllama } from "./played-models.ts";
import { playGh } from "../packages/workshop/tests/support/gh.ts";
import { DECISIONS, story, type Decision } from "./story/words.ts";
import { BEFORE, FEATURE, GOAL } from "./story/shop.ts";
import type { Play } from "./story/booking.ts";

export interface Said { code: number | null; out: string; err: string }
export interface Room { root: string; home: string; repo: string; env: NodeJS.ProcessEnv; ollama: PlayedOllama; kiln(...args: string[]): Promise<Said>; /** Fails with everything it said when the command did not end well. */ must(...args: string[]): Promise<string>; owner(): Promise<ChildProcess>; close(): Promise<void> }
/** What is played when nothing else is named: the story of the demo. */
const DEMO: Play = { goal: GOAL, feature: FEATURE, before: BEFORE, script: story, decisions: DECISIONS };
export const TEST = "node --test tests/";
const put = (root: string, files: Record<string, string>): void => { for (const [p, text] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), text); } };

/** An account of its own in `root`, with a project, a stand-in for GitHub and one for Ollama. `program`: the command `kiln` that is tried. `agents`: the folder with the texts of the roles that it brings. */
export async function room(root: string, program: readonly string[], agents: string, o: { env?: Record<string, string>; /** Before each answer of a model. */ asked?: () => void; play?: Play } = {}): Promise<Room> {
  if (program.some((p) => p.startsWith(join(import.meta.dirname, "../packages")))) throw new Error("KILN from its source folder uses the settings of this repository and not the home of the room. Give a copy of it: `programAt`");
  const home = join(root, "home"), repo = join(root, "tea-shop"), remote = join(root, "remote.git"), bin = join(root, "bin"); mkdirSync(home, { recursive: true }); mkdirSync(repo);
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Mara\n\temail = mara@example.invalid\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n");
  const env: NodeJS.ProcessEnv = { PATH: `${bin}:${process.env.PATH}`, HOME: home, TMPDIR: process.env.TMPDIR, LANG: "en_US.UTF-8", USER: "mara", KILN_ZED: "", KILN_BROWSER: "", GIT_TERMINAL_PROMPT: "0", ...(process.env.UV_CACHE_DIR ? { UV_CACHE_DIR: process.env.UV_CACHE_DIR } : {}), ...o.env }; // nothing else of the account that runs this
  const ollama = await playOllama(agents, (o.play ?? DEMO).script, o.asked ? { asked: o.asked } : {}), git = (...a: string[]): string => execFileSync("git", a, { cwd: repo, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); ollama.bin(bin); env.KILN_OLLAMA_PORT = String(ollama.port); playGh(root, remote).set((s) => Object.assign(s, { at: "example/tea-shop", next: 11, me: "mara", now: new Date().toISOString() }));
  put(repo, (o.play ?? DEMO).before); git("init", "-q"); git("add", "-A"); git("commit", "-qm", "The page of the tea shop"); execFileSync("git", ["clone", "-q", "--bare", repo, remote], { env });
  const ssh = join(bin, "played-ssh"); writeFileSync(ssh, `#!/bin/sh\nfor x; do last="$x"; done\nexec \${last%% *} '${remote}'\n`); chmodSync(ssh, 0o755); git("config", "core.sshCommand", ssh); git("remote", "add", "origin", "git@github.com:example/tea-shop.git"); git("fetch", "-q", "origin"); git("branch", "-q", "--set-upstream-to=origin/main", "main");
  const started: ChildProcess[] = [], run = (args: string[]): ChildProcess => { const p = spawn(program[0]!, [...program.slice(1), ...args], { cwd: repo, env, stdio: ["ignore", "pipe", "pipe"] }); started.push(p); p.once("exit", () => started.splice(started.indexOf(p), 1)); return p; };
  const kiln = (...args: string[]): Promise<Said> => new Promise((yes, no) => { const p = run(args); let out = "", err = ""; p.stdout!.setEncoding("utf8").on("data", (d: string) => { out += d; }); p.stderr!.setEncoding("utf8").on("data", (d: string) => { err += d; }); p.once("error", no); p.once("close", (code) => yes({ code, out, err })); });
  return {
    root, home, repo, env, ollama, kiln,
    async must(...args) { const r = await kiln(...args); if (r.code !== 0) throw new Error(`kiln ${args.join(" ")} ended with ${r.code}\n${r.out}${r.err}`); return r.out; },
    owner: () => new Promise((yes, no) => { const p = run(["owner"]); let said = ""; const more = (d: Buffer): void => { said += d; if (/^ready$/m.test(said)) yes(p); }; p.stdout!.on("data", more); p.stderr!.on("data", more); p.once("exit", (c) => no(new Error(`kiln owner ended with ${c}\n${said}`))); }),
    async close() { for (const p of [...started]) { const gone = new Promise((r) => p.once("exit", r)); p.kill("SIGTERM"); const late = setTimeout(() => p.kill("SIGKILL"), 10_000); await gone; clearTimeout(late); } await ollama.close(); },
  };
}
export async function setUp(r: Room, play: Play = DEMO): Promise<void> {
  const said = await r.must("init", "--no-browser", "--workshop-name", "Mara's workshop", "--owner", "Mara", "--repo-source-kind", "local-clone", "--repo-source-path", r.repo, "--factory-name", "tea-shop", "--speckit-add-approve", "true", "--constitution-approve", "true", "--goal", play.goal);
  if (!/setup complete/.test(said)) throw new Error(`setup did not end:\n${said}`); await r.must("factory", "spec-kit", "--to-main", "--yes");
}
interface Now { factories: { features: { gate: { gateId: string } | null; track: { is: string } | null; why: string | null }[] }[] }
/** The gate `key`, once it waits with a decision that has not been made. A feature that stands still ends the wait at once. */
export async function waitsAt(r: Room, key: string, done: ReadonlySet<string>, ms = 45_000): Promise<string> {
  let last = ""; for (const end = Date.now() + ms; Date.now() < end; await new Promise((y) => setTimeout(y, 150))) { last = await r.must("now", "--json"); const f = (JSON.parse(last) as Now).factories[0]?.features[0], id = f?.gate?.gateId; if (id && !done.has(id)) { if (id.split(":")[2] === key) return id; break; } if (f?.why) break; }
  throw new Error(`the gate ${key} did not come:\n${await r.must("now")}`);
}
async function decide(r: Room, d: Decision, gate: string): Promise<void> {
  for (const [i, a] of (d.answers ?? []).entries()) await r.must("gate", "answer", `Q${i + 1}`, a); for (const [part, text] of d.comments ?? []) await r.must("gate", "comment", part, text);
  if (d.gate === "5-checkpoint") await r.must("gate", "commands", "--allow", TEST, "--yes");
  await r.must("gate", d.move, "--gate", gate, "--yes", ...(d.note ? ["--note", d.note] : []), ...(d.looked ? ["--looked", d.looked] : []));
}
/** Everything after setup, up to a merged pull request. `before` runs before each decision. */
export async function walk(r: Room, before: (gate: string, n: number) => void | Promise<void> = () => {}, play: Play = DEMO): Promise<void> {
  const text = await r.must("now"), [, store, first] = /kiln gate brief --store (\S+) --gate (\S+)/.exec(text) ?? []; if (!store || !first) throw new Error(`no Roadmap gate waits:\n${text}`);
  const brief = await r.must("gate", "brief", "--store", store, "--gate", first), of = (what: RegExp): string => { const m = what.exec(brief); if (!m) throw new Error(`the brief has no ${what}:\n${brief}`); return m[1]!; };
  await before("gate0", 0); await r.must("gate", "move", "--store", store, "--gate", first, "--key", "begin", "--kind", "approve", "--by", "human@Mara", "--brief-ref", of(/^brief-ref: (\S+)/m), "--state-version", of(/^state-version: (\S+)/m), "--begin", of(new RegExp(`${play.feature}[^(]*\\(([0-9a-f-]{36})\\)`)), "--shows", "yes", "--limit", "5");
  const done = new Set<string>(); for (const [i, d] of play.decisions.entries()) { const at = await waitsAt(r, d.gate, done).catch((e: Error) => { throw new Error(`decision ${i + 1}: ${e.message}`); }); await before(d.gate, i + 1); await decide(r, d, at); done.add(at); }
  let last: Said = { code: null, out: "", err: "" }; for (const end = Date.now() + 45_000; Date.now() < end && last.code !== 0; await new Promise((y) => setTimeout(y, 300))) last = await r.kiln("feature", "merge", "--way", "merge", "--yes"); // the pull request is opened first
  if (last.code !== 0) throw new Error(`it was not merged:\n${last.out}${last.err}\n${await r.must("now")}`);
}
export const files = (r: Room, ref: string): string[] => execFileSync("git", ["--git-dir", join(r.root, "remote.git"), "ls-tree", "-r", "--name-only", ref], { encoding: "utf8" }).trim().split("\n");
export const kept = (path: string): string | null => (existsSync(path) ? readFileSync(path, "utf8") : null);
