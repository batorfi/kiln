// r16 T037 — a real `kiln owner` process, launched from THIS binary (not a test harness), actually has a lane and real workers:
// admitting a feature whose gates name a real role (fixtures/walk-real-worker.json) makes the owner acquire a lane lease for a
// real model and settle a unit with a real conversation's result — never `s.lane: undefined` (notes.md, found at T004). The
// drive stops right after gate0's approval, before deciding the next gate, so this stays a narrow wiring proof — T038 drives the
// WHOLE walk to Merge. Live-model tier (T005): skips by name, never silently, when Ollama or the pinned model is not reachable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { probeWorkModel, skipOption } from "../../../tests/live-gate.ts";
import { drive, kiln as driveKiln } from "../../../tests/walk/drive.ts";
import { kiln, json } from "./support/kiln.ts";
import { startKilnOwner } from "./support/kiln.ts";

const fxPath = fileURLToPath(new URL("../../../fixtures/walk-real-worker.json", import.meta.url));

test("a real kiln owner process acquires a lane lease and settles a unit with a real conversation's result", async (t) => {
  const status = await probeWorkModel();
  const skip = skipOption(status).skip;
  if (skip) { t.skip(skip); return; }

  const dir = mkdtempSync(join(tmpdir(), "k16-owner-wiring-"));
  const store = join(dir, "s");
  const workspace = join(dir, "ws");
  mkdirSync(workspace, { recursive: true });

  // the committed fixture's workspace is a relative placeholder for the quickstart demo; this test points it at a real tmpdir
  const fixture = JSON.parse(readFileSync(fxPath, "utf8"));
  fixture.script.real.workspace = workspace;
  for (const r of Object.values(fixture.script.real.roles) as { model: string }[]) r.model = status.model;
  const walkPath = join(dir, "walk.json");
  writeFileSync(walkPath, JSON.stringify(fixture));

  const owner = startKilnOwner(store, {}, 20_000);
  t.after(async () => { owner.kill(); await owner.exited; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }); // in this order: an owner that still writes would keep the folder, and then nobody would end the owner
  await owner.ready;

  const admit = await kiln(["feature", "admit", "--store", store, "--key", "k1", "--feature", "demo", "--walk", walkPath]);
  assert.equal(admit.code, 0, admit.stderr);
  assert.equal(json(admit).status, "created");

  // approve gate0 only, then STOP right as the next (real) gate opens — its units already ran to get there, which is
  // all this narrow test needs; driving the whole walk to Merge is T038's job, not this wiring proof's
  await drive({ store, feature: "demo", script: { gate0: { kind: "approve", admit: {} }, "*": { kind: "approve", stop: true } }, patienceMs: 90_000 });

  const shown = await driveKiln(["record", "show", "--store", store, "--run", "demo"]);
  assert.equal(shown.code, 0, shown.stderr);
  const events = shown.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

  const acquired = events.find((e: any) => e.type === "lane.acquired");
  assert.ok(acquired, `no lane.acquired in the record — a real role unit never reached the lane at all\n${JSON.stringify(events, null, 2)}`);
  assert.equal(acquired.data.model, status.model, "the lane must have acquired for the real role's own model, not undefined or a placeholder");

  const settled = events.find((e: any) => e.type === "unit.settled");
  assert.ok(settled, `no unit.settled in the record — the real conversation never completed\n${JSON.stringify(events, null, 2)}`);
});

// r17 T030, User Story 2 Acceptance Scenario 4: `kiln owner` refuses to start, by name, against a tree with no
// `kiln.config/` directory at all — never silently falling back to anything hardcoded. `--config-dir` (new this
// row) points the real CLI binary at an arbitrary tree instead of the repository's own, so this is provable
// without touching the real one. No live-model gate needed: this fails before any lane/residency is constructed,
// so it runs unconditionally, live Ollama or not.
test("kiln owner --config-dir pointed at a directory with no kiln.config/ fails by name, before any lane or residency object exists", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k17-owner-no-config-"));
  try {
    const store = join(dir, "s");
    // deliberately never created — "no kiln.config/ directory AT ALL" (Acceptance Scenario 4), not an empty one
    // (an empty-but-existing directory is a DIFFERENT, already-covered case: checkConfig's own config-vacuous)
    const noConfigDir = join(dir, "does-not-exist-at-all");
    const result = await kiln(["owner", "--store", store, "--config-dir", noConfigDir], {}, 10_000);
    assert.notEqual(result.code, 0, `expected a non-zero exit; stdout=${result.stdout} stderr=${result.stderr}`);
    assert.match(result.stderr, /ConfigDirectoryMissingError/, `expected the refusal to name ConfigDirectoryMissingError; got:\n${result.stderr}`);
    assert.doesNotMatch(result.stdout, /listening/, "a refused startup must never print \"listening\" — no lane/residency should ever have been reached");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a real owner puts back what the list of its knowledge base has lost, and looks into no base that it was not given", async (t) => {
  const { execFileSync } = await import("node:child_process"), { ensureVault } = await import("#knowledge/vault.ts"), dir = mkdtempSync(join(tmpdir(), "k69-owner-list-")), store = join(dir, "s"), vault = join(dir, "wiki"), git = (...a: string[]): string => execFileSync("git", a, { cwd: vault, encoding: "utf8" });
  await ensureVault(vault); const list = join(vault, "index.md"), was = readFileSync(list, "utf8"), keep = (): void => { git("add", "-A"); git("commit", "-qm", "x\n\nkiln-unit: 1"); };
  writeFileSync(join(vault, "pages/lost.md"), "# The lost\n"); writeFileSync(list, `${was}\n- [[lost]]: The lost\n`); keep(); writeFileSync(list, was); keep();
  const owner = startKilnOwner(store, {}, 20_000, undefined, ["--vault-path", vault]); t.after(async () => { owner.kill(); await owner.exited; rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); });
  await owner.ready; for (let i = 0; !/complete again/.test(owner.stdout()) && !/could not be looked through/.test(owner.stderr()) && i < 200; i++) await new Promise((r) => setTimeout(r, 25));
  assert.match(owner.stdout(), /the list of the factory's knowledge base is complete again: 1 page was missing/, owner.stderr()); assert.match(readFileSync(list, "utf8"), /\[\[lost\]\]/); assert.doesNotMatch(owner.stdout(), /workshop's knowledge base/);
});
