// r60 T020 (FR-002, FR-003, FR-005): a concept beside the features built from it — which versions a feature has, taking a newer one, and what a new version would touch.
import { randomUUID } from "node:crypto";
import { actorFor } from "#contracts/events/grammar.ts";
import { latestPassingVersion } from "#director/roadmap/versions.ts";
import { conceptContext } from "#durable/concept/brief.ts";
import type { Snapshot } from "#durable/concept/documents.ts";
import { readPin, setNow, touchedBy, type Touched } from "#durable/concept/pin.ts";
import { withReader } from "#durable/record/tools.ts";
import type { Services } from "#durable/services.ts";
import type { RoadmapRowDocData } from "#durable/types.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { describeStanding, standingOf } from "#scan/claims-changed.ts";
import { codeOf } from "./concept-as-is.ts";
import { Usage } from "./bench-client.ts";
import { describeContext, shortId } from "./brief-text.ts";
import type { Ctx } from "./concept-service.ts";

const rowsNow = async (store: string): Promise<RoadmapRowDocData[]> => {
  const [all, version] = [await withReader(store, async (r) => (await r.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value).filter((x) => !x.dropped)), await latestPassingVersion(store)];
  return version ? all.filter((r) => version.rowIds?.includes(r.id ?? "")) : all;
};
/** `changed`: for a PRD, the requirements its new version changes or retires. */
export async function whatItTouches(store: string, conceptId: string, changed: string[]): Promise<Touched & { names: Record<string, string> }> {
  const rows = await rowsNow(store);
  return withReader(store, async (r) => {
    const read: Snapshot = (name, key) => r.snapshot(name, key);
    const walks = (await r.docs<{ status?: string }>("kiln.walk")).filter((d) => d.value.status !== undefined);
    const features = await Promise.all(walks.map(async (d) => ({ feature: d.key, status: d.value.status!, pin: await readPin(read, d.key) })));
    return { ...touchedBy(conceptId, changed, await setNow(read), rows, features), names: Object.fromEntries(rows.flatMap((x) => (x.id && x.short ? [[x.id, x.short]] : []))) };
  });
}
export function describeTouched(t: Awaited<ReturnType<typeof whatItTouches>>): string[] {
  const names = (ids: string[]): string => ids.map((id) => (t.names[id] ? `${t.names[id]} (${shortId(id)})` : id)).join(", ");
  return [
    ...(t.requirements.length > 0 ? [`Requirements this touches: ${t.requirements.join(", ")}`] : []),
    ...(t.waiting.length > 0 ? [`Waiting rows that will be marked at the next Roadmap gate: ${names(t.waiting)}`] : []),
    ...(t.inProgress.length > 0 ? [`Features in progress, which keep the version they have: ${names(t.inProgress)}`] : []),
    ...(t.merged.length > 0 ? [`Merged features that rest on it: ${names(t.merged)}`] : []),
  ];
}

/** A feature by its name, or the beginning of it: a row's id is long. */
async function featureNamed(store: string, words: string[]): Promise<string> {
  const [name] = words;
  if (!name) throw new Usage("name the feature");
  const all = await withReader(store, async (r) => (await r.docs<{ status?: string }>("kiln.walk")).filter((d) => d.value.status !== undefined).map((d) => d.key));
  if (all.includes(name)) return name;
  const like = all.filter((f) => f.startsWith(name));
  if (like.length === 1) return like[0];
  throw new Error(like.length > 1 ? `more than one feature begins with "${name}": ${like.join(", ")}` : `there is no feature "${name}"`);
}
export async function pinned(c: Ctx, _name: string, words: string[]): Promise<number> {
  if (words.length > 1) throw new Usage(`"${words[1]}" was not expected`);
  const { store, vault } = c.place;
  const feature = await featureNamed(store, words);
  const code = await codeOf(c.place).catch(() => undefined);
  const context = await withReader(store, (r) => conceptContext({ store: r, concepts: makeConceptsPort(vault, code && (async (page) => describeStanding(await standingOf(page, code.code)))) } as unknown as Services, feature, ""));
  c.say(context ? describeContext(context, feature) : `"${feature}" was admitted without a concept set.`, context);
  return 0;
}
export async function adopt(c: Ctx, _name: string, words: string[]): Promise<number> {
  const reason = c.a.one("reason")?.trim();
  if (!reason) throw new Usage("say why with --reason");
  const feature = await featureNamed(c.place.store, words.slice(0, 1));
  const out = await c.place.writer.record(`concept-adopt:${randomUUID()}`, { kind: "adopt", conceptId: "", feature, ids: words.slice(1), reason }, actorFor(c.desk.owner));
  if (out.status === "refused") throw new Error(out.detail ?? out.reason);
  const adopted = out.result.adopted ?? [];
  c.say([...adopted.map((a) => `${feature} now has ${a.id} at version ${a.to}${a.from > 0 ? `, before ${a.from}` : ""}.`), "Steps that begin from now on get it. No settled gate opens again."].join("\n"), { feature, adopted });
  return 0;
}
