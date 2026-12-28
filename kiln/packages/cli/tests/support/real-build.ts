// A small shop with the real Git, the project's own Spec Kit and commands that really run, shut in. Only the models are played: a role writes what the test says.
import { execFileSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { rolesNeeded } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { NO_HOOKS } from "#durable/hooks.ts";
import { createLane } from "#lane/lane-task.ts";
import { readConfig } from "#record/config/read.ts";
import { makeFeatureWork } from "../../src/feature-start.ts";

const HERE = join(import.meta.dirname, "../../../../.."), KIT = [".specify/scripts", ".specify/templates", ".specify/integration.json", ".specify/init-options.json", ".claude/skills"];
export const git = (cwd: string, ...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
export const put = (root: string, files: Record<string, string>): void => { for (const [p, text] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), text); } };
export interface Turn { role: string; n: number; brief: string; /** The copy. */ at: string; docs: string }
export interface Shop { f: Factory; repo: string; copy: string; turns(): { role: string; brief: string }[] }
export async function openShop(dir: string, files: Record<string, string>, turn: (t: Turn) => object | undefined | Promise<object | undefined>, o: { /** The same shop again, after KILN was stopped. */ again?: true; hook?: (point: string) => void; /** r66: this factory stands on a board, and tries features together there. */ board?: { hostDir: string; store: string } } = {}): Promise<Shop> {
  const repo = join(dir, "shop"), copy = join(dir, "features/retry"), told = join(dir, "turns.txt"); mkdirSync(repo, { recursive: true });
  if (!o.again) { for (const w of KIT) cpSync(join(HERE, w), join(repo, w), { recursive: true }); put(repo, files); git(repo, "init", "-q", "-b", "main"); git(repo, "add", "-A"); git(repo, "commit", "-qm", "The shop takes card payments"); }
  const turns = (): { role: string; brief: string }[] => (existsSync(told) ? readFileSync(told, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []), docs = "specs/001-retry-a-payment";
  const real = makeFeatureWork({ repo, copies: join(dir, "features"), factory: "default", allowed: join(dir, "allowed"), config: () => readConfig(join(HERE, "kiln.config")), env: { OPENROUTER_API_KEY: "set" }, installed: () => [], ...(o.board ? { board: o.board } : {}) });
  const roles = Object.fromEntries(rolesNeeded(v2).map((r) => [r, { model: "played", roleVersion: 1 }])), work = { ...real, start: async () => ({ roles, missing: [] }) }, lane = createLane();
  const workers = { runTurn: async (i: { role: string; brief?: string; workspace: string }) => {
    appendFileSync(told, `${JSON.stringify({ role: i.role, brief: i.brief ?? "" })}\n`); const n = turns().filter((t) => t.role === i.role).length, at = i.workspace, said = await turn({ role: i.role, n, brief: i.brief ?? "", at, docs: join(at, docs) });
    return { kind: "done", result: { label: i.role, results: ["done"], ...(v2.roster.judges.includes(i.role) ? { verdict: "approve", note: "Good." } : {}), ...(said ?? {}) } };
  } };
  return { f: await openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds, workers: workers as never, factoryId: "shop", work: work as never, ...(o.hook ? { hooks: { ...NO_HOOKS, at: (p: string) => o.hook!(p) } as never } : {}) }), repo, copy, turns };
}
