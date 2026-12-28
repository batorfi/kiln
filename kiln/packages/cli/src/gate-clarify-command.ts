// r65 T019, T020 (design c5, contracts/clarify.md): the questions of a clarification in the terminal, one after the other, by the same functions as on the page. In a script each call is one step.
// Whoever closes the terminal in between loses nothing: the next call goes on with the question that is open.
import { randomUUID } from "node:crypto";
import { connect, type ChannelClient } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { ClarifyDo } from "#durable/gate/clarify.ts";
import { withReader } from "#durable/record/tools.ts";
import type { SpendDocData } from "#durable/spend.ts";
import type { SpendState } from "#durable/types.ts";
import { featuresOf } from "#server/records.ts";
import { clarifyShown, type ClarifyAnswerShown, type ClarifyShown } from "./clarify-view.ts";
import { documentOf } from "./document-view.ts";
import { named, plain } from "./team-words.ts";
import { recordOf } from "./which-record.ts";

export const CLARIFY_USAGE = `usage: kiln gate clarify [--gate <id>] [--in <factory>|--store <dir>]    KILN looks for what is unclear in the specification that waits for you, and asks at most 5 questions, one at a time
       --yes                                    begin without being asked
       one step at a time, for a script:
       --answer <a|"your own words">  --suggested  --stop  --again
       --undo <n>                               takes answer n back
       --take <part>  --keep <part>             a proposal for words that are yours
       --json                                   the state as data`;
const SWITCH = ["yes", "suggested", "stop", "again", "json"], VALUE = ["gate", "in", "store", "host-dir", "config-dir", "answer", "undo", "take", "keep"], STEPS = ["answer", "suggested", "stop", "again", "undo", "take", "keep"];
export interface ClarifyOf { client: Pick<ChannelClient, "clarify" | "drafts">; store: string; me: string; /** Null: nobody can be asked here. */ ask: ((q: string) => Promise<string | null>) | null; say(text: string): void; /** Between two looks, in milliseconds. */ pause?: number }
class Wrong extends Error { readonly code: number; constructor(why: string, code = 1) { super(why); this.code = code; } }
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, one = (s: string): string => s.replace(/\s+/g, " ").trim(), LETTERS = "abcdefghij", usd = (n: number): string => `$${n.toFixed(2)}`, end = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");

export function clarifyArgs(args: string[]): { f: Record<string, string>; on: Set<string> } {
  const f: Record<string, string> = {}, on = new Set<string>();
  for (let i = 0; i < args.length; i++) { const a = args[i]!, n = a.slice(2); if (!a.startsWith("--")) throw new Wrong(`"${named(a, 40)}" is one word too many. Put an answer in quotation marks, behind --answer`, 2); if (SWITCH.includes(n)) on.add(n); else if (VALUE.includes(n)) { if (args[i + 1] === undefined) throw new Wrong(`--${n} needs a value`, 2); f[n] = args[++i]!; } else throw new Wrong(`${named(a, 40)} is not an option of this command`, 2); }
  const steps = STEPS.filter((s) => on.has(s) || f[s] !== undefined); if (steps.length > 1) throw new Wrong(`one step at a time: ${steps.map((s) => `--${s}`).join(", ")}`, 2); return { f, on };
}
/** The options with the suggested one first, as on the page. */
const ordered = (q: { options: string[]; suggested: number }): number[] => [q.suggested, ...q.options.map((_, i) => i).filter((i) => i !== q.suggested)];
const piecesText = (a: ClarifyAnswerShown["parts"][number]["pieces"]): string => a.map((p) => (p.kind === "same" ? p.text : p.kind === "gone" ? `[-${p.text.trim()}-] ` : `{+${p.text.trim()}+} `)).join("").replace(/\s+/g, " ").trim();
export function questionText(v: ClarifyShown): string {
  const q = v.now!.question!; return ["", `Question ${v.now!.nth} of at most ${v.most}`, one(q.asks), `Why it matters: ${one(q.why)}`, ...ordered(q).flatMap((i, at) => [`  [${LETTERS[at]}] ${one(q.options[i]!)}${i === q.suggested ? " (suggested)" : ""}`, ...(i === q.suggested ? [`      because ${one(q.because)}`] : [])])].join("\n");
}
/** What one answer changed. `noted`: the parts with a comment of this person. */
export function answerText(a: ClarifyAnswerShown, noted: ReadonlySet<string>): string {
  if (a.state === "taken-back") return `Answer ${a.n} is taken back.`; const about = a.parts.filter((p) => noted.has(p.key)).map((p) => p.title);
  return [...(a.parts.length > 0 ? ["Written into spec.md:", ...a.parts.map((p) => `  ${p.title}  ${piecesText(p.pieces)}`)] : [`It stands in spec.md under Clarifications only${a.why ? `: ${end(a.why)}` : "."}`]), ...a.proposals.filter((p) => p.state === "open").map((p) => `${p.title} is in your words, so KILN left it alone. Proposed: ${piecesText(p.pieces)}`), ...(about.length > 0 ? [`Your comment on ${about.join(", ")} is still there.`] : [])].join("\n");
}
export function stateText(v: ClarifyShown): string {
  const n = v.now; if (!n) return v.why === null ? "Nothing was asked yet. kiln gate clarify begins." : `KILN cannot look for what is unclear here: ${end(v.why)}`; const there = n.answers.filter((a) => a.state !== "taken-back").length, are = `${many(there, "answer")} ${there === 1 ? "is" : "are"} in the document.`;
  if (n.state === "asking") return `${questionText(v)}\n\nkiln gate clarify --answer a, --answer "your own words" or --stop`;
  if (n.state === "failed") return [n.failed!.reason === "limit" ? `The next question could go over ${v.limit === null ? "what this feature may spend" : usd(v.limit)}. kiln feature limit sets a higher one.` : `${n.failed!.reason === "model" ? `${n.model} did not answer` : "KILN could not go on"}: ${end(n.failed!.says)}`, ...(there > 0 ? [are] : []), "kiln gate clarify --again tries it again, --stop ends it. You can decide without the rest."].join("\n");
  if (n.state !== "ended") return n.state === "looking" ? "KILN reads the specification." : "KILN writes into the document.";
  if (n.how === "nothing" && there === 0) return "Nothing important is unclear. The document is unchanged.";
  const waits = n.answers.flatMap((a) => a.proposals.filter((p) => p.state === "open").map((p) => p.title)); return [there > 0 ? are : "No answer is in the document.", ...(n.clear.length > 0 ? [`Clear now: ${n.clear.join(", ")}`] : []), ...(n.open.length > 0 ? [`Not asked any more: ${n.open.join(", ")}`] : []), ...(waits.length > 0 ? [`Your yes or no is open for ${waits.join(", ")}: kiln gate clarify --take ${waits[0]}, or --keep ${waits[0]}`] : [])].join("\n");
}

export async function clarifyGate(o: ClarifyOf, args: string[]): Promise<{ code: number; text: string }> {
  try {
    const { f, on } = clarifyArgs(args); let gateId = f.gate;
    if (gateId === undefined) { const open = (await featuresOf(o.store, o.me)).filter((l) => l.outcome === "waits" && l.gateId?.split(":")[2] === "3-spec"); if (open.length !== 1) throw new Wrong(open.length === 0 ? "no specification waits for you here" : `more than one specification waits. Say which:\n${open.map((l) => `  --gate ${l.gateId}`).join("\n")}`); gateId = open[0]!.gateId!; }
    const id = gateId, feature = id.split(":")[1] ?? "";
    const see = async (): Promise<ClarifyShown> => { const v = await o.client.clarify.of(id); if (!v) throw new Wrong("only a specification that waits at its gate can be clarified"); const s = await withReader(o.store, (r) => r.snapshot<SpendDocData>("kiln.spend", feature)); return clarifyShown(v, s?.limitUsd === undefined ? null : ({ limitUsd: s.limitUsd } as SpendState), o.me); };
    const act = async (what: ClarifyDo): Promise<void> => { const r = await o.client.clarify.act(id, `cli:${randomUUID()}`, o.me, what); if (r.status === "refused") throw new Wrong(end(r.detail ?? r.reason)); };
    const rest = async (): Promise<ClarifyShown> => { for (;;) { const v = await see(); if (!["looking", "writing"].includes(v.now?.state ?? "")) return v; await new Promise((r) => setTimeout(r, o.pause ?? 400)); } };
    const noted = async (): Promise<Set<string>> => new Set((await documentOf({ f: o.client, storeDir: o.store, me: o.me }, id))?.files.find((x) => x.name === "spec.md")?.rows.filter((r) => r.comment !== undefined).map((r) => r.key) ?? []);
    const done = async (v: ClarifyShown, before = ""): Promise<{ code: number; text: string }> => ({ code: v.now?.state === "failed" ? 1 : 0, text: on.has("json") ? JSON.stringify({ gateId: id, ...v }, null, 2) : [before, stateText(v)].filter(Boolean).join("\n") });
    /** What a person typed: a letter, or their own words. */
    const said = (v: ClarifyShown, text: string): ClarifyDo => { const q = v.now?.question; if (!q || v.now!.state !== "asking") throw new Wrong("no question is open"); if (!/^[a-z]$/i.test(text.trim())) return { do: "answer", n: q.n, text }; const i = ordered(q)[LETTERS.indexOf(text.trim().toLowerCase())]; if (i === undefined) throw new Wrong(`this question has no answer ${text.trim()}`); return i === q.suggested ? { do: "answer", n: q.n, suggested: true } : { do: "answer", n: q.n, text: q.options[i]! }; };
    const step = STEPS.find((s) => on.has(s) || f[s] !== undefined);
    if (step !== undefined) {
      if (step === "answer" || step === "suggested") { const v = await rest(), what = step === "answer" ? said(v, f.answer!) : said(v, "a"), n = v.now!.question!.n; await act(what); const x = await rest(); return done(x, answerText(x.now!.answers.find((a) => a.n === n)!, await noted())); }
      if (step === "undo") { if (!/^\d{1,3}$/.test(f.undo!)) throw new Wrong("--undo needs the number of an answer", 2); const n = Number(f.undo), a = (await see()).now?.answers.find((x) => x.n === n); await act({ do: "take-back", n }); const x = await rest(), t = a?.parts.map((p) => p.title) ?? []; return done(x, `${t.length > 0 ? `${t.join(" and ")} ${t.length === 1 ? "is as it was" : "are as they were"} before answer ${n}.` : `Answer ${n} is taken back.`}`); }
      if (step === "take" || step === "keep") { const want = f[step]!.trim().toUpperCase(), a = (await see()).now?.answers.findLast((x) => x.proposals.some((p) => p.state === "open" && p.title.toUpperCase() === want)), p = a?.proposals.find((x) => x.state === "open" && x.title.toUpperCase() === want); if (!a || !p) throw new Wrong(`no proposal waits for ${named(f[step]!, 40)}`); await act({ do: "proposal", n: a.n, part: p.part, take: step === "take" }); return done(await see(), step === "take" ? `${p.title} says it now, in your words that are not sent yet.` : `${p.title} stays as you wrote it.`); }
      await act({ do: step as "stop" | "again" }); return done(await rest());
    }
    let v = await see(); const runs = v.now !== null && v.now.state !== "ended";
    if (!runs) {
      if (v.why !== null) throw new Wrong(`KILN cannot look for what is unclear here: ${end(v.why)}`);
      const about = `Asks: ${v.model}, ${v.place}. ${v.same ? "It also wrote this document, so it may miss the same things again." : "The writer was another model."}${v.left === null ? "" : `\n${usd(v.left)}${v.limit === null ? "" : ` of ${usd(v.limit)}`} are left for this feature.`}`;
      if (!on.has("yes")) { const a = await o.ask?.(`${about} Begin? [y/N] `); if (a === undefined || a === null) throw new Wrong("nobody can be asked here, so nothing was begun. --yes begins", 2); if (!/^y(es)?$/i.test(a.trim())) return { code: 1, text: "Nothing was begun." }; } else if (!on.has("json")) o.say(about);
      await act({ do: "start", model: v.model! }); if (!on.has("json")) o.say("KILN reads the specification.");
    }
    v = await rest(); if (o.ask === null || on.has("json")) return done(v);
    while (v.now!.state === "asking") {
      const a = await o.ask(`${questionText(v)}\nYour answer: a letter, your own words, or "stop": `); if (a === null) return done(v); if (a.trim() === "") continue;
      if (/^stop$/i.test(a.trim())) { await act({ do: "stop" }); v = await rest(); break; }
      let what: ClarifyDo; try { what = said(v, a); } catch (e) { if (!(e instanceof Wrong)) throw e; o.say(e.message); continue; }
      const n = v.now!.question!.n; await act(what); v = await rest(); const mine = v.now!.answers.find((x) => x.n === n)!; o.say(answerText(mine, await noted()));
      for (const p of mine.proposals.filter((x) => x.state === "open")) { const y = (await o.ask(`Take it for ${p.title}? [y/n] `))?.trim() ?? ""; if (/^(y(es)?|no?)$/i.test(y)) await act({ do: "proposal", n, part: p.part, take: /^y/i.test(y) }); }
      v = await rest();
    }
    return done(v);
  } catch (e) { if (e instanceof Wrong) return { code: e.code, text: e.message + (e.code === 2 ? `\n${CLARIFY_USAGE}` : "") }; throw e; }
}
export async function clarifyCommand(args: string[]): Promise<number> {
  let f: Record<string, string>; try { f = clarifyArgs(args).f; } catch (e) { console.error(`${(e as Error).message}\n${CLARIFY_USAGE}`); return 2; }
  const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  let client; try { client = await connect(channelSocketPath(of.store)); } catch { console.error(`${named(of.name)} does not run. kiln workshop start starts it`); return 3; }
  const { createInterface } = await import("node:readline/promises"), ask = process.stdin.isTTY ? async (q: string): Promise<string | null> => { const r = createInterface({ input: process.stdin, output: process.stdout }); try { return await r.question(plain(q)); } finally { r.close(); } } : null;
  try { const r = await clarifyGate({ client, store: of.store, me: of.me, ask, say: (t) => console.log(plain(t)) }, args); (r.code === 0 ? console.log : console.error)(plain(r.text)); return r.code; } catch (e) { console.error(`KILN did not answer: ${plain((e as Error).message)}`); return 4; } finally { client.close(); }
}
