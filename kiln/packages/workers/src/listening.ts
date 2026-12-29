// r69 (specs/054-a-live-view-into-each-step, research R1, R4): KILN listens to the reply that it asks for anyway, and writes down what comes. What must not be seen is taken out here, before a line exists, so that no reader has to remember it.
// Nothing here may change a request or end a step: whatever goes wrong costs a line.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { AssistantMessage, AssistantMessageEvent } from "@earendil-works/pi-ai";
import type { CourseLine, NoteCourse } from "#contracts/course.ts";
import { changedBetween } from "#contracts/course.ts";
import { gatekeeper, vaultOf } from "#record/config/restricted.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { LEFT_OUT, Sieve, sieved } from "#record/config/sieve.ts";
import { resolveInWorkspace } from "./tools.ts";

/** Written together, so that the disk is asked at most twice a second. */
const EVERY_MS = 500, SIGN_MS = 2000;
type Piece = { k: "think" | "text"; sieve: Sieve; wait: string } | { k: "file"; path: string; sieve: Sieve; wait: string; seen: number };
export interface Listening { n: number; note: NoteCourse; /** Its words are not written. */ quiet: boolean; workspace: string; /** Set when it is over: how long it thought. */ thought?: number }
/** Reads a stream to its end and gives its result, as the library does. Words that come are noted on the way. */
export async function listened(stream: AsyncIterable<AssistantMessageEvent> & { result(): Promise<AssistantMessage> }, o: Listening): Promise<AssistantMessage> {
  const pieces = new Map<number, Piece>(); let last: AssistantMessage | null = null, timer: ReturnType<typeof setTimeout> | null = null, noted = Date.now(), signed = false, thinks: number | null = null, thought: number | null = null;
  const note: NoteCourse = (l) => { noted = Date.now(); o.note(l); };
  /** That it lives, where there is nothing else to show: at most every two seconds, and once at the beginning. */
  const sign = (thinks: boolean): void => {
    if (signed && Date.now() - noted < SIGN_MS) return; signed = true; const c = last?.content.at(-1), a = c?.type === "toolCall" ? (c.arguments ?? {}) as Record<string, unknown> : {}, text = c?.type === "text" ? c.text : typeof a.content === "string" ? a.content : typeof a.new === "string" ? a.new : "";
    try { note({ k: "sign", n: o.n, does: thinks ? "thinks" : "writes", ...(typeof a.path === "string" && !inKnowledge(o.workspace, a.path) ? { path: a.path } : {}), ...(text !== "" ? { words: text.trim().split(/\s+/).length } : {}) }); } catch { /* a sign less */ }
  };
  const files = (): void => { // a file that is being written stands in the arguments of a call, as far as they can be read already
    for (const [i, c] of (last?.content ?? []).entries()) {
      if (c.type !== "toolCall" || (c.name !== "write-file" && c.name !== "edit-file")) continue; const a = (c.arguments ?? {}) as { path?: unknown; content?: unknown; new?: unknown }, text = c.name === "write-file" ? a.content : a.new; if (typeof a.path !== "string" || typeof text !== "string") continue;
      let p = pieces.get(i); if (!p) { if (inKnowledge(o.workspace, a.path)) continue; pieces.set(i, (p = { k: "file", path: a.path, sieve: new Sieve(), wait: "", seen: 0 })); } if (p.k !== "file") continue;
      p.wait += p.sieve.add(text.slice(p.seen)); p.seen = text.length;
    }
  };
  const flush = (all = false): void => { timer = null; if (o.quiet) return; try { files(); for (const p of pieces.values()) { if (all) p.wait += p.sieve.end(); if (p.wait === "") continue; const add = p.wait; p.wait = ""; note({ ...(p.k === "file" ? { k: p.k, path: p.path } : { k: p.k }), n: o.n, add, ...(p.sieve.left ? { left: true as const } : {}) } as CourseLine); } } catch { /* a line less */ } };
  const listen = async (): Promise<void> => {
    try {
      for await (const e of stream) {
        if ("partial" in e) last = e.partial; if (e.type.startsWith("thinking_")) thinks ??= Date.now(); else if (thinks !== null && /^(text|toolcall)_/.test(e.type)) thought ??= Date.now() - thinks;
        if (o.quiet) { if (/^(thinking|text|toolcall)_/.test(e.type)) sign(e.type.startsWith("thinking")); continue; }
        if (e.type === "text_delta" || e.type === "thinking_delta") { let p = pieces.get(e.contentIndex); if (!p) pieces.set(e.contentIndex, (p = { k: e.type === "text_delta" ? "text" : "think", sieve: new Sieve(), wait: "" })); p.wait += p.sieve.add(e.delta); }
        else if (e.type !== "toolcall_delta") { if (e.type === "thinking_start") { signed = false; sign(true); } continue; }
        timer ??= setTimeout(() => { flush(); sign(e.type === "thinking_delta"); }, EVERY_MS);
      }
    } catch { /* the result says what is wrong */ }
  };
  const heard = listen(); try { return await stream.result(); } finally { await heard; if (thinks !== null) o.thought = thought ?? Date.now() - thinks; if (timer) clearTimeout(timer); flush(true); }
}
/** What stands in a reply, as it may be seen. */
export function wordsOf(r: AssistantMessage): { think: string; text: string; left?: true } {
  const of = (k: "thinking" | "text"): string => r.content.flatMap((c) => (c.type === "thinking" && k === "thinking" ? [c.redacted ? "" : c.thinking] : c.type === "text" && k === "text" ? [c.text] : [])).filter(Boolean).join("\n\n"), think = sieved(of("thinking")), text = sieved(of("text"));
  return { think: think.text, text: text.text, ...(think.left || text.left ? { left: true } : {}) };
}

const place = (workspace: string, path: unknown): string | null => { try { return typeof path === "string" ? resolveInWorkspace(workspace, path) : null; } catch { return null; } };
/** A page of a knowledge base is looked at when it is whole. */
const inKnowledge = (workspace: string, path: string): boolean => { const abs = place(workspace, path); return abs === null || vaultOf(abs) !== null; };
export interface Called { id: string; name: string; arguments: Record<string, unknown>; result: string; isError: boolean }
/** What a file has before a tool changes it. */
export async function before(workspace: string, call: { name: string; arguments: Record<string, unknown> }): Promise<string | null> { if (call.name !== "write-file" && call.name !== "edit-file") return null; const abs = place(workspace, call.arguments.path); if (abs === null || !existsSync(abs)) return ""; return readFile(abs, "utf8").catch(() => ""); }

/** Whether a step has read something restricted, and what of its calls may be told. It is worked out from its calls, so it holds after a restart too. */
export class Discretion {
  private readonly looked = new Set<string>(); private readonly gate = gatekeeper(); quiet = false; private readonly workspace: string;
  constructor(workspace: string) { this.workspace = workspace; }
  private async closed(abs: string, text: string): Promise<boolean> { return vaultOf(abs) !== null && (await this.gate.seen(abs, text)) !== text; }
  /** The files that an answer of a search names. */
  private async named(c: Called): Promise<boolean> {
    const paths = new Set(c.result.split("\n").map((l) => (c.name === "find-in-files" ? /^(.+?):\d+: /.exec(l)?.[1] : l)).filter((p) => p !== undefined && p !== ""));
    for (const p of paths) { const abs = place(this.workspace, p); if (abs !== null && vaultOf(abs) !== null && (await this.closed(abs, await readFile(abs, "utf8").catch(() => "")))) return true; } return false;
  }
  async restricted(c: Called): Promise<boolean> {
    if (c.name === "find-in-files" || c.name === "list-files") return !c.isError && this.named(c);
    const abs = place(this.workspace, c.arguments.path); if (abs === null) return false; if (await this.closed(abs, "")) return true;
    return !c.isError && this.closed(abs, c.name === "read-file" ? c.result : await readFile(abs, "utf8").catch(() => ""));
  }
  /** Looks at the calls that it has not seen yet. */
  async look(calls: readonly Called[]): Promise<void> { for (const c of calls) { if (this.quiet || this.looked.has(c.id)) continue; this.looked.add(c.id); if (await this.restricted(c)) this.quiet = true; } }
}

const linesIn = (t: string): number => (t === "" ? 0 : t.split("\n").length - (t.endsWith("\n") ? 1 : 0));
/** The line for a call that is over. */
export async function told(d: Discretion, workspace: string, c: Called, was: string | null): Promise<CourseLine & { left?: true }> {
  const closed = await d.restricted(c); if (closed) d.quiet = true; await d.look([c]); const path = typeof c.arguments.path === "string" ? c.arguments.path : undefined;
  if (c.name === "read-file") return closed ? { k: "read", restricted: true } : { k: "read", path: path ?? "", ...(c.isError ? { failed: true as const } : { lines: linesIn(c.result) }) };
  if ((c.name === "find-in-files" || c.name === "list-files") && !c.isError) {
    const found = / and (\d+) more /.exec(c.result.split("\n").at(-1) ?? ""), none = c.name === "list-files" ? c.result === "no files" : /^".*" was not found$/s.test(c.result), n = none ? 0 : c.result.split("\n").length + (found ? Number(found[1]) - 1 : 0), words = c.name === "find-in-files" ? sieved(String(c.arguments.text ?? "").slice(0, 300)) : null;
    const files = c.name === "find-in-files" && !none ? [...new Set(c.result.split("\n").map((l) => /^(.+?):\d+: /.exec(l)?.[1]).filter((p) => p !== undefined))].slice(0, 30) : [];
    return d.quiet ? { k: "search", found: n, restricted: true } : { k: "search", ...(words ? { words: words.text } : {}), ...(path ? { in: path } : {}), found: n, ...(files.length > 0 ? { files } : {}), ...(words?.left ? { left: true as const } : {}) };
  }
  if ((c.name === "write-file" || c.name === "edit-file") && !c.isError) {
    const abs = place(workspace, path), x = changedBetween(was ?? "", abs === null ? "" : await readFile(abs, "utf8").catch(() => "")); if (closed) return { k: "change", lines: [], more: x.more, less: x.less, restricted: true }; if (d.quiet) return { k: "change", path: path ?? "", lines: [], more: x.more, less: x.less, restricted: true };
    let left = false; const lines = x.lines.map((l) => { if (!findSecretLike(l.text)) return l; left = true; return { ...l, text: LEFT_OUT }; }); return { k: "change", path: path ?? "", lines, more: x.more, less: x.less, ...(x.cut ? { cut: true as const } : {}), ...(left ? { left: true as const } : {}) };
  }
  return { k: "tool", name: c.name, failed: c.isError };
}
