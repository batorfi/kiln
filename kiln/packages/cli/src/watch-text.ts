// r69 T017 (FR-003, FR-021, design w9): the course of a step as lines for a terminal. The same content as on the page, from the same answer.
import type { Kept } from "#contracts/course.ts";
import type { StepView } from "#server/insight/step-view.ts";
import { named, plain } from "./team-words.ts";

export type Which = "read" | "changed" | "ran";
export const WHICH: readonly Which[] = ["read", "changed", "ran"];
const two = (n: number): string => String(n).padStart(2, "0");
/** `0:41`, `12:03`, `1:02:03`. */
export const clocked = (ms: number): string => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600); return h > 0 ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; };
const hour = (at: number): string => { const d = new Date(at); return `${two(d.getHours())}:${two(d.getMinutes())}`; }, day = (at: number): string => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
export const usd = (n: number): string => (n > 0 && n < 0.01 ? "less than $0.01" : `$${n.toFixed(2)}`);
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, wordsIn = (t: string): number => t.split(/\s+/).filter(Boolean).length;
const indented = (t: string, by = 17): string[] => plain(t).split("\n").map((l) => `${" ".repeat(by)}${l}`.trimEnd()), LEFT = "[left out: it looks like a key]";
export interface TextAsked { which?: Which; /** Every word. */ all?: boolean }
/** Who works on what, as the first line. */
export const headOf = (v: StepView): string => `${v.featureName === v.feature ? named(v.feature) : named(v.featureName, 120)}: ${named(v.what, 120)}${v.gate?.round && v.gate.round > 1 ? `, round ${v.gate.round}` : ""}     ${v.kiln ? "KILN itself" : [v.role ?? "", v.model ?? ""].filter(Boolean).map((x) => named(x, 80)).join(" · ")}   (step ${v.unit})`;
/** What it was given stands before everything else. */
const given = (v: StepView): string => { const names = [...new Set(v.given.map((g) => named(g.name, 80)))]; return names.length === 0 ? "" : names.length <= 4 ? names.join(", ") : `${names.slice(0, 4).join(", ")} and ${names.length - 4} more`; };
/** The lines of one answer. `first`: nothing was printed before. */
export function linesOf(v: StepView, lines: readonly Kept[], o: TextAsked = {}, first = false): string[] {
  const out: string[] = [], live = v.works || v.ended === null, from = v.began ?? lines[0]?.at ?? 0, when = (at: number): string => (live ? hour(at) : clocked(at - from)).padStart(7), put = (at: number, does: string, what: string): void => { out.push(`${when(at)}  ${does.padEnd(8)}  ${what}`.trimEnd()); };
  let reads: { at: number; names: string[] } | null = null; const flush = (): void => { if (reads) put(reads.at, "read", reads.names.length > 4 && !o.all ? `${reads.names.slice(0, 3).join(", ")} and ${reads.names.length - 3} more` : reads.names.join(", ")); reads = null; };
  const wants = (w: Which | null): boolean => o.which === undefined || w === o.which, things = given(v); let begun = !first;
  for (const l of lines) {
    if (l.k !== "read") flush();
    switch (l.k) {
      case "begin": if (!begun) { begun = true; if (things !== "" && wants(null)) put(l.at, "given", things); } else if (wants(null)) put(l.at, "again", "KILN was stopped meanwhile. It goes on from there"); break;
      case "read": { if (!wants("read")) break; const name = l.restricted ? "a restricted page" : `${named(l.path ?? "", 200)}${l.failed ? " (not there)" : ""}`; if (reads) reads.names.push(name); else reads = { at: l.at, names: [name] }; break; }
      case "search": if (wants("read")) put(l.at, "searched", l.restricted ? "among pages of which some are restricted" : `${l.words === undefined ? "the list of files" : `“${named(l.words, 120)}”`}${l.in ? ` in ${named(l.in, 120)}` : ""}   ${l.found === 0 ? "nothing found" : many(l.found, "place")}`); break;
      case "change": if (!wants("changed")) break; put(l.at, l.less === 0 && l.lines.every((x) => x.is !== null) && l.more > 0 ? "wrote" : "changed", `${l.path === undefined ? "a restricted file" : named(l.path, 200)}   ${[l.more > 0 ? `+${l.more}` : "", l.less > 0 ? `-${l.less}` : ""].filter(Boolean).join(" ") || "nothing"}`); if (o.all) { for (const x of l.lines) out.push(...indented(`${x.is === "new" ? "+" : x.is === "gone" ? "-" : " "} ${x.text}`)); if (l.cut) out.push(...indented("… and more")); } break;
      case "ran": if (!wants("ran")) break; put(l.at, "ran", `${named(l.text, 200)}   ${l.exit === 0 ? "passed" : l.ended === "stopped" ? "stopped" : l.ended ? `ended: ${named(l.ended, 60)}` : `failed${l.exit === null ? "" : `, exit ${l.exit}`}`}, ${clocked(l.ms)}`); if ((o.all || l.exit !== 0) && l.output.trim() !== "") out.push(...indented(o.all ? l.output.trimEnd() : l.output.trimEnd().split("\n").slice(-6).join("\n"))); break;
      case "tool": if (wants(null)) put(l.at, "used", `${named(l.name, 80)}${l.failed ? "   refused, or it failed" : ""}`); break;
      case "reply": {
        if (!wants(null)) break; if (l.failed) { put(l.at, "broken", `off, after ${clocked(l.ms)}`); break; } if (l.quiet || (l.held && v.judge && !v.decided)) break;
        if ((l.thought ?? 0) >= 1000 || (o.all && l.think !== "")) put(l.at, "thought", `for ${clocked(l.thought ?? l.ms)}${l.think !== "" && !o.all ? "   --all shows what the model says about it" : ""}`); if (o.all && l.think !== "") out.push(...indented(`The model's own account, not checked:\n${l.think}`));
        if (l.text.trim() !== "") { if (o.all) { put(l.at, "says", ""); out.push(...indented(l.text)); } else { const t = l.text.trim().replace(/\s+/g, " "); put(l.at, "says", named(t, 100)); } } break;
      }
      case "word": { const w = v.words[l.entry]; if (wants(null) && w) put(l.at, w.by === "you" ? "you" : named(w.by, 8), `${named(w.text.replace(/\s+/g, " "), 300)}   read before reply ${l.n}`); break; }
      case "decided": if (wants(null) && v.decided) put(l.at, "decided", l.verdict === "approve" ? "it approves" : l.verdict === "objection" ? "it objects" : "it says neither yes nor no"); break;
      case "gap": if (wants(null)) put(l.at, "…", l.why === "long" ? "from here on only names, times and numbers: the step has written very much" : "what came before could not be written down, so it is missing here"); break;
      case "end": { if (!wants(null)) break; const n = [many(v.numbers.replies, "reply").replace("replys", "replies"), usd(v.numbers.usdAll), ...(v.tries.length > 1 ? [`${v.tries.length} tries`] : [])].join(", "); put(l.at, l.how === "done" ? "finished" : l.how, l.how === "done" ? n : l.how === "stopped" ? `by ${named(v.stoppedBy ?? (l.by ?? "").replace(/^human@/, ""), 80)}. ${n}` : `${named(l.why ?? "", 300)}   ${n}`); break; }
      default: break;
    }
    if (l.left && (l.k === "ran" || l.k === "change" || l.k === "reply")) { if (!JSON.stringify(l).includes(LEFT)) out.push(...indented("something in it is not shown here")); }
  }
  flush(); return out;
}
/** What it does just now, in one line. */
export function nowLine(v: StepView, now: number): string {
  const n = v.now; if (!n) return v.works ? "● works" : ""; const since = `for ${clocked(now - n.since)}`;
  if (n.does === "waits") return n.for === "person" ? "… waits for your yes to a command: kiln now" : n.for === "money" ? "… waits: the money of the feature is used up" : n.for === "host" ? `… waits for the model's host   ${since}${n.again !== undefined && n.again > now ? `, asks again in ${clocked(n.again - now)}` : ""}` : `… waits for its turn at the model   ${since}`;
  return n.does === "judges" ? `● judges    ${since}   its words come once it has decided` : n.does === "runs" ? `● runs      ${named(n.path ?? "", 120)}   ${since}` : n.does === "writes" ? `● writes    ${named(n.path ?? "", 120)}   ${n.words > 0 ? `${many(n.words, "word")}   ` : ""}${since}` : n.does === "says" ? `● says      ${named(n.tail.replace(/\s+/g, " ").slice(-90), 90)}   ${since}` : `● thinks    ${since}`;
}
/** What is used of its limits. From four fifths on a "!" stands before it. */
export function limitsLine(v: StepView): string {
  const l = v.limits, x = (what: string, u: { near: boolean } | null, text: string): string[] => (u ? [`${u.near ? "! " : ""}${what} ${text}`] : []);
  return [...x("replies", l.replies, `${l.replies?.used} of ${l.replies?.most}`), ...x("time of this reply", l.time?.near ? l.time : null, `${clocked(l.time?.used ?? 0)} of ${clocked(l.time?.most ?? 0)}`), ...x("length of this reply", l.tokens?.near ? l.tokens : null, `about ${l.tokens?.used} of ${l.tokens?.most} tokens`), ...x("money", l.money, `${usd(l.money?.used ?? 0)} of ${usd(l.money?.most ?? 0)}`)].join(" · ");
}
/** What stands below a step that is over. */
export function endOf(v: StepView, keepDays: number, o: TextAsked, others: number[]): string[] {
  const c = v.course; if (c.state === "gone") return [`The words of this step were kept until ${day(c.until!)}. Names, times and numbers stay: kiln feature trace ${v.feature} --step ${v.unit}`]; if (c.state === "none") return ["Nothing was written down about what this step did."];
  return [...(others.length > 0 ? [`Its other ${others.length === 1 ? "try" : "tries"}: ${others.map((u) => `kiln watch --step ${u}`).join(", ")}`] : []), ...(c.until !== null ? [`Its text is kept until ${day(c.until)}.${o.all ? "" : " --all shows every word."}`] : keepDays === 0 ? ["Its text is kept only while it runs."] : [])];
}
