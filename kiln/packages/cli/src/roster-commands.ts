// `kiln roster show|grant|revoke` (r39, PPL-1, data-model.md §4, contracts/team-space-files.md): a WORKSHOP-
// level fact (`kiln.config/workshop.yaml`'s own `roster` field) — the SAME host-level `events.jsonl`
// `team-commands.ts` already commits to, never a factory's own `--store`; no live `kiln owner` channel needed.
import { join } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { appendEvent } from "#durable/record/simple-log.ts";
import { readWorkshopConfig, writeRoster } from "#record/config/read.ts";
import { canEditRoster, rosterEntries, type Role } from "#record/config/roster.ts";
import { flags, need } from "./cli-flags.ts";

const EVENTS_LOG_NAME = "events.jsonl";
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const ROLES: Role[] = ["Decider", "Operator", "Curator", "Observer", "Auditor"];

const USAGE = `usage: kiln roster show [--config-dir <dir>]
       kiln roster grant <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]
       kiln roster revoke <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]`;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

type RosterEventType = "roster.edited" | "roster.action-refused";
async function record(hostDir: string, type: RosterEventType, subject: string, actor: string, data: unknown): Promise<void> {
  await appendEvent(join(hostDir, EVENTS_LOG_NAME), { type, subject, actor, data });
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

  const workshop = readWorkshopConfig(configDir);
  if (!workshop) {
    console.error(`no workshop.yaml in ${configDir} — run "kiln init" first`);
    return 1;
  }
  const entries = rosterEntries(workshop);
  if (!canEditRoster(entries, f.by)) {
    await record(hostDir, "roster.action-refused", `workshop:${workshopName}`, f.by, { workshop: workshopName, actor: f.by, role: f.role, action: "roster-edit" });
    console.error(`roster ${sub} refused: "${f.by}" does not hold the Decider role on this workshop's own roster`);
    return 1;
  }

  const next = entries.map((e) => ({ ...e, roles: [...e.roles] }));
  const existing = next.find((e) => e.person === person);
  if (sub === "grant") {
    if (existing) {
      if (!existing.roles.includes(f.role)) existing.roles.push(f.role);
    } else {
      next.push({ person, roles: [f.role] });
    }
  } else {
    if (existing) existing.roles = existing.roles.filter((r) => r !== f.role);
  }
  writeRoster(configDir, next);
  await record(hostDir, "roster.edited", `person:${person}`, f.by, { workshop: workshopName, by: f.by, person, role: f.role, action: sub });
  console.log(`roster ${sub}: "${person}" ${sub === "grant" ? "now holds" : "no longer holds"} "${f.role}"`);
  return 0;
}
