// r68 T028 (FR-019, FR-023, research R8): looks at what Claude is about to do, and refuses three things: to run KILN with the marks of Claude Code taken away, to speak to KILN's front door itself, and to open a restricted page or KILN's own store.
// It has no model, sends nothing and changes nothing. What it does not know it lets pass: KILN holds back by itself what matters, and this closes ways around it. Against somebody who means to get around it, it is no wall.
import { execFileSync, spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const KILN = fileURLToPath(new URL("../bin/kiln", import.meta.url)), STORES = ["workshop.sqlite", "factory.sqlite", "bench.db"], ENV = { ...process.env, KILN_ASKED_BY: "Claude Code" };
const SAY = {
  marks: "KILN refused this: the command hides that Claude Code runs it, so KILN would take it for the person's own word. Run it as it is. What is for the person is prepared, and they confirm it.",
  door: "KILN refused this: its pages are for the person. Use the command kiln, which says the same and prepares what the person confirms.",
  store: "KILN refused this: the file lies in KILN's own store, which is not read or changed from outside. The command kiln tells what is in it.",
  page: "KILN refused this: the page is restricted, and what Claude reads leaves this machine. The person can read it in KILN.",
  look: "KILN refused this: this folder holds restricted pages, and what Claude reads leaves this machine. Search with: kiln wiki search <words>",
};
const real = (p) => { try { return realpathSync(p); } catch { const up = dirname(p); return up === p ? p : join(real(up), basename(p)); } }; // of a file that is not there yet, the folder counts
const above = function* (p) { for (let d = p; ; d = dirname(d)) { yield d; if (d === dirname(d)) return; } };

/** In KILN's own store. The copy of a project that lies in there is a project, and a concept's draft is the person's own text. */
function inStore(file) {
  if (STORES.some((s) => basename(file).startsWith(s)) || ["front-door.json", "owner.lock"].includes(basename(file))) { if (STORES.some((s) => existsSync(join(dirname(file), s)))) return true; }
  for (const d of above(dirname(file))) { if (existsSync(join(d, ".git"))) return false; if (STORES.some((s) => existsSync(join(d, s)))) return !/\.md$/i.test(file); }
  return false;
}
const start = (file) => { const fd = openSync(file, "r"); try { const b = Buffer.alloc(8192); return b.toString("utf8", 0, readSync(fd, b, 0, b.length, 0)); } finally { closeSync(fd); } };
/** What the page says of itself. KILN reads it more exactly; this counts where KILN cannot be asked. */
const marked = (text) => { const t = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"); if (!/^---[ \t]*\n/.test(t)) return false; const front = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(t)?.[1] ?? t; return /^\s*["']?restricted["']?\s*:(?!\s*["']?(?:false|no|null|~)?["']?\s*(?:#.*)?$)/im.test(front); };
const inBase = (file) => { for (const d of above(dirname(file))) { if (existsSync(join(d, "index.md")) && existsSync(join(d, "log.md"))) return true; if (existsSync(join(d, ".git"))) return false; } return false; };
/** Which of these KILN holds back. It knows what a page alone does not say: that its source is restricted, or that a rule of the factory names its place. */
function held(files) {
  const some = files.filter((f) => /\.(?:md|markdown|txt)$/i.test(f)).slice(0, 20).filter((f) => { try { return statSync(f).isFile(); } catch { return false; } }), by = some.filter((f) => marked(start(f))); if (by.length > 0) return by;
  const ask = some.filter((f) => inBase(f) || inStoreFolder(f)); if (ask.length === 0) return [];
  const r = spawnSync(KILN, ["agent", "may-open", ...ask], { env: ENV, encoding: "utf8", timeout: 7000 }); return r.status === 3 ? ask : [];
}
const inStoreFolder = (file) => { for (const d of above(dirname(file))) { if (existsSync(join(d, ".git"))) return false; if (STORES.some((s) => existsSync(join(d, s)))) return true; } return false; };
const pathOf = (p, cwd) => { const q = p.replace(/^~(?=\/|$)/, homedir()); return real(isAbsolute(q) ? q : resolve(cwd, q)); };

/** The words of a shell command, roughly: enough to find names of files. */
const words = (c) => [...c.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|((?:[^\s"'|&;<>()`\\]|\\.)+)/g)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\\(.)/g, "$1"));
const STARTS_KILN = /(?:^|[\s;&|(`"'/=])kiln(?=[\s"';&|)]|$)|packages\/cli\/src\/main\.ts/;
const MARK = "(?:CLAUDECODE|CLAUDE_CODE_\\w+|KILN_ASKED_BY|AI_AGENT)", HIDES = new RegExp(`\\bunset\\b[^;&|\\n]*\\b${MARK}\\b|\\s(?:-u|--unset)[=\\s]*${MARK}\\b|\\b${MARK}=(?:\\s|$|""|'')|\\benv\\s+(?:-\\w*i\\w*|-|--ignore-environment)(?=\\s)|\\bexport\\s+-n\\s+[^;&|\\n]*\\b${MARK}\\b`);
function doorPort() { try { const at = execFileSync(KILN, ["--where"], { env: ENV, encoding: "utf8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"] }).trim(); return JSON.parse(readFileSync(join(at, "..", "kiln.host", "front-door.json"), "utf8")).port; } catch { return null; } }
function shell(command, cwd) {
  if (STARTS_KILN.test(command) && HIDES.test(command)) return SAY.marks;
  const ports = [...command.matchAll(/(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)[:\s/]+(\d{4,5})\b/g)].map((m) => Number(m[1])); if (ports.length > 0 && ports.includes(doorPort())) return SAY.door;
  const files = words(command).flatMap((w) => [w, w.replace(/^[^=]*=/, "")]).filter((w) => w.length > 1 && w.length < 1000 && /[./]/.test(w) && !w.includes("\0")).slice(0, 200).map((w) => pathOf(w, cwd)).filter((f) => existsSync(f));
  if (STARTS_KILN.test(command) && !/[;&|`]|\$\(/.test(command)) return null; // KILN itself is given the names of its stores and pages, and holds back what it must
  if (files.some((f) => { try { return statSync(f).isFile() && inStore(f); } catch { return false; } })) return SAY.store;
  return held(files).length > 0 ? SAY.page : null;
}
/** A search in a knowledge base prints lines of its pages. One over a whole project passes: there the page itself says nothing about it. */
function search(i, cwd) {
  const at = pathOf(i.path ?? cwd, cwd); if (!existsSync(at)) return null; if (statSync(at).isFile()) return inStore(at) ? SAY.store : held([at]).length > 0 ? SAY.page : null;
  if (i.output_mode !== "content" || !inBase(join(at, "x"))) return null; const till = Date.now() + 1000;
  for (const e of readdirSync(at, { recursive: true, withFileTypes: true })) { if (Date.now() > till) break; if (e.isFile() && e.name.endsWith(".md") && marked(start(join(e.parentPath, e.name)))) return SAY.look; } return null;
}

try {
  const x = JSON.parse(readFileSync(0, "utf8")), i = x.tool_input ?? {}, cwd = typeof x.cwd === "string" ? x.cwd : process.cwd(), file = i.file_path ?? i.notebook_path;
  const no = x.tool_name === "Bash" ? shell(String(i.command ?? ""), cwd) : x.tool_name === "Grep" ? search(i, cwd) : typeof file === "string" ? ((f) => (inStore(f) ? SAY.store : held([f]).length > 0 ? SAY.page : null))(pathOf(file, cwd)) : null;
  if (no) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: no } }));
} catch { /* nothing important depends on this alone */ }
