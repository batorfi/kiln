// r35 T034 (FR-054, research.md R12): a finding that a person says speaks against a planned feature. It is shown, under Worth knowing and at the next Roadmap gate, until the row was changed or a person says that it
// no longer applies. It changes no row and stops nothing.
import { actorFor } from "#contracts/events/grammar.ts";
import { canonicalJson, sha256Hex } from "../canonical.ts";
import { Refuse } from "../commands.ts";
import { appendEvent } from "../record/append.ts";
import type { Store, Tx } from "../store.ts";
import { refused, type CommandApi, type CommandOutcome, type JSON, type RoadmapRowDocData } from "../types.ts";

export interface Correction {
  id: string; row: string; /** The page with the finding, as `factory/limits`. */ ref: string; why: string; by: string; at: number;
  /** What the row said when it was marked. A row that says something else by now has taken it in. */ base: string;
  settled?: { because: string; by: string; at: number };
}
export type CorrectionCommand = { kind: "flag"; row: string; ref: string; why: string } | { kind: "settle"; id: string; because: string };
export const says = (r: RoadmapRowDocData): string => sha256Hex(canonicalJson({ short: r.short ?? "", serves: r.serves ?? [], deps: r.deps ?? [] }));
export const correctionId = (row: string, ref: string): string => `rc-${sha256Hex(canonicalJson([row, ref])).slice(0, 10)}`;
/** What still has to be looked at, the oldest first. */
export const standing = (all: readonly Correction[], rows: readonly RoadmapRowDocData[]): Correction[] => all.filter((c) => c.id && !c.settled && rows.some((r) => r.id === c.row && says(r) === c.base)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));

const no = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); };
const line = (what: string, t: unknown): string => {
  const s = typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "";
  if (s === "") no(`${what} is missing`);
  if (s.length > 500) no(`${what} is longer than 500 characters`);
  if (/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/u.test(s.replace(/[\u200c\u200d]/g, ""))) no(`${what} holds a character that cannot be seen`);
  return s;
};
export async function correctionEffect(tx: Tx, c: CorrectionCommand, by: string, at: number, cause: string, building: boolean): Promise<{ id: string }> {
  const event = { subject: "factory", at, actor: actorFor(by), cause };
  if (c.kind === "flag") {
    if (typeof c.row !== "string" || typeof c.ref !== "string" || !/^(?:factory|workshop|team)\/[^\n\r]{1,300}$/.test(c.ref)) return no("name the row, and the page with the finding: factory/<page>");
    const row = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", c.row, {});
    if (!row.id || row.dropped) no(`there is no row "${c.row}" on the roadmap`);
    if (building) no(`"${row.short}" is not planned any more: it is being built, or done. A finding about it belongs to its own gates`);
    const id = correctionId(c.row, c.ref), x = await tx.doc<Correction>("kiln.roadmap-correction", id, {} as Correction), base = says(row);
    if (x.id && !x.settled && x.base === base) no(`${x.by.replace(/^human@/, "")} marked that already: ${x.why}`);
    delete x.settled;
    Object.assign(x, { id, row: c.row, ref: c.ref, why: line("what it speaks against", c.why), by, at, base });
    await appendEvent(tx, { type: "roadmap.correction-flagged", ...event, data: { correctionId: id, rowId: c.row, by: actorFor(by) } });
    return { id };
  }
  if (c.kind !== "settle" || typeof c.id !== "string") return no("this is nothing that can be done with a correction");
  const x = await tx.doc<Correction>("kiln.roadmap-correction", c.id, {} as Correction);
  if (!x.id) no(`there is no correction "${c.id}"`);
  if (x.settled) no(`${x.settled.by.replace(/^human@/, "")} settled that already: ${x.settled.because}`);
  x.settled = { because: line("the reason", c.because), by, at };
  await appendEvent(tx, { type: "roadmap.correction-settled", ...event, data: { correctionId: x.id, rowId: x.row, by: actorFor(by) } });
  return { id: x.id };
}
/** The key is new each time: marked, settled and marked again are three acts. */
export async function runCorrection(commands: CommandApi, store: Pick<Store, "snapshot">, c: CorrectionCommand, by: string): Promise<CommandOutcome<{ id: string }>> {
  const status = c?.kind === "flag" && typeof c.row === "string" ? (await store.snapshot<{ status?: string }>("kiln.walk", c.row))?.status : undefined, building = status !== undefined && status !== "admitting" && status !== "not-admitted";
  const key = `correction:${crypto.randomUUID()}`;
  return commands.run(key, "roadmap.correction", c as unknown as JSON, (tx) => correctionEffect(tx, c, by, Date.now(), key, building));
}
