// r59: everything the command line writes about a concept, as plain requests a running factory can carry out itself. A second connection must not write beside it: each connection to the store counts ids
// and keeps documents in its own memory, so two writers clash ("ID <n> already belongs to document", r17's research R19) or write over each other. When no factory runs, `admin.ts`'s writer does the same.
import { openAdminWriter } from "../admin.ts";
import type { ChannelClient } from "../channel/client.ts";
import { acquireLock, type OwnerLock } from "../owner-lock.ts";
import { appendEvent } from "../record/append.ts";
import { withReader } from "../record/tools.ts";
import { Refuse } from "../commands.ts";
import { refused, StoreOwned, type CommandApi, type CommandOutcome, type JSON as Json, type Key, type ProductBriefDocData, type RelationPhrase } from "../types.ts";
import { inForce, linkKey, partOf, recordApproval, recordDeferral, readConcept, recordOwner, recordProductBrief, recordRequirements, recordShared, setPolicy, setSource, sourceIn, type ConceptDocData, type ConceptLinkDocData, type SetSource, type Snapshot } from "./documents.ts";
import { recordResolution, type How } from "./differences.ts";
import { recordAdoption } from "./pin.ts";

export type ConceptCommand =
  | { kind: "opened"; conceptId: string }
  | { kind: "accepted"; conceptId: string; count: number }
  | { kind: "share"; conceptId: string; digest: string; commit: string; openQuestions: number; owner: string }
  | {
      kind: "approve"; conceptId: string; digest: string; commit: string; openQuestions: number; owner: string; baseVersion: number;
      /** r60: said on the page itself, and repeated in the record so that nobody has to read the page for it. */
      view?: "as-is"; experience?: true; departsFrom?: string;
      ideas: { you: number; research: number; suggested: number; imported: number; /** r60, an as-is page: read from the code. */ readFromCode?: number };
      /** r60 (FR-080): the kinds of the pictures this version adds. */
      pictures?: ("system" | "flow" | "mockup" | "infographic")[];
      /** r67: this version has only one more line, which leads to `linkOnly.page`. */
      linkOnly?: { page: string };
      /** A brief: what r29's own record of it needs. */
      brief?: { /** It stands on the vision's page: it is approved as a part of its own, from this version. */ sharedFrom?: number; pagePath: string; origin: "drafted" | "written"; hasInterface: boolean };
      /** A PRD: its requirements, and which of them say something else than before. */
      prd?: { requirements: { id: string; priority: string; conceptId: string | null }[]; changed: string[] };
    }
  | { kind: "owner"; conceptId: string; to: string }
  /** A codebase that need not have a concept set does not want to be asked again. */
  | { kind: "decline"; conceptId: "" }
  /** r60 stage 3 (FR-070): which set this factory reads from here on. Neither set changes by it. */
  | { kind: "source"; conceptId: ""; source: SetSource }
  /** r60 stage 3 (R20): a version the team agreed, taken in once its signatures and its text were checked and its page is a commit here. It becomes one of the team's set, never of the factory's own. */
  | {
      kind: "team-version"; conceptId: string; version: number; digest: string; commit: string; approvedBy: string; agreedAt: number; owner: string; signedBy: string[]; openQuestions: number;
      view?: "as-is"; experience?: true; departsFrom?: string;
      prd?: { requirements: { id: string; priority: string; conceptId: string | null }[]; changed: string[] };
      /** The page is the brief, or holds it as well (then `page` is its concept). */
      brief?: { hasInterface: boolean; pagePath: string; onPage: boolean };
    }
  | { kind: "team-owner"; conceptId: string; to: string }
  /** r67: KILN found that a concept and a research belong together; and what a person says to it when it is not a yes. */
  | { kind: "link-suggested"; conceptId: string; page: string; link: string; phrase: RelationPhrase; reason: string; quotes: { concept: string; page: string } }
  | { kind: "link-decided"; conceptId: string; page: string; what: "turned-down" | "brought-back" }
  /** `reason` null: it is no longer deferred. */
  /** r60 (FR-003): a feature in progress takes newer versions; `ids` empty: every newer one. */
  | { kind: "adopt"; conceptId: ""; feature: string; ids: string[]; reason: string }
  /** r60 (FR-032): `ref`: for revise, the concept whose draft was begun. `row`: for propose, in the person's words. */
  | { kind: "resolve"; conceptId: ""; difference: string; how: How; ref?: string; row?: { short: string; reason: string } }
  | { kind: "defer"; conceptId: "prd"; requirement: string; reason: string | null };
/** `version` after an approval, `from` after a change of owner. */
export type ConceptResult = { version?: number; from?: string; /** After an adoption. */ adopted?: { id: string; from: number; to: number }[]; /** After a resolution: what came of it. */ ref?: string };
export interface ConceptWriter {
  snapshot: Snapshot;
  record(key: Key, command: ConceptCommand, by: string): Promise<CommandOutcome<ConceptResult>>;
}

const KINDS = ["opened", "accepted", "share", "approve", "owner", "decline", "defer", "adopt", "resolve", "source", "team-version", "team-owner", "link-suggested", "link-decided"];
export async function runConceptCommand(commands: Pick<CommandApi, "run">, key: Key, c: ConceptCommand, by: string, now: () => number = Date.now): Promise<CommandOutcome<ConceptResult>> {
  if (!KINDS.includes(c?.kind) || typeof c.conceptId !== "string" || typeof by !== "string") return refused("invalid-move", { detail: "not a concept command" });
  const at = now();
  const event = { subject: "factory", at, actor: by, cause: key };
  const { conceptId } = c;
  return commands.run(key, `concept.${c.kind}`, c as unknown as Json, async (tx): Promise<ConceptResult> => {
    if (["share", "approve", "owner", "link-suggested", "link-decided"].includes(c.kind) && (await sourceIn(tx)) === "team") throw new Refuse(refused("invalid-move", { detail: "this factory reads the team's set: what changes there is agreed in the team" }));
    switch (c.kind) {
      case "opened":
        await appendEvent(tx, { ...event, type: "concept.session-opened", data: { conceptId, part: partOf(conceptId) } });
        return {};
      case "accepted":
        await appendEvent(tx, { ...event, type: "concept.suggestion-accepted", data: { conceptId, count: c.count } });
        return {};
      case "share":
        await recordShared(tx, { conceptId, digest: c.digest, commit: c.commit, by, at, openQuestions: c.openQuestions, owner: c.owner });
        await appendEvent(tx, { ...event, type: "concept.draft-shared", data: { conceptId, digest: c.digest } });
        return {};
      case "owner": {
        const from = await recordOwner(tx, conceptId, c.to);
        await appendEvent(tx, { ...event, type: "concept.owner-changed", data: { conceptId, from, to: c.to, by } });
        return { from };
      }
      case "defer":
        if (c.reason !== null && (typeof c.reason !== "string" || c.reason.trim() === "")) throw new Refuse(refused("invalid-move", { detail: "say why it is put off" }));
        await recordDeferral(tx, c.requirement, c.reason);
        await appendEvent(tx, { ...event, type: "prd.requirement-deferred", data: { requirementId: c.requirement, deferred: c.reason !== null, by } });
        return {};
      case "adopt": {
        if (typeof c.feature !== "string" || !Array.isArray(c.ids)) throw new Refuse(refused("invalid-move", { detail: "name the feature" }));
        const adopted = await recordAdoption(tx, (name, key) => tx.doc(name, key, {} as never), { feature: c.feature, ids: c.ids, reason: c.reason, by, at });
        for (const a of adopted) await appendEvent(tx, { ...event, subject: c.feature, type: "concept.version-adopted", data: { feature: c.feature, conceptId: a.id, from: a.from, to: a.to, by } });
        return { adopted: adopted.map(({ id, from, to }) => ({ id, from, to })) };
      }
      case "resolve": return recordResolution(tx, { difference: c.difference, how: c.how, by, at, cause: key, ...(c.ref ? { ref: c.ref } : {}), ...(c.row ? { row: c.row } : {}) });
      case "source":
        if (c.source !== "own" && c.source !== "team") throw new Refuse(refused("invalid-move", { detail: "a factory reads its own set or the team's" }));
        if (await setSource(tx, c.source, by, at)) await appendEvent(tx, { ...event, type: "concept.source-chosen", data: { source: c.source, by } });
        return {};
      case "team-owner": {
        const from = await recordOwner(tx, conceptId, c.to, "team");
        if (from !== c.to) await appendEvent(tx, { ...event, type: "concept.owner-changed", data: { conceptId, from, to: c.to, by } });
        return { from };
      }
      case "team-version": {
        const { version, digest, commit } = c, team = { digest, commit, by: c.approvedBy, at, source: "team" as const, agreedAt: c.agreedAt, owner: c.owner };
        const { repeated, version: now } = await recordApproval(tx, { ...team, conceptId, openQuestions: c.openQuestions, baseVersion: version - 1, ...(c.view ? { view: c.view } : {}), ...(c.experience ? { experience: c.experience } : {}), ...(c.departsFrom ? { departsFrom: c.departsFrom } : {}) });
        if (repeated) return { version: now };
        await appendEvent(tx, { ...event, type: "team.concept-agreed", data: { conceptId, version, digest, signedBy: c.signedBy } });
        if (c.prd) {
          const { added, retired } = await recordRequirements(tx, c.prd.requirements, "team");
          const doc = await readConcept((name, key) => tx.doc(name, key, {} as never), "prd", "team"), last = doc?.versions.at(-1);
          if (last) last.requirements = { added, changed: c.prd.changed, retired };
        }
        if (c.brief) {
          if (c.brief.onPage) {
            const brief = await readConcept((name, key) => tx.doc(name, key, {} as never), "brief", "team");
            await recordApproval(tx, { ...team, conceptId: "brief", openQuestions: 0, baseVersion: brief?.version ?? 0, page: conceptId });
          }
          await recordProductBrief(tx, "team", { digest, pagePath: c.brief.pagePath, approvedBy: c.approvedBy, origin: "written", hasInterface: c.brief.hasInterface, approvedAt: at });
        }
        return { version };
      }
      case "link-suggested": {
        const doc = await tx.doc<ConceptLinkDocData>("kiln.concept-link", linkKey(conceptId, c.page), {});
        if (doc.state) return {}; // it waits, or a person has decided
        const last = await tx.doc<{ n?: number }>("kiln.concept-link", "last", {}); last.n = (last.n ?? 0) + 1;
        Object.assign(doc, { n: last.n, conceptId, page: c.page, link: c.link, phrase: c.phrase, reason: c.reason, quotes: c.quotes, state: "open", by, at });
        await appendEvent(tx, { ...event, type: "concept.link-suggested", data: { conceptId, page: c.page } });
        return {};
      }
      case "link-decided": {
        const doc = await tx.doc<ConceptLinkDocData>("kiln.concept-link", linkKey(conceptId, c.page), {}), to = c.what === "turned-down" ? "turned-down" : "open";
        if (!doc.state || doc.state === "approved") throw new Refuse(refused("invalid-move", { detail: doc.state ? "this line is approved: a new version of the concept can leave it out" : "there is no such suggestion" }));
        if (doc.state === to) return {};
        Object.assign(doc, { state: to, by, at });
        await appendEvent(tx, { ...event, type: "concept.link-decided", data: { conceptId, page: c.page, what: c.what, by } });
        return {};
      }
      case "decline":
        if ((await tx.doc<{ required?: boolean }>("kiln.concept-policy", "policy", {})).required) throw new Refuse(refused("invalid-move", { detail: "a new product needs its vision, brief and PRD before its first feature: this cannot be declined" }));
        await setPolicy(tx, { offerDeclinedBy: by });
        return {};
      case "approve": {
        if (c.linkOnly) {
          const read: Snapshot = (name, key) => tx.doc(name, key, {} as never), doc = await readConcept(read, conceptId), line = await tx.doc<ConceptLinkDocData>("kiln.concept-link", linkKey(conceptId, c.linkOnly.page), {}), approval = { digest: c.digest, commit: c.commit, by, at, linkOnly: true as const };
          if (!doc || doc.version === 0) throw new Refuse(refused("invalid-move", { detail: `there is no approved concept "${conceptId}"` }));
          if (doc.sharedDraft) throw new Refuse(refused("invalid-move", { detail: `a draft of "${conceptId}" is shared: approve it first, or give it up` }));
          const { version, repeated } = await recordApproval(tx, { ...approval, conceptId, openQuestions: doc.openQuestions, baseVersion: c.baseVersion, owner: doc.owner, ...(doc.view ? { view: doc.view } : {}), ...(doc.experience ? { experience: doc.experience } : {}), ...(doc.departsFrom ? { departsFrom: doc.departsFrom } : {}) });
          if (line.state) Object.assign(line, { state: "approved", version, by, at });
          if (repeated) return { version };
          const approved = async (id: string, v: number): Promise<void> => {
            await appendEvent(tx, { ...event, type: "concept.approved", data: { conceptId: id, part: partOf(id), version: v, digest: c.digest, commit: c.commit, by, ideas: c.ideas, linkOnly: true } });
            await appendEvent(tx, { ...event, type: "concept.superseded", data: { conceptId: id, version: v - 1, supersededBy: v } });
          };
          await approved(conceptId, version);
          // a brief that stands on this page is this page
          const brief = conceptId === "brief" ? undefined : await readConcept(read, "brief");
          if (brief && inForce(brief)?.page === conceptId) await approved("brief", (await recordApproval(tx, { ...approval, conceptId: "brief", openQuestions: 0, baseVersion: brief.version, owner: brief.owner, page: conceptId })).version);
          const kept = conceptId === "brief" || inForce(brief)?.page === conceptId ? await tx.doc<ProductBriefDocData>("kiln.product-brief", "brief", {}) : undefined; if (kept?.digest) kept.digest = c.digest;
          return { version };
        }
        const { version, repeated } = await recordApproval(tx, { conceptId, digest: c.digest, commit: c.commit, by, at, openQuestions: c.openQuestions, baseVersion: c.baseVersion, owner: c.owner, ...(c.view ? { view: c.view } : {}), ...(c.experience ? { experience: c.experience } : {}), ...(c.departsFrom ? { departsFrom: c.departsFrom } : {}) });
        if (repeated) return { version };
        await appendEvent(tx, { ...event, type: "concept.approved", data: { conceptId, part: partOf(conceptId), version, digest: c.digest, commit: c.commit, by, ideas: c.ideas } });
        if (version > 1) await appendEvent(tx, { ...event, type: "concept.superseded", data: { conceptId, version: version - 1, supersededBy: version } });
        for (const kind of c.pictures ?? []) await appendEvent(tx, { ...event, type: "concept.visual-added", data: { conceptId, version, kind } });
        if (c.prd) {
          const { added, retired } = await recordRequirements(tx, c.prd.requirements);
          const now = (await tx.doc<ConceptDocData>("kiln.concept", "prd", {})).versions?.at(-1);
          if (now) now.requirements = { added, changed: c.prd.changed, retired }; // r60: which rows and features a version touches is read from here
          await appendEvent(tx, { ...event, type: "prd.approved", data: { version, digest: c.digest, requirements: c.prd.requirements.length, by } });
          if (version > 1) await appendEvent(tx, { ...event, type: "prd.amended", data: { version, digest: c.digest, added, changed: c.prd.changed, retired, by } });
        }
        if (c.brief) { // r29's record of the brief stays the one others read
          const { pagePath, origin, hasInterface, sharedFrom } = c.brief;
          if (sharedFrom !== undefined) {
            const b = await recordApproval(tx, { conceptId: "brief", digest: c.digest, commit: c.commit, by, at, openQuestions: 0, baseVersion: sharedFrom, owner: c.owner, page: conceptId });
            await appendEvent(tx, { ...event, type: "concept.approved", data: { conceptId: "brief", part: "brief", version: b.version, digest: c.digest, commit: c.commit, by, ideas: c.ideas } });
            if (b.version > 1) await appendEvent(tx, { ...event, type: "concept.superseded", data: { conceptId: "brief", version: b.version - 1, supersededBy: b.version } });
          }
          Object.assign(await tx.doc<ProductBriefDocData>("kiln.product-brief", "brief", {}), { digest: c.digest, pagePath, approvedBy: by, origin, hasInterface, approvedAt: at });
          await appendEvent(tx, { ...event, type: "brief.approved", data: { by, origin, digest: c.digest, hasInterface } });
        }
        return { version };
      }
    }
  }, by);
}

/** Another command holds a store for a moment only; a factory holds it for as long as it runs. */
async function ownStore(store: string): Promise<OwnerLock> {
  for (let tries = 0; ; tries++) {
    try {
      return await acquireLock(store, "");
    } catch (e) {
      if (!(e instanceof StoreOwned) || tries >= 30) throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

/** Through the factory at `store` when it runs, else directly. */
export async function openConceptWriter(store: string, client?: Pick<ChannelClient, "conceptRecord">): Promise<ConceptWriter & { close(): Promise<void> }> {
  if (client) return { snapshot: (name, key) => withReader(store, (r) => r.snapshot(name, key)), record: (key, command, by) => client.conceptRecord(key, command, by), close: async () => {} };
  const lock = await ownStore(store); // no factory and no other command may write meanwhile
  try {
    const w = await openAdminWriter(store);
    return { snapshot: w.snapshot, record: (key, command, by) => runConceptCommand(w, key, command, by), close: async () => { try { await w.close(); } finally { lock.release(); } } };
  } catch (e) {
    lock.release();
    throw e;
  }
}
