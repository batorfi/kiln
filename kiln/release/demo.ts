// r32 T023 (FR-016, FR-019, research R8): makes the demo. An invented person sets up a tea shop, and one feature goes through all twelve gates with played models. What stood at each gate is written down while it stands there; the record is the one that KILN itself kept.
// The clock of the walk is moved on (`clock.mjs`), so that a minute of played work tells a morning. Everything else is as KILN did it.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, hostname, userInfo } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { readRecord, fromReader } from "#durable/record/read.ts";
import { DEMO_FACTORY, DEMO_HOST, DRAWINGS, STORY, type DemoGate, type DemoRound, type Story } from "#server/door/demo.ts";
import { featureRecord, featuresOf, withReader } from "#server/records.ts";
import { SECRET_HEADER } from "#server/http.ts";
import { wrongIn } from "./look.ts";
import { DECISIONS, ROADMAP } from "./story/words.ts";
import { tgz, type Packed } from "./tar.ts";
import { room, setUp, walk } from "./walk.ts";

/** A folder that exists on every Mac and names nobody. The record holds the places where the work was done, so the demo is made there. */
export const DEMO_ROOT = "/Users/Shared/kiln-demo";
const BEGIN = Date.parse("2026-12-28T07:40:00Z"), STEP_MS = 21_000, MINUTE = 60_000;
/** How long Mara reads before each decision, in minutes. The first is the Roadmap gate. */
const READS = [4, 4, 3, 1, 4, 5, 2, 3, 2, 5, 3, 1, 3, 1, 2];
const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;

interface Taken { gate: string; gateId: string; read: any; doc: any; at: number }
const lastWord = (c: any): string | null => (typeof c?.says === "string" && c.says !== "" ? `${c.says[0].toUpperCase()}${c.says.slice(1)}` : null);
function roundOf(t: Taken, d: (typeof DECISIONS)[number] | null, drawn: Map<string, string>): DemoRound {
  const files = ((t.doc?.files ?? []) as any[]).map((f) => ({ name: String(f.name), rows: (f.rows as any[]).map((r) => ({ id: r.id ?? null, title: r.title ?? "", level: r.level ?? 3, kind: r.kind, blocks: r.blocks ?? [] })) })), rows = files.flatMap((f) => f.rows);
  const five = ((t.read.parts as any[]).find((p) => p.n === 5)?.blocks ?? []) as any[], judge = t.read.objections?.judge, found = five.findIndex((b) => b.kind === "say" && b.strong), says = found >= 0 && five[found + 1]?.kind === "say" ? String(five[found + 1].text) : null;
  const asked = ((t.doc?.files ?? []) as any[]).flatMap((f) => (f.rows as any[]).filter((r) => r.kind === "question" && r.question)).map((r) => r.question as { asks: string; options: string[]; answer: string | null });
  const answers = (d?.answers ?? []).map((a, i) => { const q = asked.filter((x) => x.answer === null)[i]; return q ? { asks: q.asks, answer: /^[a-z]$/.test(a) ? q.options[a.charCodeAt(0) - 97] ?? a : a } : null; }).filter((x) => x !== null);
  const comments = (d?.comments ?? []).map(([on, text]) => { if (!rows.some((r) => r.id === on)) throw new Error(`the document has no part ${on}`); return { on, text }; });
  const code = t.read.code, run = code?.runs?.at(-1), passed = /^\S* ?pass (\d+)$/m.exec(run?.output ?? "")?.[1], tasks = t.read.progress?.all, facts: string[] = [];
  if (t.gate === "gate0") facts.push(...ROADMAP.map((f) => `${f.title}: ${f.reason}`));
  if (tasks) facts.push(`${many(tasks, "task")}, each with a commit of its own`, `KILN may run one command: ${t.read.safe?.suggested?.commands?.[0]?.text ?? "node --test tests/"}`);
  if (code) { facts.push(`${many(code.files.length, "file")} changed, in ${many(code.commits.length, "commit")}`); if (run) facts.push(`${run.text}: ${run.ok ? "all tests passed" : "it failed"}`); }
  if (t.gate === "7-verification") facts.push(`${code.requirements.length} of ${code.requirements.length} requirements have a test that shows them`, ...(d?.looked ? ["One success criterion is for a person. Mara showed the page to two guests, and it was met."] : []));
  if (t.read.merge) facts.push(`To ${t.read.merge.host?.name ?? "the main branch"}`, `Title: ${t.read.merge.title}`, `${many(t.read.merge.commits.length, "commit")} on the branch ${t.read.merge.branch}`);
  const wanted = rows.filter((r) => /^FR-\d+$/.test(r.id ?? "")).length; if (t.gate === "3-spec") facts.push(`${many(wanted, "requirement")}, and each one can be tested`); if (t.gate === "4-plan") facts.push(many(rows.filter((r) => r.kind === "task").length, "task"));
  const pictures = ((t.doc?.drawings ?? []) as any[]).map((x) => ({ name: String(x.name).split("/").at(-1)!, title: String(x.title) })); for (const p of pictures) if (!drawn.has(p.name)) throw new Error(`the drawing ${p.name} was not kept`);
  return { round: t.read.round, question: t.read.question, files, drawings: pictures, judge: says !== null && typeof judge === "string" && judge !== "judge" ? { who: judge, says } : null,
    objections: ((t.read.objections?.open ?? []) as any[]).map((o) => ({ title: o.title, text: o.text ?? "", answer: null })), answers, comments, note: d?.note ?? null, move: d?.move === "revise" ? "sent back" : "approved", at: t.at, facts };
}
/** One line for the list. It is worked out from what happened, and nobody writes it. */
function saysOf(key: string, rounds: readonly DemoRound[], o: { limit: number; request: number | null }): string {
  const last = rounds.at(-1)!, objections = rounds.reduce((n, r) => n + r.objections.length, 0), comments = rounds.reduce((n, r) => n + r.comments.length, 0), answers = rounds.reduce((n, r) => n + r.answers.length, 0), who = key === "2-architecture" ? "The critic" : "The reviewer";
  if (key === "gate0") return `Which feature first? ${ROADMAP.length === 3 ? "Three" : ROADMAP.length} were proposed.`; if (key === "5-checkpoint") return `From a safe point, limit $${o.limit.toFixed(2)}`; if (key === "9-pr") return o.request === null ? "Merged" : `Merged as pull request ${o.request}`;
  if (objections > 0) return `${who} had ${many(objections, "objection")}. ${objections === 1 ? "It was" : "They were"} repaired.`; if (comments > 0) return `Approved after ${many(comments, "comment")}`; if (answers > 0) return `Approved, with ${many(answers, "answer")}`; if (last.drawings.length > 0) return `Approved with ${many(last.drawings.length, "screen")}`;
  if (key === "4-plan") return last.facts.at(-1)!; if (key === "6-review") return "No objection"; if (key === "7-verification") return last.facts.find((f) => /requirements/.test(f))!.replace(/ have .*/, " met"); if (key === "8-docs") return "What readers need is up to date"; return "Approved";
}
export interface DemoHow { program: readonly string[]; agents: string; root?: string; out: string; said?: (line: string) => void }
export async function makeDemo(h: DemoHow): Promise<{ bytes: number; files: number; story: Story }> {
  const root = h.root ?? DEMO_ROOT, said = h.said ?? (() => {}); if (existsSync(root)) throw new Error(`${root} is there already. Look at it, and remove it if it may go`); mkdirSync(root, { recursive: true });
  try {
    const clock = join(root, "clock"); let ahead = BEGIN - Date.now(); const set = (ms: number): void => { ahead += ms; writeFileSync(`${clock}.new`, String(ahead)); renameSync(`${clock}.new`, clock); }; set(0);
    const r = await room(root, h.program, h.agents, { env: { KILN_PLAYED_CLOCK: clock, NODE_OPTIONS: `--import ${pathToFileURL(join(import.meta.dirname, "clock.mjs")).href}` }, asked: () => set(STEP_MS) }), store = join(r.home, "kiln", DEMO_FACTORY), host = join(r.home, "kiln", DEMO_HOST);
    const ask = async (path: string): Promise<Response> => { const at = JSON.parse(readFileSync(join(store, "front-door.json"), "utf8")) as { port: number; secret: string }; return fetch(`http://127.0.0.1:${at.port}/f/tea-shop/api${path}`, { headers: { [SECRET_HEADER]: at.secret } }); };
    const taken: Taken[] = [], drawn = new Map<string, string>();
    try {
      await setUp(r); said("set up"); await r.owner();
      await walk(r, async (gate, n) => {
        const id = (JSON.parse(await r.must("now", "--json")) as { factories: { features: { gate: { gateId: string } | null }[] }[] }).factories[0]!.features.find((f) => f.gate)!.gate!.gateId, q = encodeURIComponent(id), read = await ask(`/gate/read?id=${q}`), doc = await ask(`/gate/document?id=${q}`); if (!read.ok) throw new Error(`the gate ${gate} cannot be read: ${read.status}`);
        const body = doc.ok ? await doc.json() as any : null; if (!doc.ok) await doc.body?.cancel();
        for (const d of (body?.drawings ?? []) as { name: string; digest: string }[]) { const x = await ask(`/gate/drawing?${new URLSearchParams({ id, name: d.name, digest: d.digest })}`); if (!x.ok) throw new Error(`the drawing ${d.name} cannot be read: ${x.status}`); drawn.set(d.name.split("/").at(-1)!, await x.text()); }
        set(READS[n]! * MINUTE); taken.push({ gate, gateId: id, read: await read.json(), doc: body, at: Date.now() + ahead }); said(`${n + 1} of ${DECISIONS.length + 1}: ${gate}`);
      });
    } finally { await r.close(); }
    const done = (await featuresOf(store)).find((f) => f.outcome === "merged"); if (!done) throw new Error("no feature was merged"); const rec = (await featureRecord({ store, feature: done.feature, factory: "tea-shop", hostDir: host, running: false }))!;
    let request: number | null = null; await withReader(store, async (x) => { for await (const e of readRecord(fromReader(x))) if (e.type === "request.opened") { const n = Number(/(\d+)$/.exec(String((e.data as { url?: string; number?: number }).number ?? (e.data as { url?: string }).url ?? ""))?.[1]); request = Number.isInteger(n) ? n : null; } });
    const limit = Number(taken[0]!.read.settings.begins.limitUsd), rounds = taken.map((t, i) => ({ t, r: roundOf(t, i === 0 ? null : DECISIONS[i - 1]!, drawn) })), gates: DemoGate[] = [];
    // what the writer did about an objection is told in the next round
    for (const [i, { t, r: x }] of rounds.entries()) for (const [n, o] of x.objections.entries()) { const next = rounds[i + 1]?.t; o.answer = lastWord(((next?.read.objections?.done ?? []) as any[]).filter((y) => y.gate === t.read.gate)[n]?.answer ?? (t.read.objections.open as any[])[n].answer); }
    for (const { t, r: x } of rounds) { let g = gates.find((y) => y.key === t.gate); if (!g) gates.push(g = { key: t.gate, name: t.gate === "gate0" ? "Roadmap" : t.read.gate, says: "", at: 0, rounds: [] }); g.rounds.push(x); g.at = x.at; }
    for (const g of gates) g.says = saysOf(g.key, g.rounds, { limit, request });
    const built = rounds.findLast((x) => x.t.read.code)!.t.read.code, j = rec.journey!, story: Story = { form: 1, factory: "tea-shop", feature: done.feature, name: done.name, person: "Mara", gates,
      numbers: { from: j.from, to: j.to, person: j.whole.waited, usd: rec.usd, tokens: rec.requests.reduce((n, q) => n + q.tokens, 0), limit, files: built.files.length, tests: (String(built.runs.at(-1)?.output ?? "").match(/^✔ /gm) ?? []).length } };
    // only what the pages read of a workshop: the record, the courses of the steps and what models were asked. The settings and what KILN saw of this machine stay behind
    const files: Packed[] = [], take = (from: string, to: string): void => { files.push({ path: `demo/${to}`, data: readFileSync(from) }); }, all = (from: string, to: string): void => { for (const e of existsSync(from) ? readdirSync(from, { recursive: true, withFileTypes: true }) : []) if (e.isFile()) take(join(e.parentPath, e.name), `${to}/${relative(from, join(e.parentPath, e.name)).split(sep).join("/")}`); };
    if (existsSync(join(store, "factory.sqlite-wal"))) throw new Error("the record was not closed"); take(join(store, "factory.sqlite"), `${DEMO_FACTORY}/factory.sqlite`); all(join(store, "archive"), `${DEMO_FACTORY}/archive`); all(join(host, "courses"), `${DEMO_HOST}/courses`); all(join(host, "traces"), `${DEMO_HOST}/traces`); take(join(host, "events.jsonl"), `${DEMO_HOST}/events.jsonl`);
    for (const [name, text] of drawn) files.push({ path: `demo/${DRAWINGS}/${name}`, data: Buffer.from(text) }); files.push({ path: `demo/${STORY}`, data: Buffer.from(`${JSON.stringify(story)}\n`) });
    const bad = leaksIn(files, root); if (bad.length > 0) throw new Error(`this may not go out:\n${bad.slice(0, 30).map((b) => `  ${b}`).join("\n")}`);
    const data = tgz(files, Math.floor(BEGIN / 1000)); mkdirSync(dirname(h.out), { recursive: true }); writeFileSync(`${h.out}.new`, data); renameSync(`${h.out}.new`, h.out); return { bytes: data.length, files: files.length, story };
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
/** FR-019. `root`: where it was made, which may stand in it when it names nobody. */
export function leaksIn(files: readonly Packed[], root = DEMO_ROOT): string[] {
  const own = [homedir(), hostname(), userInfo().username]; return files.flatMap((f) => { const text = f.data.toString("latin1").replaceAll(`${root}/home`, "(its home)").replaceAll(root, "(where it was made)").replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g, "(number)"); return own.some((w) => w.length > 3 && text.includes(w)) ? [`${f.path}: the name of this machine or account`] : f.path.endsWith(".sqlite") || f.path.endsWith(".kiln-archive") ? folders(text).map((w) => `${f.path}: ${w}`) : wrongIn(f.path, text).map((w) => `${f.path}:${w.line}: ${w.what}`); });
}
const folders = (text: string): string[] => (/\/(?:Users|home)\/(?!Shared)[A-Za-z0-9]|\/private\/(?:tmp|var\/folders)\/\w/.test(text) ? ["a folder of a machine"] : []);
