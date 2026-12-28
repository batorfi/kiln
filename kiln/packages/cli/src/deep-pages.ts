// r67 T011 (FR-005a, R7): the pages of a factory that a research may read: approved concepts at the version in force, never code, and never one that is restricted.
import type { BriefPage } from "#bench/deep/brief.ts";
import type { FactoryPage } from "#bench/deep/session.ts";
import type { Snapshot } from "#durable/concept/documents.ts";
import { withoutIds } from "#knowledge/concepts/blocks.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { restrictedIn } from "#record/config/restricted.ts";

/** Every approved concept of the set in use. A page that says how the code is today is about code, so it is not among them. */
export async function factoryPages(vault: string, read: Snapshot): Promise<FactoryPage[]> {
  const [set, closed] = await Promise.all([loadSet(vault, read), restrictedIn(vault)]);
  return set.filter((p) => p.status === "approved" && p.view !== "as-is" && !["map", "decisions"].includes(p.part)).map((p) => ({ id: p.conceptId, title: p.title, version: p.version, text: withoutIds(p.body), restricted: closed.paths.has(p.path) }));
}
const PROPOSED = ["vision", "brief", "prd"], about = (p: FactoryPage): boolean => PROPOSED.includes(p.id) || /(?:^|-)architecture(?:-|$)/.test(p.id);
/** What a brief for this factory begins with. A person takes out what they do not want read, and may put another in. */
export const proposed = (pages: readonly FactoryPage[], concept?: string): BriefPage[] => pages.filter((p) => !p.restricted && p.id !== concept && about(p)).map(({ id, title, version }) => ({ id, title, version, read: true }));
