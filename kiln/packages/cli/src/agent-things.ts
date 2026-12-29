// r44 T018 (FR-031): what another agent can be allowed to ask about: the factories of this workshop and the explore spaces of this machine. A permission is for the very one that was meant: a new space of the same name is another one.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { factoryIdOf } from "#explore/serve.ts";
import { homeOf, listSpaces, type Space } from "#explore/space.ts";
import type { Base } from "#knowledge/find.ts";
import { basesAt, factoryHome } from "./factory-home.ts";
import { factoriesOf } from "./factory-service.ts";
import { mayShow } from "./viewer.ts";
export interface Thing { /** `factory:billing` or `space:legacy-shop`. */ key: string; kind: "factory" | "space"; name: string; /** What it is and no other can be. */ place: string; store: string; space?: Space }
export async function thingsOf(hostDir: string, configDir: string): Promise<Thing[]> {
  const out: Thing[] = [];
  for (const f of factoriesOf(hostDir, configDir)) { let key = `factory:${f.id}`; for (let n = 2; out.some((t) => t.key === key); n++) key = `factory:${f.id}-${n}`; out.push({ key, kind: "factory", name: f.name, place: resolve(f.store), store: resolve(f.store) }); }
  for (const s of mayShow(await listSpaces(homeOf(hostDir)).catch(() => []), (x) => x.store)) if (s.state === "ready") out.push({ key: `space:${s.name}`, kind: "space", name: s.name, place: s.id, store: s.store, space: s });
  return out;
}
/** By its name, or by its key where a factory and a space have the same name. Undefined: none, or more than one. */
export function named(all: readonly Thing[], said: string): Thing | undefined { const exact = all.find((t) => t.key === said); if (exact) return exact; const some = all.filter((t) => t.name.toLowerCase() === said.toLowerCase()); return some.length === 1 ? some[0] : undefined; }
/** As a person reads it. */
export const thingWords = (t: Pick<Thing, "kind" | "name">): string => (t.kind === "space" ? `${t.name}, in Explore` : t.name);

export interface Where { configDir: string; /** The name under which its settings stand. */ own: string; bases: Base[]; /** The repository it works in. Null: KILN cannot tell while it does not run. */ repo: string | null }
/** Where its settings, its pages and its code are. One that `kiln init` did not make says it itself while it runs. Otherwise KILN does not guess: it would read another folder in its place. */
export async function whereIs(t: Thing, hostDir: string, configDir: string): Promise<Where> {
  if (t.space) return { configDir: t.space.config, own: factoryIdOf(t.space), bases: [{ scope: "factory", path: t.space.knowledge }], repo: t.space.code };
  const home = factoryHome(t.store); if (home) return { configDir: home.configDir, own: home.factoryId, bases: basesAt({ factory: home.vault, workshop: home.workshopVault }, hostDir, home.configDir), repo: home.repo };
  const id = t.key.slice("factory:".length), client = existsSync(t.store) ? await connect(channelSocketPath(t.store), { timeoutMs: 2000 }).catch(() => null) : null; if (!client) return { configDir, own: id, bases: [], repo: null };
  try { const a = await client.bench.about(); return "refused" in a ? { configDir, own: id, bases: [], repo: null } : { configDir: a.configDir, own: a.factoryId, bases: basesAt(a.vaults as { factory: string; workshop: string }, a.hostDir, a.configDir), repo: a.repoPath }; } catch { return { configDir, own: id, bases: [], repo: null }; } finally { client.close(); }
}
