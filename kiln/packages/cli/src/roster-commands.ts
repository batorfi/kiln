// `kiln roster show|grant|revoke` (r39, PPL-1, data-model.md §4, contracts/team-space-files.md): a WORKSHOP-
// level fact (`kiln.config/workshop.yaml`'s own `roster` field) — the SAME host-level `events.jsonl`
// `team-commands.ts` already commits to, never a factory's own `--store`; no live `kiln owner` channel needed.
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { readWorkshopConfig } from "#record/config/read.ts";
import { rosterEntries, type Role } from "#record/config/roster.ts";
import { flags, need } from "./cli-flags.ts";
import { changeRole, ROLES } from "./roster-acts.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

const USAGE = `usage: kiln roster show [--config-dir <dir>]
       kiln roster grant <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]
       kiln roster revoke <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]`;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

export async function rosterCommand(sub: string | undefined, args: string[]): Promise<number> {
  let person: string | undefined;
  let flagArgs = args;
  if (sub === "grant" || sub === "revoke") [person, ...flagArgs] = args;
  const f = flags(flagArgs);
  if ("error" in f) return usage(f.error);
  const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
  const workshopName = f.workshop ?? configDir;

  if (sub === "show") {
    console.log(JSON.stringify(rosterEntries(readWorkshopConfig(configDir))));
    return 0;
  }

  if (sub !== "grant" && sub !== "revoke") return usage(`unknown "kiln roster ${sub ?? ""}"\n${USAGE}`);
  if (!person) return usage(`kiln roster ${sub} <person> --role <role> --by <actor>\n${USAGE}`);
  const bad = need(f, ["role", "by"]);
  if (bad) return usage(bad);
  if (!ROLES.includes(f.role as Role)) return usage(`"${f.role}" is not a role (allowed: ${ROLES.join(", ")})`);

  try { await changeRole({ hostDir, configDir, workshop: workshopName, by: f.by }, person, f.role as Role, sub); } catch (e) { console.error((e as Error).message); return 1; }
  console.log(`roster ${sub}: "${person}" ${sub === "grant" ? "now holds" : "no longer holds"} "${f.role}"`);
  return 0;
}
