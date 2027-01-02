// r32 (FR-030, FR-019): an Ollama that is played, for the trial of a package and for the demo. KILN talks to it as to the real one, and the words are written beforehand. It listens on this machine only.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

/** What a role does in one step: it writes files, or it calls another tool, or it says something, which ends its turn. */
export type Step = { files: Record<string, string> } | { call: string; with: object } | { say: string };
export interface Heard { role: string; /** The first text that the role was given. */ brief: string; /** How often this role was asked before, about something else. */ before: number; tools: string[] }
export type Script = (h: Heard) => readonly Step[];
export interface PlayedOllama { port: number; heard: Heard[]; /** A folder for PATH, with a program `ollama` that lists the models. */ bin(dir: string): string; close(): Promise<void> }
export const MODELS = [{ name: "played-judge:1", size: 4e9 }, { name: "played-worker:1", size: 2e9 }] as const;

interface Message { role: string; content: unknown; tool_calls?: unknown[] }
const textOf = (c: unknown): string => (typeof c === "string" ? c : Array.isArray(c) ? c.map((x) => (x as { text?: string }).text ?? "").join("") : "");
/** `agents`: the folder with the texts of the roles. By them it knows who is asking. */
export async function playOllama(agents: string, script: Script, o: { /** Milliseconds before each answer. */ wait?: number; /** Before each answer. */ asked?: () => void } = {}): Promise<PlayedOllama> {
  const roles = readdirSync(agents).filter((f) => f.endsWith(".md")).map((f) => ({ role: f.slice(0, -3), text: readFileSync(join(agents, f), "utf8").replace(/^---\n[\s\S]*?\n---\n/, "").trim() })), heard: Heard[] = [], loaded = new Set<string>(), known = new Map<string, readonly Step[]>();
  const answer = (messages: Message[], tools: string[]): { content: string | null; calls: { name: string; args: object }[] } => {
    const system = messages.filter((m) => m.role === "system" || m.role === "developer").map((m) => textOf(m.content)).join("\n"), role = roles.find((r) => r.text.length > 0 && system.includes(r.text.slice(0, 400)))?.role;
    if (role === undefined) return tools.length > 0 && !messages.some((m) => m.role === "tool") ? { content: null, calls: [{ name: tools[0]!, args: { value: 1 } }] } : { content: "Yes.", calls: [] }; // the look whether a model answers
    const brief = textOf(messages.find((m) => m.role === "user")?.content), key = `${role}\n${brief}`; let steps = known.get(key);
    if (!steps || !messages.some((m) => m.role === "assistant")) { const h: Heard = { role, brief, before: heard.filter((x) => x.role === role).length, tools }; heard.push(h); known.set(key, steps = script(h)); }
    const step = steps[messages.filter((m) => m.role === "assistant").length] ?? { say: "Done." };
    if ("say" in step) return { content: step.say, calls: [] };
    return { content: null, calls: "files" in step ? Object.entries(step.files).map(([path, content]) => ({ name: "write-file", args: { path, content } })) : [{ name: step.call, args: step.with }] };
  };
  let n = 0; const server = createServer((req, res) => {
    let raw = ""; req.setEncoding("utf8").on("data", (d: string) => { raw += d; }).on("end", () => {
      const body = raw === "" ? {} : JSON.parse(raw) as Record<string, any>, send = (v: unknown): void => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(v)); };
      if (req.url === "/api/version") return send({ version: "0.35.1" }); if (req.url === "/api/tags") return send({ models: MODELS.map((m) => ({ ...m, model: m.name })) }); if (req.url === "/api/ps") return send({ models: [...loaded].map((name) => ({ name, model: name })) });
      if (req.url === "/api/show") return send({ model_info: { "played.context_length": 131072 } }); if (req.url === "/api/generate") { if (body.keep_alive === 0) loaded.delete(body.model); else loaded.add(body.model); return send({ done: true }); }
      if (req.url !== "/v1/chat/completions") { res.statusCode = 404; return res.end(); }
      o.asked?.(); const a = answer(body.messages as Message[], ((body.tools ?? []) as { function: { name: string } }[]).map((t) => t.function.name)), message = { role: "assistant", content: a.content, ...(a.calls.length ? { tool_calls: a.calls.map((c, index) => ({ index, id: `c${++n}`, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}) };
      const usage = { prompt_tokens: Math.ceil(raw.length / 4), completion_tokens: Math.ceil(JSON.stringify(message).length / 4), total_tokens: 0 }; usage.total_tokens = usage.prompt_tokens + usage.completion_tokens; const base = { id: `r${n}`, created: 1, model: body.model }, finish = a.calls.length ? "tool_calls" : "stop";
      setTimeout(() => {
        if (!body.stream) return send({ ...base, object: "chat.completion", choices: [{ index: 0, message, finish_reason: finish }], usage });
        res.setHeader("content-type", "text/event-stream"); for (const c of [{ delta: message, finish_reason: null }, { delta: {}, finish_reason: finish }]) res.write(`data: ${JSON.stringify({ ...base, object: "chat.completion.chunk", choices: [{ index: 0, ...c }], ...(c.finish_reason ? { usage } : {}) })}\n\n`); res.end("data: [DONE]\n\n");
      }, o.wait ?? 0);
    });
  });
  await new Promise<void>((yes) => server.listen(0, "127.0.0.1", yes));
  return {
    port: (server.address() as AddressInfo).port, heard,
    bin(dir) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "ollama"), `#!/bin/sh\ncase "$1" in --version) echo "ollama version is 0.35.1" ;; list) printf 'NAME ID SIZE MODIFIED\\n${MODELS.map((m, i) => `${m.name} ${"ab"[i]!.repeat(12)} ${m.size / 1e9} GB now\\n`).join("")}' ;; *) exit 1 ;; esac\n`, { mode: 0o755 }); return dir; },
    close: () => new Promise((yes) => { server.close(() => yes()); server.closeAllConnections(); }),
  };
}
