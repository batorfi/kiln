// r61 T051 (FR-043): what the page People shows and does. A role is given and taken back by `roster-acts.ts`, as `kiln roster` does it. Who is in the team is read beside it and changes nothing here: roles belong to this workshop, membership to the team.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { readTeamConfig, readWorkshopConfig } from "#record/config/read.ts";
import { canEditRoster, rosterEntries, type Role, type RosterEntry } from "#record/config/roster.ts";
import type { Route } from "#server/http.ts";
import { decidersOf, isRevoked, readTrust, type Trust } from "#team/trust.ts";
import { Fault, twice } from "./confirm.ts";
import { changeRole, leavesNobody, ROLES, RosterNo, rosterWith } from "./roster-acts.ts";
import { named } from "./team-words.ts";
import { act, look, only, text, type Fields } from "./web-acts.ts";

export interface RosterDeps { hostDir: string; configDir: string; me: () => string; changed: () => void }
const MEANS: Record<Role, string> = {
  Decider: "Makes the moves at gates, and gives roles.", Operator: "Changes models, policy and budgets.", Curator: "Looks after the knowledge.", Observer: "Reads. Decides nothing.", Auditor: "Reads the whole record.",
};
const bare = (p: string): string => p.replace(/^human@/, ""), roleOf = (r: string): Role | undefined => ROLES.find((x) => x.toLowerCase() === r.toLowerCase());

export class RosterService {
  private readonly d: RosterDeps;
  private turn: Promise<unknown> = Promise.resolve();
  constructor(d: RosterDeps) { this.d = d; }
  private entries(): RosterEntry[] { const w = readWorkshopConfig(this.d.configDir); if (!w) throw new Fault(404, "this workshop has no settings yet. In the terminal: kiln init"); return rosterEntries(w); }
  private trust(): { trust: Trust; member: string } | null { try { const c = readTeamConfig(this.d.configDir), at = join(this.d.hostDir, "team-space"), trust = c && existsSync(at) ? readTrust(at) : undefined; return trust ? { trust, member: String(c!.memberId) } : null; } catch { return null; } }

  async page(): Promise<object> {
    const entries = this.entries(), me = this.d.me(), t = this.trust(), rows = entries.map((e) => ({ id: String(e.person), name: named(bare(String(e.person))), you: bare(String(e.person)) === bare(me), here: true, roles: [...new Set(e.roles.map((r) => roleOf(String(r))).filter((r): r is Role => r !== undefined))], more: e.roles.map(String).filter((r) => !roleOf(r)).map((r) => named(r)) }));
    const seen = new Set<string>(), of = (id: string): string | null => (!t ? null : !Object.hasOwn(t.trust.members, id) ? null : isRevoked(t.trust, id) ? "taken out" : decidersOf(t.trust).includes(id) ? "decides" : "member");
    const people = rows.map((r) => { const id = r.you && t ? t.member : bare(r.id); seen.add(id); return { ...r, team: of(id), member: of(id) ? id : null }; });
    const others = t ? Object.keys(t.trust.members).filter((id) => !seen.has(id)).sort().map((id) => ({ id: actorFor(id), name: named(id), you: false, here: false, roles: [] as Role[], more: [], team: of(id), member: id })) : [];
    return { people: [...people, ...others], roles: ROLES.map((r) => ({ name: r, means: MEANS[r] })), can: canEditRoster(entries, me), inTeam: t !== null, decidesInTeam: t !== null && decidersOf(t.trust).includes(t.member) };
  }
  private async act(a: Fields): Promise<object> {
    if (a.act !== "give" && a.act !== "take") throw new Fault(400, "KILN does not know this here"); only(a, ["who", "role"]);
    const said = text(a, "who", 200, true, "say who")!.trim(), entries = this.entries(), known = entries.find((e) => String(e.person) === said) ?? entries.find((e) => bare(String(e.person)) === bare(said)), role = typeof a.role === "string" ? ROLES.find((r) => r === a.role) : undefined; if (!role) throw new Fault(400, "choose a role", { field: "role" });
    if (!known && !/^[\p{L}\p{N}][\p{L}\p{N}._@+-]*$/u.test(bare(said))) throw new Fault(400, "a name has letters, digits and . _ @ + - only, and no spaces", { field: "who" });
    const person = known ? String(known.person) : actorFor(said), name = named(bare(person)), you = bare(person) === bare(this.d.me()), give = a.act === "give", has = !!known?.roles.some((r) => roleOf(String(r)) === role);
    if (give === has) return { done: a.act, nothing: true, name };
    const go = async (): Promise<object> => { await changeRole({ hostDir: this.d.hostDir, configDir: this.d.configDir, workshop: this.d.configDir, by: this.d.me() }, person, role, give ? "grant" : "revoke"); this.d.changed(); return { done: a.act, name, role }; };
    // what is refused is refused at once, and stands in the record as when the terminal asks
    if (!canEditRoster(entries, this.d.me()) || (!give && leavesNobody(entries, rosterWith(entries, person, role, "revoke")))) return go();
    return twice(a, { title: give ? `${name} becomes ${role}.` : `${name} is no longer ${role}.`, says: [give ? `${/^[AO]/.test(role) ? "An" : "A"} ${role} ${MEANS[role].charAt(0).toLowerCase()}${MEANS[role].slice(1)}` : `What ${name} decided or changed until now stays in the record.`, ...(!give && you && role === "Decider" ? ["You cannot give it back to yourself. Another Decider has to."] : []), "It holds in this workshop, and is noted in the record under your name."] }, [person, role, a.act, entries], go);
  }
  routes(): Route[] {
    return [look("/people", () => this.page()), act("/people/act", async (a) => {
      const mine = this.turn.then(() => this.act(a)); this.turn = mine.catch(() => {});
      try { return await mine; } catch (e) { if (!(e instanceof RosterNo)) throw e; throw e.code === "no-right" ? new Fault(403, "only a Decider gives roles in this workshop") : e.code === "last" ? new Fault(422, "this is the only Decider. Give the role to someone else first") : new Fault(404, "this workshop has no settings yet. In the terminal: kiln init"); }
    })];
  }
}
