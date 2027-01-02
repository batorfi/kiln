// Test support: run the REAL command line (`node packages/cli/src/main.ts …`) as separate processes — what a completer is. `TMPDIR` can be pointed at a scratch directory, which moves the owner's
// private socket directory (`<tmp>/kiln-<uid>`) so the safe-directory rule can be attacked without touching the real one.
import { spawn, type ChildProcess } from "node:child_process";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { asPerson } from "../../src/acting.ts";

export const MAIN = fileURLToPath(new URL("../../src/main.ts", import.meta.url));

/** r44: what a test starts does not know that it is in a test. Without this it would find the real Zed and the real browser, and could open files and pages in those a person is working in. */
const NO_ZED = { KILN_ZED: "", KILN_BROWSER: "", /* r32: nor does it ask the real OpenRouter what is left: nothing listens there */ KILN_CREDIT_AT: "http://127.0.0.1:9" };
process.env.KILN_CREDIT_AT ??= NO_ZED.KILN_CREDIT_AT;
/** r68: nor that Claude Code may have started the test: the person runs these commands. A test about Claude Code says so with `AS_CLAUDE`. */
const person = (): NodeJS.ProcessEnv => asPerson(process.env);
export const AS_CLAUDE = { CLAUDECODE: "1" };
export interface Ran {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  ms: number;
}
/** Setup that is told no home of KILN takes the one of this repository, which can be a person's own. A test that gives it another HOME gets one there. */
const ownHome = (args: string[], env: Record<string, string | undefined>): string[] => (args[0] === "init" && !args.includes("--host-dir") && env.HOME ? [...args, "--host-dir", join(env.HOME, "kiln.host")] : args);
export function kiln(args: string[], env: Record<string, string | undefined> = {}, timeoutMs = 30_000, cwd?: string): Promise<Ran> {
  const t0 = performance.now();
  const proc = spawn(process.execPath, [MAIN, ...ownHome(args, env)], { env: { ...person(), NODE_TEST_CONTEXT: undefined, ...NO_ZED, ...env }, stdio: ["ignore", "pipe", "pipe"], ...(cwd ? { cwd } : {}) });
  let stdout = "";
  let stderr = "";
  proc.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
  proc.stderr.setEncoding("utf8").on("data", (d: string) => (stderr += d));
  const timer = setTimeout(() => proc.kill("SIGKILL"), timeoutMs);
  return new Promise((resolve) =>
    proc.once("exit", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, ms: performance.now() - t0 });
    }),
  );
}
/** One JSON line out, as every `kiln gate …` prints. */
export const json = (r: Ran): any => JSON.parse(r.stdout.trim().split("\n").pop()!);

export interface KilnOwner {
  proc: ChildProcess;
  pid: number;
  stdout(): string;
  stderr(): string;
  exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
  /** Resolves on the `ready` line; rejects (with everything it printed) if the process ends first or `timeoutMs` passes. */
  ready: Promise<void>;
  kill(signal?: NodeJS.Signals): void;
}
/** `kiln owner --store <dir>` as a child. */
export function startKilnOwner(store: string, env: Record<string, string | undefined> = {}, timeoutMs = 20_000, configDir?: string, extraArgs: string[] = []): KilnOwner {
  const args = [MAIN, "owner", "--store", store, ...(configDir ? ["--config-dir", configDir] : []), ...(extraArgs.includes("--host-dir") ? [] : ["--host-dir", `${store}.host`]), ...(extraArgs.includes("--vault-path") || basename(dirname(dirname(store))) === "factories" ? [] : ["--vault-path", `${store}.wiki`]), ...extraArgs]; // never the workshop of the person who runs the tests, nor the knowledge base beside this code. A factory that setup made has its own
  const proc = spawn(process.execPath, args, { env: { ...person(), NODE_TEST_CONTEXT: undefined, ...NO_ZED, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((res) => proc.once("exit", (code, signal) => res({ code, signal })));
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`kiln owner was not ready within ${timeoutMs} ms\n${out}${err}`)), timeoutMs);
    timer.unref();
    proc.stdout!.setEncoding("utf8").on("data", (d: string) => {
      out += d;
      if (/^ready$/m.test(out)) { clearTimeout(timer); resolve(); }
    });
    proc.stderr!.setEncoding("utf8").on("data", (d: string) => (err += d));
    void exited.then(({ code, signal }) => { clearTimeout(timer); reject(new Error(`kiln owner ended (code ${code}, signal ${signal}) before ready\n${out}${err}`)); });
  });
  ready.catch(() => {});
  return { proc, pid: proc.pid!, stdout: () => out, stderr: () => err, exited, ready, kill: (s = "SIGKILL") => void proc.kill(s) };
}

/** `kiln workshop start --host-dir <dir> --repo-root <dir>` as a child — r25's own analogue of `startKilnOwner`.
 * `extraArgs` (r27) lets a caller pass e.g. `--config-dir <dir>` so a test's own `health.yaml` can override the
 * watcher's default 30s tick — never a real wait that long in a test. */
export function startKilnWorkshop(hostDir: string, repoRoot: string, env: Record<string, string | undefined> = {}, timeoutMs = 20_000, extraArgs: string[] = []): KilnOwner {
  const args = [MAIN, "workshop", "start", "--host-dir", hostDir, "--repo-root", repoRoot, ...extraArgs];
  const proc = spawn(process.execPath, args, { env: { ...person(), NODE_TEST_CONTEXT: undefined, ...NO_ZED, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((res) => proc.once("exit", (code, signal) => res({ code, signal })));
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`kiln workshop start was not ready within ${timeoutMs} ms\n${out}${err}`)), timeoutMs);
    timer.unref();
    proc.stdout!.setEncoding("utf8").on("data", (d: string) => {
      out += d;
      if (/^ready$/m.test(out)) { clearTimeout(timer); resolve(); }
    });
    proc.stderr!.setEncoding("utf8").on("data", (d: string) => (err += d));
    void exited.then(({ code, signal }) => { clearTimeout(timer); reject(new Error(`kiln workshop start ended (code ${code}, signal ${signal}) before ready\n${out}${err}`)); });
  });
  ready.catch(() => {});
  return { proc, pid: proc.pid!, stdout: () => out, stderr: () => err, exited, ready, kill: (s = "SIGKILL") => void proc.kill(s) };
}
