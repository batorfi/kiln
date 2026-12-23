// r39 (PPL-1, T026): `rosterEntries`/`roleFor`/`canEditRoster` — pure, no I/O.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canEditRoster, roleFor, rosterEntries } from "#record/config/roster.ts";
import type { WorkshopConfigFile } from "#record/config/read.ts";

function workshop(overrides: Partial<WorkshopConfigFile> = {}): WorkshopConfigFile {
  return { name: "w", owner: "zsolt", roles: ["Decider", "Operator"], keyId: "k1", publicKey: "pk", privateKeyPath: "/pk", roster: undefined, file: "workshop.yaml", ...overrides };
}

test("rosterEntries: absent roster derives a single synthetic entry from owner/roles; a real roster is used as-is", () => {
  const synthetic = rosterEntries(workshop());
  assert.deepEqual(synthetic, [{ person: "zsolt", roles: ["Decider", "Operator"] }]);

  const real = rosterEntries(workshop({ roster: [{ person: "zsolt", roles: ["Decider"] }, { person: "mira", roles: ["Operator"] }] }));
  assert.deepEqual(real, [{ person: "zsolt", roles: ["Decider"] }, { person: "mira", roles: ["Operator"] }]);

  assert.deepEqual(rosterEntries(undefined), []);
});

test("roleFor: true only for a listed person holding exactly that role", () => {
  const entries = [{ person: "zsolt", roles: ["Decider"] }, { person: "mira", roles: ["Operator"] }];
  assert.equal(roleFor(entries, "zsolt", "Decider"), true);
  assert.equal(roleFor(entries, "mira", "Decider"), false);
  assert.equal(roleFor(entries, "someone-else", "Decider"), false);
});

test("canEditRoster: true for a listed Decider, true for the sole owner with no roster configured yet, false otherwise", () => {
  const synthetic = rosterEntries(workshop());
  assert.equal(canEditRoster(synthetic, "zsolt"), true, "the solo owner, no roster configured yet");

  const real = [{ person: "zsolt", roles: ["Decider"] }, { person: "mira", roles: ["Operator"] }];
  assert.equal(canEditRoster(real, "zsolt"), true, "a listed Decider");
  assert.equal(canEditRoster(real, "mira"), false, "an Operator, not a Decider, on a real multi-entry roster");
  assert.equal(canEditRoster(real, "stranger"), false);
});

test("the owner setup writes down is the person who decides at a gate, in either spelling; no other kind of actor is (r59)", () => {
  const made = rosterEntries({ name: "w", owner: "zsolt", roles: ["operator", "decider", "curator"] } as WorkshopConfigFile);
  assert.ok(roleFor(made, "human@zsolt", "Decider") && roleFor(made, "zsolt", "Curator") && roleFor([{ person: "human@mira", roles: ["Decider"] }], "mira", "Decider"));
  for (const other of ["script:zsolt", "agent@zsolt", "human@zsolt2", "human@", ""]) assert.equal(roleFor(made, other, "Decider"), false, other);
  assert.equal(roleFor(made, "human@zsolt", "Auditor"), false);
});
