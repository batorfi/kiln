// r35 T007, T014 (FR-008, FR-009, research.md R4): running one command as the person: with a shell, in one folder, with a limit on time and output. `explore` runs a repository's own tests through it too.
//
// This is not a sandbox, and KILN says so wherever a person allows a command. What it does do: pass on a short list of variables and none of KILN's own keys; end everything the command
// started when it ends or is stopped; and name what it could not end, and which branches moved while it ran.
import { execFile, spawn } from "node:child_process";
import { mkdtemp, readdir, readlink, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { StringDecoder } from "node:string_decoder";
import type { LeftProcess, MovedBranch } from "./records.ts";

/** What a command needs to find its tools. Everything else has to be named. */
export const ALLOWED = ["PATH", "HOME", "LANG", "LC_ALL", "LC_CTYPE", "TZ"];
export function environmentFor(names: string[], from: NodeJS.ProcessEnv, temporary: string): Record<string, string> {
  const out: Record<string, string> = { TMPDIR: temporary, CI: "1" };
  for (const n of [...ALLOWED, ...names]) if (from[n] !== undefined) out[n] = from[n]!;
  return out;
}

export const MOST_OUTPUT = 1024 * 1024;
export const DEFAULT_MINUTES = 10;
export interface RunOptions { cwd: string; env: Record<string, string>; ms?: number; most?: number; signal?: AbortSignal; /** Told the process group as soon as there is one. */ onStart?(pid: number): void; /** r69: what it says, as it says it. */ onSaid?(piece: string): void }
export interface RunResult { /** Null: it was ended, or never started. */ exit: number | null; ms: number; output: string; cut: boolean; /** What ended it, when it did not end by itself. */ ended: "time" | "stopped" | "not-started" | null; why?: string }

/** The first three quarters and the last one of a long output: how it began, and how it ended. */
class Kept {
  readonly #most: number; #head: Buffer[] = []; #headSize = 0; #tail: Buffer[] = []; #tailSize = 0; #dropped = 0;
  constructor(most: number) { this.#most = most; }
  add(d: Buffer): void {
    const room = Math.floor(this.#most * 0.75) - this.#headSize;
    if (room > 0) { const h = d.subarray(0, room); this.#head.push(h); this.#headSize += h.length; d = d.subarray(h.length); }
    if (d.length === 0) return;
    this.#tail.push(d); this.#tailSize += d.length;
    const most = Math.floor(this.#most * 0.25);
    while (this.#tailSize > most) { const first = this.#tail[0]!, over = this.#tailSize - most; if (first.length <= over) { this.#tail.shift(); this.#tailSize -= first.length; this.#dropped += first.length; } else { this.#tail[0] = first.subarray(over); this.#tailSize -= over; this.#dropped += over; } }
  }
  get cut(): boolean { return this.#dropped > 0; }
  text(): string { const of = (b: Buffer[]): string => Buffer.concat(b).toString("utf8").replaceAll("\0", "\uFFFD"); return this.cut ? `${of(this.#head)}\n… ${this.#dropped} bytes were left out here …\n${of(this.#tail)}` : of([...this.#head, ...this.#tail]); }
}

export function runShell(command: string, o: RunOptions): Promise<RunResult> {
  return new Promise((resolve) => {
    const at = performance.now(), kept = new Kept(o.most ?? MOST_OUTPUT);
    let ended: RunResult["ended"] = null, exit: number | null = null, settled = false;
    if (o.signal?.aborted) return resolve({ exit: null, ms: 0, output: "", cut: false, ended: "stopped" });
    const p = spawn(command, { cwd: o.cwd, env: o.env, shell: true, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const killAll = (): void => { if (p.pid !== undefined) try { process.kill(-p.pid, "SIGKILL"); } catch { /* it has ended */ } };
    const stop = (): void => { ended ??= "stopped"; killAll(); };
    const timer = o.ms === undefined ? undefined : setTimeout(() => { ended ??= "time"; killAll(); }, o.ms);
    let took = 0;
    const settle = (why?: string): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer); o.signal?.removeEventListener("abort", stop);
      p.stdout.destroy(); p.stderr.destroy();
      resolve({ exit: ended === null ? exit : null, ms: took || performance.now() - at, output: kept.text(), cut: kept.cut, ended, ...(why ? { why } : {}) });
    };
    for (const from of [p.stdout, p.stderr]) { const words = new StringDecoder("utf8"); from.on("data", (d: Buffer) => { kept.add(d); if (o.onSaid) try { o.onSaid(words.write(d)); } catch { /* who listens cannot stop it */ } }); }
    o.signal?.addEventListener("abort", stop, { once: true });
    p.once("spawn", () => o.onStart?.(p.pid!));
    p.once("error", (e) => { ended ??= "not-started"; settle(e.message); });
    // the shell has ended: what it left in its group ends with it. A process that made a session of its own can hold the output open: it is not waited for.
    p.once("exit", (code, signal) => { took = performance.now() - at; exit = code ?? (signal ? 128 : null); killAll(); setTimeout(() => settle(), 1000).unref(); });
    p.once("close", () => settle());
  });
}

const ask = (command: string, args: string[], cwd?: string): Promise<string> => new Promise((resolve) => { execFile(command, args, { ...(cwd ? { cwd } : {}), maxBuffer: 32 * 1024 * 1024, timeout: 10_000, encoding: "utf8" }, (_e, out) => resolve(out ?? "")); });
/** Processes whose folder is this one or below it. An empty answer means that none was found, not that there is none. */
export async function processesIn(folder: string): Promise<LeftProcess[]> {
  const real = await realpath(folder).catch(() => folder), inside = (p: string): boolean => p === real || p.startsWith(real + sep);
  if (process.platform === "linux") {
    const out: LeftProcess[] = [];
    for (const d of await readdir("/proc").catch(() => [] as string[])) if (/^\d+$/.test(d) && inside(await readlink(`/proc/${d}/cwd`).catch(() => ""))) out.push({ pid: Number(d), name: (await ask("ps", ["-o", "comm=", "-p", d])).trim() });
    return out;
  }
  const out: LeftProcess[] = []; let now: LeftProcess = { pid: 0, name: "" };
  for (const l of (await ask("lsof", ["-w", "-a", "-u", String(process.getuid?.() ?? ""), "-d", "cwd", "-F", "pcn"])).split("\n")) {
    if (l.startsWith("p")) now = { pid: Number(l.slice(1)), name: "" };
    else if (l.startsWith("c")) now.name = l.slice(1);
    else if (l.startsWith("n") && inside(l.slice(1))) out.push({ ...now });
  }
  return out;
}
/** KILN was ended while a command ran: what is left of it, if its group is still the one that was started here. */
export async function endGroup(folder: string, group: number): Promise<boolean> {
  for (const p of await processesIn(folder)) if (Number((await ask("ps", ["-o", "pgid=", "-p", String(p.pid)])).trim()) === group) { try { process.kill(-group, "SIGKILL"); return true; } catch { return false; } }
  return false;
}

type Refs = Map<string, string>;
export async function branchesOf(repo: string): Promise<Refs> {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k)));
  const out = await new Promise<string>((resolve, reject) => { execFile("git", ["for-each-ref", "--format=%(objectname) %(refname)", "refs/heads", "refs/tags"], { cwd: repo, env, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" }, (e, text) => (e ? reject(e) : resolve(text))); });
  return new Map(out.split("\n").filter(Boolean).map((l) => { const at = l.indexOf(" "); return [l.slice(at + 1), l.slice(0, at)]; }));
}
export function movedBetween(before: Refs, after: Refs, except: string): MovedBranch[] {
  return [...new Set([...before.keys(), ...after.keys()])].filter((ref) => ref !== except && before.get(ref) !== after.get(ref)).sort().map((ref) => ({ ref, from: before.get(ref) ?? null, to: after.get(ref) ?? null }));
}

export interface SpikeRun extends RunResult { left: LeftProcess[]; moved: MovedBranch[] }
/** A command in a spike's folder, with a look around before and after it. */
export async function runInSpike(command: string, o: { folder: string; repo: string; branch: string; variables?: string[]; from?: NodeJS.ProcessEnv; ms: number; most?: number; signal?: AbortSignal; onStart?(pid: number): void }): Promise<SpikeRun> {
  const temporary = await mkdtemp(join(tmpdir(), "kiln-spike-"));
  try {
    const [before, there] = await Promise.all([branchesOf(o.repo), processesIn(o.folder)]);
    const r = await runShell(command, { cwd: o.folder, env: environmentFor(o.variables ?? [], o.from ?? process.env, temporary), ms: o.ms, ...(o.most === undefined ? {} : { most: o.most }), ...(o.signal ? { signal: o.signal } : {}), ...(o.onStart ? { onStart: o.onStart } : {}) });
    const [after, now] = await Promise.all([branchesOf(o.repo), processesIn(o.folder)]);
    return { ...r, moved: movedBetween(before, after, `refs/heads/${o.branch}`), left: now.filter((p) => !there.some((q) => q.pid === p.pid)) };
  } finally {
    await rm(temporary, { recursive: true, force: true, maxRetries: 3 }).catch(() => { /* a process that was left behind may still write there */ });
  }
}

/** Characters that do not print, or that change how the rest is read, as their codes: nothing can hide in a command (FR-007). A line break is shown and kept. */
export function inPlain(text: string): { text: string; hidden: number } {
  let hidden = 0;
  const shown = [...text].map((c) => { if (c === "\n" || !/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u115F\u1160\u3164\uFFA0\u2800]|(?! )\p{Zs}|\p{Variation_Selector}/u.test(c)) return c; hidden++; return `<U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}>`; }).join("");
  return { text: shown, hidden };
}
