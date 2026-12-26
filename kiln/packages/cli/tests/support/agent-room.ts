// r44 T020 to T025: a factory with scanned code, pages and features, an explore space of the same machine, and another agent that asks. No model, no network, and nothing of a real KILN home.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { openAdminWriter } from "#durable/admin.ts";
import { appendEvent } from "#durable/record/append.ts";
import { adopt } from "../../../explore/src/adopt.ts";
import { scan } from "../../../explore/src/serve.ts";
import { firstPages } from "../../../explore/src/serve.ts";
import { homeOf, openSpace, type Home, type Space } from "../../../explore/src/space.ts";
import { commitAll, gitIn, put, type Files } from "../../../scan/tests/support/repo.ts";
import { AgentAnswers } from "../../src/agent-answers.ts";
import { AgentService, atClients } from "../../src/agent-service.ts";
import type { AskPlay } from "../../src/agent-ask.ts";
import { thingsOf } from "../../src/agent-things.ts";
import { ME, workshop, type Workshop } from "./workshop-room.ts";

export const SECRET = "sk-live-planted0123456789abcdef";
export const CODE: Files = {
  "package.json": '{ "name": "shop", "workspaces": ["packages/*"] }\n',
  "packages/orders/package.json": '{ "name": "orders", "main": "index.js" }\n',
  "packages/orders/index.js": 'import { price } from "prices";\nimport { note } from "customers";\nexport function total(lines) {\n  let sum = 0;\n  for (const l of lines) sum += price(l.name) * l.count;\n  note(sum);\n  return sum;\n}\n',
  "packages/prices/package.json": '{ "name": "prices", "main": "index.js" }\n',
  "packages/prices/index.js": `export function price(name) {\n  const apiKey = "${SECRET}";\n  return name === "tea" ? 3 : 5;\n}\n`,
  "packages/customers/package.json": '{ "name": "customers", "main": "index.js" }\n',
  "packages/customers/index.js": "export function note(sum) {\n  return sum;\n}\n",
  "docs/old/notes.md": "old\n",
};
export const page = (title: string, body: string, front = ""): string => `---\ntitle: ${title}\n${front}---\n# ${title}\n\n${body}\n`;
export interface AgentRoom {
  w: Workshop; repo: string; wiki: string; home: Home; space: Space;
  /** What the agent gets. */ ask(tool: string, args?: Record<string, unknown>, o?: { client?: string; play?: AskPlay; signal?: AbortSignal; now?: () => number }): Promise<{ text: string; data?: any; failed?: boolean }>;
  allow(name: string, where: "here" | "elsewhere", about: string[]): void; service: AgentService; pages(files: Files): void;
  feature(id: string, name: string, territory?: string[], o?: { ended?: boolean }): Promise<void>; events(): any[];
}
export async function agentRoom(run: (r: AgentRoom) => Promise<void>, o: { files?: Files } = {}): Promise<void> {
  await workshop(async (w) => {
    const repo = join(w.dir, "shop"), wiki = join(w.configDir, "factories", "billing", "wiki"), work = join(w.configDir, "factories", "billing", "worktree"), home = homeOf(w.hostDir); mkdirSync(repo);
    gitIn(repo, "init", "-q", "-b", "main"); put(repo, o.files ?? CODE); commitAll(repo, "first");
    const space = await openSpace(home, { repository: repo, by: ME, fill: async (s, original) => { mkdirSync(s.config, { recursive: true }); await firstPages(s, { by: ME, uncommitted: original.uncommitted }); } }); await scan(home, space.name, { by: ME, noModel: true });
    rmSync(work, { recursive: true, force: true }); execFileSync("git", ["clone", "-q", repo, work]); await adopt(space, { store: w.store, vault: wiki, repository: work }, { by: ME });
    const things = await thingsOf(w.hostDir, w.configDir);
    await run({ w, repo, wiki, home, space, service: new AgentService({ hostDir: w.hostDir, configDir: w.configDir, me: () => ME }),
      ask: (tool, args = {}, x = {}) => new AgentAnswers({ hostDir: w.hostDir, configDir: w.configDir, client: x.client ?? "claude", me: () => ME, ...(x.play ? { play: x.play } : {}), ...(x.now ? { now: x.now } : {}) }).call(tool, args, x.signal ?? new AbortController().signal),
      allow: (name, where, about) => atClients(w.hostDir, (s) => s.setClient({ name, where, about: about.map((k) => { const t = things.find((y) => y.key === k); if (!t) throw new Error(`${k} is not in the room: ${things.map((y) => y.key).join()}`); return { key: t.key, place: t.place }; }), allowedBy: ME, allowedAt: Date.now() })),
      pages: (files) => { put(wiki, files); commitAll(wiki, "pages"); },
      feature: async (id, name, territory, x = {}) => { const a = await openAdminWriter(w.store); try { await a.run(`test:${id}:${String(x.ended)}`, "test.feature", {}, async (tx) => { Object.assign(await tx.doc<Record<string, unknown>>("kiln.roadmap-row", id, {}), { id, short: name, ...(territory ? { territory } : {}) }); const e = (type: string, data: unknown): Promise<unknown> => appendEvent(tx, { type, subject: `feature:${id}`, at: Date.now(), actor: "factory", cause: "test", correlation: `run:${id}`, data } as never); await e("unit.started", { unit: 9, label: "author:3-spec:1", owner: "task:4", roleVersion: null }); if (x.ended) await e("walk.completed", {}); return {}; }); } finally { await a.close(); } },
      events: () => readFileSync(join(w.hostDir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => e.type.startsWith("client.")) });
  });
}
