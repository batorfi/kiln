// r67 (R2): moves researches on: asks which step is next, and starts its session. Asked when a step ends, when the factory starts, and each minute. Asking again changes nothing.
import { firstToRun, nextOf, type Next } from "./next.ts";
import { keepVersion } from "./page.ts";
import { readPlan } from "./plan.ts";
import type { Deep, DeepRecords, WhyStopped } from "./records.ts";
import type { DeepDeps } from "./session.ts";

const RUNNING = ["planned", "waiting", "running"];
export function nextFor(records: DeepRecords, r: Deep): Next {
  const { id } = r, plan = records.approved(id), limited = records.note(id, "limit", "reached") !== undefined;
  return nextOf({ research: r, brief: records.briefNumber(id), plans: records.plan(id)?.n ?? 0, questions: records.questions(id), sections: plan ? readPlan(plan).sections.length : 0, steps: records.steps(id), meaning: records.brief(id).factory !== null, revision: records.note<number>(id, "revision", "now") ?? 0, limited });
}
/** `start`: of the Bench. Returns the step that runs now. */
export async function drive(d: DeepDeps, factoryId: string, start: (sessionId: string) => Promise<{ status: string } | { refused: string; detail?: string }>): Promise<{ id: string; step: string } | null> {
  const records = d.store.deep;
  for (let i = 0; i < 100; i++) {
    const all = records.all(factoryId), active = all.flatMap((r) => records.steps(r.id).filter((s) => s.state === "running" && !["stopped", "brief", "completed"].includes(r.state)).map((s) => ({ r, s, session: d.store.session(s.sessionId) }))).find((x) => x.session && RUNNING.includes(x.session.state));
    const r = active?.r ?? firstToRun(all, (x) => nextFor(records, x));
    if (!r) return null;
    const next = nextFor(records, r);
    if (!active && "move" in next) {
      if (next.move === "writing" && records.note(r.id, "limit", "reached") !== undefined && !records.findings(r.id).some((f) => !f.dropped)) { // a page that answers nothing is no result
        records.move(r.id, "stopped", { why: "cap", says: `$${records.spent(r.id).toFixed(2)} of $${r.limitUsd.toFixed(2)} is used, and the rest did not suffice to read and check anything` }); continue;
      }
      records.together(() => {
        if (next.move === "review" && r.state === "writing") { took(d, r); keepVersion(records, r.id); }
        records.move(r.id, next.move);
      });
      continue;
    }
    const step = active?.s.name ?? ("do" in next ? next.do : null);
    if (!step) return null;
    let why: { why: WhyStopped; says: string } | undefined;
    try {
      const approved = records.approved(r.id), session = active?.session ?? records.begin(r.id, step, approved ? readPlan(approved).model : d.model().model), out = await start(session.id);
      if ("refused" in out) why = { why: "internal", says: out.detail ?? out.refused };
    } catch (e) { if ((e as Error).name !== "ModelUnavailableError") throw e; why = { why: "model", says: (e as Error).message }; }
    if (!why) return { id: r.id, step };
    records.move(r.id, "stopped", why);
  }
  return null;
}
/** What it took until there was a page: later plans of this length say it. */
function took(d: DeepDeps, r: Deep): void {
  const sessions = d.store.deep.sessions(r.id), ms = sessions.reduce((n, s) => { const x = d.store.session(s); return n + (x?.endedAt ? x.endedAt - x.createdAt : 0); }, 0);
  d.store.deep.keep(r.id, "around", "took", { usd: d.store.deep.spent(r.id), minutes: Math.round(ms / 6_000) / 10 });
}
