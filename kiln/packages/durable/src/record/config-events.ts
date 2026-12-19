// `config.changed`/`agent.version-changed` read-side helpers (r17 T041/T046). `durable/kiln.json` names this
// package "the only importer of the library (src/library/)" — `cli/src/config-commands.ts` needs to read the
// record BEFORE it writes (to find a file's prior recorded state), but reaches `library/open.ts`'s
// `openReader` only through here, never directly, so that convention holds for this row too.
import type { Event } from "#contracts/events/types.ts";
import { readConfigBlob } from "./config-blob.ts";
import { collect, fromReader, headOf, readRecord } from "./read.ts";
import { openReader } from "../library/open.ts";

const CONFIG_EVENT_TYPES = new Set(["config.changed", "agent.version-changed"]);
/** T043's own three triggers — `model.checked` included even though `config-roster.ts` never reads
 * `capabilities` itself, matching the task text's own list rather than narrowing it on this file's
 * say-so alone. */
const REFRESH_TRIGGER_TYPES = new Set(["config.changed", "agent.version-changed", "model.checked"]);

/** `config.changed`'s own `data.file` names the file directly; `agent.version-changed` (data-model.md §7's
 * schema: `role`, `fromVersion`, `toVersion`, no `file` field at all) names it only indirectly, through
 * `role` — `agents/<role>.md` is a 1:1, by-construction mapping (one role, one file, R11), so this derives
 * it rather than requiring a second, redundant field two sources of truth could drift from. */
function fileOf(e: Event): string | undefined {
  if (e.type === "agent.version-changed") {
    const role = (e.data as { role?: unknown }).role;
    return typeof role === "string" ? `agents/${role}.md` : undefined;
  }
  const file = (e.data as { file?: unknown }).file;
  return typeof file === "string" ? file : undefined;
}

/** Every prior `config.changed`/`agent.version-changed` event, keyed by the file it names, keeping only the
 * LATEST one per file (read in seq order, so a later event overwrites an earlier one for the same file).
 * Opens a FRESH reader — no owner, no lock — the same "read outside" category `kiln record show` uses. */
export async function latestConfigEventsByFile(storeDir: string): Promise<Map<string, Event>> {
  const reader = await openReader(storeDir);
  try {
    const events = await collect(readRecord(fromReader(reader)));
    const out = new Map<string, Event>();
    for (const e of events) {
      if (!CONFIG_EVENT_TYPES.has(e.type)) continue;
      const file = fileOf(e);
      if (file) out.set(file, e);
    }
    return out;
  } finally {
    await reader.close();
  }
}

/** T043 (research R18): the owner process has no in-process way to notice a commit from a DIFFERENT
 * connection — `onAppended` (library/tasks.ts) fires only for a commit THIS store instance makes, and
 * `config-commands.ts`/`model-commands.ts` write through `admin.ts`'s own, separate connection (R17). A
 * poller calls this each tick with the seq it last saw; it reads ONLY the new range (cheap: `headOf` first,
 * a full record re-scan only if the head actually moved), and reports whether anything in it is one of the
 * three types that should invalidate a cached `ParsedConfig`. The caller advances past EVERY new seq
 * regardless (returned as `seq`), so an irrelevant commit (a `gate.opened`, a `unit.settled`, anything else
 * the live owner's OWN work already produces) is never re-scanned on the next tick. */
export async function newRelevantEventsSince(storeDir: string, sinceSeq: number): Promise<{ seq: number; relevant: boolean }> {
  const reader = await openReader(storeDir);
  try {
    const { next } = await headOf(fromReader(reader));
    const head = next - 1;
    if (head <= sinceSeq) return { seq: sinceSeq, relevant: false };
    const events = await collect(readRecord(fromReader(reader), { from: sinceSeq + 1, to: head }));
    return { seq: head, relevant: events.some((e) => REFRESH_TRIGGER_TYPES.has(e.type)) };
  } finally {
    await reader.close();
  }
}

/** r33 (data-model.md §12, S9 "Models & policy" R5): every `model.checked` event, keyed by `modelId`,
 * keeping only the LATEST one per model (the SAME "read outside, latest wins" shape as `latestConfigEventsByFile`). */
export async function latestModelCheckedEvents(storeDir: string): Promise<Map<string, Event>> {
  const reader = await openReader(storeDir);
  try {
    const events = await collect(readRecord(fromReader(reader)));
    const out = new Map<string, Event>();
    for (const e of events) {
      if (e.type !== "model.checked") continue;
      const modelId = (e.data as { modelId?: unknown }).modelId;
      if (typeof modelId === "string") out.set(modelId, e);
    }
    return out;
  } finally {
    await reader.close();
  }
}

/** r33 (data-model.md §12, S9 "Models & policy" R6): EVERY `config.changed`/`agent.version-changed` event,
 * newest first — unlike `latestConfigEventsByFile` (latest per file, for change-detection), the Changes log
 * shows the real history, not a collapsed snapshot. */
export async function configChangeLog(storeDir: string): Promise<Event[]> {
  const reader = await openReader(storeDir);
  try {
    const events = await collect(readRecord(fromReader(reader)));
    return events.filter((e) => CONFIG_EVENT_TYPES.has(e.type)).reverse();
  } finally {
    await reader.close();
  }
}

export interface FileVersion { event: Event; content: string }

/** T046: every version `file` has ever recorded, oldest first, each resolved to its real byte content via
 * the blob store — FR-042's "every past version reconstructable from the record alone," proven by actually
 * reading it back, not merely asserting the ref exists. */
export async function fileHistory(storeDir: string, file: string): Promise<FileVersion[]> {
  const reader = await openReader(storeDir);
  try {
    const events = await collect(readRecord(fromReader(reader)));
    const out: FileVersion[] = [];
    for (const e of events) {
      if (!CONFIG_EVENT_TYPES.has(e.type) || fileOf(e) !== file) continue;
      const afterRef = (e.data as { afterRef?: unknown }).afterRef;
      if (typeof afterRef !== "string") continue;
      const content = await readConfigBlob(reader, afterRef);
      if (content === undefined) throw new Error(`fileHistory: ${file}'s event #${e.seq} names blob ${afterRef}, which the store does not have`);
      out.push({ event: e, content });
    }
    return out;
  } finally {
    await reader.close();
  }
}
