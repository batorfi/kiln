// r34 T038 (FR-037, SC-007): the process is killed outright at every point of a research. After a restart it finishes, no finished round runs again, and there is one draft.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { showRecord } from "#durable/record/tools.ts";
import { BENCH_KILL_POINTS } from "#bench/session-task.ts";
import { Notebook } from "#bench/notebook.ts";
import { askQuestion } from "#bench/plan.ts";
import { BenchStore } from "#bench/store.ts";
import { MODEL, makeWorld } from "./support/research.ts";

const CHILD = fileURLToPath(new URL("./support/research-child.ts", import.meta.url));
for (const point of BENCH_KILL_POINTS) {
  for (const nth of point === "bench.finished-privately" ? [1] : [1, 2]) {
    test(`killed at ${point}, time ${nth}`, { concurrency: true, timeout: 60_000 }, async () => {
      const w = makeWorld();
      const log = join(w.root, "replies");
      const run = (p: string): Promise<string | number | null> => new Promise((r) => spawn(process.execPath, [CHILD, JSON.stringify(w), id, p, String(nth), log], { env: { ...process.env, NODE_TEST_CONTEXT: undefined }, stdio: ["ignore", "inherit", "inherit"] }).once("exit", (code, signal) => r(signal ?? code)));
      const store = new BenchStore(w.host);
      const notebook = new Notebook(store, { defaultFolders: [join(w.host, "bench-notes")], shared: [] });
      store.setSetting("owner", "zsolt");
      const v = askQuestion({ store, notebook, repoPath: w.repo, vaults: {}, isExcluded: () => false, model: { model: MODEL, locality: "local" }, web: { allow: false, hosts: [], policy: "p" }, research: { limits: { maxPages: 10, linkDepth: 1 } } }, "q", "alpha", { noteIds: [], codePaths: ["src"] });
      const id = v.session.id;
      store.confirmPlan(id, v.plan.digest);
      try {
        assert.equal(await run(point), "SIGKILL", "it really was killed there");
        assert.equal(await run("-"), 0);
        const replies = readFileSync(log, "utf8").trim().split("\n");
        assert.equal(replies.length, point === "bench.reply-received" ? 4 : 3, `only a reply that was not saved is asked again: ${replies}`);
        assert.equal(store.session(id)!.state, "complete");
        assert.equal(store.sources(id).length, 1);
        assert.equal(notebook.list().length, 1);
        const types = (await showRecord(w.storeDir)).map((e) => e.type).filter((t) => String(t).startsWith("bench."));
        assert.deepEqual(types, ["bench.research-confirmed", "bench.research-completed"]);
        assert.ok(existsSync(w.storeDir));
      } finally {
        store.close();
        w.remove();
      }
    });
  }
}
