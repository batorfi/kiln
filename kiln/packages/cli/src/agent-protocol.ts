// r44 T019 (FR-030, research R6): the Model Context Protocol over standard input and output, as another agent speaks it: one JSON message on each line. Written by hand, because KILN needs only a small part of it: tools that read. It knows the version of
// 2026-07-28, in which each request stands for itself, and the older ones, which begin with `initialize`. Nothing but messages is written to the output. What a message says is never repeated in an error but for the name of a method or tool.
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";

export const NEW = "2026-07-28", OLD = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const META = "io.modelcontextprotocol/", MOST_SIGNS = 1_000_000, MOST_AT_ONCE = 16;
export interface ToolSaid { text: string; data?: unknown; failed?: boolean }
export interface Tool { name: string; title: string; description: string; inputSchema: { type: "object"; properties: Record<string, object>; required?: string[]; additionalProperties: false } }
export interface Tools { name: string; version: string; instructions: string; list: Tool[]; /** What is wrong with the fields is said by the tool itself, as an answer that failed: the agent's model can put that right. */ call(tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<ToolSaid> }

class Wrong extends Error { readonly code: number; readonly data?: unknown; constructor(code: number, message: string, data?: unknown) { super(message); this.code = code; this.data = data; } }
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const short = (v: unknown): string => (typeof v === "string" ? v.replace(/[^\w./-]/g, "?").slice(0, 60) : "?");

/** Until the input ends or `signal` stops it. Lookups are answered while a question waits for a model. */
export async function serveTools(tools: Tools, input: Readable, output: Writable, signal?: AbortSignal): Promise<void> {
  const running = new Map<string | number, AbortController>(), all = new Set<Promise<void>>(); let older: string | null = null, over = false;
  const put = (m: object): void => { if (!over) output.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`); };
  const fail = (id: unknown, e: unknown): void => { const w = e instanceof Wrong ? e : new Wrong(-32603, "KILN could not do this"); put({ id: typeof id === "string" || typeof id === "number" ? id : null, error: { code: w.code, message: w.message, ...(w.data === undefined ? {} : { data: w.data }) } }); };

  const answer = async (method: string, params: Record<string, unknown>, stop: AbortSignal): Promise<object> => {
    if (method === "initialize") { const asked = params.protocolVersion; older = typeof asked === "string" && OLD.includes(asked) ? asked : OLD[0]!; return { protocolVersion: older, capabilities: { tools: {} }, serverInfo: { name: tools.name, version: tools.version }, instructions: tools.instructions }; }
    const meta = params._meta, version = isObject(meta) ? meta[`${META}protocolVersion`] : undefined, modern = version !== undefined || older === null;
    if (modern) {
      if (typeof version !== "string" || !isObject((meta as Record<string, unknown>)[`${META}clientCapabilities`])) throw new Wrong(-32602, "The request does not say its protocol version and what the client can do");
      if (version !== NEW) throw new Wrong(-32022, "Unsupported protocol version", { supported: [NEW], requested: short(version) });
    }
    const whole = (r: object): object => (modern ? { resultType: "complete", ...r, _meta: { [`${META}serverInfo`]: { name: tools.name, version: tools.version } } } : r), kept = modern ? { ttlMs: 3_600_000, cacheScope: "public" } : {};
    if (method === "server/discover" && modern) return whole({ supportedVersions: [NEW], capabilities: { tools: {} }, instructions: tools.instructions, ...kept });
    if (method === "ping" && !modern) return {};
    if (method === "tools/list") return whole({ tools: tools.list.map((t) => ({ ...t, annotations: { readOnlyHint: true, openWorldHint: false } })), ...kept });
    if (method === "tools/call") {
      if (typeof params.name !== "string" || (params.arguments !== undefined && !isObject(params.arguments))) throw new Wrong(-32602, "A call has the name of a tool, and its fields as an object");
      if (!tools.list.some((t) => t.name === params.name)) throw new Wrong(-32602, `Unknown tool: ${short(params.name)}`);
      const r = await tools.call(params.name, (params.arguments as Record<string, unknown>) ?? {}, stop);
      return whole({ content: [{ type: "text", text: r.text }], ...(r.data === undefined ? {} : { structuredContent: r.data }), ...(r.failed ? { isError: true } : {}) });
    }
    throw new Wrong(-32601, `Unknown method: ${short(method)}`);
  };

  const take = (line: string): void => {
    if (line.trim() === "") return; if (line.length > MOST_SIGNS) return fail(null, new Wrong(-32600, "The message is too long"));
    let m: unknown; try { m = JSON.parse(line); } catch { return fail(null, new Wrong(-32700, "This is not JSON")); }
    if (!isObject(m) || m.jsonrpc !== "2.0" || typeof m.method !== "string" || (m.params !== undefined && !isObject(m.params))) { if (isObject(m) && m.method === undefined && ("result" in m || "error" in m)) return; return fail(isObject(m) ? m.id : null, new Wrong(-32600, "This is not a request")); } // KILN asks the client nothing, so an answer from it belongs to nothing
    const params = (m.params as Record<string, unknown>) ?? {}, id = m.id, method = m.method;
    if (id === undefined) { if (method === "notifications/cancelled") running.get(params.requestId as string)?.abort(); return; }
    if (typeof id !== "string" && typeof id !== "number") return fail(null, new Wrong(-32600, "A request has a number or a text as its id"));
    if (running.has(id)) return fail(id, new Wrong(-32600, "Another request with this id is still being answered")); if (running.size >= MOST_AT_ONCE) return fail(id, new Wrong(-32603, "Too many requests at once"));
    const stop = new AbortController(); running.set(id, stop);
    const work = answer(method, params, stop.signal).then((result) => { if (!stop.signal.aborted) put({ id, result }); }, (e) => { if (!stop.signal.aborted) fail(id, e); }).finally(() => { running.delete(id); all.delete(work); }); all.add(work);
  };

  const lines = createInterface({ input, crlfDelay: Infinity }), end = (): void => lines.close(); signal?.addEventListener("abort", end, { once: true }); if (signal?.aborted) end();
  output.on("error", end); // the client has gone
  await new Promise<void>((done) => { lines.on("line", take); lines.on("close", done); });
  signal?.removeEventListener("abort", end); if (signal?.aborted) over = true;
  // what is quick is still answered; a question that waits for a model is stopped, and clears up after itself
  if (!over) await Promise.race([Promise.allSettled([...all]), new Promise((r) => setTimeout(r, 300).unref())]);
  over = true; for (const c of running.values()) c.abort(); await Promise.race([Promise.allSettled([...all]), new Promise((r) => setTimeout(r, 5000).unref())]);
}
