// r25 (data-model.md §1.1-§1.3, research.md R2c): the registry/worktree/overlap tables — plain SQLite
// (`durable/src/simple-sqlite.ts`'s shared, guarded `openGuardedSqlite`), never a full Pi Durable store (that
// composition root, `durable/src/factory.ts`, is deeply wired to gates/walks/roadmap/wiki this row needs none
// of). One file, `workshop.sqlite`, beside the supervisor's own `owner.lock` and `events.jsonl` inside
// `DEFAULT_HOST_STORE_PATH`.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { uuid7 } from "#contracts/events/id.ts";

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
export type FeedDestination = "roadmap-input" | "gate-evidence" | "knowledge-page" | "step-question" | "suggestion" | "not-now";
export type FeedRoutingState = "active" | "taken-back" | "consumed" | "withdrawn";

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
}

export interface CaptureItemInput {
  kind: FeedKind;
  contentHash: string;
  source: string;
  secretFlagged: boolean;
}

export interface FeedProposalDestination {
  destination: FeedDestination;
  target: string | null;
  wording: string;
}

export interface FeedProposal {
  itemId: string;
  gist: string;
  findings: unknown;
  destinations: FeedProposalDestination[];
  sortedAt: number;
  model: string;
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
}

/** `routeItem` refused a second `"active"` routing of the same `(itemId, destination)` pair (FR-027). */
export class FeedRoutingAlreadyActive extends Error {
  override name = "FeedRoutingAlreadyActive";
  constructor(itemId: string, destination: FeedDestination) {
    super(`item ${itemId} already has an active routing to ${destination} (FR-027: one at a time)`);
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

export class WorkshopStore {
  private readonly db: DatabaseSync;
  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.db = openGuardedSqlite(join(dir, "workshop.sqlite"));
    this.db.exec(SCHEMA);
  }
  close(): void {
    this.db.close();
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
    };
  }

  /** De-duplicated by `contentHash` (FR-004): an existing item with the same hash gets a `feed_capture` row
   * instead of a new `feed_item` row — the caller (`feed-events.ts`) decides which happened by checking
   * `findItemByHash` first, the same before-then-after pattern `health-telemetry.ts`'s own `raiseSignal`
   * wrapper already uses to tell a fresh occurrence apart from a repeat. */
  captureItem(input: CaptureItemInput, now: number): FeedItem {
    this.db.prepare(
      "INSERT INTO feed_item (id, kind, content_hash, source, captured_at, secret_flagged, state, sort_fail_reason, current_version) VALUES ('', ?, ?, ?, ?, ?, 'sorting-soon', NULL, 1)",
    ).run(input.kind, input.contentHash, input.source, now, input.secretFlagged ? 1 : 0);
    const seq = this.db.prepare("SELECT last_insert_rowid() AS seq").get() as { seq: number };
    const id = uuid7(now, seq.seq);
    this.db.prepare("UPDATE feed_item SET id = ? WHERE seq = ?").run(id, seq.seq);
    return this.rowToItem(this.db.prepare("SELECT * FROM feed_item WHERE id = ?").get(id) as FeedItemRow);
  }

  findItemByHash(contentHash: string): FeedItem | null {
    const r = this.db.prepare("SELECT * FROM feed_item WHERE content_hash = ?").get(contentHash) as FeedItemRow | undefined;
    return r ? this.rowToItem(r) : null;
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

  /** FR-012: a `feed_proposal` row is written only for a checked, trustworthy draft — the sorting step
   * (`feed-sort.ts`) never calls this for an output that failed its own closed-list/target-existence check;
   * it calls `rejectProposal` instead. One row per item — a re-sort replaces it (`INSERT OR REPLACE`). */
  writeProposal(itemId: string, gist: string, findings: unknown, destinations: FeedProposalDestination[], model: string, now: number): FeedProposal {
    this.db.prepare(
      "INSERT OR REPLACE INTO feed_proposal (item_id, gist, findings, destinations, sorted_at, model) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(itemId, gist, JSON.stringify(findings), JSON.stringify(destinations), now, model);
    this.db.prepare("UPDATE feed_item SET state = 'waiting', sort_fail_reason = NULL WHERE id = ?").run(itemId);
    return { itemId, gist, findings, destinations, sortedAt: now, model };
  }

  /** FR-014: sorting failed, or its own output was rejected (FR-012) — the item is kept and marked, never
   * silently dropped, and remains routable by hand (a person may still choose a destination without a draft). */
  rejectProposal(itemId: string, reason: string): void {
    this.db.prepare("UPDATE feed_item SET state = 'could-not-be-sorted', sort_fail_reason = ? WHERE id = ?").run(reason, itemId);
  }

  getProposal(itemId: string): FeedProposal | null {
    const r = this.db.prepare("SELECT * FROM feed_proposal WHERE item_id = ?").get(itemId) as FeedProposalRow | undefined;
    return r ? { itemId: r.item_id, gist: r.gist, findings: JSON.parse(r.findings), destinations: JSON.parse(r.destinations), sortedAt: r.sorted_at, model: r.model } : null;
  }

  private rowToRouting(r: FeedRoutingRow): FeedRouting {
    return {
      id: r.id, itemId: r.item_id, destination: r.destination as FeedDestination, target: r.target, routedBy: r.routed_by,
      routedAt: r.routed_at, state: r.state as FeedRoutingState, unroutedAt: r.unrouted_at,
    };
  }

  /** FR-027: refuses a second `"active"` routing for the same `(itemId, destination)` pair — throws
   * `FeedRoutingAlreadyActive` rather than silently creating a duplicate or overwriting the existing one. */
  routeItem(itemId: string, destination: FeedDestination, target: string | null, routedBy: string, now: number): FeedRouting {
    const active = this.db.prepare("SELECT 1 FROM feed_routing WHERE item_id = ? AND destination = ? AND state = 'active'").get(itemId, destination);
    if (active) throw new FeedRoutingAlreadyActive(itemId, destination);
    this.db.prepare(
      "INSERT INTO feed_routing (id, item_id, destination, target, routed_by, routed_at, state, unrouted_at) VALUES ('', ?, ?, ?, ?, ?, 'active', NULL)",
    ).run(itemId, destination, target, routedBy, now);
    const seq = this.db.prepare("SELECT last_insert_rowid() AS seq").get() as { seq: number };
    const id = uuid7(now, seq.seq);
    this.db.prepare("UPDATE feed_routing SET id = ? WHERE seq = ?").run(id, seq.seq);
    return this.rowToRouting(this.db.prepare("SELECT * FROM feed_routing WHERE id = ?").get(id) as FeedRoutingRow);
  }

  /** FR-032: a person's own take-back of a reversible, still-`"active"` routing. */
  unrouteItem(routingId: string, now: number): FeedRouting | null {
    this.db.prepare("UPDATE feed_routing SET state = 'taken-back', unrouted_at = ? WHERE id = ? AND state = 'active'").run(now, routingId);
    const r = this.db.prepare("SELECT * FROM feed_routing WHERE id = ?").get(routingId) as FeedRoutingRow | undefined;
    return r ? this.rowToRouting(r) : null;
  }

  /** FR-033: the routing's own target disappeared before being consumed — a system act, not a person's own
   * take-back; kept as its own `"withdrawn"` state so the two are never confused in the trail (data-model.md §3). */
  withdrawRouting(routingId: string, now: number): FeedRouting | null {
    this.db.prepare("UPDATE feed_routing SET state = 'withdrawn', unrouted_at = ? WHERE id = ? AND state = 'active'").run(now, routingId);
    const r = this.db.prepare("SELECT * FROM feed_routing WHERE id = ?").get(routingId) as FeedRoutingRow | undefined;
    return r ? this.rowToRouting(r) : null;
  }

  markConsumed(routingId: string): void {
    this.db.prepare("UPDATE feed_routing SET state = 'consumed' WHERE id = ? AND state = 'active'").run(routingId);
  }

  getRouting(routingId: string): FeedRouting | null {
    const r = this.db.prepare("SELECT * FROM feed_routing WHERE id = ?").get(routingId) as FeedRoutingRow | undefined;
    return r ? this.rowToRouting(r) : null;
  }

  /** The trail (FR-031): every destination a given item was ever routed to, newest first. */
  listRoutings(itemId: string): FeedRouting[] {
    const rows = this.db.prepare("SELECT * FROM feed_routing WHERE item_id = ? ORDER BY routed_at DESC").all(itemId) as FeedRoutingRow[];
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
}
interface FeedProposalRow { item_id: string; gist: string; findings: string; destinations: string; sorted_at: number; model: string }
interface FeedRoutingRow {
  seq: number; id: string; item_id: string; destination: string; target: string | null; routed_by: string;
  routed_at: number; state: string; unrouted_at: number | null;
}
