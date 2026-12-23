// r43 T044 (FR-030, research.md R10, contracts/explore.md): where something enters the program: a request, a job, an event or a command. Read from the shapes that common frameworks give them, without running anything. What is put together at
// run time is shown as it is written. Tests have no entry points.
import { readerFor } from "./lang/index.ts";
import { folderOf, joined, lineFinder, nameOf, normal, under, type FileFacts } from "./lang/reader.ts";
import type { Package } from "./lang/manifests.ts";
import { withholdSecrets } from "./secrets.ts";
import { isTestFile } from "./tests.ts";

export type EntryKind = "http" | "job" | "event" | "command";
export interface Entry {
  kind: EntryKind;
  name: string;
  file: string;
  line: number;
  /** Where the place ends: with a handler written in place, that is the handler too. */
  endLine: number;
  /** As written. Null: it is written in place. */
  handler: string | null;
  /** The file that the handler is in, when the entry itself says so. */
  handlerFile?: string;
}
interface Arg { from: number; to: number; /** As written. */ text: string }
interface Src { path: string; text: string; code: string; facts: FileFacts; lineOf(at: number): number }

const FAR = 20_000, MOST = 2000;
/** The arguments of the call whose bracket opens at `open`, and where it closes. */
function argsAt(s: Src, open: number): { args: Arg[]; end: number } {
  const args: Arg[] = [], last = Math.min(s.code.length, open + FAR);
  let depth = 0, from = open + 1, i = open;
  const add = (to: number): void => { const text = s.text.slice(from, to); if (text.trim() !== "") args.push({ from: from + text.length - text.trimStart().length, to: from + text.trimEnd().length, text: text.trim() }); };
  for (; i < last; i++) {
    const c = s.code[i];
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") { if (--depth === 0) break; }
    else if (c === "," && depth === 1) { add(i); from = i + 1; }
  }
  add(i);
  return { args, end: Math.min(i, s.code.length - 1) };
}
const LITERAL = /^(?:[rbu]|@)?(["'`])((?:\\.|(?!\1)[^\\])*)\1$/s;
/** A text in quotes, or the expression itself, cut short. */
const said = (a: Arg | undefined): string => { const m = a && LITERAL.exec(a.text); return m ? m[2] : (a?.text ?? "").replace(/\s+/g, " ").slice(0, 60); };
const isText = (a: Arg | undefined): boolean => a !== undefined && LITERAL.test(a.text);
const isPath = (a: Arg | undefined): boolean => isText(a) && /^(\/|\*|$)/.test(said(a));
const NAME = /^&?((?:[\w$]+(?:\.|::))*[\w$]+)$/;
const written = (a: Arg | undefined): boolean => a !== undefined && /^(async\b|function\b|func\b|lambda\b|\(|\||move\b|static\b|\{|[\w$]+\s*=>)/.test(a.text);
/** The name of a function, or null for one written in place. Anything else that gives a function is shown as written. */
function handlerOf(a: Arg | undefined): string | null {
  if (a === undefined || written(a)) return null;
  const name = NAME.exec(a.text)?.[1];
  if (name) return name;
  const inner = /^(?:[\w$]+(?:\.|::))*[\w$]+\(\s*((?:[\w$]+(?:\.|::))*[\w$]+)\s*\)$/.exec(a.text)?.[1]; // `http.HandlerFunc(list)`, `wrap(list)`
  return inner ?? a.text.replace(/\s+/g, " ").slice(0, 60);
}
const imports = (s: Src, re: RegExp): boolean => s.facts.imports.some((i) => re.test(i.name));
/** The definition that an attribute or a decorator stands before. */
const below = (s: Src, line: number, kinds: string[]): FileFacts["definitions"][number] | undefined => s.facts.definitions.filter((d) => d.line >= line && d.line - line < 40 && kinds.includes(d.kind)).sort((a, b) => a.line - b.line)[0];
const around = (s: Src, line: number): FileFacts["definitions"][number] | undefined => s.facts.definitions.filter((d) => d.kind === "class" && d.line <= line && d.endLine >= line).sort((a, b) => b.line - a.line)[0];
const route = (...parts: string[]): string => `/${parts.map((p) => p.replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/")}`;

type Add = (kind: EntryKind, name: string, at: number, end: number, handler: string | null, handlerFile?: string) => void;

function inPython(s: Src, add: Add): void {
  const decorated = (kind: EntryKind, name: string, at: number, end: number): void => { const d = below(s, s.lineOf(at), ["function", "method", "class"]); if (d) add(kind, name, at, end, d.name); };
  for (const m of s.code.matchAll(/^[ \t]*@([\w.]+)[ \t]*(\()?/gm)) {
    const at = m.index + m[0].indexOf("@"), what = m[1].split(".").at(-1)!, owner = m[1].includes("."), { args, end } = m[2] ? argsAt(s, m.index + m[0].length - 1) : { args: [], end: at };
    const first = args.find((a) => !/^\w+\s*=[^=]/.test(a.text));
    if (owner && /^(get|post|put|patch|delete|head|options|websocket)$/.test(what) && isPath(first)) decorated("http", `${what.toUpperCase()} ${said(first)}`, at, end);
    else if (owner && what === "route" && isPath(first)) {
      const methods = args.find((a) => /^methods\s*=/.test(a.text))?.text.match(/["'](\w+)["']/g)?.map((x) => x.slice(1, -1).toUpperCase()) ?? ["GET"];
      decorated("http", `${methods.join(", ")} ${said(first)}`, at, end);
    } else if (what === "shared_task" || (owner && what === "task" && imports(s, /celery/i)) || (owner && what === "task" && /celery/i.test(m[1]))) {
      const d = below(s, s.lineOf(at), ["function", "method"]), named = args.find((a) => /^name\s*=/.test(a.text))?.text.replace(/^name\s*=\s*/, "");
      if (d) add("job", named ? named.replace(/^["']|["']$/g, "") : d.name, at, end, d.name);
    } else if (owner && what === "scheduled_job") { const d = below(s, s.lineOf(at), ["function", "method"]); if (d) add("job", d.name, at, end, d.name); }
    else if (what === "receiver" && first) decorated("event", said(first), at, end);
    else if (owner && what === "connect" && imports(s, /signals/)) decorated("event", m[1].split(".").slice(0, -1).join("."), at, end);
  }
  if (imports(s, /^django\.(urls|conf\.urls)/)) for (const m of s.code.matchAll(/(?<![\w.])(path|re_path|url)\s*\(/g)) {
    const { args, end } = argsAt(s, m.index + m[0].length - 1);
    if (!isText(args[0]) || args[1] === undefined || /^include\b/.test(args[1].text)) continue;
    add("http", m[1] === "path" ? route(said(args[0])) + (said(args[0]).endsWith("/") ? "/" : "") : said(args[0]), m.index, end, /^([\w.]+)\.as_view\s*\(/.exec(args[1].text)?.[1] ?? handlerOf(args[1]));
  }
  if (imports(s, /apscheduler/)) for (const m of s.code.matchAll(/\.add_job\s*\(/g)) { const { args, end } = argsAt(s, m.index + m[0].length - 1), h = handlerOf(args[0]); add("job", h ?? "a job written in place", m.index, end, h); }
  if (imports(s, /signals/)) for (const m of s.code.matchAll(/^[ \t]*([\w.]+)\.connect\s*\(/gm)) { const { args, end } = argsAt(s, m.index + m[0].length - 1); if (args[0]) add("event", m[1], m.index + m[0].indexOf(m[1]), end, handlerOf(args[0])); }
  const main = /^if\s+__name__\s*==\s*(["'])/m.exec(s.code);
  if (main) { let end = s.code.indexOf("\n", main.index); for (const l of s.code.slice(end + 1).split("\n")) { if (l.trim() !== "" && !/^\s/.test(l)) break; end += l.length + 1; } add("command", `python ${s.path}`, main.index, Math.min(end, s.code.length - 1), null); }
  else if (nameOf(s.path) === "__main__.py") add("command", `python -m ${folderOf(s.path).replace(/^src\//, "").replaceAll("/", ".") || "."}`, 0, s.code.length - 1, null);
}

function inRust(s: Src, add: Add): void {
  for (const m of s.code.matchAll(/#\[\s*(?:actix_web::)?(get|post|put|patch|delete|head)\s*\(/g)) { const { args, end } = argsAt(s, m.index + m[0].length - 1), d = below(s, s.lineOf(m.index), ["function", "method"]); if (isPath(args[0]) && d) add("http", `${m[1].toUpperCase()} ${said(args[0])}`, m.index, end, d.name); }
  const methods = (a: Arg, path: string, at: number, end: number): void => {
    const code = s.code.slice(a.from, a.to);
    for (const h of code.matchAll(/(?<!\w)(get|post|put|patch|delete|head|options|any)\s*\(\s*\)\s*\.\s*to\s*\(/g)) add("http", `${h[1].toUpperCase()} ${path}`, at, end, handlerOf(argsAt(s, a.from + h.index + h[0].length - 1).args[0]));
    for (const h of code.matchAll(/(?<!\w)(get|post|put|patch|delete|head|options|any)\s*\(\s*(?!\))/g)) add("http", `${h[1].toUpperCase()} ${path}`, at, end, handlerOf(argsAt(s, a.from + h.index + h[0].indexOf("(")).args[0]));
  };
  for (const m of s.code.matchAll(/\.\s*route\s*\(/g)) {
    const { args, end } = argsAt(s, m.index + m[0].length - 1);
    if (isPath(args[0]) && args[1]) { methods(args[1], said(args[0]), m.index, end); continue; }
    const before = /resource\s*\(\s*"[^"]*"\s*\)(?:\s*\.\s*route\s*\([^;]*?\))*\s*$/.exec(s.code.slice(Math.max(0, m.index - 600), m.index)); // `web::resource("/x").route(web::get().to(show))`
    if (before && args[0]) { const open = Math.max(0, m.index - 600) + before.index + before[0].indexOf("("); methods(args[0], said(argsAt(s, open).args[0]), m.index, end); }
  }
}

function inCSharp(s: Src, add: Add): void {
  for (const m of s.code.matchAll(/(?<=[[,]\s*)Http(Get|Post|Put|Patch|Delete|Head|Options)\b\s*(\()?/g)) {
    const { args, end } = m[2] ? argsAt(s, m.index + m[0].length - 1) : { args: [], end: m.index }, line = s.lineOf(m.index), d = below(s, line, ["method"]), c = around(s, line);
    if (!d) continue;
    const before = c ? s.code.split("\n").slice(Math.max(0, c.line - 8), c.line).join("\n") : "", offset = c ? s.code.split("\n").slice(0, Math.max(0, c.line - 8)).join("\n").length + (c.line > 8 ? 1 : 0) : 0;
    const r = [...before.matchAll(/\bRoute\s*\(/g)].at(-1), base = r ? said(argsAt(s, offset + r.index + r[0].length - 1).args[0]) : "", own = isText(args[0]) ? said(args[0]) : "";
    const full = own.startsWith("/") || own.startsWith("~/") ? route(own.replace(/^~/, "")) : route(base, own);
    add("http", `${m[1].toUpperCase()} ${full.replace("[controller]", (c?.name ?? "").replace(/Controller$/, "")).replace("[action]", d.name)}`, m.index, end, d.name);
  }
  for (const m of s.code.matchAll(/\.\s*Map(Get|Post|Put|Patch|Delete|Methods)?\s*\(/g)) { const { args, end } = argsAt(s, m.index + m[0].length - 1); if (isPath(args[0]) && args.length > 1 && (m[1] || written(args[1]))) add("http", `${(m[1] ?? "any").toUpperCase()} ${said(args[0])}`, m.index, end, handlerOf(args.at(-1))); }
  for (const m of s.code.matchAll(/\bclass\s+(\w+)(?:\s*<[^>{]*>)?(?:\s*\([^)]*\))?\s*:\s*([^{;]+)/g)) {
    const at = m.index, end = at + m[0].trimEnd().length - 1, bases = m[2];
    if (/\b(BackgroundService|IHostedService)\b/.test(bases)) add("job", m[1], at, end, `${m[1]}.${/\bBackgroundService\b/.test(bases) ? "ExecuteAsync" : "StartAsync"}`);
    for (const b of bases.matchAll(/\b(IRequestHandler|INotificationHandler|IConsumer)\s*<\s*([\w.]+)/g)) add("event", b[2], at, end, `${m[1]}.${b[1] === "IConsumer" ? "Consume" : "Handle"}`);
  }
  for (const m of s.code.matchAll(/\bRecurringJob\s*\.\s*AddOrUpdate\s*(?:<\s*([\w.]+)\s*>)?\s*\(/g)) {
    const { args, end } = argsAt(s, m.index + m[0].length - 1), f = args.find((a) => a.text.includes("=>")), call = f && /=>\s*(?:await\s+)?([\w.]+)\s*\(/.exec(f.text)?.[1], x = f && /^\(?\s*(\w*)/.exec(f.text)?.[1];
    const h = call === undefined ? null : m[1] && x && call.startsWith(`${x}.`) ? `${m[1]}${call.slice(x.length)}` : call;
    add("job", isText(args[0]) ? said(args[0]) : h ?? "a job written in place", m.index, end, h);
  }
  const mains = s.facts.definitions.filter((d) => d.name === "Main" && d.kind === "method");
  const at = (line: number): number => line === 1 ? 0 : s.code.split("\n").slice(0, line - 1).join("\n").length + 1;
  for (const d of mains) if (/\bstatic\b/.test(s.code.split("\n").slice(d.line - 1, d.line + 1).join("\n"))) add("command", s.path, at(d.line), at(d.line), "Main");
  if (mains.length === 0 && nameOf(s.path) === "Program.cs") add("command", s.path, 0, s.code.length - 1, null);
}

function inGo(s: Src, add: Add): void {
  const web = imports(s, /^net\/http$|go-chi\/chi|gin-gonic\/gin|labstack\/echo/), echo = imports(s, /labstack\/echo/);
  if (web) for (const m of s.code.matchAll(/\.\s*(HandleFunc|Handle|Get|Post|Put|Patch|Delete|Head|Options|GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|Any)\s*\(/g)) {
    const { args, end } = argsAt(s, m.index + m[0].length - 1);
    if (args.length < 2 || !isText(args[0]) || !/^([A-Z]+ )?[\w.-]*\//.test(said(args[0]))) continue; // `http.Post(url, …)` sends a request; its address is not a path
    if (/(?<![\w.])http$/.test(s.code.slice(Math.max(0, m.index - 6), m.index)) && !m[1].startsWith("Handle")) continue;
    const verb = m[1].startsWith("Handle") ? "" : `${m[1].toUpperCase()} `;
    add("http", `${verb}${said(args[0])}`, m.index + 1, end, handlerOf(echo ? args[1] : args.at(-1)));
  }
  if (imports(s, /robfig\/cron/)) for (const m of s.code.matchAll(/\.\s*Add(Func|Job)\s*\(/g)) { const { args, end } = argsAt(s, m.index + m[0].length - 1); if (args.length > 1) { const h = handlerOf(args[1]); add("job", h ?? said(args[0]), m.index + 1, end, h); } }
  if (s.facts.declares[0] === "main") for (const d of s.facts.definitions) if (d.name === "main" && d.kind === "function") { const at = s.code.split("\n").slice(0, d.line - 1).join("\n").length + (d.line > 1 ? 1 : 0); add("command", folderOf(s.path) || s.path, at, at, "main"); }
}

const CLIENTS = /^(axios|http|https|client|request|supertest|agent|\$|fetch|api|cache|map|store|storage|headers|params|config)$/i;
function inScript(s: Src, add: Add): void {
  if (/^#![^\n]*\b(node|deno|bun|tsx|ts-node)\b/.test(s.text)) add("command", s.path, 0, s.code.length - 1, null);
  const web = imports(s, /^(express|fastify|@fastify\/.*|koa-router|@koa\/router)$/), nest = imports(s, /^@nestjs\//);
  for (const m of s.code.matchAll(/([\w$]+)\s*\.\s*(get|post|put|patch|delete|all|head|options)\s*(?:<[^>()]*>)?\s*\(/g)) {
    const known = /^(app|router|server|fastify)$|Router$/.test(m[1]);
    if (!known && (!web || CLIENTS.test(m[1]))) continue;
    const { args, end } = argsAt(s, m.index + m[0].length - 1), at = m.index;
    if (args.length > 1 && isPath(args[0]) && !(args.length === 2 && args[1].text.startsWith("{"))) { add("http", `${m[2].toUpperCase()} ${said(args[0])}`, at, end, handlerOf(args.at(-1))); continue; }
  }
  for (const m of s.code.matchAll(/([\w$]+)\s*\.\s*route\s*\(/g)) {
    const { args, end } = argsAt(s, m.index + m[0].length - 1);
    if (isPath(args[0])) { // `router.route("/x").get(list).post(add)`
      for (let at = end + 1; ;) { const n = /^\s*\.\s*(get|post|put|patch|delete|all)\s*\(/.exec(s.code.slice(at, at + 200)); if (!n) break; const c = argsAt(s, at + n[0].length - 1); add("http", `${n[1].toUpperCase()} ${said(args[0])}`, at + n[0].indexOf("."), c.end, handlerOf(c.args.at(-1))); at = c.end + 1; }
    } else if (args[0]?.text.startsWith("{") && web) {
      const inside = argsAt(s, args[0].from).args, of = (k: string): Arg | undefined => { const a = inside.find((x) => new RegExp(`^${k}\\s*:`).test(x.text)); if (!a) return undefined; const skip = /^\w+\s*:\s*/.exec(a.text)![0].length; return { from: a.from + skip, to: a.to, text: a.text.slice(skip) }; };
      const url = of("url") ?? of("path"), handler = of("handler"), short = inside.find((x) => /^(async\s+)?handler\b/.test(x.text));
      if (isPath(url) && (handler || short)) add("http", `${(said(of("method")) || "GET").toUpperCase()} ${said(url)}`, m.index, end, handler ? handlerOf(handler) : short!.text === "handler" ? "handler" : null);
    }
  }
  if (nest) for (const m of s.code.matchAll(/@(Get|Post|Put|Patch|Delete|All|Head|Options|Cron|Interval|Timeout|OnEvent|EventPattern|MessagePattern)\s*\(/g)) {
    const { args, end } = argsAt(s, m.index + m[0].length - 1), line = s.lineOf(end), d = below(s, line, ["method"]), c = around(s, line);
    if (!d) continue;
    if (/^(Cron|Interval|Timeout)$/.test(m[1])) add("job", d.name, m.index, end, d.name);
    else if (/Event|Pattern/.test(m[1])) add("event", said(args[0]), m.index, end, d.name);
    else {
      const all = [...s.code.matchAll(/@Controller\s*\(/g)].filter((x) => c && s.lineOf(x.index) <= c.line).at(-1), base = all ? argsAt(s, all.index + all[0].length - 1).args[0] : undefined;
      add("http", `${m[1].toUpperCase()} ${route(isText(base) ? said(base) : "", isText(args[0]) ? said(args[0]) : "")}`, m.index, end, d.name);
    }
  }
  if (imports(s, /^(node-cron|cron|croner)$/)) for (const m of s.code.matchAll(/\.\s*schedule\s*\(|new\s+(?:CronJob|Cron)\s*\(/g)) { const { args, end } = argsAt(s, m.index + m[0].length - 1); if (args.length > 1) { const h = handlerOf(args[1]); add("job", h ?? said(args[0]), m.index + (m[0].startsWith(".") ? 1 : 0), end, h); } }
  for (const m of s.code.matchAll(/([\w$]+|\))\s*\.\s*(on|once|addEventListener|addListener)\s*\(/g)) { const { args, end } = argsAt(s, m.index + m[0].length - 1); if (args.length > 1 && isText(args[0]) && (written(args[1]) || NAME.test(args[1].text))) add("event", said(args[0]), m.index + (m[1] === ")" ? 1 : 0), end, handlerOf(args[1])); }
}

const BY_LANGUAGE: Record<string, (s: Src, add: Add) => void> = { Python: inPython, Rust: inRust, "C#": inCSharp, Go: inGo, TypeScript: inScript };

/** What a manifest declares as a command, with the file it starts in. */
async function declared(packages: readonly Package[], files: ReadonlySet<string>, facts: ReadonlyMap<string, FileFacts>, text: (path: string) => Promise<string | null>): Promise<Entry[]> {
  const out: Entry[] = [], pairs = (v: unknown): [string, string][] => (v && typeof v === "object" ? Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string") : []);
  for (const p of packages) {
    const lines = ((await text(p.manifest)) ?? "").split("\n"), lineOf = (key: string, value: string): number => Math.max(1, (lines.findIndex((l) => l.includes(key) && l.includes(value)) + 1) || (lines.findIndex((l) => l.includes(value)) + 1) || p.line);
    const add = (name: string, value: string, handler: string | null, handlerFile: string | undefined): void => { const line = lineOf(name, value); out.push({ kind: "command", name, file: p.manifest, line, endLine: line, handler, ...(handlerFile ? { handlerFile } : {}) }); };
    if (p.ecosystem === "javascript") for (const [name, to] of typeof p.data.bin === "string" ? ([[p.name, p.data.bin]] as [string, string][]) : pairs(p.data.bin)) { const f = normal(joined(p.root, to)); add(name, to, null, f !== null && files.has(f) ? f : undefined); }
    if (p.ecosystem === "python") for (const [name, to] of [...pairs((p.data.project as { scripts?: unknown } | undefined)?.scripts), ...pairs((p.data.tool as { poetry?: { scripts?: unknown } } | undefined)?.poetry?.scripts)]) {
      const [module, fn] = to.split(":"), path = module.trim().replaceAll(".", "/"), found = [p.root, joined(p.root, "src")].flatMap((r) => [joined(r, `${path}.py`), joined(r, path, "__init__.py")]).find((f) => files.has(f));
      add(name, to, fn?.trim() || null, found);
    }
    if (p.ecosystem === "rust") {
      const bins = (Array.isArray(p.data.bin) ? (p.data.bin as { name?: unknown; path?: unknown }[]) : []).filter((b) => typeof b.name === "string"), taken = new Set<string>();
      const at = (file: string, name: string): void => { const d = facts.get(file)?.definitions.find((x) => x.name === "main" && x.kind === "function"); if (d && !taken.has(file)) { taken.add(file); out.push({ kind: "command", name, file, line: d.line, endLine: d.line, handler: "main" }); } };
      for (const b of bins) at(typeof b.path === "string" ? normal(joined(p.root, b.path)) ?? "" : [joined(p.root, `src/bin/${String(b.name)}.rs`), joined(p.root, `src/bin/${String(b.name)}/main.rs`), joined(p.root, "src/main.rs")].find((f) => files.has(f)) ?? "", String(b.name));
      at(joined(p.root, "src/main.rs"), p.name);
      for (const f of [...files].sort()) { const m = under(joined(p.root, "src/bin"), f) ? /^([^/]+)(?:\.rs|\/main\.rs)$/.exec(f.slice(joined(p.root, "src/bin").length + 1)) : null; if (m) at(f, m[1]); }
    }
  }
  return out;
}

export async function findEntries(o: { files: ReadonlySet<string>; facts: ReadonlyMap<string, FileFacts>; packages: readonly Package[]; text(path: string): Promise<string | null> }): Promise<Entry[]> {
  const out = await declared(o.packages, o.files, o.facts, o.text);
  for (const [path, facts] of o.facts) {
    if (isTestFile(path)) continue;
    const reader = readerFor(path)!, source = (await o.text(path)) ?? "", read = BY_LANGUAGE[reader.languages[0]];
    if (!read) continue;
    const text = source.replace(/\r\n?/g, (m) => (m.length === 2 ? " \n" : "\n")), code = reader.blank(text);
    if (code.length !== text.length) continue; // positions would not agree
    const lineOf = lineFinder(text);
    let n = 0;
    read({ path, text, code, facts, lineOf }, (kind, name, at, end, handler, handlerFile) => { if (n++ < MOST) out.push({ kind, name, file: path, line: lineOf(at), endLine: lineOf(end), handler, ...(handlerFile ? { handlerFile } : {}) }); });
  }
  const seen = new Set<string>();
  return out.map((e) => ({ ...e, name: withholdSecrets(e.name).text, handler: e.handler === null ? null : withholdSecrets(e.handler).text })).filter((e) => { const k = `${e.kind} ${e.name} ${e.file}:${e.line} ${e.handler}`; return seen.has(k) ? false : seen.add(k); })
    .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
}
