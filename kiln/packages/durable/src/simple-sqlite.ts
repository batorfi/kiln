// r25 (research.md R2c): a tiny, shared seam for a package that needs a plain SQLite table or two (not a full
// event-sourced Pi Durable store, `library/open.ts`'s own job) — the workshop registry/worktree/overlap tables
// being the first caller. Centralizes the ONE guard `owner-lock.ts` already carries inline (a Node whose
// `PRAGMA busy_timeout` the driver silently ignores would otherwise fail a concurrent reader with "database is
// locked" rather than wait) — so a second direct `node:sqlite` caller does not have to repeat it.
import { DatabaseSync } from "node:sqlite";

/** Opens `path` with a 10s busy timeout, confirmed actually honored by this Node build — the SAME guard
 * `owner-lock.ts`'s own `open()` already performs inline, pulled out so any OTHER package opening a plain
 * SQLite file reuses it rather than copying the check a third time. */
export function openGuardedSqlite(path: string): DatabaseSync {
  const db = new DatabaseSync(path, { timeout: 10_000 });
  const waits = (db.prepare("PRAGMA busy_timeout").get() as { timeout: number }).timeout;
  if (waits <= 0) {
    db.close();
    throw new Error(`Node ${process.versions.node} ignores the SQLite busy-timeout option, so a concurrent reader would fail with "database is locked" (KILN supports Node ^22.19.0 || >=24.1.0)`);
  }
  return db;
}
