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
import { loadSet, namesInVault } from "#knowledge/concepts/set.ts";
import { partOf } from "#durable/concept/documents.ts";
import { readConfig, readWorkshopConfig } from "#record/config/read.ts";
import { rosterEntries } from "#record/config/roster.ts";
import type { OtherConcept } from "#bench/concept/session.ts";
import type { Desk } from "#bench/desk.ts";
import type { BenchArgs } from "./bench-args.ts";
import { Usage, type Client } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";

/** What a concept-maker is told of the rest: each page of the set in one sentence, and which names a link may use. */
export async function otherConcepts(vault: string, read: Snapshot, conceptId: string): Promise<{ concepts: OtherConcept[]; names: string[] }> {
  const [set, { names }] = await Promise.all([loadSet(vault, read), namesInVault(vault, conceptId, partOf(conceptId))]);
  return { concepts: set.filter((p) => p.conceptId !== conceptId).map((p) => ({ name: nameOf(p), title: p.title, sentence: sentenceOf(p), ...(p.status === "approved" ? { text: withoutIds(p.body) } : {}) })), names: names.filter((n) => n !== MAP_NAME) };
}

export interface Place { store: string; factoryId: string; configDir: string; vault: string; writer: ConceptWriter; set: SetDeps; client?: Client }
/** The factory a command is about. One that runs says itself where its knowledge is; without a model to ask, it need not run. */
export async function withPlace<T>(a: BenchArgs, desk: Desk, configDir: string, run: (p: Place) => Promise<T>, needsModel = false): Promise<T> {
  const store = a.one("store");
  if (!store) throw new Usage("name the factory with --store <dir>");
  let client: Client | undefined;
  try { client = await connect(channelSocketPath(store)); } catch (e) { if (needsModel) throw new Error(`the factory at ${store} is not running (start it with: kiln owner --store ${store}): ${(e as Error).message}`); }
  try {
    const about = client && (await client.bench.about());
    if (about && "refused" in about) throw new Error(about.detail);
    if (about && resolve(about.hostDir) !== resolve(desk.hostDir)) throw new Error(`that factory uses another bench: add --host-dir ${about.hostDir}`);
    const known = about ? [about.factoryId] : [...readConfig(configDir).factories.keys()];
    const factoryId = a.one("factory") ?? (known.length === 1 ? known[0] : "default");
    if (!about && !a.has("factory") && known.length > 1) throw new Usage(`which factory is this? name one with --factory: ${known.join(", ")}`);
    const vault = about?.vaults.factory ?? a.one("vault-path") ?? benchVaults().factory;
    const writer = await openConceptWriter(store, client);
    try {
      return await run({ store, factoryId, configDir: about?.configDir ?? configDir, vault, writer, set: { vault, writer }, ...(client ? { client } : {}) });
    } finally {
      await writer.close();
    }
  } finally {
    client?.close();
  }
}
/** Who acts. FR-030: a Decider of this workshop may also approve what is another's. */
export const person = (desk: Desk, configDir: string): Person => personOf(actorFor(desk.owner), configDir);
export function personOf(by: string, configDir: string): Person {
  return { by, decider: rosterEntries(readWorkshopConfig(configDir)).some((e) => actorFor(e.person) === by && e.roles.some((r) => r.toLowerCase() === "decider")) };
}

/** The only things the factory's record hears of private work on a concept: its name, its kind and a number. */
export async function recordFact(p: Place, by: string, key: string, fact: Extract<ConceptCommand, { kind: "opened" | "accepted" }>): Promise<void> {
  const out = await p.writer.record(key, fact, by);
  if (out.status === "refused") throw new Error(`it could not be recorded: ${out.detail ?? out.reason}`);
}
