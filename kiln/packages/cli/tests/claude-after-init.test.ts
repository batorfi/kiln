// The rehearsal of 2026-12-29: a factory that `kiln init` made runs in a workshop beside its settings. What a person allowed there holds, also when Claude names the store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { allowClaude } from "./support/allow-claude.ts";
import { AS_CLAUDE, kiln, startKilnOwner } from "./support/kiln.ts";
import { made } from "./support/made-factory.ts";

test("a factory of kiln init in a workshop of its own: with the name of the store alone, Claude gets what the person allowed, and a step is kept where the person looks for it", () => made(async ({ root, config, host, factory }) => {
  mkdirSync(host); const own = startKilnOwner(factory.storePath, {}, 60_000, undefined, ["--host-dir", host]), home = join(root, "me"); mkdirSync(home);
  try {
    await own.ready; const claude = (...a: string[]) => kiln([...a, "--store", factory.storePath], { ...AS_CLAUDE, HOME: home }, 60_000, root);
    assert.match((await claude("roadmap", "rows")).stderr, /may not ask about/);
    await allowClaude(host, config, factory.storePath);
    const rows = await claude("roadmap", "rows"); assert.equal(rows.code, 0, rows.stderr); const needs = await claude("needs"); assert.equal(needs.code, 0, needs.stderr);
    const kept = await claude("roster", "grant", "ben", "--role", "reviewer", "--by", "human@anna"); assert.match(kept.stdout, /Nothing is done yet/, kept.stderr);
    const list = await kiln(["confirm", "--list", "--host-dir", host, "--config-dir", config], { HOME: home }, 60_000, root); assert.match(list.stdout, /Ben gets the role reviewer/, list.stderr);
    assert.ok(existsSync(join(host, "workshop.sqlite")));
  } finally { own.kill("SIGTERM"); await own.exited; }
}));
