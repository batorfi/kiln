// `kiln check config --apply` (r17, T041, contracts/config-apply.md): checks the WHOLE tree once (FR-031's
// all-or-nothing — a bundled edit where only one file is valid applies NEITHER), then, only if that passes,
// scans every file under `kiln.config/` for one whose current bytes differ from what the record last named
// as its `afterDigest` (or that the record has never recorded at all — its own first version). Each such
// file commits exactly one event (`agent.version-changed` for `agents/<role>.md`, `config.changed`
// otherwise), via this package's own ownerless writer (`admin.ts`) — the SAME mechanism `model-commands.ts`
// already uses, not a second way to get a `Services` object (research R17).
//
// r33 (research.md R2): lives in `durable`, not `cli`, so `durable/src/gate/move.ts`'s own gate0 admission
// handler can call it directly (`durable` imports `record`; `cli` imports `durable` — the reverse direction
// does not exist) — `kiln check config --apply` (`cli/src/config-commands.ts`) and a factory's own admission
// now both call this ONE function, never two independently-drifting ways to write a config change.
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkConfig, walkAllFiles } from "#record/config/check.ts";
import { digestOf } from "#record/config/blob.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { appendEvent } from "./append.ts";
import { writeConfigBlob } from "./config-blob.ts";
import { latestConfigEventsByFile } from "./config-events.ts";
import { openAdminWriter, type AdminWriter } from "../admin.ts";
import { runCommand } from "../commands.ts";
import type { Event } from "#contracts/events/types.ts";
import type { Services } from "../services.ts";

/** The role whose `agents/<role>.md` is `file` — `undefined` for any other path (tiers.yaml, providers/*.yaml, models.yaml, factories/*.yaml). */
function roleForFile(parsed: ParsedConfig, file: string): { name: string; roleFile: ReturnType<ParsedConfig["roles"]["get"]> } | undefined {
  for (const [name, roleFile] of parsed.roles) if (roleFile?.file === file) return { name, roleFile };
  return undefined;
}

export interface ApplyResult {
  applied: { file: string; event: string }[];
}
export interface ApplyRefusal {
  refused: { code: string; file?: string; detail: string }[];
  /** Files from this SAME --apply call already committed durably before the refusal (found during code
   * review, R25): the per-file commit loop is not atomic — a later file's refusal does not roll back an
   * earlier file's already-appended event. Absent (never present) when the refusal happened before any
   * commit at all (the whole-tree checkConfig gate or the version-bump pre-check). */
  applied?: { file: string; event: string }[];
}

export interface PendingFile { file: string; content: string; afterDigest: string; /** The record's last word on it. */ last: Event | undefined }
/** r61 (FR-033): the files that are different from what the record says of them, and the roles among them whose version was not raised. What an apply would take in, all of it. */
export async function pendingConfig(storeDir: string, dir: string, parsed: ParsedConfig): Promise<{ candidates: PendingFile[]; violations: { code: string; file: string; detail: string }[] }> {
  const prior = await latestConfigEventsByFile(storeDir), candidates: PendingFile[] = [];
  for (const file of walkAllFiles(dir)) {
    if (file === "setup.yaml") continue; // r70: where `kiln init` stands. KILN writes it, and nobody has to agree to it
    const content = readFileSync(join(dir, file), "utf8"), afterDigest = digestOf(content), last = prior.get(file);
    if (last && (last.data as { afterDigest?: unknown }).afterDigest === afterDigest) continue; // unchanged since the record's own last word on this file
    candidates.push({ file, content, afterDigest, last });
  }
  const violations: { code: string; file: string; detail: string }[] = [];
  for (const c of candidates) {
    const role = roleForFile(parsed, c.file);
    if (!role || !c.last || c.last.type !== "agent.version-changed") continue; // no prior version to have failed to bump (R6: a first version is never refused)
    const priorToVersion = Number((c.last.data as { toVersion?: unknown }).toVersion), currentVersion = Number(role.roleFile!.version);
    if (priorToVersion === currentVersion) violations.push({ code: "agent-version-not-bumped", file: c.file, detail: `${c.file}: content changed but "version" stayed ${currentVersion} (last recorded as ${priorToVersion}) — bump the version field for this edit to be recorded (R6)` });
  }
  return { candidates, violations };
}

/** Applies every changed file under `dir` into `storeDir`'s record, as `actor`. `keyOf`, when given, overrides
 * the auto-derived `runCommand` key for one file (test seam only — see config-commands.test.ts's own
 * key-conflict case; research R18 explains why the real key is per-file, version/digest-derived, never
 * reused across a LEGITIMATE later edit to the same file).
 *
 * **T048 (research R20): where the R6 "content changed but version did not" refusal actually lives.** The
 * task text named `record/src/config/schema.ts` — impossible: `checkConfig` is a PURE, single-snapshot
 * function with no notion of "before," and "an edit whose content changed but version did not" is inherently
 * a before/after comparison. This function already has the one thing that comparison needs (`prior`, the
 * record's own last word on each file) and it already enforces FR-031's "whole tree, all-or-nothing" rule —
 * so this is a SECOND, equally whole-tree pre-check: every candidate change is scanned FIRST (no commit yet);
 * any role file whose content changed but whose `version` is the SAME as what was last recorded refuses the
 * ENTIRE apply, by name, before anything is written — never silently accepted as an ordinary
 * `agent.version-changed` with `fromVersion === toVersion` (R6's own guarantee).
 *
 * r59: `through` writes with a writer that is open already — a running factory's own (`config.apply` on the channel). A second connection beside it would make the factory's next write clash. */
export async function applyConfigChange(storeDir: string, dir: string, actor: string, keyOf?: (file: string) => string, through?: Pick<AdminWriter, "run">): Promise<ApplyResult | ApplyRefusal> {
  const check = checkConfig(dir, v2.roster);
  if (!check.ok) return { refused: check.failures };
  const parsed = check.parsed!;

  const { candidates, violations } = await pendingConfig(storeDir, dir, parsed);
  if (violations.length) return { refused: violations };

  const applied: { file: string; event: string }[] = [];
  for (const { file, content, afterDigest, last } of candidates) {
    const role = roleForFile(parsed, file);
    const kind = role ? "agent.version-changed" : "config.apply";
    const beforeDigest = last ? (last.data as { afterDigest?: unknown }).afterDigest as string | undefined : undefined;
    const fromVersion = last && last.type === "agent.version-changed" ? ((last.data as { toVersion?: unknown }).toVersion as number) : null;
    // the key names the TRANSITION (what it moves FROM), not just the destination content/version (found
    // during code review, R26): without `from`, reverting a file back to byte-identical earlier content —
    // or a role back to a version it already held — reproduces the exact key+request of that earlier
    // commit, so runCommand reports "repeat" below and the revert would be silently never recorded.
    const key = keyOf
      ? keyOf(file)
      : role
        ? `config-apply:${file}:v${String(role.roleFile!.version)}:from:${fromVersion ?? "none"}`
        : `config-apply:${file}:${afterDigest}:from:${beforeDigest ?? "none"}`;

    // research R19 (found during T045's own verification): the underlying storage layer mints a new
    // document/task id from an in-memory, per-connection counter and only checks it against the file at
    // COMMIT time — this writer and a LIVE `kiln owner` ALSO busy creating new tasks/documents can race for
    // the same id. The LOSER is safely refused (`store-error`, never corrupted) — exactly the class this
    // project's own convention already names ("a refusal is an answer... retry the same key", gate-commands.ts
    // header) — retried here a few times with a short backoff, since the race is transient by nature: the
    // retry's OWN `openAdminWriter` call re-reads the file fresh, past whatever just claimed the colliding id.
    let outcome: Awaited<ReturnType<typeof commitOnce>> | undefined;
    for (let attempt = 0; attempt < 10; attempt++) {
      outcome = await commitOnce();
      if (!(outcome.status === "refused" && outcome.reason === "store-error")) break;
      await new Promise((r) => setTimeout(r, 20));
    }
    async function commitOnce() {
      const own = through ? undefined : await openAdminWriter(storeDir);
      try {
        return await (through ?? own!).run(
          key,
          kind,
          { file, afterDigest },
          async (tx) => {
            const { ref: afterRef, digest } = await writeConfigBlob(tx, content);
            const beforeRef = last ? (last.data as { afterRef?: unknown }).afterRef as string | undefined : undefined;
            const beforeDigest = last ? (last.data as { afterDigest?: unknown }).afterDigest as string | undefined : undefined;
            if (role) {
              const toVersion = Number(role.roleFile!.version);
              const fromVersion = last && last.type === "agent.version-changed" ? ((last.data as { toVersion?: unknown }).toVersion as number) : null;
              await appendEvent(tx, {
                type: "agent.version-changed", subject: "factory", at: Date.now(), actor, cause: key,
                data: { role: role.name, fromVersion, toVersion, ...(beforeRef ? { beforeRef, beforeDigest } : {}), afterRef, afterDigest: digest },
              });
            } else {
              await appendEvent(tx, {
                type: "config.changed", subject: "factory", at: Date.now(), actor, cause: key,
                data: { file, ...(beforeRef ? { beforeRef, beforeDigest } : {}), afterRef, afterDigest: digest },
              });
            }
            return { file };
          },
          actor,
        );
      } finally {
        await own?.close();
      }
    }
    const eventType = kind === "agent.version-changed" ? "agent.version-changed" : "config.changed";
    if (outcome!.status === "applied") applied.push({ file, event: eventType });
    else if (outcome!.status !== "repeat") return { refused: [{ code: outcome!.reason, file, detail: JSON.stringify(outcome) }], ...(applied.length ? { applied } : {}) };
    // "repeat" (the SAME key+request as an already-committed attempt) commits nothing new — correctly
    // absent from `applied`; with `fileOf`'s own file↔role mapping intact, the "unchanged" `continue` above
    // already catches ordinary re-runs, so this only fires for a genuine retried attempt, never silently.
  }
  return { applied };
}

/** The same, from inside a running factory, with its own writer. */
export const applyThrough = (s: Services, by: string): Promise<ApplyResult | ApplyRefusal> =>
  applyConfigChange(s.storeDir, s.configDir, by, undefined, { run: (key, kind, request, effect, actor) => runCommand(s, key, kind, request, effect, actor) });
export const treeAt = (dir: string): string => { try { return realpathSync.native(dir); } catch { return resolve(dir); } };
