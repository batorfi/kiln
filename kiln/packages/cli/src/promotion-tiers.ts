// r34 T025, r35 T039: where confirmed takeaways go, for the terminal and for the Bench screen.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { writePlainFile } from "#durable/plain-path.ts";
import type { PromotionInfo } from "#durable/types.ts";
import { publish as publishToTeamSpace } from "#team/publish.ts";
import type { Desk } from "#bench/desk.ts";
import type { Tiers } from "#bench/promote.ts";

const notHere = async () => ({ refused: "invalid-move", detail: "not a tier of this route" });
export type IngestAs = (source: string, text: string, focus: string, by: string, tier: "factory" | "workshop", promotion: PromotionInfo) => Promise<{ refused?: string; detail?: string; pagesWritten?: string[]; commit?: string | null }>;
export function factoryTiers(ingest: IngestAs, by: string): Tiers {
  return {
    publishToTeam: notHere,
    ingest: async (source, text, tier, promotion) => {
      const r = await ingest(source, text, "these are takeaways a person confirmed: put them where a reader would look for them, and keep every [n-…] reference", by, tier, promotion);
      return r.refused ? { refused: r.refused, detail: r.detail } : { pages: r.pagesWritten ?? [], commit: r.commit ?? null };
    },
  };
}
export function teamTier(desk: Desk): Tiers {
  return {
    ingest: notHere,
    publishToTeam: async (page, text) => {
      if (!existsSync(join(desk.teamSpace, ".git"))) return { refused: "not-a-member", detail: "this workshop is in no team space (kiln team join)" };
      const file = join("knowledge", page);
      writePlainFile(desk.teamSpace, file, text);
      const sent = await publishToTeamSpace(desk.teamSpace, `${desk.owner} promotes "${page}" to team knowledge`, { only: [file] });
      if (sent.status === "inner-repository") return { refused: "inner-repository", detail: `${sent.folders.join(", ")} is a git repository of its own, so its pages cannot reach the team: "kiln team knowledge check" says what to do` };
      if (sent.status === "conflict") return { refused: "conflict", detail: `the team space changed the same page: run "kiln team subscribe --keep mine" or "--keep theirs", then confirm again (${sent.detail})` };
      return sent.status === "pushed" || sent.status === "nothing-pending" ? { pages: [file], commit: null } : { refused: sent.status, detail: "nothing was published" };
    },
  };
}
