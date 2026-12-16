// r27 (contracts/kiln-health-cli.md, research.md R7): `kiln health [--host-dir <path>]`, `kiln health ack
// <id>`, `kiln health snooze <id> --for <duration>`. Reads/writes the workshop's own `WorkshopStore` directly —
// works whether or not `kiln workshop start` is running (FR-021's "unknown since" case IS a down supervisor,
// never a tool failure) — exactly the SAME "offline record read" convention `record-commands.ts` already uses.
import { writeFileSync } from "node:fs";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { buildDiagnosticBundle } from "#server/health/bundle.ts";
import { DEFAULT_UNKNOWN_SINCE_MS, isUnknownSince } from "#server/health/heartbeat.ts";
import { acknowledgeSignal, BrokenGuaranteeNeverSnoozed, snoozeSignal, WorkshopStore, type HealthSignal } from "#server/health/store.ts";
import { digestDue } from "#server/health/watcher.ts";
import { flags } from "./cli-flags.ts";

/** The repository's own `kiln.config/`, sibling of `kiln/` — identical resolution to `workshop-commands.ts`'s own `DEFAULT_CONFIG_DIR` (same nesting depth, `packages/cli/src/`). */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

const USAGE = `usage: kiln health [--host-dir <path>] [--json]
       kiln health ack <signal-id> [--host-dir <path>] [--by <actor>]
       kiln health snooze <signal-id> --for <duration> [--host-dir <path>] [--by <actor>]
       kiln health bundle [--out <path>] [--host-dir <path>] [--config-dir <path>]`;

const DEFAULT_ACTOR = "human@cli";

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

/** "30m" / "2h" / "1d" → milliseconds — the one duration shape `--for` accepts; anything else is a usage error by name. */
function parseDuration(s: string): number | undefined {
  const m = /^(\d+)(m|h|d)$/.exec(s);
  if (!m) return undefined;
  const unitMs = m[2] === "m" ? 60_000 : m[2] === "h" ? 3_600_000 : 86_400_000;
  return Number(m[1]) * unitMs;
}

/** FR-026/FR-007: an acknowledged warning stays visible but quiet — the full ten-part anatomy only reappears
 * the one day its digest is due (`digestDue`, the SAME predicate the watcher's own tick already checks before
 * stamping `lastDigestAt`); every other day it is one terse line, never the full notification again. */
function renderSignal(s: HealthSignal, now: number): string {
  if (s.state === "acknowledged" && !digestDue(s, now)) {
    return `[${s.severity}] ${s.headline}  (acknowledged, quiet — id: ${s.id})`;
  }
  const lines = [
    `[${s.severity}] ${s.headline}`,
    `  id: ${s.id}  state: ${s.state}`,
    `  2. subject: ${s.subject}`,
    `  3. severity: ${s.severity}`,
    `  4. since: ${new Date(s.since).toISOString()} (recurrence: ${s.recurrenceCount})`,
    `  5. why it matters: ${s.whyItMatters}`,
    `  6. evidence: ${JSON.stringify(s.evidence)}`,
  ];
  if (s.likelyCause) lines.push(`  7. likely cause (guess): ${s.likelyCause}`);
  if (s.suggestedAction) lines.push(`  8. what you could do: ${s.suggestedAction}`);
  if (s.directorAction) lines.push(`  9. already done by rule: ${s.directorAction}`);
  lines.push(`  10. clears when: ${s.clearsWhen}`);
  if (s.brokenGuarantee) lines.push("  BROKEN GUARANTEE — permanent, never snoozable");
  if (s.state === "acknowledged") lines.push("  (today's digest — acknowledged, still persisting; FR-026)");
  return lines.join("\n");
}

function renderHeartbeats(store: WorkshopStore, now: number, unknownSinceMs: number): string {
  const rows = store.listHeartbeats();
  if (rows.length === 0) return "no heartbeat recorded yet";
  return rows.map((h) => (isUnknownSince(h.lastSeenAt, now, unknownSinceMs) ? `${h.component}: unknown since ${new Date(h.lastSeenAt).toISOString()}` : `${h.component}: healthy (last seen ${new Date(h.lastSeenAt).toISOString()})`)).join("\n");
}

function list(rawArgs: string[]): number {
  const asJson = rawArgs.includes("--json");
  const f = flags(rawArgs.filter((a) => a !== "--json"));
  if ("error" in f) return usage(f.error);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const now = Date.now();
  const store = new WorkshopStore(hostDir);
  try {
    const signals = store.listSignals();
    if (asJson) {
      console.log(JSON.stringify({ signals, heartbeats: store.listHeartbeats().map((h) => ({ ...h, unknownSince: isUnknownSince(h.lastSeenAt, now) })) }));
      return 0;
    }
    console.log(signals.length === 0 ? "no open signal" : signals.map((s) => renderSignal(s, now)).join("\n\n"));
    console.log("");
    console.log(renderHeartbeats(store, now, DEFAULT_UNKNOWN_SINCE_MS));
    return 0;
  } finally {
    store.close();
  }
}

function ack(id: string | undefined, rawArgs: string[]): number {
  if (!id) return usage(`"ack" needs a signal id`);
  const f = flags(rawArgs);
  if ("error" in f) return usage(f.error);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const by = f.by ?? DEFAULT_ACTOR;
  const store = new WorkshopStore(hostDir);
  try {
    const result = acknowledgeSignal(hostDir, store, id, by, Date.now());
    if (!result) { console.error(`no signal "${id}"`); return 1; }
    console.log(JSON.stringify(result));
    return 0;
  } finally {
    store.close();
  }
}

function snooze(id: string | undefined, rawArgs: string[]): number {
  if (!id) return usage(`"snooze" needs a signal id`);
  const f = flags(rawArgs);
  if ("error" in f) return usage(f.error);
  if (!f.for) return usage(`"snooze" needs --for <duration>`);
  const durationMs = parseDuration(f.for);
  if (durationMs === undefined) return usage(`--for "${f.for}" is not a duration (expected e.g. "30m", "2h", "1d")`);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const by = f.by ?? DEFAULT_ACTOR;
  const now = Date.now();
  const store = new WorkshopStore(hostDir);
  try {
    const result = snoozeSignal(hostDir, store, id, by, now + durationMs, now);
    console.log(JSON.stringify(result));
    return 0;
  } catch (e) {
    if (e instanceof BrokenGuaranteeNeverSnoozed) { console.error(e.message); return 1; }
    throw e;
  } finally {
    store.close();
  }
}

/** FR-024/FR-025: builds the bundle, prints its full manifest to the terminal for the person to review BEFORE
 * anything is written, then writes it to exactly the one local path they asked for (or the default) — KILN's
 * only side effect, never a transmission of any kind. */
function bundle(rawArgs: string[]): number {
  const f = flags(rawArgs);
  if ("error" in f) return usage(f.error);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const outPath = f.out ?? "./kiln-health-bundle.json";
  const store = new WorkshopStore(hostDir);
  try {
    const manifest = buildDiagnosticBundle(hostDir, store, configDir, Date.now());
    const text = JSON.stringify(manifest, null, 2);
    console.log(text);
    writeFileSync(outPath, text);
    console.log(`\nwritten to ${outPath} — exporting it anywhere else is your own action; KILN never sends this itself`);
    return 0;
  } finally {
    store.close();
  }
}

export async function healthCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === undefined || sub.startsWith("--")) return list(sub === undefined ? args : [sub, ...args]);
  if (sub === "ack") return ack(args[0], args.slice(1));
  if (sub === "snooze") return snooze(args[0], args.slice(1));
  if (sub === "bundle") return bundle(args);
  return usage(`unknown health command "${sub}"`);
}
