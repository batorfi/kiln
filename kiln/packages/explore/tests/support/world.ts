// r43: a repository to explore, a machine's own folder, and spaces in it. No model, no network, nothing outside a temporary folder.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { commitAll, gitIn, put, type Files } from "../../../scan/tests/support/repo.ts";
import type { TurnInput } from "#durable/types.ts";
import type { SpaceModel } from "../../src/model.ts";
import { firstPages } from "../../src/serve.ts";
import { homeOf, openSpace, type Home, type OpenOptions, type Space } from "../../src/space.ts";

export { commitAll, gitIn, put };
export const SHOP: Files = {
  "README.md": "# Shop\n\nTakes orders and says what they cost.\n",
  "package.json": '{ "name": "shop", "workspaces": ["packages/*"], "scripts": { "test": "node --test" } }\n',
  "packages/orders/package.json": '{ "name": "orders", "main": "index.js" }\n',
  "packages/orders/index.js": 'import { price } from "prices";\nexport function total(lines) {\n  let sum = 0;\n  for (const l of lines) {\n    if (l.count > 0) {\n      sum += price(l.name) * l.count;\n    }\n  }\n  return sum;\n}\n',
  "packages/orders/index.test.js": 'import test from "node:test";\nimport { total } from "./index.js";\ntest("nothing costs nothing", () => { if (total([]) !== 0) throw new Error("no"); });\n',
  "packages/prices/package.json": '{ "name": "prices", "main": "index.js" }\n',
  "packages/prices/index.js": "export const price = (name) => (name === 'tea' ? 3 : 5);\n",
  "docs/old/notes.md": "old\n",
};
export interface World { root: string; repo: string; home: Home; open(o?: Partial<OpenOptions>): Promise<Space> }
export async function withWorld(files: Files, run: (w: World) => Promise<void>): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "r43-explore-")));
  const repo = join(root, "shop"), home = homeOf(join(root, "host"));
  mkdirSync(repo);
  gitIn(repo, "init", "-q", "-b", "main");
  put(repo, files);
  commitAll(repo, "first");
  try {
    await run({ root, repo, home, open: (o = {}) => openSpace(home, { repository: repo, by: "ana", fill: async (s, original) => { mkdirSync(s.config, { recursive: true }); await firstPages(s, { by: "ana", uncommitted: original.uncommitted }); }, ...o }) });
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** The command line, as a process of its own that can be killed. Never with a model: `--no-model` is up to the caller. */
export const MAIN = fileURLToPath(new URL("../../../cli/src/main.ts", import.meta.url));
export const at = (w: World): string[] => ["--host-dir", w.home.hostDir, "--config-dir", join(w.root, "no-config"), "--by", "ana"];

/** A model that is played: `turn` gives its page for a module, or throws. The lane is a real single place. */
export function played(turn: (module: string, input: TurnInput) => string, o: { sentTo?: string; id?: string; /** What the explorer replies: text, or anything that is sent as JSON. */ answer?: (input: TurnInput) => unknown } = {}): SpaceModel {
  let holder: unknown, asked: unknown[] = [];
  const queue: (() => void)[] = [];
  return {
    id: o.id ?? "played:1", ...(o.sentTo ? { sentTo: o.sentTo } : {}), close: () => {},
    lane: {
      kinds: () => [],
      api: {
        acquire: async (step, x) => { asked.push(x?.model); if (holder !== undefined) await new Promise<void>((r) => queue.push(r)); holder = step; return { holder: step, since: 0 }; },
        release: async () => { holder = undefined; queue.shift()?.(); },
        holds: (step) => holder === step,
        asked,
      } as unknown as SpaceModel["lane"]["api"],
    },
    workers: {
      runTurn: async (input) => {
        if (input.role === "explorer") {
          const said = await o.answer!(input);
          input.onUsage?.({ requestedModel: input.model, servedModel: input.model, provider: "played", locality: o.sentTo ? "remote" : "local", tokens: { input: 10, output: 5 }, costUsd: 0, ms: 1 });
          return { kind: "done", result: { label: "explorer", results: [typeof said === "string" ? said : JSON.stringify(said)] } };
        }
        const module = /module: (\S+)/.exec(input.inputs[0]?.ref ?? "")?.[1] ?? "?";
        writeFileSync(join(input.workspace, "module.md"), turn(module, input));
        input.onUsage?.({ requestedModel: input.model, servedModel: input.model, provider: "played", locality: o.sentTo ? "remote" : "local", tokens: { input: 10, output: 5 }, costUsd: o.sentTo ? 0.5 : 0, ms: 1 });
        return { kind: "done", result: { label: "codebase-understanding", results: [JSON.stringify({ operation: "understand", module, pageWritten: "module.md", openQuestions: [] })] } };
      },
    },
  };
}

/** The number of the text that has `part` in it, in what the explorer was given. */
export const sourceWith = (input: TurnInput, part: string): number => Number(/^\[S(\d+)\]/.exec(input.brief.split(/(?=^\[S\d+\] )/m).find((t) => t.startsWith("[S") && t.includes(part)) ?? "")?.[1] ?? 0);
export const PRICES: Files = {
  "README.md": "# Shop\n\nTakes orders and says what they cost.\n",
  "pyproject.toml": '[project]\nname = "shop"\n',
  "src/orders/__init__.py": "",
  "src/orders/price.py": '"""Prices."""\nLIMIT = 100\nRATE = 0.1\nAPI_TOKEN = "zebra-9f8e7d6c5b4a39281706f5e4d3c2b1a0"\n\n\ndef apply_discount(total):\n    """Ten percent off, above the limit."""\n    if total > LIMIT:\n        return total * (1 - RATE)\n    return total\n',
  "src/orders/checkout.py": 'from orders.price import apply_discount\n\n\ndef checkout(lines):\n    total = sum(l.price for l in lines)\n    total = apply_discount(total)\n    return add_tax(total)\n\n\ndef add_tax(total):\n    return total * 1.2\n',
  "src/orders/legacy.rb": "puts 1\n",
};
