// r59 T023: where the private half of a concept (the bench) meets the shared one (the knowledge base and the factory's record). Only `cli` may reach both.
import { resolve } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openConceptWriter, type ConceptCommand, type ConceptWriter } from "#durable/concept/commands.ts";
import type { Snapshot } from "#durable/concept/documents.ts";
import { withoutIds } from "#knowledge/concepts/blocks.ts";
import { MAP_NAME, nameOf, sentenceOf } from "#knowledge/concepts/links.ts";
import type { SetDeps, Person } from "#knowledge/concepts/approve.ts";
import { namesInVault, openSet } from "#knowledge/concepts/set.ts";
import { partOf } from "#durable/concept/documents.ts";
import { factoryIdOf } from "#explore/serve.ts";
import { homeOf, type Space } from "#explore/space.ts";
import { readConfig, readWorkshopConfig } from "#record/config/read.ts";
import { rosterEntries } from "#record/config/roster.ts";
import type { OpinionPage } from "#bench/concept/opinion.ts";
import type { OtherConcept } from "#bench/concept/session.ts";
import type { Desk } from "#bench/desk.ts";
import type { BenchArgs } from "./bench-args.ts";
import { Usage, type Client } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { factoryHome } from "./factory-home.ts";
import { spaceNamed } from "./viewer.ts";
/** r60 (R22): the approved pages, with their ids, for a second opinion. */
export const approvedPages = async (vault: string, read: Snapshot, conceptId: string): Promise<OpinionPage[]> => (await openSet(vault, read)).filter((p) => p.conceptId !== conceptId && p.status === "approved").map((p) => ({ name: nameOf(p), title: p.title, body: p.body }));
/** What a concept-maker is told of the rest: each page of the set in one sentence, and which names a link may use. */
export async function otherConcepts(vault: string, read: Snapshot, conceptId: string): Promise<{ concepts: OtherConcept[]; names: string[] }> {
  const [set, { names }] = await Promise.all([openSet(vault, read), namesInVault(vault, conceptId, partOf(conceptId))]);
  return { concepts: set.filter((p) => p.conceptId !== conceptId).map((p) => ({ name: nameOf(p), title: p.title, sentence: sentenceOf(p), ...(p.status === "approved" ? { text: withoutIds(p.body) } : {}) })), names: names.filter((n) => n !== MAP_NAME) };
}

export interface Place { /** r60: an explore space. A draft is worked on there, and nothing is approved. */ space?: Space; store: string; factoryId: string; configDir: string; vault: string; writer: ConceptWriter; set: SetDeps; client?: Client }
/** The factory a command is about. One that runs says itself where its knowledge is; without a model to ask, it need not run. */
export async function withPlace<T>(a: BenchArgs, desk: Desk, configDir: string, run: (p: Place) => Promise<T>, needsModel = false): Promise<T> {
  if (a.has("from-space")) return inSpace(a, desk, configDir, run, needsModel);
  const store = a.one("store");
  if (!store) throw new Usage("name the factory with --store <dir>");
  let client: Client | undefined;
  try { client = await connect(channelSocketPath(store)); } catch (e) { if (needsModel) throw new Error(`the factory at ${store} is not running (start it with: kiln owner --store ${store}): ${(e as Error).message}`); }
  try {
    const about = client && (await client.bench.about());
    if (about && "refused" in about) throw new Error(about.detail);
    if (about && resolve(about.hostDir) !== resolve(desk.hostDir)) throw new Error(`that factory uses another bench: add --host-dir ${about.hostDir}`);
    const home = about ? undefined : factoryHome(store); // not running: a factory that `kiln init` made is found from its store
    if (home && !a.has("config-dir")) configDir = home.configDir;
    const known = about ? [about.factoryId] : [...readConfig(configDir).factories.keys()];
    const factoryId = a.one("factory") ?? home?.factoryId ?? (known.length === 1 ? known[0] : "default");
    if (!about && !home && !a.has("factory") && known.length > 1) throw new Usage(`which factory is this? name one with --factory: ${known.join(", ")}`);
    const vault = about?.vaults.factory ?? a.one("vault-path") ?? home?.vault ?? benchVaults().factory;
    const writer = await openConceptWriter(store, client), workshop = about?.vaults.workshop ?? home?.workshopVault; // r67: a concept may lead to a research there
    try {
      return await run({ store, factoryId, configDir: about?.configDir ?? configDir, vault, writer, set: { vault, writer, ...(workshop ? { workshop } : {}) }, ...(client ? { client } : {}) });
    } finally {
      await writer.close();
    }
  } finally {
    client?.close();
  }
}
/** r60 (R10): the same commands for a draft in a space. Its record is read; what a factory records of a draft begins with the factory. */
async function inSpace<T>(a: BenchArgs, desk: Desk, configDir: string, run: (p: Place) => Promise<T>, needsModel: boolean): Promise<T> {
  if (a.has("store")) throw new Usage("name a factory with --store, or an explore space with --from-space");
  if (needsModel) throw new Error("a conversation needs a factory. Make one from this space first; your drafts go with it: kiln init --from-space " + a.one("from-space"));
  const space = await spaceNamed(homeOf(desk.hostDir, a.one("home")), a.one("from-space")), nothing: Snapshot = async () => undefined;
  const writer = { snapshot: nothing, record: async () => ({ status: "refused" as const, reason: "invalid-move", detail: `"${space.name}" is an explore space: a page is shared and approved in a factory. Make one from it, and your drafts go with it: kiln init --from-space ${space.name}` }) } as unknown as ConceptWriter;
  return run({ space, store: space.store, factoryId: factoryIdOf(space), configDir, vault: space.knowledge, writer, set: { vault: space.knowledge, writer } });
}
/** Who acts. FR-030: a Decider of this workshop may also approve what is another's. */
export const person = (desk: Desk, configDir: string): Person => personOf(actorFor(desk.owner), configDir);
export function personOf(by: string, configDir: string): Person {
  return { by, decider: rosterEntries(readWorkshopConfig(configDir)).some((e) => actorFor(e.person) === by && e.roles.some((r) => r.toLowerCase() === "decider")) };
}

/** The only things the factory's record hears of private work on a concept: its name, its kind and a number. */
export async function recordFact(p: Place, by: string, key: string, fact: Extract<ConceptCommand, { kind: "opened" | "accepted" }>): Promise<void> {
  if (p.space) return;
  const out = await p.writer.record(key, fact, by);
  if (out.status === "refused") throw new Error(`it could not be recorded: ${out.detail ?? out.reason}`);
}
