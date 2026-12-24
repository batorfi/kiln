// A factory that `kiln init` made for another repository (found 2026-12-24): its owner and its commands work on that repository and its own knowledge base, not on the folder above the settings and KILN's own. No model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory } from "#durable/factory.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_FACTORY_VAULT_PATH } from "#knowledge/paths.ts";
import { createFirstFactory, createKilnHome, type FirstFactory } from "#server/setup/registry.ts";
import { gitIn, SHOP } from "../../explore/tests/support/world.ts";
import { commitAll, put } from "../../scan/tests/support/repo.ts";
import { codeOf, factoryHome, vaultOf } from "../src/factory-home.ts";
import { makeRealRebasePort } from "#server/rebase-port.ts";
import { kiln, startKilnOwner } from "./support/kiln.ts";

async function made(run: (w: { root: string; config: string; host: string; factory: FirstFactory }) => Promise<void>): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "khome-"))), config = join(root, "settings"), repo = join(root, "elsewhere", "shop");
  try {
    cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), config, { recursive: true });
    put(repo, SHOP); gitIn(repo, "init", "-q", "-b", "main"); commitAll(repo, "shop");
    const home = createKilnHome({ configDir: config, diskBudgetGB: 1, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const factory = await createFirstFactory({ home, repoSource: { kind: "local-clone", pathOrUrl: repo }, profile: "local-only", name: "Shop", actor: "zsolt", checkedModels: [] });
    await run({ root, config, host: join(root, "host"), factory });
  } finally { rmSync(root, { recursive: true, force: true }); }
}

test("the owner of a factory that setup made takes its settings, code and knowledge base from where its store is", () => made(async ({ config, host, factory }) => {
  const owner = startKilnOwner(factory.storePath, {}, 20_000, undefined, ["--host-dir", host]);
  try {
    await owner.ready;
    const client = await connect(channelSocketPath(factory.storePath));
    try {
      const about = await client.bench.about();
      assert.ok(!("refused" in about), JSON.stringify(about));
      assert.deepEqual([about.factoryId, about.repoPath, about.configDir, about.vaults], ["shop", factory.worktreePath, config, { factory: factory.wikiPath, workshop: join(config, "workshop", "wiki") }]);
    } finally { client.close(); }
    assert.ok(existsSync(join(factory.wikiPath, ".git")), "its knowledge base is there before anything writes to it");
  } finally { owner.kill("SIGTERM"); await owner.exited; }
}));

test("right after setup the owner waits for the process that still reads the first sources, and does not wait for another owner", () => made(async ({ host, factory }) => {
  const reading = await openFactory({ store: factory.storePath });
  const owner = startKilnOwner(factory.storePath, {}, 30_000, undefined, ["--host-dir", host]);
  try {
    for (const until = Date.now() + 15_000; !/note: this factory is in use by process/.test(owner.stdout()); await new Promise((r) => setTimeout(r, 50))) assert.ok(Date.now() < until, owner.stdout() + owner.stderr());
    assert.doesNotMatch(owner.stdout(), /listening/);
    await reading.close();
    await owner.ready;
    const second = await kiln(["owner", "--store", factory.storePath, "--host-dir", host], {}, 20_000);
    assert.equal(second.code, 1);
    assert.match(second.stderr, /StoreOwned/);
  } finally { await reading.close().catch(() => {}); owner.kill("SIGTERM"); await owner.exited; }
}));

test("the worktree that a Merge gate rebases is found in the registry beside the settings", () => made(async ({ config, factory }) => {
  const at = await makeRealRebasePort(config, "shop").head!("demo" as never);
  assert.equal(at?.head, gitIn(factory.worktreePath, "rev-parse", "HEAD").trim());
}));

test("a factory that is not running is found from its store alone, for the code as it is", () => made(async ({ config, host, factory }) => {
  const scanned = await kiln(["scan", "start", "--store", factory.storePath, "--repo-path", factory.worktreePath, "--vault-path", factory.wikiPath, "--config-dir", config, "--factory-id", "shop", "--model", "none"], {}, 60_000);
  assert.equal(scanned.code, 0, scanned.stdout + scanned.stderr);
  const r = await kiln(["concept", "as-is", "--measured-only", "--store", factory.storePath, "--host-dir", host], {}, 60_000);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /as-is-map: a draft of \d+ measured sentences/);
  assert.match((await kiln(["concept", "show", "as-is-map", "--store", factory.storePath, "--host-dir", host])).stdout, /System map of shop, as it is/);
}));

test("a factory without its own copy of the code is not started on another folder; one that setup did not make is as before", () => made(async ({ root, config, host, factory }) => {
  assert.equal(factoryHome(join(root, "store")), undefined);
  assert.equal(codeOf(join(root, "store"), config), root);
  rmSync(factory.worktreePath, { recursive: true });
  const r = await kiln(["owner", "--store", factory.storePath, "--host-dir", host], {}, 20_000);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /own copy of the product's code is gone/);
  assert.doesNotMatch(r.stdout, /listening/);
  assert.notEqual(factory.wikiPath, DEFAULT_FACTORY_VAULT_PATH);
}));

test("the owner writes where it was told to, says where that is, and refuses an option it does not know or a second knowledge base", () => made(async ({ root, config, host, factory }) => {
  const other = join(root, "elsewhere"), vault = join(root, "my-wiki"), o = startKilnOwner(join(other, "store"), {}, 40_000, config, ["--host-dir", host, "--vault-path", vault]);
  try {
    await o.ready;
    assert.ok(o.stdout().includes(`knowledge base: ${vault}\n`), o.stdout());
    const client = await connect(channelSocketPath(join(other, "store")));
    try { const about = await client.bench.about(); assert.ok(!("refused" in about)); assert.equal(about.vaults.factory, vault); } finally { client.close(); }
  } finally { o.kill("SIGTERM"); await o.exited; }
  const typo = await kiln(["owner", "--store", join(other, "store"), "--vault", vault]);
  assert.equal(typo.code, 2);
  assert.match(typo.stderr, /--vault is not an option of this command/);
  const two = await kiln(["owner", "--store", factory.storePath, "--host-dir", host, "--vault-path", vault]);
  assert.equal(two.code, 1);
  assert.match(two.stderr, /knowledge base is .*wiki, and --vault-path names/);
  const home = factoryHome(factory.storePath)!;
  assert.equal(vaultOf(home, home.vault, "/x"), home.vault);
  assert.equal(vaultOf(undefined, undefined, "/x"), "/x");
}));
