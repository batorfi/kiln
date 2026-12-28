// A small shop with one finished feature that waits at the Merge gate. "GitHub" is a bare repository beside it, reached through a played ssh, and a played `gh`.
import { chmodSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { moveHere } from "../../../durable/tests/walk/support.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../../durable/tests/walk/support-child/roadmap.ts";
import { playGh, type Played } from "../../../workshop/tests/support/gh.ts";
import { git, openShop, put, type Shop, type Turn } from "./real-build.ts";

export const PR = "# Try a failed payment again\n\n## What changes\n\nThe shop tries again up to 3 times.\n\n## How it was checked\n\nBy its tests.\n\n## How to go back\n\nTake the commit back.\n";
const DOCS: Record<string, Record<string, string>> = {
  "feature-researcher": { "known.md": "# Known\n\nMost failures are short.\n" }, "concept-writer": { "concept.md": "# Concept: Retry\n\n## The problem\n\nOrders are lost.\n\n## Premises\n\nMost failures are short.\n\n## In scope and out of scope\n\nCards only.\n" }, "architecture-designer": { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" },
  "spec-writer": { "spec.md": "# Specification: Retry\n\n## User Scenarios & Testing\n\nA buyer pays, and the bank does not answer.\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n\n## Success Criteria\n\n- **SC-001**: No order is lost.\n" }, "plan-writer": { "plan.md": "# Plan\n\nOne file.\n", "tasks.md": "# Tasks: Retry\n\n- [ ] T001 Try again after a wait, in `src/retry.mjs` (FR-001)\n" }, techwriter: { "documentation.md": "# Documents\n\nThe page is described.\n" }, "pr-writer": { "pr.md": PR },
};
export interface Built { /** KILN begins again with the same store. */ again(): Promise<Shop>; gh: Played; remote: string; approve(): Promise<string>; /** Approves what waits until Merge waits again. */ walkOn(): Promise<void> }
export async function toMerge(dir: string, o: { host?: boolean; files?: Record<string, string>; /** Where the walk is left. `roadmap`: nothing is decided yet. */ to?: string; turn?(t: Turn): object | undefined; hook?: (point: string) => void; board?: { hostDir: string; store: string } } = {}): Promise<Built & Shop> {
  const remote = join(dir, "remote.git"), gh = playGh(dir, remote); let n = 0;
  const files = { "src/pay.mjs": "export const pay = (amount) => ({ amount, ok: true });\n", "tests/pay.test.mjs": 'import { test } from "node:test";\nimport assert from "node:assert/strict";\nimport { pay } from "../src/pay.mjs";\ntest("it pays", () => assert.equal(pay(3).ok, true));\n', ...o.files }, plays = (t: Turn): object | undefined => {
    if (DOCS[t.role]) put(t.docs, DOCS[t.role]!); if (t.role === "worker") { put(t.at, { "src/retry.mjs": `// try ${++n}\nexport function retry(send) {\n  for (let n = 1; n <= 3; n++) if (send(n)) return true;\n  return false;\n}\n` }); }
    return o.turn?.(t) ?? (t.role === "verifier" ? { verdict: "approve", requirements: [{ id: "FR-001", state: "proven", shows: "Its test passed.", command: "node --test tests/" }, { id: "SC-001", state: "proven", shows: "The same test.", command: "node --test tests/" }] } : undefined);
  };
  const hook = { ...(o.hook ? { hook: o.hook } : {}), ...(o.board ? { board: o.board } : {}) }, shop = await openShop(dir, files, plays, hook), { f, repo } = shop; for (const [k, v] of [["user.name", "Anna"], ["user.email", "anna@example.invalid"], ["commit.gpgsign", "false"]]) git(repo, "config", k!, v!);
  if (o.host !== false) { git(dir, "clone", "-q", "--bare", repo, remote); const ssh = join(dir, "ssh"); writeFileSync(ssh, `#!/bin/sh\nfor x; do last="$x"; done\nexec \${last%% *} '${remote}'\n`); chmodSync(ssh, 0o755); git(repo, "config", "core.sshCommand", ssh); git(repo, "remote", "add", "origin", "git@github.com:example/shop.git"); git(repo, "fetch", "-q", "origin"); process.env.PATH = `${gh.bin}:${process.env.PATH}`; }
  await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); if (o.to !== "roadmap") { const began = await approveRoadmap(f, "retry"); if (began.status !== "committed") throw new Error(JSON.stringify(began)); }
  let k = 0; const walk = async (to: string): Promise<void> => {
    let v = await f.walks.next("retry"); for (;;) {
      if (!v.openGate) throw new Error(`no gate: ${JSON.stringify([v.status, v.stop, (v.history as unknown[]).slice(-3)])}`); if (v.openGate.gateKey === to) return; const at = v.openGate.gateId;
      if (v.openGate.gateKey === "5-checkpoint") { for (let i = 0; i < 300 && (await f.commandsOf("retry"))?.safe?.state === "running"; i++) await new Promise((r) => setTimeout(r, 50)); const r = await f.allowCommands("retry", `allow${++k}`, "human@anna", { commands: ["node --test tests/"] }); if (r.status === "refused") throw new Error(r.detail); for (let i = 0; i < 300 && (await f.commandsOf("retry"))?.safe?.state !== "done"; i++) await new Promise((r) => setTimeout(r, 50)); v = await f.walks.next("retry"); }
      const r = await moveHere(f, "retry", v, { kind: "approve" }, `d${++k}`); if (r.outcome.status !== "committed") throw new Error(JSON.stringify([at, r.outcome])); v = await f.walks.next("retry", at);
    }
  };
  if (o.to !== "roadmap") await walk(o.to ?? "9-pr"); return { ...shop, again: () => openShop(dir, files, plays, { ...hook, again: true }), gh, remote, walkOn: () => walk("9-pr"), approve: async () => { const v = await f.walks.next("retry"), r = await moveHere(f, "retry", v, { kind: "approve", decidedBy: "human@anna" }, `m${++k}`); return r.outcome.status === "refused" ? r.outcome.detail ?? r.outcome.reason : r.outcome.status; } };
}
