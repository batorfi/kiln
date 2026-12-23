// r43 T030 (FR-017, research.md R13): running the repository's own tests, to tell failing ones from flaky ones. Off unless a person says yes: these commands are other people's code, and they run as the person. They run in a second
// copy, made from the space's own and deleted afterwards, and get a short list of variables: no provider key of KILN's is among them. This is not a sandbox, and KILN says so.
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runBaseline, type BaselineOptions, type BaselineResult } from "#durable/tasks/baseline.ts";
import { git } from "#scan/git.ts";
import { writeScanPage } from "#scan/pages.ts";
import { runnable } from "#scan/profile.ts";
import { testLandscapePage } from "#scan/synthesis.ts";
import { ExploreError } from "./clone.ts";
import { factsOf, baselineOf } from "./look.ts";
import type { Session } from "./serve.ts";
import type { Space } from "./space.ts";

/** What a command needs to find its tools. Everything else has to be named. */
const ALLOWED = ["PATH", "HOME", "LANG", "LC_ALL", "LC_CTYPE", "TZ"];
export function environmentFor(names: string[], from: NodeJS.ProcessEnv, temporary: string): Record<string, string> {
  const out: Record<string, string> = { TMPDIR: temporary, CI: "1" };
  for (const n of [...ALLOWED, ...names]) if (from[n] !== undefined) out[n] = from[n]!;
  return out;
}

export interface TestPlan { commit: string; commands: string[]; variables: string[]; setup: string | null }
export async function planTests(s: Space, o: { setup?: string; env?: string[] }): Promise<TestPlan> {
  const missing = (o.env ?? []).find((n) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(n) || process.env[n] === undefined);
  if (missing !== undefined) throw new ExploreError(`there is no variable ${missing.split("=")[0]} to pass on. Give its name only; its value is taken from your terminal`);
  const f = await factsOf(s);
  return { commit: f.commit, commands: [...new Set(f.buildCi.testCommands.map(runnable))], variables: [...ALLOWED.filter((n) => process.env[n] !== undefined), "TMPDIR", "CI", ...(o.env ?? [])], setup: o.setup ?? null };
}

function once(command: string, cwd: string, env: Record<string, string>, signal?: AbortSignal): Promise<string | null> {
  return new Promise((resolve) => {
    const p = spawn(command, { cwd, env, shell: true, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let tail = "";
    const keep = (d: Buffer): void => { tail = (tail + d.toString()).slice(-2000); };
    p.stdout.on("data", keep);
    p.stderr.on("data", keep);
    const stop = (): void => { try { process.kill(-p.pid!, "SIGKILL"); } catch { /* it has ended */ } };
    signal?.addEventListener("abort", stop, { once: true });
    p.once("error", (e) => resolve(e.message));
    p.once("close", (code) => { signal?.removeEventListener("abort", stop); resolve(code === 0 ? null : tail.trim() || `it ended with ${code}`); });
  });
}

export async function runTests(x: Session, plan: TestPlan, o: { env?: string[]; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<BaselineResult> {
  if (plan.commands.length === 0) throw new ExploreError("no command that runs tests was found in this repository");
  const place = await mkdtemp(join(tmpdir(), "kiln-explore-tests-"));
  try {
    const copy = join(place, "code"), temporary = join(place, "tmp"), plain = { plain: true };
    await mkdir(temporary);
    await git(place, ["clone", "--quiet", "--no-hardlinks", "--no-checkout", "--template=", x.space.code, copy], plain);
    await git(copy, ["remote", "remove", "origin"], plain);
    await git(copy, ["checkout", "--quiet", "--detach", plan.commit], plain);
    const env = environmentFor(o.env ?? [], process.env, temporary);
    if (plan.setup !== null) {
      const failed = await once(plan.setup, copy, env, o.signal);
      if (failed !== null) throw new ExploreError(`the setup command failed, so no test ran:\n${failed}`);
    }
    const options: BaselineOptions = { env, ...(o.signal ? { signal: o.signal } : {}), ...(o.timeoutMs === undefined ? {} : { timeoutMs: o.timeoutMs }) };
    const result = await runBaseline(copy, { testCommands: plan.commands }, options);
    await x.run({ do: "baseline", key: `baseline:${randomUUID()}`, commit: plan.commit, tests: result.tests });
    await showInPage(x.space);
    return result;
  } finally {
    await rm(place, { recursive: true, force: true, maxRetries: 3 });
  }
}
/** The test overview again, with the run in it. */
async function showInPage(s: Space): Promise<void> {
  const f = await factsOf(s);
  await writeScanPage(s.knowledge, { relativePath: "pages/codebase/Test landscape.md", citedCommit: f.commit, label: "measured", body: testLandscapePage(f.buildCi, await baselineOf(s)) });
}
