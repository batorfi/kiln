// r56: the prepared knowledge bases, laid out as `kiln init` lays out a factory. With this layout a command reads nothing of this repository's own `knowledge/`.
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withVaults, put, type Vaults } from "../../../knowledge/tests/support/vaults.ts";

export interface Laid extends Vaults { settings: string; host: string; store: string }
export const withKnowledge = (run: (v: Laid) => Promise<void>, o: { team?: boolean; roster?: string } = {}): Promise<void> => withVaults(async (v) => {
  const settings = join(v.dir, "settings"), host = join(v.dir, "host"), home = join(settings, "factories", "shop");
  mkdirSync(join(settings, "workshop"), { recursive: true }); mkdirSync(home, { recursive: true }); mkdirSync(join(host, "team-space"), { recursive: true });
  writeFileSync(join(settings, "workshop", "workshop.sqlite"), "");
  renameSync(v.factory, join(home, "wiki")); renameSync(v.code, join(home, "worktree")); renameSync(v.workshop, join(settings, "workshop", "wiki")); renameSync(v.team, join(host, "team-space", "knowledge"));
  put(settings, { "workshop.yaml": o.roster ?? "name: w\nowner: human@ana\nroster:\n  - person: human@ana\n    roles: [Decider, Curator]\n  - person: human@ben\n    roles: [Observer]\n", ...(o.team === false ? {} : { "team.yaml": "remote: none\nmemberId: ana\n" }) });
  await run({ ...v, factory: join(home, "wiki"), code: join(home, "worktree"), workshop: join(settings, "workshop", "wiki"), team: join(host, "team-space", "knowledge"), settings, host, store: join(home, "store") });
});
