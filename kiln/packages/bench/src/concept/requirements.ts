// r59 (FR-041): a PRD draft's requirements get their numbers from KILN, in the person's file. The ideas they are keep their ids and origins.
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { numberRequirements, type Given } from "#knowledge/concepts/prd.ts";
import { change, readDraft, type Author, type OpenDraft } from "./draft.ts";

export function numberDraft(a: Author, id: string, given: Given): OpenDraft {
  const o = readDraft(a, id);
  if (o.draft.part !== "prd") return o;
  const next = numberRequirements(o.text, given);
  if (next === o.text) return o;
  const texts = new Map(parseBlocks(next).blocks.map((b) => [b.id, b.text]));
  change(a, o.draft, o.text, next, o.ideas.map((i) => (i.removed ? i : { ...i, text: texts.get(i.id) ?? i.text })), o.draft.lastIdea);
  return readDraft(a, id);
}
