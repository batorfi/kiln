// r25 (data-model.md §1.1-§1.3, research.md R2c): the registry/worktree/overlap tables — plain SQLite
// (`durable/src/simple-sqlite.ts`'s shared, guarded `openGuardedSqlite`), never a full Pi Durable store (that
// composition root, `durable/src/factory.ts`, is deeply wired to gates/walks/roadmap/wiki this row needs none
// of). One file, `workshop.sqlite`, beside the supervisor's own `owner.lock` and `events.jsonl` inside
// `DEFAULT_HOST_STORE_PATH`.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";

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
}
