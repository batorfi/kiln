// r66 (research.md R1, R2, R4): the board. Each factory writes one row for each of its features into the workshop's store, and reads those of the others. Nobody asks another factory, so one that does
// not run is on it too, with the state it had last. A row is written in full each time: a write that got lost is put right by the next one.
import { createHash } from "node:crypto";
import { existsSync, realpathSync, statSync } from "node:fs";
import { basename, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { circle, over, sameFeature, type FeatureRef, type OnBoard } from "#contracts/meetings.ts";
import { openGuardedSqlite } from "#durable/simple-sqlite.ts";
import { gitIn } from "./copies.ts";
import { WorkshopStore } from "./store.ts";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS feature_board (store TEXT NOT NULL, feature TEXT NOT NULL, project TEXT NOT NULL, at INTEGER NOT NULL, row TEXT NOT NULL, waits_for TEXT, PRIMARY KEY (store, feature));
CREATE TABLE IF NOT EXISTS no_warning (project TEXT NOT NULL, path TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (project, path));
CREATE TABLE IF NOT EXISTS pair_result (project TEXT NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, result TEXT NOT NULL, PRIMARY KEY (project, a, b));`;
const KEPT_MS = 30 * 24 * 3600_000;
export interface Project { id: string; name: string }
/** What came of one trial of two features, for both of them. `result` is as the factory that tried them wrote it, seen from `by`. */
export interface PairResult { project: string; by: FeatureRef; other: FeatureRef; at: number; result: unknown }
export type Waits = "done" | { circle: OnBoard[] } | "unknown" | "over";
const keyOf = (f: FeatureRef): string => JSON.stringify([f.store, f.feature]);

export class Board {
  private readonly db: ReturnType<typeof openGuardedSqlite>;
  constructor(hostDir: string) {
    const file = join(hostDir, "workshop.sqlite");
    if (!existsSync(file)) new WorkshopStore(hostDir).close(); // it closes the file to others on this machine
    this.db = openGuardedSqlite(file);
    this.db.exec(SCHEMA);
  }
  close(): void { this.db.close(); }
  private alone<T>(run: () => T): T { this.db.exec("BEGIN IMMEDIATE"); try { const out = run(); this.db.exec("COMMIT"); return out; } catch (e) { this.db.exec("ROLLBACK"); throw e; } }
  /** It is another number once any other process has written, and costs next to nothing to ask. */
  changes(): number { return (this.db.prepare("PRAGMA data_version").get() as { data_version: number }).data_version; }

  /** These rows of one factory. With `all` they are all that it has: any other of its rows goes. Whom a feature waits for is changed by `wait` and `unwait` alone. */
  tell(store: string, rows: readonly Omit<OnBoard, "store" | "waitsFor">[], all = false): void {
    this.alone(() => {
      if (all) for (const r of this.db.prepare("SELECT feature FROM feature_board WHERE store = ?").all(store) as { feature: string }[]) if (!rows.some((x) => x.feature === r.feature)) this.db.prepare("DELETE FROM feature_board WHERE store = ? AND feature = ?").run(store, r.feature);
      const put = this.db.prepare("INSERT INTO feature_board (store, feature, project, at, row) VALUES (?, ?, ?, ?, ?) ON CONFLICT (store, feature) DO UPDATE SET project = excluded.project, at = excluded.at, row = excluded.row");
      for (const r of rows) {
        put.run(store, r.feature, r.project, r.at, JSON.stringify(r));
        if (over(r.state)) this.db.prepare("UPDATE feature_board SET waits_for = NULL WHERE store = ? AND feature = ?").run(store, r.feature);
      }
    });
  }
  /** Without those of a factory that was taken off the list, and without what ended long ago. */
  all(project?: string, now: number = Date.now()): OnBoard[] {
    const retired = new Set((this.db.prepare("SELECT store FROM factory_registry WHERE status = 'retired'").all() as { store: string }[]).map((r) => r.store));
    const rows = (this.db.prepare("SELECT store, row, waits_for FROM feature_board ORDER BY store, feature").all() as { store: string; row: string; waits_for: string | null }[]).filter((r) => !retired.has(r.store)).map((r) => ({ ...(JSON.parse(r.row) as OnBoard), store: r.store, waitsFor: r.waits_for === null ? null : (JSON.parse(r.waits_for) as OnBoard["waitsFor"]) }));
    return rows.filter((r) => (project === undefined || r.project === project) && !(over(r.state) && now - r.since > KEPT_MS));
  }
  one(f: FeatureRef): OnBoard | undefined { return this.all(undefined, 0).find((r) => sameFeature(r, f)); }
  /** Looked at and written in one transaction, so that of two that are asked for at the same moment one is refused. */
  wait(me: FeatureRef, other: FeatureRef): Waits {
    return this.alone(() => {
      const rows = new Map(this.all(undefined, 0).map((r) => [keyOf(r), r])), mine = rows.get(keyOf(me)), to = rows.get(keyOf(other));
      if (!mine || !to || mine.project !== to.project) return "unknown";
      if (over(to.state)) return "over";
      const chain = circle(me, other, (f) => rows.get(keyOf(f))?.waitsFor ?? null);
      if (chain) return { circle: chain.map((f) => rows.get(keyOf(f))!) };
      this.db.prepare("UPDATE feature_board SET waits_for = ? WHERE store = ? AND feature = ?").run(JSON.stringify({ store: to.store, feature: to.feature, title: to.title, factory: to.factory }), me.store, me.feature);
      return "done";
    });
  }
  unwait(me: FeatureRef): void { this.db.prepare("UPDATE feature_board SET waits_for = NULL WHERE store = ? AND feature = ? AND waits_for IS NOT NULL").run(me.store, me.feature); }

  /** Files and folders of a project that need no warning. */
  quiet(project: string): { path: string; by: string; at: number }[] { return this.db.prepare("SELECT path, by, at FROM no_warning WHERE project = ? ORDER BY path").all(project) as { path: string; by: string; at: number }[]; }
  setQuiet(project: string, path: string, on: boolean, by: string, at: number = Date.now()): void {
    if (on) this.db.prepare("INSERT OR REPLACE INTO no_warning (project, path, by, at) VALUES (?, ?, ?, ?)").run(project, path, by, at); else this.db.prepare("DELETE FROM no_warning WHERE project = ? AND path = ?").run(project, path);
  }

  /** The last trial of these two, whichever of them began it. */
  putResult(r: PairResult): void {
    const [a, b] = [keyOf(r.by), keyOf(r.other)].sort();
    this.db.prepare("INSERT INTO pair_result (project, a, b, at, result) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET project = excluded.project, at = excluded.at, result = excluded.result WHERE excluded.at >= pair_result.at").run(r.project, a!, b!, r.at, JSON.stringify(r));
  }
  resultsOf(f: FeatureRef): PairResult[] { return (this.db.prepare("SELECT result FROM pair_result WHERE a = ? OR b = ? ORDER BY at DESC").all(keyOf(f), keyOf(f)) as { result: string }[]).map((r) => JSON.parse(r.result) as PairResult); }
}

const orNull = (p: Promise<string>): Promise<string | null> => p.then((x) => x.trim() || null, () => null);
/** An address without its scheme, its user and its `.git`: `git@host:shop/web.git` and `https://host/shop/web` are one place. */
const placeOf = (url: string): string => url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^[^@/]*@/, "").replace(/^([^/:]+):(?!\d+\/)/, "$1/").replace(/\/+$/, "").replace(/\.git$/i, "").toLowerCase();
const folderIn = (url: string, from: string): string | null => { const path = /^file:/i.test(url) ? fileURLToPath(url) : isAbsolute(url) || /^\.\.?(?:\/|$)/.test(url) ? resolve(from, url) : null; return path && statSync(path, { throwIfNoEntry: false })?.isDirectory() ? realpathSync(path) : null; };
/** Which project a repository is of: its first commit, and where it comes from. The first commit alone would make one of all projects that began from one template.
 * A clone of a folder on this machine is of the project of that folder, and a worktree of that of its repository. */
export async function projectOf(repo: string): Promise<Project> {
  const first = (await gitIn(repo, ["rev-list", "--max-parents=0", "HEAD"])).trim().split("\n").sort()[0] ?? "";
  let at = realpathSync(repo), from = at;
  for (let i = 0; i < 20; i++) {
    const own = await orNull(gitIn(at, ["rev-parse", "--path-format=absolute", "--git-common-dir"])), home = own ? realpathSync(own) : at;
    from = basename(home) === ".git" ? resolve(home, "..") : home;
    const url = await orNull(gitIn(at, ["remote", "get-url", "origin"]));
    if (url === null) break;
    const next = folderIn(url, from);
    if (next === null) { from = placeOf(url); break; }
    if (next === at || next === from) break;
    at = next;
  }
  return { id: createHash("sha256").update(`${first}\n${from}`).digest("hex").slice(0, 16), name: basename(from).replace(/\.git$/i, "") || "project" };
}
