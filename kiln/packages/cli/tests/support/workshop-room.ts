// r61 T038 to T044: a workshop with one factory of its own, laid out as `kiln init` does it, and the services behind Health, Models & policy and the list of factories. Nothing of a real KILN home is read or written.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openAdminWriter } from "#durable/admin.ts";
import { applyConfigChange } from "#durable/record/config-apply.ts";
import { configChangeLog } from "#durable/record/config-events.ts";
import type { Door } from "#server/door/door.ts";
import { enterFactory, WorkshopStore } from "#server/factory-registry.ts";
import { workshopDoor } from "../../src/front-door.ts";

const CONFIG = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
export const ME = "human@anna";
export interface Workshop { dir: string; hostDir: string; configDir: string; store: string; read(file: string): string; write(file: string, text: string): void; edit(file: string, from: string, to: string): void; log(): Promise<{ type: string; data: any; actor: string }[]> }
export async function workshop(run: (w: Workshop) => Promise<void>, o: { /** The settings are in the record already. */ noted?: boolean } = {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-shop-"))), hostDir = join(dir, "host"), configDir = join(dir, "kiln.config"), store = join(configDir, "factories", "billing", "store");
  cpSync(CONFIG, configDir, { recursive: true }); writeFileSync(join(configDir, "workshop.yaml"), "name: Anna's workshop\nowner: anna\n"); for (const d of [hostDir, store, join(configDir, "workshop"), join(configDir, "factories", "billing", "worktree")]) mkdirSync(d, { recursive: true });
  await (await openAdminWriter(store)).close(); const list = new WorkshopStore(join(configDir, "workshop")); try { enterFactory(join(configDir, "workshop"), list, store, "billing"); } finally { list.close(); }
  const w: Workshop = { dir, hostDir, configDir, store, read: (f) => readFileSync(join(configDir, f), "utf8"), write: (f, t) => writeFileSync(join(configDir, f), t), edit: (f, from, to) => { const t = w.read(f); assert.ok(t.includes(from), `${f} holds ${from}`); w.write(f, t.replace(from, to)); }, log: async () => (await configChangeLog(store)).reverse() as never };
  try { if (o.noted !== false) { const r = await applyConfigChange(store, configDir, ME); assert.ok("applied" in r, JSON.stringify(r)); } await run(w); } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
export interface Asked { get(path: string): Promise<{ status: number; body: any }>; post(path: string, body: object): Promise<{ status: number; body: any }>; /** Asks, reads what would happen, and says yes to it. */ sure(path: string, body: object): Promise<{ said: any; body: any }>; door: Door }
/** The real front door before that workshop, asked as a page asks it. */
export async function atDoor(w: Workshop, run: (a: Asked) => Promise<void>): Promise<void> {
  const door = await workshopDoor(w.hostDir, w.configDir, 0), call = async (path: string, init: object = {}): Promise<{ status: number; body: any }> => { const r = await fetch(`http://127.0.0.1:${door.port}/api${path}`, { ...init, headers: { "x-kiln-secret": door.secret, "content-type": "application/json" } }); return { status: r.status, body: await r.json() }; };
  const a: Asked = { door, get: (p) => call(p), post: (p, b) => call(p, { method: "POST", body: JSON.stringify(b) }), sure: async (p, b) => { const x = await a.post(p, b); assert.equal(x.status, 200, JSON.stringify(x.body)); assert.ok(x.body.seen && x.body.digest, `it is said first: ${JSON.stringify(x.body)}`); const y = await a.post(p, { ...b, confirmed: x.body.digest }); assert.equal(y.status, 200, JSON.stringify(y.body)); return { said: x.body.seen, body: y.body }; } };
  try { await run(a); } finally { await door.close(); }
}
