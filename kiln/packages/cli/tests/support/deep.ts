// r67: a running factory with approved concepts, played sites and a played model that researches and links. Nothing real is read, searched or asked.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openDesk, type Desk } from "#bench/desk.ts";
import type { TurnInput } from "#durable/types.ts";
import { readEvents } from "#durable/record/simple-log.ts";
import { shippedRole } from "#server/setup/roles.ts";
import { ANSWERS, sites, type Answers } from "../../../bench/tests/support/deep.ts";
import { withSites, type Sites } from "../../../bench/tests/support/site.ts";
import { DeepService, type BriefGiven, type DeepHost } from "../../src/deep-service.ts";
import { makeWikiPort } from "../../src/wiki-port.ts";
import { until, withFactory, type C } from "./concept.ts";

export const GIVEN: BriefGiven = { scope: "How apps keep changes without a connection", questions: ["Which ways are there?", "What goes wrong?"], audience: "engineers of this workshop", length: "short" };
export interface D { c: C; s: DeepService; desk: Desk; web: Sites; asked: { step: string; i: TurnInput }[]; vault: string; shop: string; /** Until a person is next. */ ends(id: string): Promise<string>; /** From a brief to a page that waits for its review. */ reviewed(g?: BriefGiven): Promise<string>; events(type?: string): { type: string; actor: string; data: Record<string, unknown> }[] }
/** The vision of this factory is another one than in the tests of the bench, and a point must quote it. */
const OWN: Answers = { meaning: (b, n, i) => { const a = ANSWERS.meaning!(b, n, i) as { points: object[] }; return { points: a.points.map((p) => ({ ...p, words: "Inspections stop where there is no signal" })) }; } };
/** `linker`: what the role that links says. */
export async function withDeep(run: (x: D) => Promise<void>, o: { answers?: Answers; linker?: (told: string) => string; /** Whether the person may write in the factory's knowledge. */ curator?: false; host?: (h: DeepHost) => DeepHost } = {}): Promise<void> {
  const key = process.env.PARALLEL_API_KEY; process.env.PARALLEL_API_KEY = "test-key";
  const asked: D["asked"] = [], counts = new Map<string, number>();
  try {
    await withSites(sites(), (web) => withFactory(async (c) => {
      const vault = join(c.w.root, "wiki"), shop = join(c.w.root, "shop"), desk = openDesk({ hostDir: c.w.host, configDir: c.w.config, vaults: { factory: vault, workshop: shop } });
      const b = await c.live.f.bench.about(); if ("refused" in b) throw new Error(b.detail);
      const h: DeepHost = { desk, about: b, storeDir: c.w.storeDir, port: { start: (id) => c.live.f.bench.start(id), cancel: (id) => c.live.f.bench.cancel(id), status: (id) => c.live.f.bench.status(id), moveOn: () => c.live.f.bench.moveOn!() },
        ingest: (source, text, focus, by, tier, p) => (tier === "workshop" ? c.live.f.wikiWorkshopIngest : c.live.f.wikiIngest)(source, text, focus || undefined, by, p) as never, revert: (unit, by, tier) => (tier === "workshop" ? c.live.f.wikiWorkshopRevert : c.live.f.wikiRevert)(unit, by) as never };
      const s = new DeepService(o.host ? o.host(h) : h);
      const ends = async (id: string): Promise<string> => until(async () => { const r = s.deep.must(id); return ["review", "stopped", "completed", "plan", "brief"].includes(r.state) || (r.state === "asking" && s.deep.questions(id).some((q) => q.decided === null)) ? r.state : false; });
      const x: D = {
        c, s, desk, web, asked, vault, shop, ends,
        reviewed: async (g = GIVEN) => {
          const { id } = await s.start(g); await s.brief(id, {}, true); await ends(id); if (s.deep.must(id).state === "asking") await s.answer(id, 1, "enough"); await ends(id);
          await s.approve(id, s.planOf(id)!.digest); const at = await ends(id); if (at !== "review") throw new Error(`${id} is ${at}: ${s.deep.must(id).says}`); return id;
        },
        events: (type) => readLog(desk.workshopLog).filter((e) => !type || e.type === type),
      };
      try { await run(x); } finally { desk.store.close(); }
    }, {
      more: { net: web.net, wiki: makeWikiPort() },
      before: (w) => {
        writeFileSync(join(w.config, "workshop.yaml"), `name: w\nowner: zsolt\nroles: [operator, decider, curator]\nroster:\n  - person: zsolt\n    roles: [${o.curator === false ? "Decider" : "Decider, Curator"}]\n  - person: script:r14\n    roles: [Decider]\n`);
        for (const role of ["deep-researcher", "page-linker"]) writeFileSync(join(w.config, "agents", `${role}.md`), shippedRole(role));
        mkdirSync(join(w.config, "policies"), { recursive: true }); writeFileSync(join(w.config, "policies", "research.yaml"), "search: { provider: parallel, default: on }\n");
        writeFileSync(join(w.config, "factories", "alpha.yaml"), "name: alpha\nprofile: hybrid\negress: { rules: [], web: { allow: true, roles: [concept-maker, researcher], search: true } }\n");
      },
      turn: async (i) => {
        const step = /^Step: (\S+)/.exec(i.brief ?? "")?.[1] ?? "link"; asked.push({ step, i });
        const n = (counts.get(step) ?? 0) + 1; counts.set(step, n);
        const said = step === "link" ? (o.linker?.(i.brief ?? "") ?? '{"pages": [], "related": []}') : await (o.answers?.[step] ?? OWN[step] ?? ANSWERS[step])!(i.brief!, n, i);
        i.onUsage?.({ requestedModel: i.model, servedModel: i.model, provider: "local", locality: "local", tokens: { input: 10, output: 5 }, costUsd: 0, ms: 10 });
        return { kind: "done", result: { label: i.role, results: [typeof said === "string" ? said : JSON.stringify(said)] } };
      },
    }));
  } finally { if (key === undefined) delete process.env.PARALLEL_API_KEY; else process.env.PARALLEL_API_KEY = key; }
}
const readLog = (file: string): { type: string; actor: string; data: Record<string, unknown> }[] => readEvents(file) as never;
