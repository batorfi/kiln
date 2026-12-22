// r29 (T009/T010, research.md R5): the Decider guard for charter/design-system approval — the same role check
// `durable/src/gate/move.ts` makes, tolerant of the lowercase role and bare owner name `createKilnHome` writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeRoster } from "#record/config/read.ts";
import { createKilnHome } from "#server/setup/registry.ts";
import { requireDecider } from "#server/setup/approver.ts";

function workshop() {
  const dir = mkdtempSync(join(tmpdir(), "k29approver-"));
  createKilnHome({ configDir: dir, diskBudgetGB: 50, name: "w", owner: "zsolt", ownerKey: { keyId: "zsolt", publicKey: "p", privateKeyPath: "/k.pem" }, heldSteps: [], actor: "zsolt" });
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test("a workshop with no workshop.yaml never refuses (absent degrades to never acting)", () => {
  const dir = mkdtempSync(join(tmpdir(), "k29approver-none-"));
  try {
    assert.deepEqual(requireDecider(dir, "human@anyone"), { ok: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a solo owner holds decider by default, under either spelling of their own name — never blocked", () => {
  const w = workshop();
  try {
    assert.deepEqual(requireDecider(w.dir, "zsolt"), { ok: true });
    assert.deepEqual(requireDecider(w.dir, "human@zsolt"), { ok: true });
  } finally {
    w.cleanup();
  }
});

test("someone who is not on the roster is refused with a decider's-approval-needed detail", () => {
  const w = workshop();
  try {
    const r = requireDecider(w.dir, "human@mallory");
    assert.equal(r.ok, false);
    assert.match((r as { detail: string }).detail, /decider's approval is needed/);
  } finally {
    w.cleanup();
  }
});

test("with a real roster, a member without the Decider role is refused and one with it is allowed", () => {
  const w = workshop();
  try {
    writeRoster(w.dir, [{ person: "zsolt", roles: ["Decider"] }, { person: "anna", roles: ["Operator"] }]);
    assert.equal(requireDecider(w.dir, "human@anna").ok, false);
    assert.equal(requireDecider(w.dir, "human@zsolt").ok, true);
  } finally {
    w.cleanup();
  }
});
