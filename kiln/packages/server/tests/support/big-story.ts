// r36: a feature of five days, for the page and the terminal. Worked out by hand, in minutes after its admission: work 30 + 20 + 10 + 20 + 120 = 200; waiting 5 × 30 + 3360 + 2670 + 30 + 30 = 6240; neither 10 + 720 + 30 = 760; together 7200, which is five days.
import { ME, Story } from "./made-record.ts";

export const BEN = "human@ben", NOTE = `<img src=x onerror="document.title='gone'"> the limit must be read once`;
export function big(feature = "retry"): Story {
  const at = (n: number): number => 10 + n, s = new Story(feature).gate(0, 10, "gate0").admit(10, { "2a-experience": false }).put(10, "gate.not-applicable", { gate: "2a-experience", reason: { rule: {}, evaluated: {}, verdict: false } });
  const part = (from: number, work: number, key: string): void => { if (work > 0) s.step(at(from), at(from + work), `author:${key}:1`); s.gate(at(from + work), at(from + work + 30), key); };
  part(0, 30, "1-concept"); part(60, 20, "2-architecture"); part(110, 10, "3-spec"); part(150, 0, "4-plan"); part(180, 20, "5-checkpoint");
  s.step(at(230), at(250), "judge:6-review:1").gate(at(255), at(3555), "6-review", "restart").back(at(3555), "6-review", "@build", ["6-review", "7-verification", "8-docs", "9-pr"], "restart").step(at(3555), at(3655), "workers:6-review:1").gate(at(3660), at(3720), "6-review", "approve", BEN);
  s.put(at(3720), "gate.not-applicable", { gate: "6a-ui-review", reason: { rule: {}, evaluated: {}, verdict: false } }).start(at(4440)).gate(at(4470), at(7140), "7-verification").gate(at(7140), at(7170), "8-docs").gate(at(7170), at(7200), "9-pr", "approve", ME);
  return s.put(at(7200), "walk.completed", { approved: [] });
}
