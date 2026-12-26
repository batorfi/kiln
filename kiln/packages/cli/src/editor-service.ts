// r44 T031 (FR-010, FR-011, FR-013, design 4): KILN in Zed, as the tab *Zed* and `kiln editor text` show it: the tasks and keys to copy, with the paths of this machine, whether Zed is there, and where the person's copies are. KILN changes no setting of an editor.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { WorkshopStore } from "#server/factory-registry.ts";
import type { Route } from "#server/http.ts";
import { atClients } from "./agent-service.ts";
import { thingsOf, thingWords, whereIs, type Thing } from "./agent-things.ts";
import { Fault } from "./confirm.ts";
import { findZed, startZed } from "./editor.ts";
import { ownCopyOf, PlaceService, type Opened } from "./place-service.ts";
import { act, look, only, text, type Fields } from "./web-acts.ts";

export const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname, MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
interface Dirs { hostDir: string; configDir: string }
const same = (a: string, b: string): boolean => resolve(a) === resolve(b);
/** The tasks for Zed. Its names of what is open are from its documentation of tasks. A folder of KILN is named only where it is not the usual one. */
export function tasksFor(main: string, d?: Dirs): object[] {
  const more = d === undefined ? [] : [...(same(d.hostDir, DEFAULT_HOST_STORE_PATH) ? [] : ["--host-dir", d.hostDir]), ...(same(d.configDir, DEFAULT_CONFIG_DIR) ? [] : ["--config-dir", d.configDir])];
  const task = (label: string, args: string[], also: object = {}): object => ({ label, command: "node", args: [main, ...args, ...more], ...also });
  return [task("KILN: what waits for me", ["here", "needs"]), task("KILN: state of this repository", ["here", "status"]), task("KILN: open gate of this branch", ["here", "gate"]),
    task("KILN: ask about this place", ["here", "ask", "$ZED_FILE:$ZED_ROW"], { hide: "on_success" }), task("KILN: what is known about this file", ["here", "known", "$ZED_FILE"]),
    task("Feed KILN", ["feed", "capture", "--code", "$ZED_FILE:$ZED_ROW", "--selected", "$ZED_SELECTED_TEXT"], { save: "current", reveal: "no_focus", hide: "on_success" })];
}
export const KEYS: object[] = [{ context: "Workspace", bindings: { "alt-k": ["task::Spawn", { task_name: "Feed KILN" }], "alt-n": ["task::Spawn", { task_name: "KILN: what waits for me" }], "alt-q": ["task::Spawn", { task_name: "KILN: ask about this place" }] } }];
const inline = (x: unknown): string => (Array.isArray(x) ? `[${x.map(inline).join(", ")}]` : typeof x === "object" && x !== null ? `{ ${Object.entries(x).map(([k, v]) => `${JSON.stringify(k)}: ${inline(v)}`).join(", ")} }` : JSON.stringify(x));
/** For a person to read and copy: one line for each task and each key. */
export const tasksText = (tasks: object[]): string => `[\n${tasks.map((t) => `  ${inline(t)}`).join(",\n")}\n]`;
export const KEYS_TEXT = `[\n${KEYS.map((k) => { const { context, bindings } = k as { context: string; bindings: object }; return `  {\n    "context": ${inline(context)},\n    "bindings": {\n${Object.entries(bindings).map(([key, v]) => `      ${inline(key)}: ${inline(v)}`).join(",\n")}\n    }\n  }`; }).join(",\n")}\n]`;

export interface CopyLine { key: string; name: string; /** As a person reads it, from their own folder on. */ folder: string | null; /** KILN can take another one: it knows the repository. */ can: boolean }
export interface EditorDeps extends Dirs { me: () => string; zed?: () => string | null; start?: typeof startZed; changed?: () => void }
export const fromHome = (p: string): string => { const h = homedir(); return p === h || p.startsWith(h + sep) ? `~${p.slice(h.length)}` : p; };
export class EditorService {
  private readonly d: EditorDeps; private readonly places: PlaceService;
  constructor(d: EditorDeps) { this.d = d; this.places = new PlaceService({ hostDir: d.hostDir, me: d.me, ...(d.zed ? { zed: d.zed } : {}), ...(d.start ? { start: d.start } : {}) }); }
  texts(): { tasks: string; keys: string } { return { tasks: tasksText(tasksFor(MAIN, this.d)), keys: KEYS_TEXT }; }
  /** The repository that KILN reads for it, and the person's own copy: what they said, or what git tells. */
  private async copyOf(t: Thing): Promise<{ repo: string | null; own: string | null }> {
    const s = new WorkshopStore(this.d.hostDir); let said: string | null; try { said = s.ownCopy(t.key)?.folder ?? null; } finally { s.close(); }
    let repo: string | null; try { repo = t.space ? t.space.code : (await whereIs(t, this.d.hostDir, this.d.configDir)).repo; } catch { repo = null; } // its folder is gone
    const own = [said, t.space ? t.space.repository : repo && (await ownCopyOf(repo))].find((f) => typeof f === "string" && existsSync(f)) ?? null; return { repo, own };
  }
  async copies(): Promise<CopyLine[]> { return Promise.all((await thingsOf(this.d.hostDir, this.d.configDir)).map(async (t) => { const { repo, own } = await this.copyOf(t); return { key: t.key, name: thingWords(t), folder: own && fromHome(own), can: repo !== null }; })); }
  async all(): Promise<object> { return { zed: (this.d.zed ?? findZed)() !== null, ...this.texts(), copies: await this.copies(), agents: atClients(this.d.hostDir, (s) => s.clients()).filter((c) => c.endedAt === null).map((c) => c.name) }; }
  private async thing(key: string): Promise<Thing> { const t = (await thingsOf(this.d.hostDir, this.d.configDir)).find((x) => x.key === key); if (!t) throw new Fault(404, "KILN does not know this one any more", { stale: true }); return t; }
  /** Where a person's copy is. It has to be a copy of the same repository. */
  async name(key: string, folder: string): Promise<object> {
    const t = await this.thing(key), { repo, own } = await this.copyOf(t); if (repo === null) throw new Fault(409, `${t.name} is not running, so KILN cannot compare a folder with its repository. Start it first`);
    const r = (await this.places.name(this.places.at({ about: t.key, repo, own, copy: "own" }, { file: "", from: 0, to: 0 }).seal, folder)) as { folder: string }; this.d.changed?.(); return { done: "copy", name: t.name, folder: fromHome(r.folder) };
  }
  /** Opens the README of a person's copy, or the folder itself, so that they see that it works. */
  async open(key: string): Promise<Opened & { file?: string }> {
    const t = await this.thing(key), { repo, own } = await this.copyOf(t); if (own === null) return { state: "no copy" }; const file = ["README.md", "readme.md", "README"].find((f) => existsSync(join(own, f))) ?? "";
    return { ...(await this.places.open(this.places.at({ about: t.key, repo: repo ?? own, own, copy: "own" }, { file, from: 0, to: 0 }).seal)), file };
  }
  routes(): Route[] {
    const about = (a: Fields): string => text(a, "about", 200, true, "say which one")!;
    return [look("/editor", () => this.all()), act("/editor/act", async (a) => {
      switch (a.act) {
        case "copy": only(a, ["about", "folder"]); return this.name(about(a), text(a, "folder", 1000, true, "name the folder")!.trim());
        case "open": only(a, ["about"]); return this.open(about(a));
        default: throw new Fault(400, "KILN does not know this act");
      }
    })];
  }
}
