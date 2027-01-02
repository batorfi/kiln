// r61 T038, T040 (FR-031, SC-008): what `kiln health` and the page Health share. The terminal and the browser read the same entries, say "I know" and "later" in the same way, and make the same bundle.
// It reads the workshop's own store, so it answers also when nothing else of KILN runs. What was not looked at is unknown, and never well.
import { versionLine } from "./version-service.ts";
import { existsSync, statfsSync } from "node:fs";
import { join } from "node:path";
import { STORE_FILE } from "#durable/library/open.ts";
import { serverAnswers } from "#lane/residency.ts";
import { readConfig } from "#record/config/read.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { buildDiagnosticBundle } from "#server/health/bundle.ts";
import { DEFAULT_UNKNOWN_SINCE_MS, isUnknownSince } from "#server/health/heartbeat.ts";
import { acknowledgeSignal, BrokenGuaranteeNeverSnoozed, snoozeSignal, WorkshopStore, type HealthSignal } from "#server/health/store.ts";
import type { Route } from "#server/http.ts";
import { Fault } from "./confirm.ts";
import { REPORT, saidOf, type Said } from "./health-words.ts";
import type { Machine } from "./machine-look.ts";
import { traceChecks } from "./trace-service.ts";
import { act, look, only, text } from "./web-acts.ts";

export function atHealth<T>(hostDir: string, use: (s: WorkshopStore) => T): T { const s = new WorkshopStore(hostDir); try { return use(s); } finally { s.close(); } }
/** "30m" / "2h" / "1d" → milliseconds — the one duration shape `--for` accepts; anything else is a usage error by name. */
export function parseDuration(s: string): number | undefined {
  const m = /^(\d+)(m|h|d)$/.exec(s);
  if (!m) return undefined;
  const unitMs = m[2] === "m" ? 60_000 : m[2] === "h" ? 3_600_000 : 86_400_000;
  return Number(m[1]) * unitMs;
}
/** Null: there is no such entry. One that has closed by itself stays closed: saying "I know" to it would open it again. */
export const acknowledge = (hostDir: string, id: string, by: string, now = Date.now()): HealthSignal | null => atHealth(hostDir, (s) => { const was = s.getSignal(id); return was?.state === "resolved" ? was : acknowledgeSignal(hostDir, s, id, by, now); });
/** Throws `BrokenGuaranteeNeverSnoozed` for a promise that was broken. */
export const leave = (hostDir: string, id: string, by: string, ms: number, now = Date.now()): HealthSignal => atHealth(hostDir, (s) => { const was = s.getSignal(id); return was?.state === "resolved" ? was : snoozeSignal(hostDir, s, id, by, now + ms, now); });
export const bundleText = (hostDir: string, configDir: string, now = Date.now()): string => atHealth(hostDir, (s) => JSON.stringify(buildDiagnosticBundle(hostDir, s, configDir, now), null, 2));

/** Nobody has said anything to it, or the time for which it was left is over. */
const asks = (s: HealthSignal, now: number): boolean => s.conditionKey !== REPORT && (s.state === "raised" || (s.state === "snoozed" && (s.snoozedUntil ?? 0) <= now));
/** What the menu counts. */
export const needsALook = (hostDir: string, now = Date.now()): number => atHealth(hostDir, (s) => s.listSignals().filter((x) => asks(x, now)).length);

export interface HealthLine extends Said { id: string; kind: "danger" | "wait" | "info"; word: string; since: number; times: number; last: number; /** Until when it was left. */ until: number | null; /** A broken promise cannot be left for later. */ mayWait: boolean }
export interface Check { what: string; kind: "ok" | "danger" | "wait"; word: string; since: number | null; to?: string }
export interface HealthPage { /** r32 */ kiln: { version: string; installed: boolean; newest: string | null }; /** When KILN last looked by itself. Null: it never did. */ looked: number | null; unknown: boolean; needs: HealthLine[]; seen: HealthLine[]; later: HealthLine[]; checks: Check[]; crash: { id: string; at: number; means: string; known: boolean } | null }
const LATER: Record<string, number> = { "1h": 3_600_000, "1d": 86_400_000 }, LOW_DISK = 10 * 1024 ** 3;

const lineOf = (s: HealthSignal): HealthLine => ({ id: s.id, ...saidOf(s), kind: s.brokenGuarantee || s.severity === "critical" ? "danger" : s.severity === "info" ? "info" : "wait", word: s.brokenGuarantee ? "Promise broken" : s.severity === "critical" ? "Broken" : s.severity === "info" ? "To know" : "Needs a look", since: s.since, times: s.recurrenceCount + 1, last: s.updatedAt, until: s.state === "snoozed" ? s.snoozedUntil : null, mayWait: !s.brokenGuarantee });

export interface HealthDeps { hostDir: string; configDir: string; me: () => string; factories: () => { id: string; /** The name under which its settings stand. */ own?: string; name: string; store: string }[]; /** Something was changed: the count in the menu is another one. */ changed?: () => void; now?: () => number; /** Whether the model server at this port of this machine answers. */ answers?: (port: number) => Promise<boolean>; /** What `kiln doctor` measures. It is measured when somebody looks. */ machine?: Machine; free?: () => number | null }
export class HealthService {
  private readonly d: HealthDeps;
  private readonly now: () => number;
  constructor(d: HealthDeps) { this.d = d; this.now = d.now ?? Date.now; }

  private free(): number | null { if (this.d.free) return this.d.free(); try { const s = statfsSync(this.d.hostDir); return s.bavail * s.bsize; } catch { return null; } }
  /** Null: the settings name none on this machine, or cannot be read. */
  private async modelServer(): Promise<boolean | null> {
    let port: number | undefined; try { for (const p of readConfig(this.d.configDir).providers.values()) if (p.type === "ollama") { const u = new URL(String(p.endpoint)); if (["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) port = Number(u.port) || 11434; } } catch { return null; }
    return port === undefined ? null : (this.d.answers ?? serverAnswers)(port);
  }
  async page(): Promise<HealthPage> {
    const now = this.now(), { open, beat } = atHealth(this.d.hostDir, (s) => ({ open: s.listSignals(), beat: s.getHeartbeat("watcher") })), looked = beat?.lastSeenAt ?? null, unknown = looked === null || isUnknownSince(looked, now, DEFAULT_UNKNOWN_SINCE_MS);
    const needs = open.filter((s) => asks(s, now)), crash = open.find((s) => s.conditionKey === REPORT) ?? null, rest = open.filter((s) => s.conditionKey !== REPORT && !needs.includes(s));
    const factories = this.d.factories(), gone = factories.filter((f) => !existsSync(join(f.store, STORE_FILE))).length, free = this.free(), server = await this.modelServer();
    /** A check that KILN makes by itself every half minute. Found is found, whoever looks. Nothing found counts only when somebody looked. */
    const watched = (what: string, found: HealthSignal[], well: string, ill: string, kind: "danger" | "wait"): Check => (found.length > 0 ? { what, kind, word: ill, since: Math.min(...found.map((f) => f.since)) } : unknown ? { what, kind: "wait", word: "unknown", since: looked } : { what, kind: "ok", word: well, since: looked });
    const checks: Check[] = [
      watched("Promises KILN makes, such as “no gate without a person”", open.filter((s) => s.brokenGuarantee), "kept", "broken", "danger"),
      watched("Working folders of factories that are off the list", open.filter((s) => s.conditionKey === "orphaned-worktree"), "clean", "some are left", "wait"),
      watched("How long models take to load", open.filter((s) => s.conditionKey === "slow-model-load"), "as usual", "far longer", "wait"),
      ...(factories.length > 0 ? [{ what: factories.length === 1 ? "The record of your factory" : `The records of ${factories.length} factories`, ...(gone === 0 ? { kind: "ok" as const, word: factories.length === 1 ? "there" : "all there" } : { kind: "danger" as const, word: gone === factories.length ? "not there" : `${gone} not there` }), since: now }] : []),
      free === null ? { what: "Free disk space", kind: "wait", word: "unknown", since: null } : { what: "Free disk space", kind: free < LOW_DISK ? "wait" : "ok", word: `${Math.floor(free / 1024 ** 3)} GB`, since: now },
      server === null ? { what: "The model server on this machine", kind: "wait", word: "unknown", since: null } : { what: "The model server on this machine", kind: server ? "ok" : "danger", word: server ? "answers" : "no answer", since: now },
    ];
    checks.push(...traceChecks(this.d.hostDir, factories.map((f) => ({ own: f.own ?? f.id, name: f.name })))); // r36
    const m = this.d.machine; m?.look(); for (const x of m?.words() ?? []) if (x.key !== "hardware") checks.push({ what: x.what, kind: x.kind === "neutral" ? "wait" : x.kind, word: x.word, since: m!.at });
    return { kiln: versionLine(), looked, unknown, needs: needs.map(lineOf), seen: rest.filter((s) => s.state === "acknowledged").map(lineOf), later: rest.filter((s) => s.state === "snoozed").map(lineOf), checks, crash: crash && { id: crash.id, at: crash.updatedAt, means: saidOf(crash).means, known: crash.state === "acknowledged" } };
  }

  /** What would be saved, whole, so that a person reads it first. It is saved by their browser, and KILN sends it to nobody. */
  bundle(): object { const all = bundleText(this.d.hostDir, this.d.configDir, this.now()), b = JSON.parse(all) as { signals: unknown[]; recentSystemEvents: unknown[]; configHashes: object }; return { name: "kiln-health-bundle.json", text: all, entries: b.signals.length, events: b.recentSystemEvents.length, files: Object.keys(b.configHashes), secret: findSecretLike(all)?.line ?? null }; }

  async act(a: Record<string, unknown>): Promise<object> {
    const by = this.d.me();
    if (a.act !== "know" && a.act !== "later") throw new Fault(400, "KILN does not know this here");
    only(a, a.act === "know" ? ["id"] : ["id", "for"]);
    const id = text(a, "id", 100, true)!, was = atHealth(this.d.hostDir, (s) => s.getSignal(id));
    if (!was) throw new Fault(404, "there is no such entry any more", { stale: true });
    if (was.state === "resolved") throw new Fault(409, "it has closed by itself meanwhile, so there is nothing to do", { stale: true });
    if (a.act === "know") acknowledge(this.d.hostDir, id, by, this.now());
    else {
      const ms = typeof a.for === "string" && Object.hasOwn(LATER, a.for) ? LATER[a.for]! : 0; if (ms === 0) throw new Fault(400, "say for how long: an hour or a day", { field: "for" });
      try { leave(this.d.hostDir, id, by, ms, this.now()); } catch (e) { if (e instanceof BrokenGuaranteeNeverSnoozed) throw new Fault(422, "a broken promise cannot be left for later. You can say that you know of it"); throw e; }
    }
    this.d.changed?.(); return { done: true };
  }
  routes(): Route[] { return [look("/health", () => this.page()), look("/health/bundle", async () => this.bundle()), act("/health/act", (a) => this.act(a))]; }
}
