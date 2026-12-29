// Unit events (r15, research R11): a unit is the smallest piece of scripted or real work. `owner` is "factory" or "task:<id>" of the task that created it.
import { contentPair, entry, int, intOrNull, nonEmpty, obj, oneOfStr, str, type CatalogEntry } from "./builder.ts";
import type { Event, Ctx } from "../types.ts";

const unit = obj({ unit: int, label: str, owner: nonEmpty });
// r36 (research R7): what a step says of itself when it ends. All optional, so that older entries stay valid as they are; the findings only as their number, since their words are in the archive.
const unitSettled = obj({ unit: int, label: str, owner: nonEmpty, role: nonEmpty, model: nonEmpty, verdict: oneOfStr("approve", "objection"), findings: int }, ["unit", "label", "owner"]);
// A step that failed, and why. No event of this type was ever written before the reason was added, so version 1 could take it. Records of the first shape would still read: the reason is optional.
const unitFailed = obj({ unit: int, label: str, owner: nonEmpty, reason: str }, ["unit", "label", "owner"]);

// r21 (HITL-1, data-model.md §3, contracts/steering.md): the steering message's own text is never embedded
// directly in the event — a ref+digest pair, the SAME convention a corrective move's `note` already uses.
const unitSteered = obj({ unit: int, by: nonEmpty, ...contentPair("text") }, ["unit", "by", "textRef", "textDigest"]);

// r17 T050 (research R13): `unit.started` moves to schema version 2 — `roleVersion: int | null`, required.
// `null` only for an upcasted pre-r17 version-1 event (no role version to name); a real integer on every
// event this row's code emits (every real step now binds to one of this row's six roles, each with a
// mandatory `version` field — FR-002). This is the catalog's first entry to actually use its own
// versions/upcast/downcast machinery beyond version 1 (R13's own text).
const unitStartedV2 = obj({ unit: int, label: str, owner: nonEmpty, roleVersion: intOrNull });
const unitStarted: CatalogEntry = {
  ...entry("unit.started", unitStartedV2),
  current: 2,
  versions: { 1: unit, 2: unitStartedV2 },
  // Pure and lossless: adds `roleVersion: null` (upcast) / strips it back out (downcast) — nothing else
  // about the event changes. `checks/record.ts`'s own upcaster-losslessness proof needs a REAL version-1
  // sample to run this against; see research R20 for where that sample actually comes from (none of the
  // existing fixtures/stores/r14-outbox-samples.json predates `unit.started` itself).
  upcast: { 1: (e: Event, _ctx: Ctx): Event => ({ ...e, data: { ...(e.data as Record<string, unknown>), roleVersion: null } }) },
  downcast: {
    1: (e: Event, _ctx: Ctx): Event => {
      const { roleVersion: _roleVersion, ...rest } = e.data as Record<string, unknown>;
      return { ...e, data: rest };
    },
  },
};

export const unitEntries: CatalogEntry[] = [
  ...["unit.queued", "unit.aborted"].map((t) => entry(t, unit)),
  entry("unit.settled", unitSettled),
  entry("unit.failed", unitFailed), // written by the walk when it sees the step's end: the library ends a failed unit itself, outside any commit of ours
  unitStarted,
  entry("unit.steered", unitSteered),
  // r69 (research R6, R8): a step took a word of a person into this reply; and a person asked that it stops. That it ended stands in `unit.aborted`.
  entry("unit.word-read", obj({ unit: int, word: int, reply: int })),
  entry("unit.stop-asked", obj({ unit: int, by: nonEmpty })),
];
