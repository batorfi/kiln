// r69 (specs/054-a-live-view-into-each-step, FR-001): where a step, and a command that KILN runs itself, writes down what it does. Without the port nothing is written, and the step does the same.
import type { CourseLine, NoteCourse } from "#contracts/course.ts";
import { Sieve, sieved } from "#record/config/sieve.ts";
import type { Services } from "../services.ts";
import type { CommandRun, FeatureCopy, TaskId } from "../types.ts";

export interface CourseStep { feature: string; unit: TaskId; label: string; /** "kiln": KILN itself. */ role: string; model?: string | undefined; judge?: boolean }
/** The role of what no model does. */
export const KILN_ITSELF = "kiln";
/** The steps that this process has begun to write about. After a stop another one begins anew, and the course shows that. */
const begun = new WeakMap<Services, Set<string>>();
/** What a judge says is marked where it is written, so that nobody has to know who said it. */
const SAID = new Set<CourseLine["k"]>(["think", "text", "reply"]);
export function courseFor(s: Services, step: CourseStep): NoteCourse | undefined {
  const port = s.courses; if (!port) return undefined; const at = { factory: s.factoryId, feature: step.feature, unit: Number(step.unit) }, all = begun.get(s) ?? new Set<string>(); begun.set(s, all);
  const note: NoteCourse = (line) => { try { port.note(at, step.judge && SAID.has(line.k) ? { ...line, held: true } : line); } catch { /* the view is shorter by it */ } };
  const key = String(step.unit); if (!all.has(key)) { all.add(key); note({ k: "begin", label: step.label, role: step.role, model: step.model ?? null, judge: step.judge === true }); }
  return note;
}

const EVERY_MS = 500, MOST_END = 12_000;
/** Runs an allowed command, and tells what it says while it says it. */
export async function runTold(s: Services, note: NoteCourse | undefined, copy: FeatureCopy, o: { kind: CommandRun["kind"]; text: string; signal: AbortSignal }): Promise<CommandRun> {
  const run = s.work!.run!; if (!note) return run(copy, o);
  const sieve = new Sieve(), text = sieved(o.text).text; let wait = "", timer: ReturnType<typeof setTimeout> | null = null; const flush = (): void => { timer = null; if (wait !== "") { note({ k: "said", add: wait, ...(sieve.left ? { left: true } : {}) }); wait = ""; } };
  note({ k: "run", text });
  try {
    const r = await run(copy, { ...o, said: (piece) => { wait += sieve.add(piece); timer ??= setTimeout(flush, EVERY_MS); } }), end = sieved(r.output.length > MOST_END ? r.output.slice(-MOST_END) : r.output);
    if (timer) clearTimeout(timer); wait += sieve.end(); flush(); note({ k: "ran", text, exit: r.exit, ms: Math.round(r.ms), output: end.text, ...(r.ended ? { ended: r.ended } : {}), ...(end.left ? { left: true } : {}) }); return r;
  } catch (e) { if (timer) clearTimeout(timer); flush(); note({ k: "ran", text, exit: null, ms: 0, output: "", ended: "not-started" }); throw e; }
}
