// r32 T018 (FR-020 to FR-024, designs p4 and p5): the page Version. It shows and does the same as `kiln update`, by the same functions. While KILN starts again nobody answers here: the page waits, and reads what became of it from the KILN that is back.
import { homedir } from "node:os";
import { FORM } from "#record/form.ts";
import { PLACES } from "#record/places.ts";
import { listIn, release, versionsAt } from "#record/release.ts";
import type { Route } from "#server/http.ts";
import { digestOf } from "./bench-views.ts";
import { Fault, twice } from "./confirm.ts";
import { readHome, type HomeFile } from "./home-form.ts";
import { NoRelease } from "./releases.ts";
import { beforeOf } from "./settled.ts";
import { againstSource, backPlan, goBack, look as lookUp, lookAtSource, newer, NotUpdated, nowDoes, setLook, update, updateSource, type Back, type Doing, type Plan, type Source, type Step } from "./update.ts";
import { backText } from "./update-commands.ts";
import { act, look, only, type Fields } from "./web-acts.ts";
import { join } from "node:path";

/** What does the work. A test plays it. */
export interface Works {
  mine(): { version: string; commit: string; installed: boolean }; home(): HomeFile | null; before(): { version: string; form: number } | null;
  look(): Promise<Plan>; source(): Promise<Source>; take(s: Source): Promise<{ commit: string; parts: boolean }>; does(): Promise<{ does: string[]; gates: number }>;
  update(p: Plan, d: Doing): Promise<unknown>; backPlan(): Promise<Back>; back(b: Back, d: Doing): Promise<unknown>; weekly(on: boolean): Promise<void>;
}
export const REAL: Works = {
  mine: () => { const r = release(); return { version: r.version, commit: r.commit.slice(0, 7), installed: r.installed }; }, home: () => (release().installed && PLACES.home ? readHome(PLACES.home) : null),
  before: () => { if (!release().installed) return null; const v = beforeOf(versionsAt()); return v === null ? null : { version: v, form: listIn(join(versionsAt(), v))?.form ?? FORM }; },
  look: () => lookUp(), source: lookAtSource, take: updateSource, does: nowDoes, update, backPlan, back: goBack, weekly: (on) => setLook(on ? "weekly" : "never"),
};
const short = (p: string): string => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p), POLL_MS = 2000;
type Said = { kind: "none" | "silent" | "danger" | "done"; says: string };
interface Under { what: "update" | "back"; to: string; step: Step | "waits"; /** What KILN does, while the update waits for it. */ does: string | null }
export class VersionService {
  private readonly w: Works; private readonly changed: () => void; private readonly poll: number;
  private plan: Plan | null = null; private src: Source | null = null; private said: Said | null = null; private under: Under | null = null; private timer: NodeJS.Timeout | null = null; private seen: number | null = null;
  constructor(o: { changed?: () => void; works?: Works; pollMs?: number } = {}) { this.w = o.works ?? REAL; this.changed = o.changed ?? ((): void => {}); this.poll = o.pollMs ?? POLL_MS; }
  end(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; }
  async page(): Promise<object> {
    const me = this.w.mine(), h = this.w.home(), b = this.w.before(), p = this.plan, s = this.src;
    return {
      ...me, home: short(PLACES.home ?? PLACES.settings), folder: me.installed ? null : short(this.src?.folder ?? versionsAt()), weekly: h?.look === "weekly", mayWeekly: me.installed && h !== null, looked: this.seen ?? h?.lookedAt ?? null, newest: h?.newest && newer(h.newest, me.version) ? h.newest : null, said: this.said, under: this.under,
      before: b && { version: b.version, reads: h === null || h.form <= b.form, since: h?.kept?.at ? Date.parse(h.kept.at) : null },
      offer: p && { version: p.offer.version, at: Date.parse(p.offer.at) || null, news: p.offer.news, wrong: p.offer.wrong, bytes: p.offer.package.bytes, form: p.form, roles: p.roles, withdrawn: p.withdrawn, bad: p.bad, against: p.against },
      source: s && { branch: s.branch, behind: s.behind, against: s.behind > 0 ? againstSource(s) : null, word: digestOf(s) },
    };
  }
  private free(): void { if (this.under) throw new Fault(409, "KILN is changing its version already", { stale: true }); }
  private async lookNow(): Promise<object> {
    this.free(); this.said = null; this.seen = null;
    try {
      if (!this.w.mine().installed) { this.src = await this.w.source(); if (this.src.behind === 0) this.said = { kind: "none", says: "The folder has everything of the main branch on GitHub." }; }
      else { const p = await this.w.look(), v = this.w.mine().version; this.plan = newer(p.offer.version, v) && !p.bad ? p : null; if (!this.plan) this.said = p.withdrawn ? { kind: "danger", says: `${v} was withdrawn. ${p.withdrawn} There is no newer one yet.` } : { kind: "none", says: newer(p.offer.version, v) ? `${p.offer.version} was withdrawn, so ${v} is the newest that can be taken.` : `${v} is the newest.` }; }
      this.seen = Date.now();
    } catch (e) { if (e instanceof NoRelease && e.why === "silent") this.said = { kind: "silent", says: "GitHub could not be reached, so KILN does not know whether there is a newer version. Everything works as before." }; else if (e instanceof NoRelease || e instanceof NotUpdated) this.said = { kind: "danger", says: `${e.message}.` }; else throw e; }
    return this.page();
  }
  /** Goes on after the answer. What came of it stands in `said`, or in the version that is back. */
  private go(what: Under["what"], to: string, work: (d: Doing) => Promise<unknown>): void {
    this.end(); this.said = null; this.under = { what, to, step: what === "update" ? "fetching" : "trying", does: null };
    void work({ step: (s) => { if (this.under) this.under.step = s; this.changed(); } }).catch((e: unknown) => { this.under = null; this.said = { kind: "danger", says: e instanceof NotUpdated ? `${e.message}.` : "KILN could not do this. Its reason is in the terminal." }; if (!(e instanceof NotUpdated)) console.error(`note: the version was not changed: ${(e as Error).message}`); this.changed(); });
  }
  private async begin(a: Fields): Promise<object> {
    only(a, ["to", "later"]); this.free(); const p = this.plan; if (!p || a.to !== p.offer.version) throw new Fault(409, "look for a new version once more", { stale: true }); if (p.against) throw new Fault(422, p.against);
    const run = (): void => this.go("update", p.offer.version, (d) => this.w.update(p, d)), now = await this.w.does(); this.free(); if (now.does.length === 0) { run(); return this.page(); }
    if (a.later !== true) throw new Fault(409, `${now.does[0]}. KILN changes versions when nothing runs`, { works: now.does[0] });
    this.said = null; this.under = { what: "update", to: p.offer.version, step: "waits", does: now.does[0]! };
    const again = (): void => { this.timer = setTimeout(() => { void this.w.does().then((n) => { if (this.under?.step !== "waits") return; if (n.does.length === 0) run(); else { this.under.does = n.does[0]!; again(); } }, () => { if (this.under?.step === "waits") again(); }); }, this.poll); this.timer.unref(); }; again(); return this.page();
  }
  private async back(a: Fields): Promise<object> {
    only(a, []); this.free(); const b = await this.w.backPlan(), [title, ...says] = backText(b);
    return twice(a, { title: title!, says: says.map((s) => s.trim()), no: "Not now" }, b, async () => { this.free(); const n = await this.w.does(); if (n.does.length > 0) throw new Fault(409, `${n.does[0]}. KILN changes versions when nothing runs`); this.go("back", b.to, (d) => this.w.back(b, d)); return this.page(); });
  }
  private async take(a: Fields): Promise<object> {
    only(a, ["word"]); this.free(); const s = this.src; if (!s || a.word !== digestOf(s)) throw new Fault(409, "look once more", { stale: true });
    try { const r = await this.w.take(s); this.src = null; this.said = { kind: "done", says: `The folder is at ${r.commit} now${r.parts ? ", with the parts of others that belong to it" : ""}. KILN itself goes on with the older one until you end it in its terminal and start it again.` }; } catch (e) { if (e instanceof NotUpdated) throw new Fault(422, e.message); throw e; } return this.page();
  }
  routes(): Route[] {
    const known = <T>(go: (a: Fields) => Promise<T>) => async (a: Fields): Promise<T> => { try { return await go(a); } catch (e) { if (e instanceof NotUpdated) throw new Fault(422, e.message); throw e; } };
    return [look("/version", () => this.page()), act("/version/look", known(async (a) => { only(a, []); return this.lookNow(); })), act("/version/update", known((a) => this.begin(a))), act("/version/back", known((a) => this.back(a))), act("/version/take", known((a) => this.take(a))),
      act("/version/not-now", known(async (a) => { only(a, []); if (this.under?.step === "waits") { this.end(); this.under = null; } else if (!this.under) this.plan = null; return this.page(); })),
      act("/version/weekly", known(async (a) => { only(a, ["on"]); if (typeof a.on !== "boolean") throw new Fault(400, "say on or off"); await this.w.weekly(a.on); return this.page(); }))];
  }
}
/** For the page Health, without asking anybody. */
export function versionLine(w: Works = REAL): { version: string; installed: boolean; newest: string | null } { const m = w.mine(), h = w.home(); return { version: m.version, installed: m.installed, newest: h?.newest && newer(h.newest, m.version) ? h.newest : null }; }
