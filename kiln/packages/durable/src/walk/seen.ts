// r63 T026 (FR-024): which parts of a document a judge has read as they stand now.
import { partsOf, type Part } from "#contracts/documents/parts.ts";
import { sha256Hex } from "../canonical.ts";

/** A drawing has no parts of its own: it is one. */
const piecesOf = (f: { name: string; text: string }): Pick<Part, "key" | "text" | "id" | "title" | "n">[] => (f.name.endsWith(".html") ? [{ key: "screen", text: f.text, id: null, title: "the drawing", n: 1 }] : partsOf(f.text));
/** By file: each part with a digest of what it said. */
export type Seen = Record<string, { part: string; title: string; digest: string }[]>;
const calledAs = (p: Pick<Part, "id" | "title" | "n">): string => p.id ?? (p.title || `part ${p.n}`);
/** What a judge has read, part by part. */
export const seenOf = (files: readonly { name: string; text: string }[]): Seen => Object.fromEntries(files.map((f) => [f.name, piecesOf(f).map((p) => ({ part: p.key, title: calledAs(p), digest: sha256Hex(p.text) }))]));
export interface Unseen { file: string; part: string; title: string; gone?: true }
/** Nothing, when no judge has read this document at all: then there is no judgment that could mislead. */
export function unseenIn(seen: Seen | undefined, files: readonly { name: string; text: string }[]): Unseen[] {
  if (!seen) return [];
  return files.flatMap((f) => { const was = new Map((seen[f.name] ?? []).map((x) => [x.part, x])), now = piecesOf(f); return [...now.filter((p) => was.get(p.key)?.digest !== sha256Hex(p.text)).map((p) => ({ file: f.name, part: p.key, title: calledAs(p) })), ...[...was.values()].filter((x) => !now.some((p) => p.key === x.part)).map((x) => ({ file: f.name, part: x.part, title: x.title, gone: true as const }))]; });
}
