// r68 T019 (FR-011 to FR-015, research R4, designs c4 and c5): what an agent prepared, for the pages. The page shows a step whole, and the person confirms it or throws it away. It is carried out by the same function as in a terminal.
import { resolve } from "node:path";
import type { Step } from "#server/prepared-port.ts";
import type { Route } from "#server/http.ts";
import { recordClient } from "./agent-service.ts";
import { Fault } from "./confirm.ts";
import { carryOut, NotKept, stepsOf, stillSo, throwAway, withSteps, type Outcome } from "./prepared.ts";
import { lineOf, STATE_WORDS } from "./prepared-commands.ts";
import { act, look, only, type Fields } from "./web-acts.ts";

const RECENT = 20, WAIT_MS = 8000;
export interface StepLine {
  number: number; client: string; says: string; about: string | null; factory: string | null; /** The address of its gate. */ to: string | null; gate: string | null; at: number; endsAt: number;
  costs: string | null; sends: string | null; deletes: string | null; texts: { at: string; text: string }[]; line: string;
  /** What the button says. */ does: string; state: Step["state"] | "running"; words: string; /** Its gate is not any more as it was. */ older: boolean; endedAt: number | null; answer: string | null;
}
export interface PreparedDeps { hostDir: string; me: () => string; factories: () => { id: string; store: string }[]; changed?: () => void }
const ENDED: Partial<Record<Step["state"], string>> = { taken: "KILN was cut off, so it is not known whether this was carried out. Look at what it was about" };
export class PreparedService {
  private readonly d: PreparedDeps; /** What this process carries out at the moment. */ private readonly runs = new Map<number, Promise<Outcome>>();
  constructor(d: PreparedDeps) { this.d = d; }
  private line(s: Step, older: boolean): StepLine {
    const f = s.about ? this.d.factories().find((x) => resolve(x.store) === s.about!.place) : undefined, runs = this.runs.has(s.number), does = ({ "gate approve": "Approve it", "gate revise": "Send it back", "gate reject": "Reject it" } as Record<string, string>)[s.command] ?? "Yes, do it";
    return { number: s.number, client: s.client, says: s.says, about: s.about?.name ?? null, factory: f?.id ?? null, gate: s.gate, to: f && s.gate ? `/f/${encodeURIComponent(f.id)}/gate#/${encodeURIComponent(s.gate)}` : null, at: s.at, endsAt: s.endsAt, costs: s.costs, sends: s.sends, deletes: s.deletes, texts: s.texts, line: lineOf(s.argv), does,
      state: runs ? "running" : s.state, words: runs ? "KILN carries it out now" : ENDED[s.state] ?? STATE_WORDS[s.state], older, endedAt: s.endedAt, answer: s.answer };
  }
  async page(): Promise<{ steps: StepLine[]; ended: StepLine[] }> {
    const all = await stepsOf(this.d.hostDir, true), waits = all.filter((s) => s.state === "waits").reverse(), steps: StepLine[] = [];
    // only a gate is looked at beforehand: for anything else its command would have to run each time that somebody looks
    for (const s of await Promise.all(waits.map(async (s) => ({ s, is: s.gate === null ? "same" as const : await stillSo(s, this.d.hostDir).catch(() => "same" as const) })))) {
      if (s.is === "over") { if (withSteps(this.d.hostDir, (x) => x.drop(s.s.number, "over", null, Date.now()))) await recordClient(this.d.hostDir, "system", { type: "client.dropped", data: { name: s.s.client, command: s.s.command, number: s.s.number, ...(s.s.about ? { about: s.s.about.key } : {}), why: "over" } }); continue; }
      steps.push(this.line(s.s, s.is === "older-state"));
    }
    return { steps: [...all.filter((s) => this.runs.has(s.number)).map((s) => this.line(s, false)), ...steps], ended: all.filter((s) => s.state !== "waits" && !this.runs.has(s.number)).slice(0, RECENT).map((s) => this.line(s, false)) };
  }
  private one(a: Fields): Step {
    const n = a.number; if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 1) throw new Fault(400, "say which step", { field: "number" });
    const s = withSteps(this.d.hostDir, (x) => x.one(n)); if (!s) throw new Fault(404, "this step is not there any more", { stale: true }); if (s.state !== "waits") throw new Fault(409, `this step does not wait any more: ${STATE_WORDS[s.state]}`, { stale: true }); if (s.endsAt <= Date.now()) throw new Fault(409, "this step ended after seven days. Nothing was done", { stale: true }); return s;
  }
  private async confirm(s: Step): Promise<object> {
    if (this.runs.has(s.number)) return { how: "running" };
    const go = carryOut(this.d.hostDir, s, this.d.me()), end = (): void => { this.runs.delete(s.number); this.d.changed?.(); }; this.runs.set(s.number, go); void go.then(end, end);
    let timer: NodeJS.Timeout | undefined; const later = new Promise<"later">((yes) => { timer = setTimeout(() => yes("later"), WAIT_MS); }); // what takes long goes on by itself, and the page says how it ended
    try { const r = await Promise.race([go, later]); return r === "later" ? { how: "running" } : "answer" in r ? { how: r.how, answer: r.answer.slice(-4000) } : { how: r.how }; }
    catch (e) { if (e instanceof NotKept) throw new Fault(422, `${e.message}. Nothing was done, and it still waits`); throw e; } finally { clearTimeout(timer); }
  }
  async act(a: Fields): Promise<object> {
    only(a, ["number"]); const s = this.one(a); if (a.act === "confirm") return this.confirm(s);
    if (a.act === "drop") { if (this.runs.has(s.number) || !(await throwAway(this.d.hostDir, s, this.d.me()))) throw new Fault(409, "this step does not wait any more", { stale: true }); this.d.changed?.(); return { how: "dropped" }; }
    throw new Fault(400, "KILN does not know this here");
  }
  routes(): Route[] { return [look("/prepared", () => this.page()), act("/prepared/act", (a) => this.act(a))]; }
}
