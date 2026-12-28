// r64: a scratch factory with its two knowledge bases, and a model that is played. Nothing of this repository's own knowledge and no real KILN home.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory, type OpenOptions } from "#durable/factory.ts";
import type { LaneApi, TurnInput, WorkersApi } from "#durable/types.ts";
import { viewOf, type Own, type Vaults, type View } from "#knowledge/related/view.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { commit, git, put } from "./vaults.ts";

export const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(step) { held.add(step); return { holder: step, since: Date.now() }; }, async release(step) { held.delete(step); }, holds: (step) => held.has(step) }; };
export interface Room { dir: string; store: string; vaults: Vaults; f: Factory; asked: TurnInput[]; view(scope?: Own): Promise<View>; page(name: string, scope?: Own): string; again(): Promise<void>; log(scope?: Own): string[] }
/** `says`: what the model answers to a message. It may throw. */
export async function room(files: { factory: Record<string, string>; workshop?: Record<string, string> }, run: (r: Room) => Promise<void>, says: (told: string, input: TurnInput) => string | Promise<string> = () => '{"related": []}', more: Partial<OpenOptions> = {}): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k64-room-")), store = join(dir, "s"), vaults = { factory: join(dir, "factory"), workshop: join(dir, "workshop") }, asked: TurnInput[] = [];
  const workers: WorkersApi = { runTurn: async (input) => { asked.push(input); return { kind: "done", result: { label: "x", results: [await says(input.brief ?? "", input)] } } as never; } };
  const open = async (): Promise<Factory> => { const f = await openFactory({ store, lane: lane(), workers, vaultPath: vaults.factory, workshopVaultPath: vaults.workshop, ...more } as OpenOptions); await f.ready; return f; };
  for (const s of ["factory", "workshop"] as const) { await ensureVault(vaults[s]); put(vaults[s], files[s] ?? {}); commit(vaults[s], "base\n\nkiln-unit: base"); }
  const r: Room = { dir, store, vaults, asked, f: await open(), view: (scope = "factory") => viewOf(vaults, scope, store), page: (name, scope = "factory") => readFileSync(join(vaults[scope], `pages/${name}.md`), "utf8"), again: async () => { await r.f.close(); r.f = await open(); }, log: (scope = "factory") => git(vaults[scope], ["log", "--format=%s"]).split("\n") };
  try { await run(r); } finally { await r.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); /* git may still be tidying up under load */ }
}
