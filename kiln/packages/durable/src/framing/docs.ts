// `packages/durable/src/framing/docs.ts` (r29, data-model.md §3/§4, research.md R3/R7): the read and write
// helpers for the open-choice and decision documents. The store has no "list every document of a kind" call, so
// each kind keeps one `_index` document (a key no choice slug can take: slugs start with `[a-z0-9]`) naming its
// members. A choice is DECIDED iff a current decision exists for it — derived here on every read, never stored
// on the choice itself, so it can never drift from the decisions that settle it.
import type { Tx } from "../store.ts";
import type { Services } from "../services.ts";
import type { DecisionDocData, OpenChoiceDocData } from "../types.ts";

export const INDEX_KEY = "_index";
export const CHOICE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,40}$/;
interface IndexDoc {
  ids?: string[];
}

async function readIds(s: Services, name: "kiln.open-choice" | "kiln.decision"): Promise<string[]> {
  return (await s.store.snapshot<IndexDoc>(name, INDEX_KEY))?.ids ?? [];
}

export async function listOpenChoices(s: Services): Promise<OpenChoiceDocData[]> {
  const out: OpenChoiceDocData[] = [];
  for (const id of await readIds(s, "kiln.open-choice")) {
    const d = await s.store.snapshot<OpenChoiceDocData>("kiln.open-choice", id);
    if (d) out.push(d);
  }
  return out;
}

export async function listDecisions(s: Services): Promise<DecisionDocData[]> {
  const out: DecisionDocData[] = [];
  for (const id of await readIds(s, "kiln.decision")) {
    const d = await s.store.snapshot<DecisionDocData>("kiln.decision", id);
    if (d) out.push(d);
  }
  return out;
}

/** `gate0`'s readiness evidence (research.md R3): which choices are decided and which are still open. Display only — never blocks admission. */
export async function choicesState(s: Services): Promise<{ decided: { choiceId: string; decisionId: string }[]; open: { choiceId: string; title: string }[] }> {
  const decisions = await listDecisions(s);
  const current = new Map(decisions.filter((d) => d.status === "current").map((d) => [d.choiceId!, d.decisionId!]));
  const choices = await listOpenChoices(s);
  const decided = [...current].map(([choiceId, decisionId]) => ({ choiceId, decisionId }));
  const open = choices.filter((c) => !current.has(c.choiceId!)).map((c) => ({ choiceId: c.choiceId!, title: c.title ?? c.choiceId! }));
  return { decided, open };
}

/** The Architecture brief's own view (FR-014): every decision, current first, a superseded one marked with what superseded it. */
export async function decisionsForBrief(s: Services): Promise<{ decisionId: string; choiceId: string; choice: string; status: string; supersededBy: string | null; pagePath: string }[]> {
  const all = await listDecisions(s);
  const rank = (d: DecisionDocData) => (d.status === "current" ? 0 : 1);
  return [...all]
    .sort((a, b) => rank(a) - rank(b) || (b.decidedAt ?? 0) - (a.decidedAt ?? 0))
    .map((d) => ({ decisionId: d.decisionId!, choiceId: d.choiceId!, choice: d.choice ?? "", status: d.status ?? "current", supersededBy: d.supersededBy ?? null, pagePath: d.pagePath ?? "" }));
}

async function addToIndex(tx: Tx, name: "kiln.open-choice" | "kiln.decision", id: string): Promise<void> {
  const idx = await tx.doc<IndexDoc>(name, INDEX_KEY, {});
  idx.ids = idx.ids ?? [];
  if (!idx.ids.includes(id)) idx.ids.push(id);
}

/** Writes (or replaces, when re-listed before it is decided) one open choice. */
export async function putOpenChoice(tx: Tx, choice: Required<Pick<OpenChoiceDocData, "choiceId" | "title" | "options" | "listedBy">>): Promise<void> {
  const doc = await tx.doc<OpenChoiceDocData>("kiln.open-choice", choice.choiceId, {});
  doc.choiceId = choice.choiceId;
  doc.title = choice.title;
  doc.options = [...choice.options];
  doc.listedBy = choice.listedBy;
  await addToIndex(tx, "kiln.open-choice", choice.choiceId);
}

/** Records one decision. A current decision already on the same `choiceId` is marked superseded IN THE SAME COMMIT — exactly one `current` per choice, always. Returns the displaced decision's id, if any. */
export async function putDecision(tx: Tx, d: Required<Pick<DecisionDocData, "choiceId" | "choice" | "evidence" | "consequences" | "bindsConstitution" | "decidedBy" | "decidedAt">> & { pagePath: (decisionId: string) => string }): Promise<{ decisionId: string; supersededId: string | null }> {
  const idx = await tx.doc<IndexDoc>("kiln.decision", INDEX_KEY, {});
  const ids = idx.ids ?? [];
  let n = 1;
  while (ids.includes(`${d.choiceId}-${n}`)) n++;
  const decisionId = `${d.choiceId}-${n}`;
  let supersededId: string | null = null;
  for (const id of ids) {
    const prior = await tx.doc<DecisionDocData>("kiln.decision", id, {});
    if (prior.choiceId === d.choiceId && prior.status === "current") {
      prior.status = "superseded";
      prior.supersededBy = decisionId;
      supersededId = id;
    }
  }
  const doc = await tx.doc<DecisionDocData>("kiln.decision", decisionId, {});
  Object.assign(doc, { decisionId, choiceId: d.choiceId, status: "current", choice: d.choice, evidence: d.evidence, consequences: d.consequences, bindsConstitution: d.bindsConstitution, decidedBy: d.decidedBy, decidedAt: d.decidedAt, pagePath: d.pagePath(decisionId) });
  await addToIndex(tx, "kiln.decision", decisionId);
  return { decisionId, supersededId };
}
