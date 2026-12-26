// r36 T033 to T035 (FR-050 to FR-052, research R10, R11): the traces of a factory, sent to a program on this machine, in the form that such programs read (OTLP 1.12.0 over HTTP, as JSON). Off until a person turns it on.
// It reads behind the record, with a place of its own in it: a program that is slow, gone or refuses delays no step, and what it missed is sent when it answers again. A part is sent when the gate that it stands under is over, so that nothing arrives before what it belongs to is certain.
// Only 127.0.0.1 and ::1 are ever called, by number, and an answer that points elsewhere is not followed.
import { request } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eventsSince, featureRecord, hasRecord, headSeq } from "../records.ts";
import { put, traceSettings, type Host, type TraceSettings } from "./trace-settings.ts";
import { toolsOf, tracesDir } from "./tools-file.ts";
import { partsOf, traceOf, type Flat, type Trace, type TraceGate, type TraceRequest, type TraceStep, type TraceTool } from "./trace.ts";

const MOST_SPANS = 500, MOST_ANSWER = 64 * 1024, WAIT_MS = 10_000, SOON = 5_000, LATE = 5 * 60_000, AGAIN = new Set([408, 429, 502, 503, 504]);
const PLACES: Record<string, string> = { "on this machine": "this-machine", "on your own network": "own-network", elsewhere: "elsewhere" };

// ── the form ──
type Value = { stringValue: string } | { intValue: string } | { doubleValue: number } | { boolValue: boolean };
const text = (s: string): Value => ({ stringValue: s }), whole = (n: number): Value => ({ intValue: String(Math.round(n)) }), nanos = (ms: number): string => `${Math.max(0, Math.round(ms))}000000`;
/** A step by the kind of its work and its gate. One that KILN has no words for is only "works": its label could hold anything. */
const stepName = (s: TraceStep): string => (s.name.startsWith("works on: ") ? "works" : s.name);
/** What is said of a part. This list is all that ever leaves: a name, times, and what stands here. No person, no path, no text. */
function said(p: Flat): { name: string; more: [string, Value][]; failed: boolean } {
  switch (p.kind) {
    case "feature": return { name: (p.of as Trace).feature, more: [], failed: false };
    case "gate": { const g = p.of as TraceGate; return { name: `${g.name}, round ${g.round}`, more: [["kiln.round", whole(g.round)], ["kiln.worked_ms", whole(g.worked)], ...(g.waited === null ? [] : [["kiln.waited_ms", whole(g.waited)] as [string, Value]])], failed: false }; }
    case "step": { const s = p.of as TraceStep; return { name: stepName(s), more: [["kiln.worked_ms", whole(s.worked)], ...(s.role ? [["kiln.role", text(s.role)] as [string, Value]] : []), ...(s.model ? [["gen_ai.request.model", text(s.model)] as [string, Value]] : [])], failed: s.state === "failed" }; }
    case "request": { const q = p.of as TraceRequest; return { name: `${q.role}, ${q.model}`, more: [["kiln.role", text(q.role)], ["kiln.place", text(PLACES[q.where] ?? "not-known")], ["gen_ai.response.model", text(q.model)], ["gen_ai.usage.input_tokens", whole(q.asked)], ["gen_ai.usage.output_tokens", whole(q.answered)], ["kiln.cost_usd", { doubleValue: q.usd }]], failed: false }; }
    case "tool": { const u = p.of as TraceTool; return { name: u.tool, more: [], failed: u.failed }; }
  }
}
/** The parts of one factory as one message. Numbers of traces are hexadecimal, times are nanoseconds as text, kinds and states are numbers. */
export function messageOf(factory: string, parts: readonly { trace: Trace; part: Flat }[]): object {
  return { resourceSpans: [{ resource: { attributes: [{ key: "service.name", value: text("kiln") }, { key: "kiln.factory", value: text(factory) }] }, scopeSpans: [{ scope: { name: "kiln" }, spans: parts.map(({ trace, part: p }) => {
    const s = said(p); return { traceId: trace.number, spanId: p.id, ...(p.parent === null ? {} : { parentSpanId: p.parent }), name: s.name, kind: p.kind === "request" ? 3 : 1, startTimeUnixNano: nanos(p.from), endTimeUnixNano: nanos(Math.max(p.from, p.to!)), attributes: [{ key: "kiln.kind", value: text(p.kind) }, ...s.more.map(([key, value]) => ({ key, value }))], ...(s.failed ? { status: { code: 2 } } : {}) };
  }) }] }] };
}

// ── the way ──
export type Answer = { ok: true; refused: number } | { ok: false; again: boolean; why: string; /** The program asked for so long a pause. */ pause?: number };
/** Never throws, and never waits longer than it is told to. */
export function send(host: Host, port: number, body: string, wait = WAIT_MS): Promise<Answer> {
  if (host !== "127.0.0.1" && host !== "::1") return Promise.resolve({ ok: false, again: false, why: "it is not on this machine" });
  return new Promise((done) => {
    let over = false; const end = (a: Answer): void => { if (over) return; over = true; clearTimeout(timer); done(a); req.destroy(); };
    const req = request({ host, port, method: "POST", path: "/v1/traces", agent: false, headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } }, (res) => {
      const code = res.statusCode ?? 0; let answer = "", size = 0; res.setEncoding("utf8"); res.on("data", (c: string) => { size += c.length; if (size <= MOST_ANSWER) answer += c; else finish(); }); res.on("end", () => finish()); res.on("error", () => finish()); res.on("aborted", () => finish());
      const finish = (): void => {
        if (code >= 200 && code < 300) { let refused = 0; try { const n = Number(JSON.parse(answer)?.partialSuccess?.rejectedSpans ?? 0); if (Number.isSafeInteger(n) && n > 0) refused = n; } catch { /* taken, and nothing said about it */ } end({ ok: true, refused }); return; }
        const after = Number(res.headers["retry-after"]); end({ ok: false, again: AGAIN.has(code), why: code >= 300 && code < 400 ? "it points to another address, and KILN does not follow" : `it answers with ${code}`, ...(Number.isFinite(after) && after > 0 ? { pause: Math.min(after * 1000, 3_600_000) } : {}) });
      };
    });
    const timer = setTimeout(() => end({ ok: false, again: true, why: "it does not answer in time" }), wait);
    req.on("error", () => end({ ok: false, again: true, why: "nothing answers" })); req.end(body);
  });
}

// ── how far it came ──
export interface Sending { /** All up to this entry is sent, or was refused for good. */ to: number; /** When something arrived last. */ last: number | null; failing: { since: number; why: string } | null; /** Parts that the program did not take, and why at last. They are not sent again. */ refused: number; why: string | null }
const stateFile = (hostDir: string, factory: string): string => join(tracesDir(hostDir, factory), "sent.json");
export function sendingOf(hostDir: string, factory: string, s: TraceSettings = traceSettings(hostDir, factory)): Sending {
  let x: Partial<Sending> = {}; try { x = JSON.parse(readFileSync(stateFile(hostDir, factory), "utf8")) ?? {}; } catch { /* nothing was sent yet */ }
  const mine = Number.isSafeInteger(x.to) && x.to! >= s.from, f = x.failing; // what was before it was turned on this time is over
  return { to: mine ? x.to! : s.from, last: Number.isSafeInteger(x.last) ? x.last! : null, failing: mine && f && Number.isSafeInteger(f.since) && typeof f.why === "string" ? { since: f.since, why: f.why } : null, refused: mine && Number.isSafeInteger(x.refused) ? x.refused! : 0, why: mine && typeof x.why === "string" ? x.why : null };
}

export interface Place { own: string; store: string }
/** Entries after which a part can be over. */
const ENDS = /^(gate\.(settled|withdrawn)|unit\.(settled|failed|aborted)|walk\.)/;
/** Everything of this factory that was over after one entry and up to another, those first that were over first. */
export async function due(hostDir: string, f: Place, after: number, now: number): Promise<{ parts: { trace: Trace; part: Flat }[]; head: number }> {
  const { events, last } = await eventsSince(f.store, { seq: after }), names = new Set<string>(), parts: { trace: Trace; part: Flat }[] = []; for (const e of events) if (ENDS.test(e.type) && e.correlation?.startsWith("run:")) names.add(e.correlation.slice(4));
  for (const feature of names) { const r = await featureRecord({ store: f.store, feature, factory: f.own, hostDir, now }); if (!r) continue; const trace = traceOf(r, toolsOf(hostDir, f.own, feature, now), f.own, now); for (const part of partsOf(trace)) if (part.closed !== null && part.to !== null && part.closed > after && part.closed <= last) parts.push({ trace, part }); }
  return { parts: parts.sort((a, b) => a.part.closed! - b.part.closed!), head: last };
}

export class Exporter {
  private readonly o: { hostDir: string; factories: () => Place[]; now?: () => number; wait?: number; /** Something is other than it was: Health says so. */ changed?: () => void };
  private readonly next = new Map<string, { at: number; tries: number }>(); private readonly busy = new Map<string, Promise<void>>(); private timer: ReturnType<typeof setTimeout> | null = null; private over = false;
  constructor(o: Exporter["o"]) { this.o = o; }
  private now(): number { return (this.o.now ?? Date.now)(); }

  /** Looks every few seconds. It keeps no process alive, and two looks never overlap. */
  start(every = SOON): this { const go = (): void => { this.timer = setTimeout(() => { void this.tick().finally(() => { if (!this.over) go(); }); }, every); this.timer.unref(); }; go(); return this; }
  stop(): void { this.over = true; if (this.timer) clearTimeout(this.timer); }
  /** Each factory for itself: one whose program does not answer holds up no other. */
  async tick(): Promise<void> { let all: Place[] = []; try { all = this.o.factories(); } catch { /* the list cannot be read now */ } await Promise.all(all.map((f) => { const n = this.next.get(f.own); return n && n.at > this.now() ? undefined : this.sendNow(f); })); }
  /** Sends what is due, now. Never throws. */
  sendNow(f: Place): Promise<void> { const b = this.busy.get(f.own); if (b) return b; const p = this.go(f).catch(() => { this.later(f.own); }).finally(() => this.busy.delete(f.own)); this.busy.set(f.own, p); return p; }
  private later(own: string, pause?: number): void { const tries = (this.next.get(own)?.tries ?? 0) + 1, most = Math.min(LATE, SOON * 2 ** Math.min(tries, 10)); this.next.set(own, { tries, at: this.now() + (pause ?? most / 2 + Math.random() * (most / 2)) }); }

  private async go(f: Place): Promise<void> {
    const first = traceSettings(this.o.hostDir, f.own); if (!first.on || !hasRecord(f.store)) { this.next.delete(f.own); return; }
    let at = sendingOf(this.o.hostDir, f.own, first); const head = await headSeq(f.store), keep = (x: Partial<Sending>): void => { const was = JSON.stringify([at.failing, at.refused]); at = { ...at, ...x }; put(stateFile(this.o.hostDir, f.own), at); if (JSON.stringify([at.failing, at.refused]) !== was) this.o.changed?.(); };
    if (at.to > head) keep({ to: head }); if (at.to === head) return; // a record that was put in place of another
    const d = await due(this.o.hostDir, f, at.to, this.now());
    for (let i = 0; i < d.parts.length; i += MOST_SPANS) {
      const s = traceSettings(this.o.hostDir, f.own); if (!s.on || this.over || s.at !== first.at) return; // turned off, or changed, in the meantime
      const some = d.parts.slice(i, i + MOST_SPANS), after = d.parts[i + MOST_SPANS], a = await send(s.host, s.port, JSON.stringify(messageOf(f.own, some)), this.o.wait);
      if (!a.ok && a.again) { this.later(f.own, a.pause); if (this.over || traceSettings(this.o.hostDir, f.own).at !== first.at) return; keep({ failing: { since: at.failing?.since ?? this.now(), why: a.why } }); return; }
      const to = after ? Math.max(at.to, Math.min(some.at(-1)!.part.closed!, after.part.closed! - 1)) : d.head; this.next.delete(f.own); // what shares an entry with a part that is still to come is sent again if this ends here: the same number is the same part
      if (a.ok) keep({ to, last: this.now(), failing: null, ...(a.refused > 0 ? { refused: at.refused + a.refused, why: "it did not take all of them" } : {}) }); else keep({ to, failing: null, refused: at.refused + some.length, why: a.why });
    }
    if (d.parts.length === 0) keep({ to: d.head });
  }
}

/** The words of a person for where it listens: a port, or an address of this machine. Null: it is elsewhere, or not an address. `localhost` is taken as the number that it stands for, so that no list of names decides where it goes. */
export function addressSaid(said: string): { host: Host; port: number } | null {
  const m = /^(?:http:\/\/)?(?:(127\.0\.0\.1|localhost|\[::1\]):)?(\d{1,5})(?:\/(?:v1\/traces\/?)?)?$/i.exec(said.trim()); if (!m) return null; const port = Number(m[2]);
  return port >= 1 && port <= 65_535 ? { host: m[1] === "[::1]" ? "::1" : "127.0.0.1", port } : null;
}
export const addressOf = (s: { host: Host; port: number }): string => `${s.host === "::1" ? "[::1]" : s.host}:${s.port}`;
