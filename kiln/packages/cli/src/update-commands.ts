// r32 T009 (FR-007, design p1): `kiln uninstall`: the program goes and everything of the person stays. The versions are looked after in `settled.ts`.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { PLACES } from "#record/places.ts";
import { release, versionsAt } from "#record/release.ts";
import { benchArgs } from "./bench-args.ts";
import { factoriesOf } from "./factory-service.ts";
import { removeAll, running, sizeOf, versionsIn } from "./settled.ts";
import { terminal, type Asker } from "./spike-commands.ts";

export const UNINSTALL_USAGE = "usage: kiln uninstall [--yes]     removes the program. Your settings, factories and knowledge stay";
export const BIN = (): string => join(homedir(), ".local/bin");
const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`, mb = (n: number): string => `${Math.max(1, Math.round(n / 1e6))} MB`;
export const short = (path: string): string => (path === homedir() || path.startsWith(`${homedir()}/`) ? `~${path.slice(homedir().length)}` : path);

export async function uninstallCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const a = benchArgs(args, { values: [], switches: ["yes"] }); if ("error" in a || a.words.length > 0) { console.error(`${"error" in a ? a.error : `"${a.words[0]}" is no word of this command`}\n${UNINSTALL_USAGE}`); return 2; }
  if (!release().installed) { console.error("This KILN runs from its source folder, and nothing of it was installed. To be rid of it, remove the folder."); return 1; }
  const root = versionsAt(), runs = running(root); if (runs.length > 0) { console.error(`KILN ${runs.join(" and ")} runs just now. End it first, with Ctrl+C in its terminal. Nothing was removed.`); return 1; }
  const all = versionsIn(root), mine = existsSync(PLACES.home), n = mine ? factoriesOf(PLACES.host, PLACES.settings).length : 0;
  console.log(`This removes the program, ${many(all.length, "version")}, ${mb(sizeOf(root))}.${mine ? `\nYour workshop stays: ${short(PLACES.home)}, ${many(n, "factory", "factories")}.` : ""}`);
  if (!a.has("yes")) { const said = await asker.ask("Remove KILN? [y/N] "); if (said === null) { console.error("Nobody can be asked here, so nothing was removed. --yes removes it."); return 1; } if (!/^y(es)?$/i.test(said.trim())) { console.log("Nothing was removed."); return 1; } }
  removeAll(root, BIN()); console.log(`KILN is removed.${mine ? ` ${short(PLACES.home)} is as it was, and a KILN that you install again finds it.` : ""}`); return 0;
}
