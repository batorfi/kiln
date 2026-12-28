// r66 (research.md R9): two keepers may be at one page of a knowledge base at the same moment. One that writes a page anew writes it from what it read, so a page that changed since is read again first:
// it would else be written without what the other one added.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const MOST_STEPS = 200;
const seen = new Map<string, Map<string, string>>();
const digestAt = (abs: string): Promise<string | null> => readFile(abs).then((b) => createHash("sha256").update(b).digest("hex"), () => null);

/** Why this file is not written now, in words for the model. Null: it may be. A file that the step has not read is not known here; KILN brings the two together before the commit. */
export async function changedSince(step: string, abs: string, name: string): Promise<string | null> {
  const last = seen.get(step)?.get(abs);
  return last === undefined || last === (await digestAt(abs)) ? null : `${name} was changed by somebody else since you read it, and nothing was written. Read it again, keep what was added, and write it then.`;
}
/** The step has read it or written it: this is what it knows. */
export async function isKnown(step: string, abs: string): Promise<void> {
  const digest = await digestAt(abs), mine = seen.get(step) ?? new Map<string, string>();
  if (digest === null) return;
  mine.set(abs, digest); seen.delete(step); seen.set(step, mine);
  if (seen.size > MOST_STEPS) seen.delete(seen.keys().next().value!);
}
