// r59 T061: `kiln init` keeps a factory's store below kiln.config. Reading the configuration must not open it as a plain file, or the running factory loses its locks and then its store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openFactory } from "#durable/factory.ts";
import { walkAllFiles } from "#record/config/check.ts";
import { startConfigWatch } from "../src/config-watch.ts";

test("the configuration can be recorded again and again beside a running factory whose store is in the same folder", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k59beside-"));
  const config = join(dir, "kiln.config");
  cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), config, { recursive: true });
  for (const d of ["workshop", "notebook", "archive", "host/team-space/knowledge"]) { mkdirSync(join(config, d), { recursive: true }); writeFileSync(join(config, d, "x.md"), "password: hunter2hunter2\n"); }
  const store = join(config, "factories", "inspect", "store");
  mkdirSync(store, { recursive: true });
  writeFileSync(join(config, "factories", "inspect.yaml"), "name: inspect\nprofile: local-only\n");
  const f = await openFactory({ store, configDir: config });
  await f.ready;
  await f.serve();
  const watch = startConfigWatch(store, config, 20); // as `kiln owner` does
  try {
    assert.ok(walkAllFiles(config).includes(join("factories", "inspect.yaml")));
    assert.deepEqual(walkAllFiles(config).filter((p) => /store|x\.md/.test(p)), []);
    for (let i = 0; i < 3; i++) {
      writeFileSync(join(config, "factories", "inspect.yaml"), `name: inspect\nprofile: local-only\nbudgets: { featureHours: ${i + 1} }\n`);
      const client = await connect(channelSocketPath(store));
      try { const done = await client.configApply("human@zsolt"); assert.ok("applied" in done, JSON.stringify(done)); } finally { client.close(); }
      // any command that reads the store while the factory runs
      execFileSync(process.execPath, ["-e", `const d = new (require("node:sqlite").DatabaseSync)(${JSON.stringify(join(store, "factory.sqlite"))}); d.prepare("select count(*) from sqlite_master").all(); d.close()`]);
      await new Promise((r) => setTimeout(r, 60));
    }
    assert.equal((await f.commands.run("k", "test.write", {}, async () => ({ ok: true }))).status, "applied");
  } finally { watch.stop(); await new Promise((r) => setTimeout(r, 100)); await f.close(); rmSync(dir, { recursive: true, force: true }); }
});
