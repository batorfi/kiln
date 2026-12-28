// r67 (R2): which step of a research comes next. Pure: it is asked when a step ends, when a factory starts and each minute, and the same records always give the same answer.
import type { Deep, Question, Step } from "./records.ts";

export interface Known {
  research: Pick<Deep, "state">; /** Of the brief: a step made for an earlier one does not count. */ brief: number; /** Plans that a person asked for with their words. */ plans: number;
  questions: readonly Pick<Question, "decided">[]; sections: number; steps: readonly Pick<Step, "name" | "state">[]; meaning: boolean; /** The revision that was asked for. */ revision: number; /** The share for finding out is used up: no other section is begun. */ limited?: boolean;
}
/** `do`: a step that needs the model. `move`: nothing is left to do in this state. `wait`: a person is next. */
export type Next = { do: string } | { move: "planning" | "writing" | "review" } | { wait: "person" | "nothing" };
export function nextOf(k: Known): Next {
  const ended = (name: string): boolean => k.steps.some((s) => s.name === name && s.state !== "running"), done = (name: string): boolean => k.steps.some((s) => s.name === name && s.state === "done");
  const each = (word: string, of: number[]): string | undefined => of.map((n) => `${word}/${n}`).find((name) => !ended(name)), sections = Array.from({ length: k.sections }, (_x, i) => i + 1);
  switch (k.research.state) {
    case "asking": return !ended(`ask/${k.brief}`) ? { do: `ask/${k.brief}` } : k.questions.some((q) => q.decided === null) ? { wait: "person" } : { move: "planning" };
    case "planning": return { do: `plan/${k.plans + 1}` };
    case "researching": { const name = k.limited ? undefined : each("section", sections); return name ? { do: name } : { move: "writing" }; }
    case "writing": {
      const name = each("write", sections.filter((n) => done(`section/${n}`))) ?? ["read-again", "around", ...(k.meaning ? ["meaning"] : [])].find((s) => !ended(s));
      return name ? { do: name } : { move: "review" };
    }
    case "revising": return ended(`revise/${k.revision}`) ? { move: "review" } : { do: `revise/${k.revision}` };
    case "completed": case "stopped": return { wait: "nothing" };
    default: return { wait: "person" };
  }
}
/** R2: one at a time, and the oldest first. */
export const firstToRun = <T extends Pick<Deep, "state" | "createdAt">>(all: readonly T[], next: (d: T) => Next): T | undefined => all.toSorted((a, b) => a.createdAt - b.createdAt).find((d) => !("wait" in next(d)));
