// r69: a factory with one feature that is built with played models. What a role does in its turn is written by the test, for the course of the step.
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Factory } from "#durable/factory.ts";
import { makeCourses } from "#server/insight/course.ts";
import { featureRecord } from "#server/records.ts";
import { begun, ME } from "../../../durable/tests/walk/support-child/building.ts";
import { GateService } from "../../src/gate-service.ts";
import { Fault } from "../../src/confirm.ts";
import { watchCommand, type Watching } from "../../src/watch-commands.ts";

const CONFIG = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
export { ME };
export const soon = async <T>(what: () => Promise<T | null | undefined | false> | T | null | undefined | false, ms = 6000): Promise<T> => { const to = Date.now() + ms; for (;;) { const x = await what(); if (x) return x; if (Date.now() > to) throw new Error(`it did not come: ${what}`); await new Promise((r) => setTimeout(r, 15)); } };
export interface Watched { f: Factory; g: GateService; hostDir: string; configDir: string; store: string; steps(): Promise<{ unit: number; label: string; state: string }[]>; /** The step with this label that works. */ step(label: RegExp, state?: string): Promise<number>; watch(args: string[], x?: Watching): Promise<{ code: number; out: string; err: string }> }
export async function watchRoom(o: NonNullable<Parameters<typeof begun>[1]>, run: (w: Watched) => Promise<void>, during?: (w: Watched) => Promise<void>): Promise<void> {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "k69-watch-"))), hostDir = join(home, "host"), configDir = join(home, "kiln.config"); mkdirSync(hostDir); cpSync(CONFIG, configDir, { recursive: true }); let dir = "";
  const room = (f: Factory): Watched => {
    const store = join(dir, "s"), g = new GateService({ f, storeDir: store, hostDir, configDir, repoPath: dir, me: () => ME }), steps = async (): Promise<{ unit: number; label: string; state: string }[]> => { const r = (await featureRecord({ store, hostDir, factory: "default", feature: "retry" }))!; return r.steps.map((s) => ({ unit: s.unit, label: r.labels.get(s.unit)!, state: s.state })); };
    const act = async (body: object): Promise<{ status: number; body: Record<string, any> }> => { try { return { status: 200, body: (await g.act(body as never)) as Record<string, any> }; } catch (e) { if (e instanceof Fault) return { status: e.status, body: { error: e.message, ...e.more } }; throw e; } };
    return { f, g, hostDir, configDir, store, steps, step: (label, state = "runs") => soon(async () => (await steps()).findLast((s) => label.test(s.label) && s.state === state)?.unit),
      watch: async (args, x = {}) => { let out = "", err = ""; const log = console.log, error = console.error; console.log = (t: unknown) => { out += `${t}\n`; }; console.error = (t: unknown) => { err += `${t}\n`; }; try { const code = await watchCommand([...args, "--store", store, "--host-dir", hostDir, "--config-dir", configDir], { owner: { act }, asker: { ask: async () => null }, out: { write: (t) => { out += t; } }, ...x }); return { code, out, err }; } finally { console.log = log; console.error = error; } } };
  };
  try { await begun((f) => run(room(f)), { ...o, factoryId: "default", courses: makeCourses(hostDir), where: (d) => { dir = d; }, ...(during ? { during: (f: Factory) => during(room(f)) } : {}) }); } finally { rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); }
}
