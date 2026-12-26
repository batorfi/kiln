// r25 (data-model.md §1.1-§1.3, research.md R2c): the registry/worktree/overlap tables — plain SQLite
// (`durable/src/simple-sqlite.ts`'s shared, guarded `openGuardedSqlite`), never a full Pi Durable store (that
// composition root, `durable/src/factory.ts`, is deeply wired to gates/walks/roadmap/wiki this row needs none
// of). One file, `workshop.sqlite`, beside the supervisor's own `owner.lock` and `events.jsonl` inside
// `DEFAULT_HOST_STORE_PATH`.
import type { FolderFile } from "./feed-folder.ts";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { uuid7 } from "#contracts/events/id.ts";
import type { FEED_PLACES } from "#contracts/feed.ts";

type DatabaseSync = ReturnType<typeof openGuardedSqlite>;

export interface FactoryRegistryEntry {
  factoryId: string;
  store: string;
  name: string;
  registeredAt: number;
  status: "active" | "retired";
  retiredAt: number | null;
}

export interface WorktreeRecord {
  factoryId: string;
  path: string;
  createdAt: number;
  removedAt: number | null;
}

export interface OverlapSignal {
  id: number;
  detectedAt: number;
  featureA: { factoryId: string; feature: string };
  featureB: { factoryId: string; feature: string };
  files: string[];
  acknowledgedBy: string | null;
}

// ── r27 (data-model.md §1-§3, research.md R2): health signals, baselines, and heartbeats — one `WorkshopStore`
// per host, so none of these three tables is ever shared across hosts (FR-031) by construction. ─────────────
export type HealthSeverity = "critical" | "warning" | "info";
export type HealthSignalState = "raised" | "acknowledged" | "snoozed" | "resolved";
export interface HealthSignal {
  id: string;
  domain: string;
  conditionKey: string;
  headline: string;
  subject: string;
  severity: HealthSeverity;
  raisedAt: number;
  updatedAt: number;
  resolvedAt: number | null;
  since: number;
  recurrenceCount: number;
  whyItMatters: string;
  evidence: unknown;
  likelyCause: string | null;
  suggestedAction: string | null;
  directorAction: string | null;
  clearsWhen: string;
  state: HealthSignalState;
  snoozedUntil: number | null;
  acknowledgedAt: number | null;
  brokenGuarantee: boolean;
  lastDigestAt: number | null;
}
export interface RaiseSignalInput {
  domain: string;
  conditionKey: string;
  subject: string;
  headline: string;
  severity: HealthSeverity;
  whyItMatters: string;
  evidence: unknown;
  likelyCause?: string | null;
  suggestedAction?: string | null;
  directorAction?: string | null;
  clearsWhen: string;
  brokenGuarantee: boolean;
}
export interface HealthBaseline {
  domain: string;
  conditionKey: string;
  sampleCount: number;
  mean: number;
  m2: number;
  lastValue: number;
  updatedAt: number;
}
export interface HealthHeartbeat {
  component: string;
  lastSeenAt: number;
}

// ── r53 (data-model.md §1-§3, research.md R2): the Feed — workshop-level, never a factory's own durable
// store (constitution Principle XI). Raw content lives on disk (`feed-raw-store.ts`), never in these tables. ──
export type FeedKind = "text" | "link" | "screenshot" | "file" | "voice" | "ticket" | "folder";
export type FeedItemState = "sorting-soon" | "waiting" | "could-not-be-sorted" | "withdrawn";
export type FeedDestination = (typeof FEED_PLACES)[number];
/** r54: `sending` until it is there, so that KILN can carry it on after it was closed in between. `used`: at a decided gate, or read by a step. `failed`: nothing was created. */
export type FeedRoutingState = "sending" | "active" | "taken-back" | "used" | "withdrawn" | "failed";
export type FeedOrigin = { file: string; lines?: string; commit?: string; uncommitted?: boolean; repo?: string } | { page: string };

export interface FeedItem {
  id: string;
  kind: FeedKind;
  contentHash: string;
  source: string;
  capturedAt: number;
  secretFlagged: boolean;
  state: FeedItemState;
  sortFailReason: string | null;
  currentVersion: number;
  /** r54: when the person chose *not now*. */
  aside: number | null;
  /** r54: when the person looked at what may be a secret, and said that it is none. */
  clearedAt: number | null;
  sortingBy: string | null;
  sortingSince: number | null;
  origin: FeedOrigin | null;
}
/** It may hold a secret, and nobody has said that it does not. */
export const mayHoldSecret = (i: Pick<FeedItem, "secretFlagged" | "clearedAt">): boolean => i.secretFlagged && i.clearedAt === null;

export interface CaptureItemInput {
  kind: FeedKind;
  contentHash: string;
  source: string;
  secretFlagged: boolean;
  origin?: FeedOrigin;
}

export interface FeedProposalDestination {
  destination: FeedDestination;
  target: string | null;
  wording: string;
  /** r54: of a candidate, as drafted. Either may be missing: the person writes it. */
  name?: string | null;
  sentence?: string | null;
}

export interface FeedProposal {
  itemId: string;
  gist: string;
  findings: unknown;
  destinations: FeedProposalDestination[];
  sortedAt: number;
  model: string;
  /** r54: where the model ran: on this machine, on the team's server or at a provider. Unknown before r54. */
  locality: string | null;
}

export interface FeedRouting {
  id: string;
  itemId: string;
  destination: FeedDestination;
  target: string | null;
  routedBy: string;
  routedAt: number;
  state: FeedRoutingState;
  unroutedAt: number | null;
  /** r54: the note, candidate or gate it led to. */
  made: string | null;
  /** r54: the note as it was made. */
  digest: string | null;
  /** r54: what is needed to carry it on: the factory, the words that were confirmed. */
  detail: FeedDetail;
  /** r54: the process that sends it now. */
  sender: number | null;
}
export interface FeedDetail { store?: string; configDir?: string; feature?: string | null; title?: string; why?: string; name?: string; sentence?: string; assumptions?: string[] }
/** Its item is dealt with. */
export const STANDS: readonly FeedRoutingState[] = ["sending", "active", "used"];

/** One item can be put on several gates, and asked of several steps. */
const PLACES_WITH_TARGET: readonly FeedDestination[] = ["gate-evidence", "step-question"];

/** `beginRouting` refused a second `"active"` routing of the same `(itemId, destination)` pair (FR-027). */
export class FeedRoutingAlreadyActive extends Error {
  override name = "FeedRoutingAlreadyActive";
  constructor(itemId: string, destination: FeedDestination) {
    super(`item ${itemId} already has an active routing to ${destination}: nothing was done twice`);
  }
}

/** A broken-guarantee signal (data-model.md §1: "never snoozable, FR-012") was asked to snooze — refused by
 * name (contracts/kiln-health-cli.md), never silently converted to an acknowledge. */
export class BrokenGuaranteeNeverSnoozed extends Error {
  override name = "BrokenGuaranteeNeverSnoozed";
  constructor(id: string) {
    super(`signal ${id} is a broken-guarantee signal: it can only be acknowledged, never snoozed (FR-012)`);
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS factory_registry (
  factory_id TEXT PRIMARY KEY,
  store TEXT NOT NULL,
  name TEXT NOT NULL,
  registered_at INTEGER NOT NULL,
  status TEXT NOT NULL,
  retired_at INTEGER
);
CREATE TABLE IF NOT EXISTS worktree (
  factory_id TEXT PRIMARY KEY,
  path TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  removed_at INTEGER
);
CREATE TABLE IF NOT EXISTS overlap_signal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  detected_at INTEGER NOT NULL,
  feature_a_factory_id TEXT NOT NULL,
  feature_a_feature TEXT NOT NULL,
  feature_b_factory_id TEXT NOT NULL,
  feature_b_feature TEXT NOT NULL,
  files TEXT NOT NULL,
  acknowledged_by TEXT
);
CREATE TABLE IF NOT EXISTS health_signal (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  domain TEXT NOT NULL,
  condition_key TEXT NOT NULL,
  subject TEXT NOT NULL,
  headline TEXT NOT NULL,
  severity TEXT NOT NULL,
  raised_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  resolved_at INTEGER,
  since INTEGER NOT NULL,
  recurrence_count INTEGER NOT NULL,
  why_it_matters TEXT NOT NULL,
  evidence TEXT NOT NULL,
  likely_cause TEXT,
  suggested_action TEXT,
  director_action TEXT,
  clears_when TEXT NOT NULL,
  state TEXT NOT NULL,
  snoozed_until INTEGER,
  acknowledged_at INTEGER,
  broken_guarantee INTEGER NOT NULL,
  last_digest_at INTEGER,
  UNIQUE (domain, condition_key, subject)
);
CREATE TABLE IF NOT EXISTS health_baseline (
  domain TEXT NOT NULL,
  condition_key TEXT NOT NULL,
  sample_count INTEGER NOT NULL,
  mean REAL NOT NULL,
  m2 REAL NOT NULL,
  last_value REAL NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (domain, condition_key)
);
CREATE TABLE IF NOT EXISTS health_heartbeat (
  component TEXT PRIMARY KEY,
  last_seen_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS own_copy (about TEXT PRIMARY KEY, folder TEXT NOT NULL, named_by TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS client (name TEXT PRIMARY KEY COLLATE NOCASE, runs TEXT NOT NULL, about TEXT NOT NULL, allowed_by TEXT NOT NULL, allowed_at INTEGER NOT NULL, ended_at INTEGER);
CREATE TABLE IF NOT EXISTS client_knock (name TEXT PRIMARY KEY COLLATE NOCASE, times INTEGER NOT NULL, more INTEGER NOT NULL, last_at INTEGER NOT NULL, noted_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS client_question (one INTEGER PRIMARY KEY CHECK (one = 1), token TEXT NOT NULL, pid INTEGER NOT NULL, since INTEGER NOT NULL, place TEXT NOT NULL, session TEXT);
CREATE TABLE IF NOT EXISTS visit (
  person TEXT PRIMARY KEY,
  seen_at INTEGER NOT NULL,
  seen TEXT NOT NULL,
  here_at INTEGER NOT NULL,
  away_since INTEGER
);
CREATE TABLE IF NOT EXISTS feed_item (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  source TEXT NOT NULL,
  captured_at INTEGER NOT NULL,
  secret_flagged INTEGER NOT NULL,
  state TEXT NOT NULL,
  sort_fail_reason TEXT,
  current_version INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS feed_capture (
  item_id TEXT NOT NULL,
  captured_at INTEGER NOT NULL,
  source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS feed_version (
  item_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  edited_at INTEGER NOT NULL,
  PRIMARY KEY (item_id, version)
);
CREATE TABLE IF NOT EXISTS feed_proposal (
  item_id TEXT PRIMARY KEY,
  gist TEXT NOT NULL,
  findings TEXT NOT NULL,
  destinations TEXT NOT NULL,
  sorted_at INTEGER NOT NULL,
  model TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS feed_routing (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT UNIQUE NOT NULL,
  item_id TEXT NOT NULL,
  destination TEXT NOT NULL,
  target TEXT,
  routed_by TEXT NOT NULL,
  routed_at INTEGER NOT NULL,
  state TEXT NOT NULL,
  unrouted_at INTEGER
);
`;

export interface FeedShare { sharedId: string; /** 0: named, and nothing has left. */ version: number; at: number | null }
/** r54: what a database of r53 does not have yet. */
const FEED_2: Record<string, Record<string, string>> = {
  feed_item: { aside: "INTEGER", cleared_at: "INTEGER", sorting_by: "TEXT", sorting_since: "INTEGER", origin: "TEXT" },
  feed_proposal: { locality: "TEXT" },
  feed_routing: { made: "TEXT", digest: "TEXT", detail: "TEXT", sender: "INTEGER" },
};
const FEED_VERSION = 55; // 55: the watched folder and what was shared
const PAUSE_MS = 15 * 60_000; // before a model that did not answer is asked again

export interface Visit { /** The account was closed, or something was decided. */ seenAt: number; /** By the place of its store, the last event of each factory at that time. */ seen: Record<string, number>; /** A page was opened. */ hereAt: number; /** They came back after some hours, and have not closed the account since. */ awaySince: number | null }
/** r44: another agent that a person allowed. `about`: what it may ask about, as it is called, and the very place that was meant: a new factory of the same name is another one. */
export interface AllowedClient { name: string; where: "here" | "elsewhere"; about: { key: string; place: string }[]; allowedBy: string; allowedAt: number; endedAt: number | null }
const KNOCK_MS = 60_000, MOST_KNOCKS = 50;
export class WorkshopStore {
  private readonly db: DatabaseSync;
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    // What a person fed, and what was drafted about it, is theirs: closed to others on this machine before anything is written, also where r53 left it open. SQLite's journal copies the file's mode.
    const file = join(dir, "workshop.sqlite"), fed = join(dir, "feed");
    closeSync(openSync(file, "a", 0o600));
    chmodSync(file, 0o600);
    for (const f of [`${file}-wal`, `${file}-shm`]) try { chmodSync(f, 0o600); } catch { /* there is none */ }
    if (existsSync(fed)) chmodSync(fed, 0o700);
    this.db = openGuardedSqlite(file);
    this.db.exec(SCHEMA);
    this.bringUp();
  }
  /** r54: once, and by one process: the tables and columns this version needs. Nothing that is there is lost: *not now*, which r53 kept like a place, becomes what the person decided about the item. */
  private bringUp(): void {
    const version = (): number => (this.db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
    if (version() >= FEED_VERSION) return;
    this.alone(() => {
      if (version() >= FEED_VERSION) return;
      for (const [table, columns] of Object.entries(FEED_2)) {
        const there = new Set((this.db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
        for (const [name, type] of Object.entries(columns)) if (!there.has(name)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
      }
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS feed_setting (name TEXT PRIMARY KEY, value TEXT NOT NULL, changed_by TEXT NOT NULL, changed_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS feed_folder_file (seq INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, number TEXT NOT NULL, size INTEGER NOT NULL, changed TEXT NOT NULL, state TEXT NOT NULL, why TEXT, item_id TEXT);
        CREATE TABLE IF NOT EXISTS feed_share (item_id TEXT PRIMARY KEY, shared_id TEXT NOT NULL UNIQUE, version INTEGER NOT NULL, at INTEGER);
        CREATE INDEX IF NOT EXISTS feed_routing_item ON feed_routing (item_id);
        UPDATE feed_item SET aside = (SELECT MAX(routed_at) FROM feed_routing r WHERE r.item_id = feed_item.id AND r.destination = 'not-now' AND r.state = 'active')
          WHERE id IN (SELECT item_id FROM feed_routing WHERE destination = 'not-now' AND state = 'active');
        DELETE FROM feed_routing WHERE destination = 'not-now';
        UPDATE feed_routing SET state = 'used' WHERE state = 'consumed';
        PRAGMA user_version = ${FEED_VERSION};`);
    });
  }
  private inside = false;
  /** r54: while this runs, no other process changes the store: what is looked at first is still so when it is written. What `run` does must be short, and it cannot wait for anything. */
  alone<T>(run: () => T): T {
    if (this.inside) return run();
    this.db.exec("BEGIN IMMEDIATE");
    this.inside = true;
    try {
      const out = run();
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    } finally {
      this.inside = false;
    }
  }
  close(): void {
    this.db.close();
  }

  // r61 T020 (data-model.md): where a person's account of what happened begins. Clearing it loses only that.
  visit(person: string): Visit | null {
    const r = this.db.prepare("SELECT seen_at, seen, here_at, away_since FROM visit WHERE person = ?").get(person) as { seen_at: number; seen: string; here_at: number; away_since: number | null } | undefined;
    return r ? { seenAt: r.seen_at, seen: JSON.parse(r.seen) as Record<string, number>, hereAt: r.here_at, awaySince: r.away_since } : null;
  }
  setVisit(person: string, v: Visit): void {
    this.db.prepare("INSERT OR REPLACE INTO visit (person, seen_at, seen, here_at, away_since) VALUES (?, ?, ?, ?, ?)").run(person, v.seenAt, JSON.stringify(v.seen), v.hereAt, v.awaySince);
  }

  registerFactory(factoryId: string, store: string, name: string, now: number): FactoryRegistryEntry {
    this.db.prepare("INSERT OR REPLACE INTO factory_registry (factory_id, store, name, registered_at, status, retired_at) VALUES (?, ?, ?, ?, 'active', NULL)").run(factoryId, store, name, now);
    return { factoryId, store, name, registeredAt: now, status: "active", retiredAt: null };
  }
  retireFactory(factoryId: string, now: number): void {
    this.db.prepare("UPDATE factory_registry SET status = 'retired', retired_at = ? WHERE factory_id = ?").run(now, factoryId);
  }
  listFactories(): FactoryRegistryEntry[] {
    const rows = this.db.prepare("SELECT factory_id, store, name, registered_at, status, retired_at FROM factory_registry ORDER BY registered_at").all() as Array<{ factory_id: string; store: string; name: string; registered_at: number; status: string; retired_at: number | null }>;
    return rows.map((r) => ({ factoryId: r.factory_id, store: r.store, name: r.name, registeredAt: r.registered_at, status: r.status as "active" | "retired", retiredAt: r.retired_at }));
  }

  createWorktree(factoryId: string, path: string, now: number): WorktreeRecord {
    this.db.prepare("INSERT OR REPLACE INTO worktree (factory_id, path, created_at, removed_at) VALUES (?, ?, ?, NULL)").run(factoryId, path, now);
    return { factoryId, path, createdAt: now, removedAt: null };
  }
  removeWorktree(factoryId: string, now: number): WorktreeRecord | null {
    const existing = this.getWorktree(factoryId);
    if (!existing) return null;
    this.db.prepare("UPDATE worktree SET removed_at = ? WHERE factory_id = ?").run(now, factoryId);
    return { ...existing, removedAt: now };
  }
  getWorktree(factoryId: string): WorktreeRecord | null {
    const r = this.db.prepare("SELECT factory_id, path, created_at, removed_at FROM worktree WHERE factory_id = ?").get(factoryId) as { factory_id: string; path: string; created_at: number; removed_at: number | null } | undefined;
    return r ? { factoryId: r.factory_id, path: r.path, createdAt: r.created_at, removedAt: r.removed_at } : null;
  }
  listWorktrees(): WorktreeRecord[] {
    const rows = this.db.prepare("SELECT factory_id, path, created_at, removed_at FROM worktree ORDER BY created_at").all() as Array<{ factory_id: string; path: string; created_at: number; removed_at: number | null }>;
    return rows.map((r) => ({ factoryId: r.factory_id, path: r.path, createdAt: r.created_at, removedAt: r.removed_at }));
  }

  recordOverlap(featureA: { factoryId: string; feature: string }, featureB: { factoryId: string; feature: string }, files: string[], now: number): OverlapSignal {
    this.db.prepare(
      "INSERT INTO overlap_signal (detected_at, feature_a_factory_id, feature_a_feature, feature_b_factory_id, feature_b_feature, files, acknowledged_by) VALUES (?, ?, ?, ?, ?, ?, NULL)",
    ).run(now, featureA.factoryId, featureA.feature, featureB.factoryId, featureB.feature, JSON.stringify(files));
    const id = this.db.prepare("SELECT last_insert_rowid() AS id").get() as { id: number };
    return { id: id.id, detectedAt: now, featureA, featureB, files, acknowledgedBy: null };
  }
  listOverlaps(): OverlapSignal[] {
    const rows = this.db.prepare(
      "SELECT id, detected_at, feature_a_factory_id, feature_a_feature, feature_b_factory_id, feature_b_feature, files, acknowledged_by FROM overlap_signal ORDER BY detected_at",
    ).all() as Array<{ id: number; detected_at: number; feature_a_factory_id: string; feature_a_feature: string; feature_b_factory_id: string; feature_b_feature: string; files: string; acknowledged_by: string | null }>;
    return rows.map((r) => ({
      id: r.id,
      detectedAt: r.detected_at,
      featureA: { factoryId: r.feature_a_factory_id, feature: r.feature_a_feature },
      featureB: { factoryId: r.feature_b_factory_id, feature: r.feature_b_feature },
      files: JSON.parse(r.files) as string[],
      acknowledgedBy: r.acknowledged_by,
    }));
  }

  // ── r27 (data-model.md §1): health signals ──────────────────────────────────────────────────────────────
  private rowToSignal(r: HealthSignalRow): HealthSignal {
    return {
      id: r.id, domain: r.domain, conditionKey: r.condition_key, subject: r.subject, headline: r.headline, severity: r.severity as HealthSeverity,
      raisedAt: r.raised_at, updatedAt: r.updated_at, resolvedAt: r.resolved_at, since: r.since, recurrenceCount: r.recurrence_count,
      whyItMatters: r.why_it_matters, evidence: JSON.parse(r.evidence), likelyCause: r.likely_cause, suggestedAction: r.suggested_action,
      directorAction: r.director_action, clearsWhen: r.clears_when, state: r.state as HealthSignalState, snoozedUntil: r.snoozed_until,
      acknowledgedAt: r.acknowledged_at, brokenGuarantee: r.broken_guarantee === 1, lastDigestAt: r.last_digest_at,
    };
  }

  /**
   * De-duplicated by (domain, conditionKey, subject) — FOREVER, not just while open (FR-006): a resolved
   * signal that matches re-raises on the SAME row (since preserved, recurrenceCount incremented), an already-
   * open one is updated in place (new evidence), and only a genuinely new tuple creates a new row.
   */
  raiseSignal(input: RaiseSignalInput, now: number): HealthSignal {
    const existing = this.db.prepare("SELECT * FROM health_signal WHERE domain = ? AND condition_key = ? AND subject = ?").get(input.domain, input.conditionKey, input.subject) as HealthSignalRow | undefined;
    const evidence = JSON.stringify(input.evidence);
    if (!existing) {
      const ins = this.db.prepare(
        "INSERT INTO health_signal (id, domain, condition_key, subject, headline, severity, raised_at, updated_at, resolved_at, since, recurrence_count, why_it_matters, evidence, likely_cause, suggested_action, director_action, clears_when, state, snoozed_until, acknowledged_at, broken_guarantee, last_digest_at) VALUES ('', ?, ?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?, ?, ?, ?, 'raised', NULL, NULL, ?, NULL)",
      ).run(input.domain, input.conditionKey, input.subject, input.headline, input.severity, now, now, now, input.whyItMatters, evidence, input.likelyCause ?? null, input.suggestedAction ?? null, input.directorAction ?? null, input.clearsWhen, input.brokenGuarantee ? 1 : 0);
      const seq = this.db.prepare("SELECT last_insert_rowid() AS seq").get() as { seq: number };
      const id = uuid7(now, seq.seq);
      this.db.prepare("UPDATE health_signal SET id = ? WHERE seq = ?").run(id, seq.seq);
      return this.rowToSignal({ ...(this.db.prepare("SELECT * FROM health_signal WHERE seq = ?").get(seq.seq) as HealthSignalRow) });
    }
    const reraising = existing.state === "resolved";
    this.db.prepare(
      "UPDATE health_signal SET headline = ?, severity = ?, updated_at = ?, why_it_matters = ?, evidence = ?, likely_cause = ?, suggested_action = ?, director_action = ?, clears_when = ?" +
        (reraising ? ", state = 'raised', resolved_at = NULL, recurrence_count = recurrence_count + 1" : "") +
        " WHERE id = ?",
    ).run(input.headline, input.severity, now, input.whyItMatters, evidence, input.likelyCause ?? null, input.suggestedAction ?? null, input.directorAction ?? null, input.clearsWhen, existing.id);
    return this.rowToSignal(this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(existing.id) as HealthSignalRow);
  }

  /** Refreshes an already-open signal's evidence/headline without changing its `since`/`recurrenceCount` —
   * the narrower half of `raiseSignal`'s own update path, for a caller that already holds the signal's id. */
  updateSignal(id: string, patch: { headline?: string; evidence?: unknown; whyItMatters?: string; directorAction?: string | null }, now: number): HealthSignal | null {
    const existing = this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow | undefined;
    if (!existing) return null;
    this.db.prepare("UPDATE health_signal SET updated_at = ?, headline = COALESCE(?, headline), evidence = COALESCE(?, evidence), why_it_matters = COALESCE(?, why_it_matters), director_action = COALESCE(?, director_action) WHERE id = ?")
      .run(now, patch.headline ?? null, patch.evidence !== undefined ? JSON.stringify(patch.evidence) : null, patch.whyItMatters ?? null, patch.directorAction ?? null, id);
    return this.rowToSignal(this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow);
  }

  resolveSignal(id: string, now: number): HealthSignal | null {
    this.db.prepare("UPDATE health_signal SET state = 'resolved', resolved_at = ? WHERE id = ? AND state != 'resolved'").run(now, id);
    const r = this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow | undefined;
    return r ? this.rowToSignal(r) : null;
  }

  /** Always allowed, even for a broken-guarantee signal (FR-012: acknowledge is the one side-state it may still reach). */
  acknowledgeSignal(id: string, now: number): HealthSignal | null {
    this.db.prepare("UPDATE health_signal SET state = 'acknowledged', acknowledged_at = ? WHERE id = ?").run(now, id);
    const r = this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow | undefined;
    return r ? this.rowToSignal(r) : null;
  }

  /** Throws `BrokenGuaranteeNeverSnoozed` for a signal with `brokenGuarantee: true` (FR-012) — refused, never silently turned into an acknowledge. */
  snoozeSignal(id: string, until: number, now: number): HealthSignal {
    const existing = this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow | undefined;
    if (!existing) throw new Error(`no signal ${id}`);
    if (existing.broken_guarantee === 1) throw new BrokenGuaranteeNeverSnoozed(id);
    this.db.prepare("UPDATE health_signal SET state = 'snoozed', snoozed_until = ?, updated_at = ? WHERE id = ?").run(until, now, id);
    return this.rowToSignal(this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow);
  }

  getSignal(id: string): HealthSignal | null {
    const r = this.db.prepare("SELECT * FROM health_signal WHERE id = ?").get(id) as HealthSignalRow | undefined;
    return r ? this.rowToSignal(r) : null;
  }

  /** r27 (FR-026): records that today's one-line digest for a persisting acknowledged signal was just shown — the watcher's own tick calls this, never a second time the same day (`digestDue` below guards that). */
  markDigested(id: string, now: number): void {
    this.db.prepare("UPDATE health_signal SET last_digest_at = ? WHERE id = ?").run(now, id);
  }

  /** The signal for this exact (domain, conditionKey, subject) tuple, at any state — `null` means `raiseSignal`
   * would create a brand new row. Lets a caller (e.g. a broken-guarantee surfacing path) tell "a fresh
   * occurrence" apart from "the same one, observed again" BEFORE calling `raiseSignal`, without `raiseSignal`
   * itself needing to report it (data-model.md §4: only a fresh occurrence gets its own permanent event). */
  findSignal(domain: string, conditionKey: string, subject: string): HealthSignal | null {
    const r = this.db.prepare("SELECT * FROM health_signal WHERE domain = ? AND condition_key = ? AND subject = ?").get(domain, conditionKey, subject) as HealthSignalRow | undefined;
    return r ? this.rowToSignal(r) : null;
  }

  /** Every signal currently NOT resolved, newest first — a snoozed-until-past-due one is still listed as
   * "snoozed" here; re-evaluating it as newly raised is the watcher's own job (contracts/health-signals.md), not a read. */
  listSignals(filter: { state?: HealthSignalState } = {}): HealthSignal[] {
    const rows = filter.state
      ? (this.db.prepare("SELECT * FROM health_signal WHERE state = ? ORDER BY raised_at DESC").all(filter.state) as HealthSignalRow[])
      : (this.db.prepare("SELECT * FROM health_signal WHERE state != 'resolved' ORDER BY raised_at DESC").all() as HealthSignalRow[]);
    return rows.map((r) => this.rowToSignal(r));
  }

  /** Removes resolved signals and heartbeats older than `olderThanMs` (research.md R9) — never a baseline,
   * never an open signal, never touches the permanent `health.broken_guarantee` event log (FR-013: that log
   * has no deletion path at all, so it is not this method's concern). */
  pruneHealthTelemetry(olderThanMs: number, now: number): void {
    const cutoff = now - olderThanMs;
    this.db.prepare("DELETE FROM health_signal WHERE state = 'resolved' AND resolved_at < ?").run(cutoff);
    this.db.prepare("DELETE FROM health_heartbeat WHERE last_seen_at < ?").run(cutoff);
  }

  // ── r27 (data-model.md §2): baselines, Welford's running moments ───────────────────────────────────────
  getBaseline(domain: string, conditionKey: string): HealthBaseline | null {
    const r = this.db.prepare("SELECT * FROM health_baseline WHERE domain = ? AND condition_key = ?").get(domain, conditionKey) as HealthBaselineRow | undefined;
    return r ? { domain: r.domain, conditionKey: r.condition_key, sampleCount: r.sample_count, mean: r.mean, m2: r.m2, lastValue: r.last_value, updatedAt: r.updated_at } : null;
  }

  /** Overwrites the stored baseline with exactly what the caller computed (`server/src/health/baseline.ts`'s
   * own Welford step) — the store never recomputes a baseline itself, it only persists one (FR-030/FR-032). */
  putBaseline(b: HealthBaseline): void {
    this.db.prepare(
      "INSERT INTO health_baseline (domain, condition_key, sample_count, mean, m2, last_value, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT (domain, condition_key) DO UPDATE SET sample_count = excluded.sample_count, mean = excluded.mean, m2 = excluded.m2, last_value = excluded.last_value, updated_at = excluded.updated_at",
    ).run(b.domain, b.conditionKey, b.sampleCount, b.mean, b.m2, b.lastValue, b.updatedAt);
  }

  // ── r27 (data-model.md §3): heartbeats ──────────────────────────────────────────────────────────────────
  writeHeartbeat(component: string, now: number): void {
    this.db.prepare("INSERT INTO health_heartbeat (component, last_seen_at) VALUES (?, ?) ON CONFLICT (component) DO UPDATE SET last_seen_at = excluded.last_seen_at").run(component, now);
  }
  getHeartbeat(component: string): HealthHeartbeat | null {
    const r = this.db.prepare("SELECT component, last_seen_at FROM health_heartbeat WHERE component = ?").get(component) as { component: string; last_seen_at: number } | undefined;
    return r ? { component: r.component, lastSeenAt: r.last_seen_at } : null;
  }
  listHeartbeats(): HealthHeartbeat[] {
    const rows = this.db.prepare("SELECT component, last_seen_at FROM health_heartbeat ORDER BY component").all() as Array<{ component: string; last_seen_at: number }>;
    return rows.map((r) => ({ component: r.component, lastSeenAt: r.last_seen_at }));
  }

  // ── r53 (data-model.md §1-§3): the Feed ─────────────────────────────────────────────────────────────────
  private rowToItem(r: FeedItemRow): FeedItem {
    return {
      id: r.id, kind: r.kind as FeedKind, contentHash: r.content_hash, source: r.source, capturedAt: r.captured_at,
      secretFlagged: r.secret_flagged === 1, state: r.state as FeedItemState, sortFailReason: r.sort_fail_reason, currentVersion: r.current_version,
      aside: r.aside, clearedAt: r.cleared_at, sortingBy: r.sorting_by, sortingSince: r.sorting_since, origin: r.origin ? (JSON.parse(r.origin) as FeedOrigin) : null,
    };
  }

  /** De-duplicated by `contentHash` (FR-004): an existing item with the same hash gets a `feed_capture` row
   * instead of a new `feed_item` row — the caller (`feed-events.ts`) decides which happened by checking
   * `findItemByHash` first, the same before-then-after pattern `health-telemetry.ts`'s own `raiseSignal`
   * wrapper already uses to tell a fresh occurrence apart from a repeat. */
  captureItem(input: CaptureItemInput, now: number): FeedItem {
    this.db.prepare(
      "INSERT INTO feed_item (id, kind, content_hash, source, captured_at, secret_flagged, state, sort_fail_reason, current_version, origin) VALUES ('', ?, ?, ?, ?, ?, 'sorting-soon', NULL, 1, ?)",
    ).run(input.kind, input.contentHash, input.source, now, input.secretFlagged ? 1 : 0, input.origin ? JSON.stringify(input.origin) : null);
    const seq = this.db.prepare("SELECT last_insert_rowid() AS seq").get() as { seq: number };
    const id = uuid7(now, seq.seq);
    this.db.prepare("UPDATE feed_item SET id = ? WHERE seq = ?").run(id, seq.seq);
    return this.rowToItem(this.db.prepare("SELECT * FROM feed_item WHERE id = ?").get(id) as FeedItemRow);
  }

  findItemByHash(contentHash: string): FeedItem | null {
    const r = this.db.prepare("SELECT * FROM feed_item WHERE content_hash = ?").get(contentHash) as FeedItemRow | undefined;
    return r ? this.rowToItem(r) : null;
  }

  /** How often, and which ways, it was fed again after the first time. */
  fedAgain(itemId: string): { source: string; at: number }[] {
    return this.db.prepare("SELECT source, captured_at AS at FROM feed_capture WHERE item_id = ? ORDER BY captured_at").all(itemId) as { source: string; at: number }[];
  }
  recordCapture(itemId: string, source: string, now: number): void {
    this.db.prepare("INSERT INTO feed_capture (item_id, captured_at, source) VALUES (?, ?, ?)").run(itemId, now, source);
  }

  /** FR-002: an edit creates a new version, never overwrites the prior one — the prior `contentHash` is kept
   * in `feed_version`, and `feed_item.content_hash`/`current_version` move forward to the new one. */
  recordVersion(itemId: string, newContentHash: string, now: number): FeedItem | null {
    const existing = this.getItem(itemId);
    if (!existing) return null;
    this.db.prepare("INSERT INTO feed_version (item_id, version, content_hash, edited_at) VALUES (?, ?, ?, ?)").run(itemId, existing.currentVersion, existing.contentHash, now);
    this.db.prepare("UPDATE feed_item SET content_hash = ?, current_version = current_version + 1 WHERE id = ?").run(newContentHash, itemId);
    return this.getItem(itemId);
  }

  getItem(itemId: string): FeedItem | null {
    const r = this.db.prepare("SELECT * FROM feed_item WHERE id = ?").get(itemId) as FeedItemRow | undefined;
    return r ? this.rowToItem(r) : null;
  }

  listItems(filter: { state?: FeedItemState } = {}): FeedItem[] {
    const rows = filter.state
      ? (this.db.prepare("SELECT * FROM feed_item WHERE state = ? ORDER BY captured_at DESC").all(filter.state) as FeedItemRow[])
      : (this.db.prepare("SELECT * FROM feed_item ORDER BY captured_at DESC").all() as FeedItemRow[]);
    return rows.map((r) => this.rowToItem(r));
  }

  /** r54: those with a draft that stand nowhere yet and were not put aside. */
  countWaiting(): number {
    return (this.db.prepare(`SELECT COUNT(*) AS n FROM feed_item i WHERE state = 'waiting' AND aside IS NULL AND EXISTS (SELECT 1 FROM feed_proposal p WHERE p.item_id = i.id)
      AND NOT EXISTS (SELECT 1 FROM feed_routing r WHERE r.item_id = i.id AND r.state IN ('sending', 'active', 'used'))`).get() as { n: number }).n;
  }

  /** FR-012: a `feed_proposal` row is written only for a checked, trustworthy draft — the sorting step
   * (`feed-sort.ts`) never calls this for an output that failed its own closed-list/target-existence check;
   * it calls `rejectProposal` instead. One row per item — a re-sort replaces it (`INSERT OR REPLACE`). */
  writeProposal(itemId: string, gist: string, findings: unknown, destinations: FeedProposalDestination[], model: string, now: number, locality: string | null = null): FeedProposal {
    return this.alone(() => {
      this.db.prepare(
        "INSERT OR REPLACE INTO feed_proposal (item_id, gist, findings, destinations, sorted_at, model, locality) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(itemId, gist, JSON.stringify(findings), JSON.stringify(destinations), now, model, locality);
      this.db.prepare("UPDATE feed_item SET state = 'waiting', sort_fail_reason = NULL, sorting_by = NULL, sorting_since = NULL WHERE id = ?").run(itemId);
      return { itemId, gist, findings, destinations, sortedAt: now, model, locality };
    });
  }

  /** FR-014: sorting failed, or its own output was rejected (FR-012) — the item is kept and marked, never
   * silently dropped, and remains routable by hand (a person may still choose a destination without a draft). */
  rejectProposal(itemId: string, reason: string): void {
    this.db.prepare("UPDATE feed_item SET state = 'could-not-be-sorted', sort_fail_reason = ?, sorting_by = NULL, sorting_since = NULL WHERE id = ?").run(reason, itemId);
  }

  // ── r54 (research.md R2, R3): whose turn it is to be sorted, and who sorts it ──
  /** The item that waits longest for its first draft, or was asked for again. Not one that is dealt with, that a model did not answer for a moment ago, or that may hold a secret when `secrets` is false. */
  nextToSort(now: number, secrets: boolean): FeedItem | null {
    const r = this.db.prepare(`SELECT * FROM feed_item i WHERE state = 'sorting-soon' AND aside IS NULL AND sorting_by IS NULL AND (sort_fail_reason IS NULL OR sorting_since IS NULL OR sorting_since < ?)
      ${secrets ? "" : "AND (secret_flagged = 0 OR cleared_at IS NOT NULL)"} AND NOT EXISTS (SELECT 1 FROM feed_routing r WHERE r.item_id = i.id AND r.state IN ('sending', 'active', 'used')) ORDER BY captured_at, seq LIMIT 1`).get(now - PAUSE_MS) as FeedItemRow | undefined;
    return r ? this.rowToItem(r) : null;
  }
  /** Those that some owner sorts now, or did when it ended. */
  beingSorted(): FeedItem[] { return (this.db.prepare("SELECT * FROM feed_item WHERE sorting_by IS NOT NULL").all() as FeedItemRow[]).map((r) => this.rowToItem(r)); }
  /** True for one of all who ask at the same time, and again for the same one. */
  claimSorting(itemId: string, by: string, now: number): boolean {
    return this.db.prepare("UPDATE feed_item SET sorting_by = ?, sorting_since = ? WHERE id = ? AND (sorting_by IS NULL OR sorting_by = ?)").run(by, now, itemId, by).changes === 1;
  }
  /** Its owner is still at it. False when the claim has ended or is another's. */
  renewSorting(itemId: string, by: string, now: number): boolean { return this.db.prepare("UPDATE feed_item SET sorting_since = ? WHERE id = ? AND sorting_by = ?").run(now, itemId, by).changes === 1; }
  /** The model did not answer a moment ago: the others would find the same. Ends early when a person asks for that item again. */
  sortingPaused(now: number): boolean { return this.db.prepare("SELECT 1 FROM feed_item WHERE sort_fail_reason = 'model-unavailable' AND state = 'sorting-soon' AND sorting_since >= ?").get(now - PAUSE_MS) !== undefined; }
  /** The claim ends without a draft. With a reason, it is tried again after a while. */
  releaseSorting(itemId: string, by: string, reason: string | null, now: number): void {
    this.db.prepare("UPDATE feed_item SET sorting_by = NULL, sorting_since = ?, sort_fail_reason = ? WHERE id = ? AND sorting_by = ?").run(reason ? now : null, reason, itemId, by);
  }
  /** FR-003: a person asks for a draft, for the first time or again. The one there is stays until another is written. */
  askToSort(itemId: string): void { this.db.prepare("UPDATE feed_item SET state = 'sorting-soon', sort_fail_reason = NULL, sorting_since = CASE WHEN sorting_by IS NULL THEN NULL ELSE sorting_since END WHERE id = ?").run(itemId); }
  putAside(itemId: string, now: number | null): boolean { return this.db.prepare(`UPDATE feed_item SET aside = ? WHERE id = ? AND aside IS ${now === null ? "NOT NULL" : "NULL"}`).run(now, itemId).changes === 1; }
  clearSecret(itemId: string, now: number): boolean { return this.db.prepare("UPDATE feed_item SET cleared_at = ? WHERE id = ? AND secret_flagged = 1 AND cleared_at IS NULL").run(now, itemId).changes === 1; }

  feedSetting(name: "sorting" | "folder"): { value: string; by: string; at: number } | null {
    return (this.db.prepare("SELECT value, changed_by AS by, changed_at AS at FROM feed_setting WHERE name = ?").get(name) as { value: string; by: string; at: number } | undefined) ?? null;
  }
  setFeedSetting(name: "sorting" | "folder", value: string, by: string, now: number): void {
    this.db.prepare("INSERT INTO feed_setting (name, value, changed_by, changed_at) VALUES (?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value, changed_by = excluded.changed_by, changed_at = excluded.changed_at").run(name, value, by, now);
  }

  // ── r44: where a person's own copy of a repository is, when KILN cannot know it. `about`: a factory or an explore space ──
  ownCopy(about: string): { folder: string; by: string; at: number } | null { return (this.db.prepare("SELECT folder, named_by AS by, at FROM own_copy WHERE about = ?").get(about) as { folder: string; by: string; at: number } | undefined) ?? null; }
  nameOwnCopy(about: string, folder: string, by: string, at: number): void { this.db.prepare("INSERT INTO own_copy (about, folder, named_by, at) VALUES (?, ?, ?, ?) ON CONFLICT (about) DO UPDATE SET folder = excluded.folder, named_by = excluded.named_by, at = excluded.at").run(about, folder, by, at); }

  // ── r44: other agents that may ask, those that nobody allowed, and the one question to a model that is being answered for one of them ──
  private toClient(r: Record<string, unknown>): AllowedClient { return { name: r.name, where: r.runs, about: JSON.parse(String(r.about)), allowedBy: r.allowed_by, allowedAt: r.allowed_at, endedAt: r.ended_at ?? null } as AllowedClient; }
  clients(): AllowedClient[] { return this.db.prepare("SELECT * FROM client ORDER BY name").all().map((r) => this.toClient(r)); }
  client(name: string): AllowedClient | null { const r = this.db.prepare("SELECT * FROM client WHERE name = ?").get(name); return r ? this.toClient(r) : null; }
  setClient(c: Omit<AllowedClient, "endedAt">): void {
    this.db.prepare("INSERT INTO client (name, runs, about, allowed_by, allowed_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET name = excluded.name, runs = excluded.runs, about = excluded.about, allowed_by = excluded.allowed_by, allowed_at = excluded.allowed_at, ended_at = NULL").run(c.name, c.where, JSON.stringify(c.about), c.allowedBy, c.allowedAt);
    this.forgetKnock(c.name);
  }
  endClient(name: string, at: number): boolean { return this.db.prepare("UPDATE client SET ended_at = ? WHERE name = ? AND ended_at IS NULL").run(at, name).changes === 1; }
  /** One that nobody allowed has asked. Whether it is to be noted, which is once a minute at most for all of them together, and how often it had asked since it last was. */
  knock(name: string, now: number): { note: boolean; more: number } {
    return this.alone(() => {
      const was = this.db.prepare("SELECT more FROM client_knock WHERE name = ?").get(name) as { more: number } | undefined, last = (this.db.prepare("SELECT MAX(noted_at) AS at FROM client_knock").get() as { at: number | null }).at ?? 0, note = now - last >= KNOCK_MS || now < last;
      this.db.prepare("INSERT INTO client_knock (name, times, more, last_at, noted_at) VALUES (?, 1, ?, ?, ?) ON CONFLICT (name) DO UPDATE SET times = times + 1, more = excluded.more, last_at = excluded.last_at, noted_at = MAX(noted_at, excluded.noted_at)").run(name, note ? 0 : (was?.more ?? 0) + 1, now, note ? now : 0);
      this.db.prepare("DELETE FROM client_knock WHERE name NOT IN (SELECT name FROM client_knock ORDER BY last_at DESC LIMIT ?)").run(MOST_KNOCKS); return { note, more: was?.more ?? 0 };
    });
  }
  knocks(): { name: string; times: number; lastAt: number }[] { return this.db.prepare("SELECT name, times, last_at AS lastAt FROM client_knock WHERE hidden = 0 ORDER BY last_at DESC").all() as { name: string; times: number; lastAt: number }[]; }
  private forgetKnock(name: string): void { this.db.prepare("DELETE FROM client_knock WHERE name = ?").run(name); }
  /** A person has seen it and wants to hear no more of it. It is still counted, and still gets nothing. */
  hideKnock(name: string): boolean { return this.db.prepare("UPDATE client_knock SET hidden = 1 WHERE name = ?").run(name).changes === 1; }
  /** One question at a time, for all agents of this machine. False: another one is being answered. */
  beginAgentQuestion(q: { token: string; pid: number; since: number; place: string }): boolean { return this.db.prepare("INSERT OR IGNORE INTO client_question (one, token, pid, since, place) VALUES (1, ?, ?, ?, ?)").run(q.token, q.pid, q.since, q.place).changes === 1; }
  agentQuestion(): { token: string; pid: number; since: number; place: string; session: string | null } | null { return (this.db.prepare("SELECT token, pid, since, place, session FROM client_question").get() as { token: string; pid: number; since: number; place: string; session: string | null } | undefined) ?? null; }
  nameAgentQuestion(token: string, session: string): void { this.db.prepare("UPDATE client_question SET session = ? WHERE token = ?").run(session, token); }
  endAgentQuestion(token: string): void { this.db.prepare("DELETE FROM client_question WHERE token = ?").run(token); }

  // ── r54: the watched folder ──
  folderFiles(): FolderFile[] { return this.db.prepare("SELECT seq, name, number, size, changed, state, why, item_id AS itemId FROM feed_folder_file ORDER BY seq").all() as unknown as FolderFile[]; }
  addFolderFile(f: Pick<FolderFile, "name" | "number" | "size" | "changed" | "state">): void { this.db.prepare("INSERT INTO feed_folder_file (name, number, size, changed, state) VALUES (?, ?, ?, ?, ?)").run(f.name, f.number, f.size, f.changed, f.state); }
  /** Nothing comes back that was cleared meanwhile. */
  setFolderFile(seq: number, to: Partial<Omit<FolderFile, "seq">>): void {
    const f = this.db.prepare("SELECT name, number, size, changed, state, why, item_id AS itemId FROM feed_folder_file WHERE seq = ?").get(seq) as Omit<FolderFile, "seq"> | undefined;
    if (!f) return;
    const n = { ...f, ...to };
    this.db.prepare("UPDATE feed_folder_file SET name = ?, number = ?, size = ?, changed = ?, state = ?, why = ?, item_id = ? WHERE seq = ?").run(n.name, n.number, n.size, n.changed, n.state, n.why, n.itemId, seq);
  }
  clearFolder(): void { this.db.exec("DELETE FROM feed_folder_file"); }
  /** One owner looks after the folder. Whoever has not said so for a while does not any more. */
  claimWatch(by: string, now: number, lease: number): boolean {
    return this.db.prepare("INSERT INTO feed_setting (name, value, changed_by, changed_at) VALUES ('watcher', ?1, 'system', ?2) ON CONFLICT (name) DO UPDATE SET value = ?1, changed_at = ?2 WHERE value = ?1 OR changed_at < ?3").run(by, now, now - lease).changes === 1;
  }
  endWatch(by: string): void { this.db.prepare("DELETE FROM feed_setting WHERE name = 'watcher' AND value = ?").run(by); }

  // ── r54: what was shared with the team. Its name there says nothing about the item, nor how many there are. ──
  shareOf(itemId: string): FeedShare | null { return (this.db.prepare("SELECT shared_id AS sharedId, version, at FROM feed_share WHERE item_id = ?").get(itemId) as FeedShare | undefined) ?? null; }
  /** Kept before anything leaves, so that a second try has the same name. */
  nameShare(itemId: string, sharedId: string): FeedShare { this.db.prepare("INSERT OR IGNORE INTO feed_share (item_id, shared_id, version, at) VALUES (?, ?, 0, NULL)").run(itemId, sharedId); return this.shareOf(itemId)!; }
  setShared(itemId: string, version: number, now: number): void { this.db.prepare("UPDATE feed_share SET version = ?, at = ? WHERE item_id = ?").run(version, now, itemId); }
  /** A closer look found what the first one did not. */
  flagSecret(itemId: string): void { this.db.prepare("UPDATE feed_item SET secret_flagged = 1 WHERE id = ? AND cleared_at IS NULL").run(itemId); }

  getProposal(itemId: string): FeedProposal | null {
    const r = this.db.prepare("SELECT * FROM feed_proposal WHERE item_id = ?").get(itemId) as FeedProposalRow | undefined;
    return r ? { itemId: r.item_id, gist: r.gist, findings: JSON.parse(r.findings), destinations: JSON.parse(r.destinations), sortedAt: r.sorted_at, model: r.model, locality: r.locality } : null;
  }

  private rowToRouting(r: FeedRoutingRow): FeedRouting {
    return {
      id: r.id, itemId: r.item_id, destination: r.destination as FeedDestination, target: r.target, routedBy: r.routed_by,
      routedAt: r.routed_at, state: r.state as FeedRoutingState, unroutedAt: r.unrouted_at,
      made: r.made, digest: r.digest, detail: r.detail ? (JSON.parse(r.detail) as FeedDetail) : {}, sender: r.sender,
    };
  }

  /** r54 (research.md R5): a choice is saved before it is carried out, as `sending`. FR-027: refuses while the same place has the item already or is being sent it, also from another window. */
  beginRouting(itemId: string, destination: FeedDestination, target: string | null, routedBy: string, now: number, more: { detail?: FeedDetail; sender?: number } = {}): FeedRouting {
    return this.alone(() => {
      const there = this.db.prepare("SELECT 1 FROM feed_routing WHERE item_id = ? AND destination = ? AND state IN ('sending', 'active') AND (? = 0 OR target IS ?)").get(itemId, destination, PLACES_WITH_TARGET.includes(destination) ? 1 : 0, target);
      if (there) throw new FeedRoutingAlreadyActive(itemId, destination);
      this.db.prepare(
        "INSERT INTO feed_routing (id, item_id, destination, target, routed_by, routed_at, state, unrouted_at, detail, sender) VALUES ('', ?, ?, ?, ?, ?, 'sending', NULL, ?, ?)",
      ).run(itemId, destination, target, routedBy, now, JSON.stringify(more.detail ?? {}), more.sender ?? null);
      const seq = this.db.prepare("SELECT last_insert_rowid() AS seq").get() as { seq: number };
      const id = uuid7(now, seq.seq);
      this.db.prepare("UPDATE feed_routing SET id = ? WHERE seq = ?").run(id, seq.seq);
      return this.getRouting(id)!;
    });
  }
  /** It is there. True for the one that says so first. */
  finishRouting(routingId: string, made: string | null = null, digest: string | null = null): boolean {
    return this.db.prepare("UPDATE feed_routing SET state = 'active', made = ?, digest = ?, sender = NULL WHERE id = ? AND state = 'sending'").run(made, digest, routingId).changes === 1;
  }
  /** Nothing was created, and why. */
  failRouting(routingId: string, why: string, now: number): boolean {
    const r = this.getRouting(routingId);
    return r !== null && this.db.prepare("UPDATE feed_routing SET state = 'failed', unrouted_at = ?, sender = NULL, detail = ? WHERE id = ? AND state = 'sending'").run(now, JSON.stringify({ ...r.detail, why }), routingId).changes === 1;
  }
  /** Another process carries on what one that is gone began. */
  takeOver(routingId: string, from: number | null, sender: number): boolean { return this.db.prepare("UPDATE feed_routing SET sender = ? WHERE id = ? AND state = 'sending' AND sender IS ?").run(sender, routingId, from).changes === 1; }
  /** Those that are on their way, or stand and may have been used since. */
  openRoutings(): FeedRouting[] { return (this.db.prepare("SELECT * FROM feed_routing WHERE state IN ('sending', 'active') ORDER BY seq").all() as FeedRoutingRow[]).map((r) => this.rowToRouting(r)); }

  /** FR-032: a person's own take-back of a reversible, still-`"active"` routing. Null when it does not stand there. */
  unrouteItem(routingId: string, now: number, why?: string): FeedRouting | null {
    const r = why === undefined ? null : this.getRouting(routingId);
    if (r) this.db.prepare("UPDATE feed_routing SET detail = ? WHERE id = ? AND state = 'active'").run(JSON.stringify({ ...r.detail, why: why! }), routingId);
    return this.endRouting(routingId, "taken-back", now);
  }
  /** FR-033: the routing's own target disappeared before being used — a system act, not a person's own
   * take-back; kept as its own `"withdrawn"` state so the two are never confused in the trail (data-model.md §3). */
  withdrawRouting(routingId: string, now: number): FeedRouting | null { return this.endRouting(routingId, "withdrawn", now); }
  markUsed(routingId: string, now: number): FeedRouting | null { return this.endRouting(routingId, "used", now); }
  private endRouting(routingId: string, state: FeedRoutingState, now: number): FeedRouting | null {
    return this.db.prepare("UPDATE feed_routing SET state = ?, unrouted_at = ? WHERE id = ? AND state = 'active'").run(state, now, routingId).changes === 1 ? this.getRouting(routingId) : null;
  }

  getRouting(routingId: string): FeedRouting | null {
    const r = this.db.prepare("SELECT * FROM feed_routing WHERE id = ?").get(routingId) as FeedRoutingRow | undefined;
    return r ? this.rowToRouting(r) : null;
  }

  /** The trail (FR-031): every destination a given item was ever routed to, newest first. */
  listRoutings(itemId: string): FeedRouting[] {
    const rows = this.db.prepare("SELECT * FROM feed_routing WHERE item_id = ? ORDER BY routed_at DESC, seq DESC").all(itemId) as FeedRoutingRow[];
    return rows.map((r) => this.rowToRouting(r));
  }

  listActiveRoutings(destination: FeedDestination): FeedRouting[] {
    const rows = this.db.prepare("SELECT * FROM feed_routing WHERE destination = ? AND state = 'active' ORDER BY routed_at").all(destination) as FeedRoutingRow[];
    return rows.map((r) => this.rowToRouting(r));
  }
}

interface HealthSignalRow {
  seq: number; id: string; domain: string; condition_key: string; subject: string; headline: string; severity: string;
  raised_at: number; updated_at: number; resolved_at: number | null; since: number; recurrence_count: number;
  why_it_matters: string; evidence: string; likely_cause: string | null; suggested_action: string | null;
  director_action: string | null; clears_when: string; state: string; snoozed_until: number | null;
  acknowledged_at: number | null; broken_guarantee: number; last_digest_at: number | null;
}
interface HealthBaselineRow { domain: string; condition_key: string; sample_count: number; mean: number; m2: number; last_value: number; updated_at: number }

interface FeedItemRow {
  seq: number; id: string; kind: string; content_hash: string; source: string; captured_at: number;
  secret_flagged: number; state: string; sort_fail_reason: string | null; current_version: number;
  aside: number | null; cleared_at: number | null; sorting_by: string | null; sorting_since: number | null; origin: string | null;
}
interface FeedProposalRow { item_id: string; gist: string; findings: string; destinations: string; sorted_at: number; model: string; locality: string | null }
interface FeedRoutingRow {
  seq: number; id: string; item_id: string; destination: string; target: string | null; routed_by: string;
  routed_at: number; state: string; unrouted_at: number | null; made: string | null; digest: string | null; detail: string | null; sender: number | null;
}
