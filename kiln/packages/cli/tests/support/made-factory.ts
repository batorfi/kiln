// A factory as `kiln init` lays it out, for a small shop of our own: a real owner on it reads nothing of this repository.
import { cpSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFirstFactory, createKilnHome, type FirstFactory } from "#server/setup/registry.ts";
import { gitIn, SHOP } from "../../../explore/tests/support/world.ts";
import { commitAll, put } from "../../../scan/tests/support/repo.ts";

export async function made(run: (w: { root: string; config: string; host: string; factory: FirstFactory }) => Promise<void>): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "khome-"))), config = join(root, "settings"), repo = join(root, "elsewhere", "shop");
  try {
    cpSync(fileURLToPath(new URL("../../../../fixtures/kiln.config-valid", import.meta.url)), config, { recursive: true });
    put(repo, SHOP); gitIn(repo, "init", "-q", "-b", "main"); commitAll(repo, "shop");
    const home = createKilnHome({ configDir: config, diskBudgetGB: 1, name: "demo", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
    const factory = await createFirstFactory({ home, repoSource: { kind: "local-clone", pathOrUrl: repo }, profile: "local-only", name: "Shop", actor: "zsolt", checkedModels: [] });
    await run({ root, config, host: join(root, "host"), factory });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
