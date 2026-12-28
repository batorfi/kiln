// r63 T026 (FR-024): which parts of a document a judge has read as they stand now.
import { partsOf, withAnswer, type Part } from "#contracts/documents/parts.ts";
import { sha256Hex } from "../canonical.ts";

/** A drawing has no parts of its own: it is one. */
const piecesOf = (f: { name: string; text: string }): Pick<Part, "key" | "text" | "id" | "title" | "n" | "question">[] => (f.name.endsWith(".html") ? [{ key: "screen", text: f.text, id: null, title: "the drawing", n: 1, question: null }] : partsOf(f.text));
/** By file: each part with a digest of what it said. `taken`, for an open question: what it says once a person takes the suggested answer. The judge has read that answer as the suggestion. */
export type Seen = Record<string, { part: string; title: string; digest: string; taken?: string }[]>;
const calledAs = (p: Pick<Part, "id" | "title" | "n">): string => p.id ?? (p.title || `part ${p.n}`);
const takenOf = (text: string, p: Pick<Part, "key" | "question">): { taken?: string } => { const first = p.question && !p.question.answer ? p.question.options[0] : undefined, then = first === undefined ? undefined : partsOf(withAnswer(text, p.key, first)).find((x) => x.key === p.key); return then ? { taken: sha256Hex(then.text) } : {}; };
/** What a judge has read, part by part. */
export const seenOf = (files: readonly { name: string; text: string }[]): Seen => Object.fromEntries(files.map((f) => [f.name, piecesOf(f).map((p) => ({ part: p.key, title: calledAs(p), digest: sha256Hex(p.text), ...takenOf(f.text, p) }))]));
export interface Unseen { file: string; part: string; title: string; gone?: true }
/** Nothing, when no judge has read this document at all: then there is no judgment that could mislead. `every`: also a question where the person took the suggested answer. */
export function unseenIn(seen: Seen | undefined, files: readonly { name: string; text: string }[], every = false): Unseen[] {
  if (!seen) return [];
  return files.flatMap((f) => { const was = new Map((seen[f.name] ?? []).map((x) => [x.part, x])), now = piecesOf(f); return [...now.filter((p) => { const w = was.get(p.key), d = sha256Hex(p.text); return w?.digest !== d && (every || w?.taken !== d); }).map((p) => ({ file: f.name, part: p.key, title: calledAs(p) })), ...[...was.values()].filter((x) => !now.some((p) => p.key === x.part)).map((x) => ({ file: f.name, part: x.part, title: x.title, gone: true as const }))]; });
}
