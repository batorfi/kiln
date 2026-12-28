// r64: the Knowledge screen's front door over an invented base of forty pages, with a played model that finds the relations planted there. Nothing real is read and nothing is asked of a real model.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { nextEvent } from "#knowledge/story.ts";
import { makeRelatedConsumer } from "#knowledge/related/after-adding.ts";
import { plays, quoteOf } from "../../../knowledge/tests/support/look-play.ts";
import { relatedBase } from "../../../knowledge/tests/support/related-base.ts";
import { requestsIn } from "../../src/related-service.ts";
import { keeper } from "./acts.ts";
import { MODEL } from "./research.ts";
import { withWeb, type Web } from "./knowledge-web.ts";

const LINKER = "---\nrole: page-linker\nkind: keeper\ntools: []\njudges_gate: null\nversion: 1\n---\nA role for tests.\n";
export interface Links extends Web { /** What was asked of the model that links. */ linked: string[] }
/** `says`: what the model answers; it may throw or wait. */
export const withLinks = (run: (x: Links) => Promise<void>, o: { pages?: Record<string, string>; remote?: boolean; says?: (told: string, i: TurnInput) => string | Promise<string>; /** What each request costs, noted in the workshop's log as the real workers do. */ usd?: number; roster?: string; noModel?: boolean } = {}): Promise<void> => {
  const linked: string[] = []; let host = "";
  return withWeb(async (x) => { host = x.w.host; if (!o.noModel) writeFileSync(join(x.w.config, "agents", "page-linker.md"), LINKER); x.o.f.backbone.register(makeRelatedConsumer({ f: x.o.f, vaults: { factory: x.wiki, workshop: x.shop }, storeDir: x.w.storeDir, model: () => (o.noModel ? null : MODEL), requests: requestsIn(x.w.host, "alpha") }, await nextEvent(x.w.storeDir))); await run(Object.assign(x, { linked })); }, {
    pages: o.pages ?? relatedBase(), ...(o.remote ? { remote: true } : {}), ...(o.roster ? { roster: o.roster } : {}),
    script: async (i, n): Promise<TurnResult> => { if (i.role !== "page-linker") return keeper(i, n); linked.push(i.brief ?? ""); if (o.usd) appendEvent(join(host, "events.jsonl"), { type: "model.request-settled", subject: "factory:alpha", actor: "system", data: { role: i.role, requestedModel: i.model, servedModel: i.model, provider: "local", locality: "local", factory: "alpha", row: "knowledge", tokens: { input: 100, output: 20 }, costUsd: o.usd, mismatch: false, unit: Number(i.unit), ms: 60_000 } }, Date.now); return { kind: "done", result: { label: "x", results: [await (o.says ?? plays)(i.brief ?? "", i)] } }; },
  });
};
export const until = async <T>(ask: () => Promise<T>, good: (t: T) => boolean): Promise<T> => { for (const end = Date.now() + 25_000; ; await new Promise((r) => setTimeout(r, 40))) { const t = await ask(); if (good(t)) return t; if (Date.now() > end) throw new Error(`timed out: ${JSON.stringify(t).slice(0, 600)}`); } };
/** What a model could say of a page that `keeper` wrote: it rests on one page of the base, and shows the rule of another in use. */
export const playsAdded = (told: string): string => (!/<page-\w+ name="about-/.test(told) ? plays(told) : told.startsWith("Step 1") ? '{"pages": ["bank-rules", "safe-repeat"]}'
  : JSON.stringify({ related: [["bank-rules", "rests on", "The number of tries comes from the bank."], ["safe-repeat", "example of", "It shows the rule in use."]].map(([page, kind, reason]) => ({ page, kind, reason, here: "What it says.", there: quoteOf(page) })) }));
/** Adds a document as the screen does, and waits until its page is written. */
export async function add(x: Links, name: string): Promise<string> { const doc = { in: "factory", name, text: `# ${name}\n\nA payment is tried three times.\n` }, { body: p } = await x.act("ingest", doc), { body: s } = await x.act("ingest", { ...doc, confirmed: p.done.plan.digest }); await x.done(s.done.work.id); return s.done.work.id; }
