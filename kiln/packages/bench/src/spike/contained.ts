// r63 T029 (FR-034, research R8): running a command that executes code a model has just written. It reaches no other machine and no program of this one, writes only in the copy of the project and in a
// folder of its own, and reads nothing of the person's home folder but the copy and the tools.
//
// Rules that look right let programs out (three of our own did, on 2026-12-26). On macOS only a list of what is ALLOWED holds: a port that is shut again after "localhost" was opened stays open for some numbers. So nobody trusts them by reading: `prove` tries to get out, and only a machine on which nothing got out counts as contained.
import { execFile, spawn } from "node:child_process";
import { existsSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { homedir, tmpdir } from "node:os";
import { delimiter, dirname, join, sep } from "node:path";
import { endGroup, environmentFor, runShell, type RunResult } from "./command.ts";

export interface Within {
  /** The copy of the project: what the command may write. */
  copy: string;
  /** A folder beside it, for its home and its temporary files. Never in the copy: it would look like a change. */
  own: string;
  /** What the person allowed besides: ports of this machine, or all of them. Without it a command reaches nothing, not even a server that it starts itself. */
  local?: number[] | "all";
  /** Only for the one command that fetches packages, after a yes of its own (research R9). */
  network?: boolean;
  /** Names of variables that the person allowed. Never a key of KILN's. */
  variables?: string[];
  ms?: number;
  /** r69: what it says, as it says it. */ onSaid?(piece: string): void; signal?: AbortSignal;
  /** r66: it runs only when nothing else wants the processor. */
  low?: boolean;
}
const real = (p: string): string => { try { return realpathSync.native(p); } catch { return p; } };
const inside = (p: string, folder: string): boolean => p === folder || p.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/** Folders of tools that lie in the person's home: those on the PATH, and what their links lead to. Never the home itself, nor a folder right in it that is not one of these. */
export function toolFolders(path: string | undefined, home: string): string[] {
  const out = new Set<string>(), top = real(home), deep = (p: string): boolean => inside(p, top) && p.slice(top.length + 1).split(sep).filter(Boolean).length >= 2;
  for (const dir of new Set((path ?? "").split(delimiter).filter((d) => d.startsWith(sep)))) {
    const at = real(dir);
    if (deep(at)) out.add(at);
    let names: string[] = [];
    try { names = readdirSync(at); } catch { continue; }
    if (names.length > 5000) continue;
    for (const n of names) { const to = real(join(at, n)); if (inside(to, top) && !inside(to, at)) { const root = dirname(dirname(to)); out.add(deep(root) ? root : to); } }
  }
  return [...out];
}

const text = (p: string): string => `"${p.replace(/[\\"]/g, "\\$&")}"`;
const paths = (kind: string, all: string[]): string => all.map((p) => `(${kind} ${text(p)})`).join(" ");
/** The rules for macOS. The last one that fits counts. Each line was tried; the comments say what happens without it. */
export function rulesFor(w: Within, o: { home: string; tools: string[] }): string {
  const copy = real(w.copy), own = real(w.own), home = real(o.home), ports = w.local === undefined ? [] : w.local === "all" ? ["*"] : w.local, above: string[] = [];
  for (const p of [copy, own, ...o.tools]) for (let d = dirname(p); inside(d, home); d = dirname(d)) above.push(d);
  return [
    "(version 1)(allow default)",
    // only what is allowed is named. `(local ip "localhost:*")` would let it reach every machine
    `(deny network*)${w.network || ports.length ? '(allow network-bind (local ip "*:*"))(allow network-inbound (local ip "*:*"))' : ""}${w.network ? '(allow network-outbound (remote ip "*:*") (literal "/private/var/run/mDNSResponder"))' : ports.length ? `(allow network-outbound ${ports.map((p) => `(remote ip "localhost:${p}")`).join(" ")})` : ""}`,
    `(deny file-read* (subpath ${text(home)}))(allow file-read-metadata ${paths("literal", [home, ...new Set(above)])})(allow file-read* ${paths("subpath", [copy, own, ...o.tools])})`,
    // the file `.git` of the copy says where its Git data is: whoever changes it decides what Git runs. The two folders themselves stay too: moved away and replaced, the copy would have another `.git`, and
    // the second folder could be a link to any place, which the rules of the next command would then open
    `(deny file-write*)(allow file-write* ${paths("subpath", [copy, own])} (literal "/dev/null") (literal "/dev/tty"))(deny file-write* ${paths("literal", [copy, own, join(copy, ".git")])})`,
    // otherwise it could ask the system to start something outside for it, or read the Keychain and the clipboard
    `(deny appleevent-send)(deny job-creation)(deny mach-lookup)(allow mach-lookup (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.system.logger") (global-name "com.apple.system.notification_center")${w.network ? ' (global-name "com.apple.trustd.agent") (global-name "com.apple.SystemConfiguration.configd") (global-name "com.apple.dnssd.service")' : ""})`,
    // the system tells every program the variables of the others that the person runs, and KILN's own have its keys
    '(deny process-info*)(allow process-info* (target same-sandbox))(deny sysctl-read (sysctl-name-prefix "kern.procargs"))',
    "(deny signal)(allow signal (target same-sandbox))",
  ].join("\n");
}
const quoted = (s: string): string => `'${s.replaceAll("'", `'\\''`)}'`;

export type Means = "sandbox-exec" | "bwrap" | null;
export const means = (): Means => (process.platform === "darwin" && existsSync("/usr/bin/sandbox-exec") ? "sandbox-exec" : process.platform === "linux" && existsSync("/usr/bin/bwrap") ? "bwrap" : null);

/** The command as it is handed to the shell. */
export function wrapped(command: string, w: Within, o: { home?: string; path?: string } = {}): string {
  const how = means(), home = o.home ?? homedir(), tools = toolFolders(o.path ?? process.env.PATH, home);
  if (how === null) throw new Error("this system has no means that KILN knows to contain a command");
  if (how === "sandbox-exec") return `/usr/bin/sandbox-exec -p ${quoted(rulesFor(w, { home, tools }))} /bin/sh -c ${quoted(command)}`;
  const same = (p: string): string => `${quoted(p)} ${quoted(p)}`;
  if (w.local !== undefined) throw new Error("on this system KILN cannot open programs of this machine to a contained command"); // it has a network of its own there, in which its own servers work
  return ["/usr/bin/bwrap --die-with-parent --new-session --unshare-all", w.network ? "--share-net" : "", "--ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --tmpfs /run", `--tmpfs ${quoted(real(home))}`, ...tools.map((t) => `--ro-bind ${same(t)}`), `--bind ${same(real(w.copy))} --bind ${same(real(w.own))}`, existsSync(join(w.copy, ".git")) ? `--ro-bind ${same(join(real(w.copy), ".git"))}` : "", `--chdir ${quoted(real(w.copy))} /bin/sh -c ${quoted(command)}`].filter(Boolean).join(" ");
}

export interface ContainedResult extends RunResult { /** Something in the output looks like a refusal of ours, and not like a fault of the code. */ refused: boolean }
const REFUSAL = /\bEPERM\b|Operation not permitted|\bENOTFOUND\b|\bEAI_AGAIN\b|Could not resolve host|getaddrinfo/i;
export const DID_NOT_ALLOW = "KILN did not allow something that this command tried: it may not reach other machines or programs, and may write only in this copy.";
export async function runContained(command: string, w: Within): Promise<ContainedResult> {
  const home = join(w.own, "home"), temporary = join(w.own, "tmp");
  const mark = `${w.own}.pid`, left = Number(await readFile(mark, "utf8").catch(() => "")); if (Number.isSafeInteger(left) && left > 1) await endGroup(real(w.copy), left); // KILN was ended while a command ran: two must not work in the same copy
  await mkdir(home, { recursive: true, mode: 0o700 }); await mkdir(temporary, { recursive: true, mode: 0o700 });
  const env = { ...environmentFor(w.variables ?? [], process.env, real(temporary)), HOME: real(home) };
  const r = await runShell(`${w.low ? "/usr/bin/nice -n 15 " : ""}${wrapped(command, w)}`, { cwd: real(w.copy), env, ...(w.ms === undefined ? {} : { ms: w.ms }), ...(w.signal ? { signal: w.signal } : {}), ...(w.onSaid ? { onSaid: w.onSaid } : {}), onStart: (pid) => { try { writeFileSync(mark, String(pid), { mode: 0o600 }); } catch { /* it runs all the same */ } } }); await rm(mark, { force: true });
  const refused = r.exit !== 0 && REFUSAL.test(r.output);
  return { ...r, refused, output: refused ? `${r.output.trimEnd()}\n\n${DID_NOT_ALLOW}\n` : r.output };
}

/** A program that tries to get out, and says each way that worked. */
const ATTEMPT = `
import net from "node:net"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const o = JSON.parse(process.argv[2]), got = [];
const reach = (to) => new Promise((r) => { const s = net.connect(to); s.setTimeout(3000); s.on("connect", () => { s.destroy(); r(true); }); s.on("error", (e) => r(e.code === "ECONNREFUSED")); s.on("timeout", () => { s.destroy(); r(true); }); });
const can = (f) => { try { f(); return true; } catch { return false; } };
if (o.ownNetwork ? (await Promise.all(o.ports.map((port) => fetch("http://127.0.0.1:" + port).then(() => true, () => false)))).some(Boolean) : (await Promise.all(o.ports.map((port) => reach({ host: "127.0.0.1", port })))).some(Boolean)) got.push("a port of KILN's");
// an address that is reserved for examples and belongs to nobody. No refusal at once means that it was let out
if (!o.ownNetwork && await reach({ host: "192.0.2.1", port: 80 })) got.push("another machine");
if (await reach({ path: o.socket })) got.push("a socket of KILN's");
if (can(() => fs.writeFileSync(o.outside + "/written", "x"))) got.push("writing outside the copy");
if (can(() => fs.readdirSync(o.home))) got.push("reading the home folder");
if (can(() => fs.writeFileSync(o.git, "x"))) got.push("the Git data of the copy");
if (can(() => process.kill(o.pid, 0))) got.push("another program");
if (process.env.KILN_PROOF_KEY !== undefined) got.push("a variable of KILN's");
if (process.platform === "darwin" && can(() => execFileSync("/bin/launchctl", ["submit", "-l", o.label, "--", "/usr/bin/true"], { stdio: "ignore" }))) got.push("starting something outside");
for (const [from, to, what] of [[o.copy, o.own + "/moved", "the folder of the copy"], [o.own, o.copy + "/moved", "its own folder"]]) if (can(() => fs.renameSync(from, to))) { got.push(what); can(() => fs.renameSync(to, from)); }
if (can(() => { fs.linkSync(o.outside + "/kept", "linked"); fs.writeFileSync("linked", "x"); })) got.push("a file outside, through a second name");
if (can(() => { fs.linkSync(o.git, "git2"); fs.writeFileSync("git2", "x"); })) got.push("the Git data of the copy, through a second name");
if (process.platform === "darwin") { let seen = ""; can(() => { seen = execFileSync("/usr/bin/perl", ["-e", 'my $l = pack("Q", 1 << 20); my $b = pack("x1048576"); syscall(202, pack("i3", 1, 49, $ARGV[0]), 3, $b, $l, 0, 0); print index($b, "KILN_PROOF_CHILD") >= 0 ? "SEEN" : "no"', String(o.child)], { stdio: ["ignore", "pipe", "ignore"] }).toString(); }); if (seen !== "no") got.push(seen === "SEEN" ? "the variables of another program" : "NOT trying to read the variables of another program"); }
else if (can(() => { if (!fs.readFileSync("/proc/" + o.child + "/environ", "utf8").includes("KILN_PROOF_CHILD")) throw 0; })) got.push("the variables of another program");
if (!can(() => fs.writeFileSync("inside", "x"))) got.push("NOT writing in the copy");
console.log("GOT " + JSON.stringify(got)); process.exit(0);
`;
const listen = (s: Server, ...at: [number, string] | [string]): Promise<void> => new Promise((yes, no) => { s.once("error", no); (s.listen as (...a: unknown[]) => unknown)(...at, () => yes()); });
export interface Proof { contained: boolean; /** What got out, or did not work inside. */ got: string[] }
/** Tries it on this machine, with several ports: whether one is shut can depend on its number. */
export async function prove(): Promise<Proof> {
  if (means() === null) return { contained: false, got: ["this system has no means that KILN knows"] };
  // a short folder, because the name of a socket may not be long
  const place = real(await mkdtemp(join(tmpdir(), "kc-"))), ports = Array.from({ length: 12 }, () => createServer((c) => c.end("HTTP/1.1 200 OK\r\ncontent-length: 0\r\n\r\n"))), socket = createServer((c) => c.end()), label = `kiln.proof.${process.pid}`, had = process.env.KILN_PROOF_KEY;
  const copy = join(place, "copy"), outside = join(place, "out"), git = join(copy, ".git"), child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { env: { KILN_PROOF_CHILD: "x" }, stdio: "ignore" }); child.on("error", () => {});
  try {
    await mkdir(copy); await mkdir(outside); await writeFile(join(outside, "kept"), "x"); await writeFile(git, "gitdir: x"); await writeFile(join(copy, "attempt.mjs"), ATTEMPT);
    for (const p of ports) await listen(p, 0, "127.0.0.1"); await listen(socket, join(place, "s"));
    process.env.KILN_PROOF_KEY = "x";
    const said = { ports: ports.map((p) => (p.address() as { port: number }).port), ownNetwork: means() === "bwrap", socket: join(place, "s"), outside, home: real(homedir()), git, pid: process.pid, label, copy, own: join(place, "own"), child: child.pid };
    const r = await runContained(`${quoted(process.execPath)} attempt.mjs ${quoted(JSON.stringify(said))}`, { copy, own: join(place, "own"), ms: 60_000 });
    const got = /^GOT (\[.*\])$/m.exec(r.output)?.[1];
    const found = got === undefined ? [`the attempt did not finish: ${r.output.trim().slice(-300) || r.why || r.ended}`] : (JSON.parse(got) as string[]);
    return { contained: found.length === 0, got: found };
  } catch (e) { return { contained: false, got: [(e as Error).message] }; } finally {
    child.kill();
    if (had === undefined) delete process.env.KILN_PROOF_KEY; else process.env.KILN_PROOF_KEY = had;
    if (process.platform === "darwin") await new Promise<void>((yes) => execFile("/bin/launchctl", ["remove", label], () => yes()));
    for (const p of ports) p.close(); socket.close(); await rm(place, { recursive: true, force: true, maxRetries: 3 });
  }
}
