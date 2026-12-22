// The experience charter's and design system's ids/versions, as the Experience-design and UI-review gates'
// yardstick cites them (FR-014). r29 (research.md R4): these used to be read from a path hard-coded relative to
// THIS package's own install location — this meta-repository's own charter, for EVERY factory KILN ever ran. They
// now come from the injected `CharterApi` port (`Services.charter`), built per factory repository in
// `cli/src/charter-port.ts`; an absent port, or a repository with no charter, reads "not yet available" — never
// KILN's own files, never a fabricated version.
import type { Services } from "../services.ts";
export { frontmatterField } from "#record/config/frontmatter.ts";

export interface CharterVersion {
  id: string;
  version: string;
}

export async function charterVersionOf(s: Pick<Services, "charter">): Promise<CharterVersion | null> {
  const c = s.charter ? await s.charter.charter() : null;
  return c ? { id: c.id, version: c.version } : null;
}

export async function designSystemVersionOf(s: Pick<Services, "charter">): Promise<CharterVersion | null> {
  const d = s.charter ? await s.charter.designSystem() : null;
  return d ? { id: d.id, version: d.version } : null;
}
