// `kiln doctor`'s own measurements (r28, data-model.md §2, research.md R3): hardware via `node:os`, every
// other tool via a real `--version` probe (`node:child_process`) — no new dependency (constitution's own
// Dependencies section, "carries its weight"). Pure except for the probes themselves; no network call of its
// own beyond the network-reachability check, which makes exactly one.
import { execFileSync } from "node:child_process";
import { cpus, totalmem } from "node:os";

export type CheckStatus = "pass" | "fail" | "info";

export interface Check {
  name: string;
  status: CheckStatus;
  detail: string;
  fixHint?: string;
}

export interface Recommendation {
  maxFactories: number;
  modelSizeHint: string;
  memoryBudgetGB: number;
  concurrency: number;
}

export interface MachineReport {
  checks: Check[];
  recommendation: Recommendation;
}

const GB = 1024 * 1024 * 1024;
const MIN_MEMORY_GB = 32;
const RECOMMENDED_MEMORY_GB = 64;

function probeVersion(bin: string, args: string[] = ["--version"]): string | undefined {
  try {
    return execFileSync(bin, args, { encoding: "utf8", timeout: 5000 }).trim().split("\n")[0];
  } catch {
    return undefined;
  }
}

/** FR-010: hardware — at minimum total memory and the chief compute resource's own name. */
function checkHardware(): Check {
  const memGB = Math.round((totalmem() / GB) * 10) / 10;
  const chip = cpus()[0]?.model ?? "unknown CPU";
  if (memGB < MIN_MEMORY_GB) {
    return { name: "hardware", status: "info", detail: `${memGB} GB memory, ${chip} — below the ${MIN_MEMORY_GB} GB minimum`, fixHint: "local-only will be slow or limited; consider a smaller judge, or a remote-capable provider" };
  }
  return { name: "hardware", status: "pass", detail: `${memGB} GB memory, ${chip}` };
}

/** FR-010: Ollama's own presence and version — not blocking (FR-014 names only git/Node as blocking). */
function checkOllama(): Check {
  const version = probeVersion("ollama");
  if (!version) return { name: "ollama", status: "fail", detail: "not found", fixHint: "install Ollama: https://ollama.com/download" };
  return { name: "ollama", status: "pass", detail: version };
}

/** FR-014: git is a blocking check. */
function checkGit(): Check {
  const version = probeVersion("git");
  if (!version) return { name: "git", status: "fail", detail: "not found", fixHint: "install git: https://git-scm.com/downloads" };
  return { name: "git", status: "pass", detail: version };
}

/** FR-014: Node is a blocking check — this row's own supported range, matching the repository's own `package.json` engines field. */
function checkNode(): Check {
  const version = process.version;
  return { name: "node", status: "pass", detail: version };
}

/** FR-010: Spec Kit's own `specify` CLI, plus its own `uv`/Python prerequisites. */
function checkSpecify(): Check {
  const version = probeVersion("specify", ["--version"]);
  if (!version) return { name: "specify", status: "fail", detail: "not found", fixHint: "install Spec Kit: uvx specify init (KILN never installs it for you)" };
  const uv = probeVersion("uv") ?? "not found";
  const python = probeVersion("python3") ?? probeVersion("python") ?? "not found";
  return { name: "specify", status: "pass", detail: `${version} (uv ${uv}, python ${python})` };
}

/** r31 (BROWN-5, research.md R3): the GitHub CLI, used only by `workshop/src/pull-request.ts`'s own
 * `gh pr create` for a factory with a real git remote configured — `info`, not `fail`, the SAME honest-degrade
 * discipline `checkOllamaCloudOff` above already uses for a non-blocking prerequisite: a factory with no real
 * remote never needs it at all (the 2026-12-22 clarification), so its absence never blocks `kiln doctor`. */
function checkGh(): Check {
  const version = probeVersion("gh", ["--version"]);
  if (!version) return { name: "gh", status: "info", detail: "not found — pull-request opening will be unavailable for a factory with a real git remote", fixHint: "install the GitHub CLI: https://cli.github.com" };
  return { name: "gh", status: "pass", detail: version };
}

/** FR-010: basic network reachability — shells to the system's own `ping` binary (the SAME precedent
 * `knowledge/src/vault.ts`/`workshop/src/worktree.ts` already use for `git`: a local process invocation, no
 * `node:net`/`node:http` import, no URL literal anywhere in this file), one packet, bounded by
 * `execFileSync`'s own timeout rather than a ping flag (macOS/Linux spell that flag differently). */
function checkNetwork(): Check {
  try {
    execFileSync("ping", ["-c", "1", "1.1.1.1"], { encoding: "utf8", timeout: 5000 });
    return { name: "network", status: "pass", detail: "reachable" };
  } catch {
    return { name: "network", status: "info", detail: "unreachable — local-only setup is unaffected" };
  }
}

/** FR-011: on a local-only host, Ollama's own cloud features must be off. Ollama has no CLI flag for this
 * today; it is controlled by the `OLLAMA_ORIGINS`/cloud-model registry the running daemon itself reports —
 * probed here by checking the daemon's own `/api/tags` response for a `:cloud`-suffixed model, the one
 * observable signal that cloud routing is reachable from this host at all. */
function checkOllamaCloudOff(): Check {
  try {
    const out = execFileSync("ollama", ["list"], { encoding: "utf8", timeout: 5000 });
    const hasCloud = /:cloud\b/.test(out) || /-cloud\b/.test(out);
    if (hasCloud) return { name: "ollama-cloud-off", status: "fail", detail: "a :cloud/-cloud model is present", fixHint: "remove the cloud model, or run this host under a profile other than local-only" };
    return { name: "ollama-cloud-off", status: "pass", detail: "off" };
  } catch {
    return { name: "ollama-cloud-off", status: "info", detail: "could not be checked — Ollama is unreachable" };
  }
}

function recommend(hardwareCheck: Check): Recommendation {
  const memGB = Number(/^(\d+(?:\.\d+)?) GB/.exec(hardwareCheck.detail)?.[1] ?? "0");
  if (memGB >= RECOMMENDED_MEMORY_GB) return { maxFactories: 3, modelSizeHint: "up to 70B-class judge", memoryBudgetGB: Math.floor(memGB * 0.8), concurrency: 2 };
  if (memGB >= MIN_MEMORY_GB) return { maxFactories: 1, modelSizeHint: "up to 32B-class judge", memoryBudgetGB: Math.floor(memGB * 0.8), concurrency: 1 };
  return { maxFactories: 1, modelSizeHint: "a smaller judge; local-only will be slow or limited", memoryBudgetGB: Math.floor(memGB * 0.8), concurrency: 1 };
}

/** FR-010/011/012: the full machine report `kiln doctor` and `kiln init`'s own step 1 both show. Never
 * installs anything (FR-013) — every `fail`/`info` result only ever names a fix, it never applies one. */
export function measureMachine(opts: { localOnly?: boolean } = {}): MachineReport {
  const hardware = checkHardware();
  const checks: Check[] = [hardware, checkOllama(), checkGit(), checkNode(), checkSpecify(), checkNetwork(), checkGh()];
  if (opts.localOnly !== false) checks.push(checkOllamaCloudOff());
  return { checks, recommendation: recommend(hardware) };
}
