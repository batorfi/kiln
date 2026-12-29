// r69 T002: a played model that gives its reply piece by piece, as the library does.
import { createAssistantMessageEventStream, type AssistantMessage } from "@earendil-works/pi-ai";

export type Said = { think?: string; text?: string; call?: { id: string; name: string; arguments: Record<string, unknown> } };
export const replyOf = (said: Said[], over: Partial<AssistantMessage> = {}): AssistantMessage => ({ role: "assistant", api: "openai-completions", provider: "kiln-ollama", model: "fake-model", timestamp: Date.now(), stopReason: said.some((s) => s.call) ? "toolUse" : "stop",
  content: said.map((s) => (s.call ? { type: "toolCall" as const, ...s.call } : s.think !== undefined ? { type: "thinking" as const, thinking: s.think } : { type: "text" as const, text: s.text ?? "" })), usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, totalTokens: 15, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, ...over });
/** `size`: how many letters come at once. `ms`: how long it waits between them. */
export function inPieces(said: Said[], o: { size?: number; ms?: number; signal?: AbortSignal; over?: Partial<AssistantMessage> } = {}): ReturnType<typeof createAssistantMessageEventStream> {
  const s = createAssistantMessageEventStream(), whole = replyOf(said, o.over), size = o.size ?? 7, wait = (): Promise<void> => new Promise((r) => (o.ms ? setTimeout(r, o.ms) : setImmediate(r))), now = replyOf([], o.over);
  void (async () => {
    s.push({ type: "start", partial: now });
    for (const [i, x] of said.entries()) {
      const all = x.call ? JSON.stringify(x.call.arguments) : x.think ?? x.text ?? "", kind = x.call ? "toolcall" : x.think !== undefined ? "thinking" : "text"; now.content[i] = x.call ? { type: "toolCall", id: x.call.id, name: x.call.name, arguments: {} } : x.think !== undefined ? { type: "thinking", thinking: "" } : { type: "text", text: "" }; s.push({ type: `${kind}_start`, contentIndex: i, partial: now } as never);
      for (let at = 0; at < all.length; at += size) {
        await wait(); if (o.signal?.aborted) { const error = { ...now, stopReason: "aborted" as const, errorMessage: "aborted" }; s.push({ type: "error", reason: "aborted", error }); s.end(error); return; }
        const c = now.content[i]!, upTo = all.slice(0, at + size); if (c.type === "toolCall") { const v = x.call!.arguments, keys = Object.keys(v); let left = upTo.length; const part: Record<string, unknown> = {}; for (const k of keys) { const t = String(v[k]); if (left <= 0) break; part[k] = left >= t.length + k.length ? v[k] : t.slice(0, Math.max(0, left - k.length)); left -= t.length + k.length; } c.arguments = part; } else if (c.type === "thinking") c.thinking = upTo; else if (c.type === "text") c.text = upTo;
        s.push({ type: `${kind}_delta`, contentIndex: i, delta: all.slice(at, at + size), partial: now } as never);
      }
    }
    s.push({ type: "done", reason: whole.stopReason as "stop", message: whole }); s.end(whole);
  })();
  return s;
}
