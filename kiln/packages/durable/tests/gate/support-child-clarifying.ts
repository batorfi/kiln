// A process that owns a factory and lets a specification be clarified. It ends itself at a chosen point, as a crash would: `feature.clarify-written#2` is the second time that it gets there.
import { openPlayed, turnsIn, whole } from "../walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../walk/support-child/roadmap.ts";
import { walkTo } from "../walk/support.ts";
import type { Factory } from "#durable/factory.ts";

export const ME = "human@anna", G = "gate:retry:3-spec:1";
export const SPEC = "# Specification: Retry\n\nA payment is tried again.\n\n## User Scenarios\n\nSomebody pays.\n\n## Requirements\n\n- **FR-001**: It tries 3 times.\n- **FR-002**: The page says so.\n\n## Success Criteria\n\n- **SC-001**: 9 of 10 go through.\n";
const q = (name: string): object => ({ name, asks: `What is ${name}?`, why: "It matters.", options: ["Yes", "No"], suggested: 0, because: "Most want it." });
/** The reply depends only on what is told, so that a request which is made again gets the same one. */
const reply = (brief: string): string => JSON.stringify(/The answer to work in/.test(brief) ? { changes: [{ part: "FR-001", text: "It tries 3 times within 90 seconds." }, { kind: "FR", text: "The buyer gets a message." }], questions: [q("the pause")] } : { questions: [q("the longest time"), q("the pause")] });
export const openClarifying = (dir: string, at?: string): Promise<Factory> => {
  const base = whole(dir); let left = Number(at?.split("#")[1] ?? 1);
  return openPlayed(dir, { ...base, writes: (role, n) => (role === "spec-writer" ? { "spec.md": SPEC } : base.writes(role, n)), turn: (role, n) => (role === "spec-clarifier" ? { results: [reply(turnsIn(dir).filter((t) => t.role === role).at(-1)!.brief)] } : base.turn(role, n)), clarifier: async () => ({ model: "asker", where: "remote", same: false }), ...(at ? { at: at.split("#")[0]!, when: () => --left <= 0 } : {}) });
};
export async function resting(f: Factory): Promise<NonNullable<Awaited<ReturnType<Factory["clarify"]["of"]>>>> { for (let i = 0; i < 600; i++) { const v = await f.clarify.of(G); if (v?.now && !["looking", "writing"].includes(v.now.state)) return v; await new Promise((r) => setTimeout(r, 10)); } throw new Error("it did not come to rest"); }
if (process.argv[1] === import.meta.filename) {
  setInterval(() => {}, 1000); const [, , dir, at, back] = process.argv, f = await openClarifying(dir!, at); await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "3-spec");
  await f.clarify.act(G, "start", ME, { do: "start", model: "asker" }); await resting(f); await f.clarify.act(G, "one", ME, { do: "answer", n: 1, text: "90 seconds" }); await resting(f); if (back) { await f.clarify.act(G, "back", ME, { do: "take-back", n: 1 }); await resting(f); } process.exit(3);
}
