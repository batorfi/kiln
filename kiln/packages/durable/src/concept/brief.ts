// r60 T017 (FR-002, FR-004, FR-010–FR-012; data-model.md §3, §4): what a brief says of the concept set — beside the yardstick, never in it. Assembled on every read from the record and, through the port, from
// the pages. Nothing here is part of a gate's state version: a concept is background, so no move goes stale because of one.
import type { Event } from "#contracts/events/types.ts";
import type { Services } from "../services.ts";
import type { ConceptText, JudgeFinding } from "../types.ts";
import { openDifferences } from "./differences.ts";
import { inForce, type Snapshot } from "./documents.ts";
import { markedRows, newerThan, pagesOf, partFor, pinFor, readPin, setNow, setOf, type Adoption, type MarkedRow, type Newer, type PinnedVersion } from "./pin.ts";

export const BACKGROUND_NOTE = "Background. The work is not measured against it.";
export interface ConceptContext {
  note: string;
  /** False: the feature was admitted before versions were recorded, and these are the ones in force now. */
  pinned: boolean;
  /** r60 stage 3 (FR-070): whose set these versions are of, where it is the team's. */
  source?: "team";
  /** The factory reads the other set by now. */
  otherSetInUse?: true;
  versions: PinnedVersion[];
  /** This gate's part of the set (concept-engineering.md §11.2). Empty at a gate that has none. */
  concepts: (ConceptText & { status: "approved" | "superseded" })[];
  requirements: { id: string; priority: string; text: string }[];
  missing: string[];
  newer: (Newer & { changed: string })[];
  adopted: Adoption[];
  /** r60 (FR-034), at the Documentation gate: where merged code and these concepts say different things, and nobody has decided yet. The words are on the page of each. */
  differences?: { id: string; concepts: string[]; feature: string }[];
}
/** Null: there is no concept set here. */
export async function conceptContext(s: Services, feature: string, gateKey: string): Promise<ConceptContext | null> {
  const read: Snapshot = (name, key) => s.store.snapshot(name, key);
  const own = await readPin(read, feature);
  const pin = own ?? (await pinFor(read, feature, Number.POSITIVE_INFINITY));
  if (!pin) return null;
  const set = await setOf(read, pin), otherSet = (await setNow(read)).source !== set.source;
  const part = partFor(gateKey, pin, set.concepts);
  const pages = pagesOf(part.ids.map((id) => pin.versions.find((v) => v.id === id)!), set.concepts);
  const page = (id: string, version: number) => pagesOf([{ id, version, ...(set.source ? { source: set.source } : {}) }], set.concepts)[0];
  const nameOnly = (p: (typeof pages)[number]): ConceptText => ({ id: p.id, version: p.version, view: p.view ?? "to-be", title: p.id, sentence: "", labels: "labels not available", problem: "its text is not available here" });
  const prd = pages.find((p) => p.part === "prd");
  const [texts, requirements, newer] = await Promise.all([
    s.concepts?.describe(pages) ?? pages.map(nameOnly),
    prd && s.concepts ? s.concepts.requirements(prd, part.requirements) : [],
    Promise.all((own ? newerThan(pin, set) : []).map(async (n) => {
      const [from, to] = [n.from > 0 ? page(n.id, n.from) : undefined, page(n.id, n.to)];
      return { ...n, changed: !from ? "new since the feature was admitted" : s.concepts && to ? await s.concepts.compare(from, to) : "what changed is not available here" };
    })),
  ]);
  const current = new Map(set.concepts.map((c) => [c.conceptId, inForce(c)?.version]));
  const differences = gateKey !== "8-docs" ? [] : (await openDifferences(read)).filter((d) => d.concepts.some((c) => part.ids.includes(c.id))).map((d) => ({ id: d.id, concepts: d.concepts.map((c) => c.id), feature: d.feature }));
  return { note: BACKGROUND_NOTE, pinned: own !== null, ...(set.source ? { source: set.source } : {}), ...(otherSet ? { otherSetInUse: true as const } : {}), versions: pin.versions, concepts: texts.map((t) => ({ ...t, status: current.get(t.id) === t.version ? "approved" as const : "superseded" as const })), requirements, missing: pin.missing, newer, adopted: pin.adopted, ...(differences.length > 0 ? { differences } : {}) };
}

export interface GateMarks { /** Newer than the last approval at a Roadmap gate, with the version it had then. */ changed: { id: string; from: number; to: number }[]; marked: MarkedRow[] }
/** FR-004. `events`: the whole record. */
export async function gateMarks(s: Services, events: readonly Event[], rows: { id?: string; serves?: string[] }[]): Promise<Partial<GateMarks>> {
  let since: number | null = null;
  for (const e of events) if (e.type === "gate.settled" && /^gate:[^:]+:gate0:/.test(e.subject) && (e.data as { move?: string }).move === "approve") since = Math.max(since ?? 0, Date.parse(e.time));
  const admitted = new Set((await s.store.docs<{ status?: string }>("kiln.walk")).filter((d) => !["admitting", "not-admitted", undefined].includes(d.value.status)).map((d) => d.key));
  const set = await setNow((name, key) => s.store.snapshot(name, key));
  if (!set.concepts.some(inForce)) return {}; // SC-013: without a set the brief is what it was
  const at = since;
  const changed = at === null ? [] : set.concepts.flatMap((c) => {
    const to = inForce(c);
    const other = (set.chosenAt ?? 0) > at;
    return to && (other || to.approvedAt > at) ? [{ id: c.conceptId!, from: other ? 0 : c.versions!.filter((v) => v.approvedAt <= at).at(-1)?.version ?? 0, to: to.version }] : [];
  });
  return { changed, marked: markedRows(rows, admitted, set, since) };
}

/** FR-012, SC-007: marked for the person who decides; the verdict and the words stay as the judge gave them. */
export function markFindings<T extends { findings?: JudgeFinding[] | null }>(verdict: T | null): (Omit<T, "findings"> & { findings?: (JudgeFinding & { restsOnlyOnBackground: boolean })[]; basisNamed: boolean }) | null {
  if (!verdict) return null;
  const { findings, ...rest } = verdict;
  return { ...rest, ...(findings ? { findings: findings.map((f) => ({ ...f, restsOnlyOnBackground: f.basis.every((b) => b === "concept") })) } : {}), basisNamed: !!findings };
}
