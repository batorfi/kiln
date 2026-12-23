// r59: a concept draft in a temporary private store.
import { readFileSync, writeFileSync } from "node:fs";
import type { Author, OpenDraft } from "#bench/concept/draft.ts";
import { draftPath, readDraft, startDraft } from "#bench/concept/draft.ts";
import { parseReply, type NewSuggestion, type Reply } from "#bench/concept/reply.ts";
import { withDesk } from "./notes.ts";

export interface Drafting { a: Author; id: string; path: string; read(): OpenDraft; text(): string; edit(change: (text: string) => string): void; suggest(proposals: object[], writing?: string): number[]; reply(answer: object, writing?: string): Reply }
export const NAMES = ["vision", "site-access"];
export const withDraft = (text: string, run: (d: Drafting) => void | Promise<void>, name = "offline-capture"): Promise<void> => withDesk(async (desk) => {
  const a: Author = { store: desk.store, owner: "ana" };
  const { draft } = startDraft(a, "alpha", name, { text });
  const [id, path] = [draft.draft.id, draftPath(desk.store, draft.draft)];
  const read = (): OpenDraft => readDraft(a, id);
  const reply = (answer: object, writing?: string): Reply => { const o = read(); return parseReply(JSON.stringify(answer), { text: o.text, ideas: o.ideas, open: o.suggestions, names: NAMES, ...(writing === undefined ? {} : { writing }) })!; };
  await run({
    a, id, path, read, reply, text: () => readFileSync(path, "utf8"), edit: (f) => writeFileSync(path, f(readFileSync(path, "utf8"))),
    suggest: (proposals, writing) => desk.store.addConceptSuggestions(id, reply({ say: "x", proposals }, writing).suggestions.map((s: NewSuggestion) => ({ ...s, sessionId: null }))),
  });
});
export const TEXT = "# Offline capture\n\nNothing an inspector records is lost.\n\n## Principles\n\n- Recording never waits.\n- A person settles a conflict.\n";
