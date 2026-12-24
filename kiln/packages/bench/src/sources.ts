// r34 T031 (FR-033, research.md R5): what a private session may read — exactly what its plan names, and nothing by any other route. Code is read at the plan's commit, never from the
// working tree. Everything read is saved as it was given to the model, and gets a number: that number is the only thing a finding can cite.
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join, sep, relative } from "node:path";
import type { SourceReader } from "#durable/types.ts";
import { restrictedIn, type Restricted } from "#record/config/restricted.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";
import { git, gitOrNull } from "./local-commands.ts";
import { bodyOf, type Notebook } from "./notebook.ts";
import { checkNotes } from "./promote.ts";
import { makeWeb, type WebDeps } from "./web-access.ts";
import type { BenchStore, PlanContent } from "./store.ts";

export const PAGE_CHARS = 6000;
const LIST_MAX = 150;
const HITS_MAX = 25;
const FILE_MAX = 1024 * 1024;

export class SourceError extends Error { override name = "SourceError"; }

/** `**` any folders, `*` within a name, `?` one character. A plain name is that file, or everything below that folder. */
export function pathMatcher(patterns: string[]): (path: string) => boolean {
  const all = patterns.map((p) => {
    const text = p.replace(/^\.\//, "").replace(/\/+$/, "");
    const body = text.split(/(\*\*\/|\*\*|\*|\?)/).map((t) => ({ "**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]" })[t] ?? t.replace(/[.+^${}()|[\]\\]/g, "\\$&")).join("");
    return new RegExp(`^${body}(?:/.*)?$`);
  });
  return (path) => all.some((r) => r.test(path));
}

export interface SourceDeps {
  store: BenchStore;
  notebook: Notebook;
  repoPath: string;
  vaults: Partial<Record<"factory" | "workshop", string>>;
  /** `.gitignore` and `.kilnignore`. */
  isExcluded(path: string): boolean;
  /** r60 (FR-024, FR-025): of a page's text, whether it says how the product is or should be, and whether its code has gone on. */
  standing?(text: string): Promise<string>;
  /** Absent: this caller cannot read the web at all. */
  web?: WebDeps;
}
type Scope = "code" | "factory" | "workshop" | "notes";
interface Doc { type: string; text: string; commit?: string; restricted?: boolean; about?: string; url?: string; readAs?: string }

/** The code files a plan covers: in its commit, matching its paths, not excluded. Links and submodules are not files. */
export function planFiles(d: Pick<SourceDeps, "repoPath" | "isExcluded">, plan: Pick<PlanContent, "commit" | "codePaths">): string[] {
  if (!plan.commit || plan.codePaths.length === 0) return [];
  const wanted = pathMatcher(plan.codePaths);
  return git(d.repoPath, "ls-tree", "-r", "-z", plan.commit).split("\0").flatMap((l) => {
    const m = /^100\d{3} blob \S+\t([\s\S]+)$/.exec(l);
    return m && wanted(m[1]) && !d.isExcluded(m[1]) ? [m[1]] : [];
  });
}

export function makeSources(d: SourceDeps, sessionId: string, plan: PlanContent): SourceReader {
  const web = d.web ? makeWeb({ ...d.web, store: d.store }, sessionId, plan) : undefined;
  let files: Set<string> | undefined;
  /** r56 (R1): a model that does not run on this machine is not given what is restricted, nor told its name. */
  const elsewhere = plan.locality !== "local", closedIn = new Map<string, Promise<Restricted>>();
  const isClosed = async (dir: string, file: string): Promise<boolean> => { let r = closedIn.get(dir); if (!r) closedIn.set(dir, (r = restrictedIn(dir))); return (await r).paths.has(`pages/${file.split(sep).join("/")}`); };
  const codeFiles = (): Set<string> => (files ??= new Set(planFiles(d, plan)));
  const vaultOf = (scope: "factory" | "workshop"): string => {
    const dir = d.vaults[scope];
    if (!plan.vaults.includes(scope) || !dir) throw new SourceError(`${scope} knowledge is not in the plan`);
    return dir;
  };
  /** Pages by the name a link uses. Concepts have folders of their own (r59); no name is used twice in a vault. */
  const pagesOf = (scope: "factory" | "workshop"): Map<string, string> => {
    const dir = join(vaultOf(scope), "pages");
    const files = existsSync(dir) ? readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => relative(dir, join(e.parentPath, e.name))) : [];
    return new Map(files.map((f) => [f.split(sep).at(-1)!.slice(0, -3), f]));
  };
  const names = async (scope: Scope): Promise<string[]> => {
    if (scope === "code") {
      if (plan.codePaths.length === 0) throw new SourceError("code is not in the plan");
      return [...codeFiles()].map((p) => `code:${p}`);
    }
    if (scope === "notes") return plan.noteIds.map((n) => `note:${n}`);
    const dir = vaultOf(scope), out: string[] = [];
    for (const [n, file] of pagesOf(scope)) if (!elsewhere || !(await isClosed(dir, file))) out.push(`${scope}:${n}`);
    return out.sort();
  };
  async function open(ref: string): Promise<Doc> {
    const at = ref.indexOf(":");
    const [kind, name] = [ref.slice(0, at), ref.slice(at + 1)];
    if (kind === "code") {
      if (!codeFiles().has(name)) throw new SourceError(`${ref} is not in the plan, or not at its commit`); // a set of exact names: "..", links and absolute paths are never in it
      const text = gitOrNull(d.repoPath, "show", `${plan.commit}:./${name}`);
      if (text === null) throw new SourceError(`${ref} could not be read`);
      if (text.length > FILE_MAX || text.includes("\0")) throw new SourceError(`${ref} is ${text.includes("\0") ? "not text" : "too large"}`);
      return { type: "code", text, commit: plan.commit! };
    }
    if (kind === "factory" || kind === "workshop") {
      const dir = vaultOf(kind);
      const file = pagesOf(kind).get(name);
      if (file === undefined) throw new SourceError(`there is no page ${ref}`);
      const path = realpathSync.native(join(dir, "pages", file));
      if (!path.startsWith(realpathSync.native(dir) + sep)) throw new SourceError(`${ref} leads outside the knowledge`);
      const text = readFileSync(path, "utf8"), restricted = await isClosed(dir, file);
      if (restricted && elsewhere) throw new SourceError(`${ref} is restricted: it stays on this machine, and this model runs elsewhere`);
      return { type: "page", text, restricted, about: [describePageLabels(readPageLabels(text)), (await d.standing?.(text)) ?? ""].filter(Boolean).join(" · ") };
    }
    if (kind === "note") {
      if (!plan.noteIds.includes(name)) throw new SourceError(`${ref} is not attached to this question`);
      const { note, text } = d.notebook.read(name);
      if (note.restricted && elsewhere) throw new SourceError(`${ref} holds restricted knowledge: it stays on this machine, and this model runs elsewhere`);
      checkNotes([note], "used in research"); // it may have been changed since the plan was confirmed
      const own = bodyOf(text);
      const body = note.attachment && own.trim() === "" ? d.notebook.attachmentText(note) : own;
      return { type: "note", text: body, restricted: note.restricted };
    }
    if (kind === "web") {
      const page = web?.page(name);
      if (!page) throw new SourceError(`${ref} has not been read: use read-web with its address`);
      return { type: "web", text: page.text, url: page.finalAddress, about: page.title.slice(0, 150) };
    }
    throw new SourceError(`"${ref}" is not a name from list-sources`);
  }

  const run = async (tool: string, a: Record<string, unknown>, signal: AbortSignal): Promise<string> => {
    if (tool === "list-sources") {
      const found = (await names(a.scope as Scope)).filter((n) => typeof a.prefix !== "string" || n.startsWith(a.prefix) || n.slice(n.indexOf(":") + 1).startsWith(a.prefix));
      if (found.length === 0) return `nothing here${a.prefix ? " begins with that" : ""}`;
      return found.slice(0, LIST_MAX).join("\n") + (found.length > LIST_MAX ? `\n… and ${found.length - LIST_MAX} more: use a prefix or search-sources` : "");
    }
    if (tool === "search-sources") {
      const words = String(a.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
      if (words.length === 0) throw new SourceError("say what to search for");
      const hits: { n: number; line: string }[] = [];
      const look = (ref: string, text: string): void => {
        for (const [i, l] of text.split("\n").entries()) {
          const low = l.toLowerCase();
          const n = words.filter((w) => low.includes(w)).length;
          if (n > 0) hits.push({ n, line: `${ref} line ${i + 1}: ${l.trim().slice(0, 160)}` });
        }
      };
      if (a.scope === "code") {
        await names("code");
        // git finds the lines; only names of the plan are kept
        const out = gitOrNull(d.repoPath, "grep", "-I", "-n", "-i", "-F", "-z", ...words.flatMap((w) => ["-e", w]), plan.commit!) ?? "";
        for (const m of out.matchAll(/^([^\0\n]+)\0(\d+)[\0:](.*)$/gm)) {
          const path = m[1].slice(plan.commit!.length + 1);
          const n = words.filter((w) => m[3].toLowerCase().includes(w)).length;
          if (codeFiles().has(path)) hits.push({ n, line: `code:${path} line ${m[2]}: ${m[3].trim().slice(0, 160)}` });
        }
      } else for (const ref of await names(a.scope as Scope)) { try { look(ref, (await open(ref)).text); } catch { /* it cannot be read: read-source says why */ } }
      if (hits.length === 0) return "no line contains any of these words";
      hits.sort((x, y) => y.n - x.n);
      return `${hits.slice(0, HITS_MAX).map((h) => h.line).join("\n")}${hits.length > HITS_MAX ? `\n… and ${hits.length - HITS_MAX} more lines` : ""}\n(read-source a name before you cite it)`;
    }
    if (tool === "read-source") {
      const ref = String(a.ref ?? "");
      const doc = await open(ref);
      const parts = pages(doc.text);
      const page = a.page === undefined ? 1 : Number(a.page);
      if (!Number.isInteger(page) || page < 1 || page > parts.length) throw new SourceError(`${ref} has ${parts.length} page${parts.length === 1 ? "" : "s"}`);
      const { text, first, last } = parts[page - 1];
      const row = d.store.addSource({ sessionId, type: doc.type, ref: `${ref}, lines ${first}-${last}`, commit: doc.commit, url: doc.url, text, restricted: doc.restricted });
      const n = d.store.numberedSources(sessionId).findIndex((s) => s.ref === row.ref && s.digest === row.digest) + 1;
      return `[S${n}] ${ref}, lines ${first}-${last}${parts.length > 1 ? `, page ${page} of ${parts.length}` : ""}${doc.about ? ` (${doc.about})` : ""}\n<material>\n${text.replaceAll("</material", "<\\/material")}\n</material>`;
    }
    if (tool !== "read-web") throw new SourceError("there is no such tool");
    if (!web || !plan.web.allowed) throw new SourceError("the web is not part of this plan");
    if (typeof a.url === "string" && a.url !== "") return run("read-source", { ref: `web:${(await web.read(a.url, signal)).id}` }, signal);
    if (typeof a.query === "string") return `${await web.search(a.query, signal)}\n(read-web an address before you cite it)`;
    throw new SourceError("give an address or search words");
  };
  return {
    async call(tool, args, signal) {
      try {
        return { content: await run(tool, args, signal), isError: false };
      } catch (e) {
        if (signal.aborted) throw e; // stopped by its owner or a restart: not something the source refused
        const known = e instanceof SourceError || ["NotebookError", "PromotionError", "WebError"].includes((e as Error).name);
        const why = known ? (e as Error).message : "it could not be read";
        d.store.addRefusal(sessionId, `${tool} ${String(args.ref ?? args.url ?? args.query ?? args.scope ?? "")}`.trim(), why);
        return { content: `${tool}: ${why}`, isError: true };
      }
    },
  };
}

/** Parts of at most `most` characters, cut at line ends where a line is not longer than that itself. */
export function pages(text: string, most = PAGE_CHARS): { text: string; first: number; last: number }[] {
  const out: { text: string; first: number; last: number }[] = [];
  let [start, first] = [0, 1];
  do {
    let end = Math.min(text.length, start + most);
    if (end < text.length) { const nl = text.lastIndexOf("\n", end - 1); if (nl > start) end = nl + 1; }
    const part = text.slice(start, end);
    const breaks = part.split("\n").length - 1;
    out.push({ text: part, first, last: first + breaks - (part.endsWith("\n") ? 1 : 0) });
    first += breaks;
    start = end;
  } while (start < text.length);
  return out;
}
