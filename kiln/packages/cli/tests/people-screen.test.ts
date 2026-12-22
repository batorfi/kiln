// `packages/cli/src/people-screen.ts` (r39, US6, T048, FR-013): a solo workshop (the synthetic single-owner
// `rosterEntries` shape, no real roster set) shows the single-person People screen unchanged in shape; a real
// multi-person roster shows every person, each sharing this ONE workshop's own real `factories`/`host`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { peopleScreenData } from "../src/people-screen.ts";

test("a solo workshop (no real roster) shows the single synthetic owner entry as both the list and the detail", () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-people-screen-"));
  try {
    const entries = [{ person: "zsolt", roles: ["Decider"] }];
    const data = peopleScreenData(entries, join(dir, "host"), "zsolt") as { people: unknown[]; detail: { name: string; rows: { label: string }[] } };
    assert.equal(data.people.length, 1);
    assert.equal(data.detail.name, "zsolt");
    assert.deepEqual(data.detail.rows.map((r) => r.label), ["Factories", "Host", "Role"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a real multi-person roster lists every person sharing this one workshop's own factories/host; detail follows the current person", () => {
  const dir = mkdtempSync(join(tmpdir(), "k39-people-screen-"));
  try {
    const entries = [{ person: "zsolt", roles: ["Decider"] }, { person: "mira", roles: ["Operator"] }];
    const hostDir = join(dir, "host");
    const data = peopleScreenData(entries, hostDir, "mira") as { people: { name: string; factories: string; host: string; role: string }[]; detail: { name: string } };
    assert.equal(data.people.length, 2);
    assert.equal(data.people[0].factories, data.people[1].factories, "every person shares this ONE workshop's own factories, never per-person fabrication");
    assert.equal(data.people[0].host, data.people[1].host);
    assert.equal(data.people.find((p) => p.name === "zsolt")!.role, "Decider");
    assert.equal(data.detail.name, "mira", "detail follows the current person, not always the first roster entry");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
