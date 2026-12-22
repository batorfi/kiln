// `cli/src/charter-port.ts` (r29, research.md R4): the REAL `CharterApi` (`durable/src/types.ts`'s own port),
// reading THIS factory's own experience charter and design system from its repository root
// (`<repoPath>/.specify/memory/…`) — the SAME locations r28's `settleCharter`/`settleDesignSystem` write to.
// Replaces the path `durable/src/walk/charter-version.ts` used to hard-code relative to its own install (this
// meta-repository's own charter, for every factory). Read fresh on every call, never cached.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CharterApi } from "#durable/types.ts";
import { frontmatterField } from "#record/config/frontmatter.ts";

export function makeRealCharterPort(repoPath: string): CharterApi {
  const read = (rel: string): string | undefined => {
    const path = join(repoPath, rel);
    return existsSync(path) ? readFileSync(path, "utf8") : undefined;
  };
  return {
    async charter() {
      const text = read(join(".specify", "memory", "experience-charter.md"));
      const version = text === undefined ? undefined : frontmatterField(text, "version");
      return text !== undefined && version ? { id: "experience-charter", version, text } : null;
    },
    async designSystem() {
      const text = read(join(".specify", "memory", "design-system", "design-system.md"));
      const version = text === undefined ? undefined : frontmatterField(text, "version");
      return text !== undefined && version ? { id: "design-system", version } : null;
    },
  };
}
