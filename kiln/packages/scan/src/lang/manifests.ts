// r43 T010 (research.md R3): the packages a repository declares, and the packages of others that it uses, each with file and line. What cannot be read is reported, never skipped in silence.
import { folderOf, lineFinder, nameOf, joined, normal } from "./reader.ts";

export type Ecosystem = "javascript" | "python" | "rust" | "csharp" | "go";
export interface Package {
  ecosystem: Ecosystem;
  name: string;
  /** Its folder, "" for the repository itself. */
  root: string;
  manifest: string;
  line: number;
  /** Packages of this repository that the manifest itself names: a folder or a file. */
  uses: { path: string; as?: string; line: number }[];
  /** The manifest as data, for a language's own rules (`exports`, `replace`, …). */
  data: Record<string, unknown>;
}
export interface ThirdParty {
  name: string;
  version: string;
  file: string;
  line: number;
  ecosystem: Ecosystem;
}
export interface Manifests {
  packages: Package[];
  thirdParty: ThirdParty[];
  problems: { file: string; why: string }[];
}
type Table = Record<string, unknown>;
const isTable = (v: unknown): v is Table => typeof v === "object" && v !== null && !Array.isArray(v);
const table = (v: unknown): Table => (isTable(v) ? v : {});
const text = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** JSON with comments and trailing commas, as `tsconfig.json` has them. */
export function looseJson(source: string): unknown {
  let out = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '"') { let j = i + 1; while (j < source.length && source[j] !== '"') j += source[j] === "\\" ? 2 : 1; out += source.slice(i, j + 1); i = j; }
    else if (c === "/" && source[i + 1] === "/") { while (i < source.length && source[i] !== "\n") i++; i--; }
    else if (c === "/" && source[i + 1] === "*") i = Math.max(source.indexOf("*/", i + 2), i) + 1;
    else if (c === "," && /^\s*(?:(?:\/\/[^\n]*|\/\*(?:(?!\*\/)[\s\S])*\*\/)\s*)*[}\]]/.test(source.slice(i + 1))) continue;
    else out += c;
  }
  return JSON.parse(out.replace(/^\uFEFF/, ""));
}

/** The parts of TOML that manifests use. `lines` gives the line of each dotted key. */
export function readToml(source: string): { data: Table; lines: Map<string, number> } {
  const data: Table = {}, lines = new Map<string, number>(), lineOf = lineFinder(source);
  let i = 0, prefix: string[] = [], here = data;
  const fail = (what: string): never => { throw new Error(`line ${lineOf(i)}: ${what}`); };
  const space = (newlines: boolean): void => { for (;;) { const c = source[i]; if (c === " " || c === "\t" || c === "\r" || (newlines && c === "\n")) i++; else if (c === "#") while (i < source.length && source[i] !== "\n") i++; else return; } };
  const quoted = (): string => {
    const q = source[i];
    const long = source.startsWith(q.repeat(3), i);
    const mark = long ? q.repeat(3) : q;
    let out = "";
    i += mark.length;
    while (i < source.length && !source.startsWith(mark, i)) {
      if (q === '"' && source[i] === "\\") { const e = source[i + 1]; out += ({ n: "\n", t: "\t" } as Record<string, string>)[e] ?? e; i += 2; }
      else if (!long && source[i] === "\n") fail("a text has no end");
      else out += source[i++];
    }
    i += mark.length;
    return out;
  };
  const key = (): string[] => {
    const parts: string[] = [];
    for (;;) {
      space(false);
      if (source[i] === '"' || source[i] === "'") parts.push(quoted());
      else { const m = /^[\w-]+/.exec(source.slice(i, i + 200)); if (!m) fail("a key was expected"); parts.push(m![0]); i += m![0].length; }
      space(false);
      if (source[i] !== ".") return parts;
      i++;
    }
  };
  const into = (from: Table, path: string[]): Table => path.reduce<Table>((t, k) => { const v = Object.hasOwn(t, k) ? t[k] : undefined; if (Array.isArray(v) && isTable(v.at(-1))) return v.at(-1) as Table; if (isTable(v)) return v; const made: Table = Object.create(null); t[k] = made; return made; }, from);
  const value = (path: string[]): unknown => {
    space(false);
    const c = source[i];
    if (c === '"' || c === "'") return quoted();
    if (c === "[") {
      const out: unknown[] = [];
      for (i++, space(true); source[i] !== "]"; space(true)) { if (i >= source.length) fail("a list has no end"); out.push(value(path)); space(true); if (source[i] === ",") i++; else if (source[i] !== "]") fail("a comma was expected"); }
      i++;
      return out;
    }
    if (c === "{") {
      const out: Table = Object.create(null);
      for (i++, space(true); source[i] !== "}"; space(true)) { if (i >= source.length) fail("a table has no end"); pair(out, path); space(true); if (source[i] === ",") i++; else if (source[i] !== "}") fail("a comma was expected"); }
      i++;
      return out;
    }
    const m = /^[^\s,#\]}]+/.exec(source.slice(i, i + 200));
    if (!m) fail("a value was expected");
    i += m![0].length;
    return m![0] === "true" ? true : m![0] === "false" ? false : m![0];
  };
  function pair(target: Table, path: string[]): void {
    const at = lineOf(i), k = key();
    if (source[i] !== "=") fail("`=` was expected");
    i++;
    lines.set([...path, ...k].join("\0"), at);
    into(target, k.slice(0, -1))[k.at(-1)!] = value([...path, ...k]);
  }
  for (space(true); i < source.length; space(true)) {
    if (source[i] === "[") {
      const many = source[i + 1] === "[", at = lineOf(i);
      i += many ? 2 : 1;
      prefix = key();
      i += many ? 2 : 1;
      lines.set(prefix.join("\0"), at);
      if (many) { const parent = into(data, prefix.slice(0, -1)), last = prefix.at(-1)!; here = Object.create(null) as Table; parent[last] = [...list(parent[last]), here]; } else here = into(data, prefix);
    } else pair(here, prefix);
  }
  return { data, lines };
}
const lineAt = (lines: Map<string, number>, ...path: string[]): number => { for (let n = path.length; n > 0; n--) { const l = lines.get(path.slice(0, n).join("\0")); if (l) return l; } return 1; };

/** `fastapi[all]>=0.110; python_version > "3"` → its name and version. */
function requirement(r: string): { name: string; version: string } | null {
  const m = /^\s*([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*\(?([^;#)]*)/.exec(r);
  return m ? { name: m[1], version: m[2].trim().replace(/^@.*$/, "") || "*" } : null;
}
const attributes = (tag: string): Record<string, string> => Object.fromEntries([...tag.matchAll(/([\w.]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));

export const isManifest = (path: string): boolean => /(^|\/)(package\.json|pyproject\.toml|setup\.cfg|setup\.py|requirements[\w.-]*\.txt|Cargo\.toml|go\.mod|go\.work|Directory\.Packages\.props|[^/]+\.csproj|[^/]+\.sln)$/.test(path);

export async function readManifests(paths: string[], read: (path: string) => Promise<string | null>): Promise<Manifests> {
  const out: Manifests = { packages: [], thirdParty: [], problems: [] };
  const known = new Set(paths);
  const versions = new Map<string, string>(); // C#: versions kept in one place for all projects
  const rustShared: { root: string; deps: Table }[] = [];
  const add = (p: Omit<Package, "uses" | "data"> & Partial<Package>): Package => { const made: Package = { uses: [], data: {}, ...p }; out.packages.push(made); return made; };
  /** The folder name, for a manifest that gives no name. */
  const byFolder = (root: string, otherwise: string): string => (root === "" ? otherwise : nameOf(root));
  const readers: [RegExp, (file: string, source: string, root: string) => void][] = [
    [/^Directory\.Packages\.props$/, (_f, s) => { for (const m of s.matchAll(/<PackageVersion\b[^>]*>/g)) { const a = attributes(m[0]); if (a.Include) versions.set(a.Include, a.Version ?? ""); } }],
    [/^package\.json$/, (file, s, root) => {
      const data = table(JSON.parse(s.replace(/^\uFEFF/, ""))), lineOf = lineFinder(s);
      add({ ecosystem: "javascript", name: text(data.name) ?? byFolder(root, "javascript"), root, manifest: file, line: lineOf(Math.max(0, s.search(/"name"\s*:/))), data });
      for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
        const from = Math.max(0, s.indexOf(`"${section}"`));
        for (const [name, version] of Object.entries(table(data[section]))) out.thirdParty.push({ name, version: String(version), file, line: lineOf(Math.max(from, s.indexOf(`"${name}"`, from))), ecosystem: "javascript" });
      }
    }],
    [/^pyproject\.toml$/, (file, s, root) => {
      const { data, lines } = readToml(s), project = table(data.project), tool = table(data.tool), poetry = table(tool.poetry);
      const name = text(project.name) ?? text(poetry.name);
      const at = project.name ? lineAt(lines, "project", "name") : lineAt(lines, "tool", "poetry", "name");
      if (name || data["build-system"]) add({ ecosystem: "python", name: name ?? byFolder(root, "python"), root, manifest: file, line: name ? at : 1, data: data as Table });
      const many = (v: unknown, ...path: string[]): void => { for (const r of list(v)) { const q = typeof r === "string" ? requirement(r) : null; if (q) { const base = lineAt(lines, ...path), i = s.split("\n").findIndex((l, n) => n >= base - 1 && l.includes(q.name)); out.thirdParty.push({ ...q, file, line: i < 0 ? base : i + 1, ecosystem: "python" }); } } };
      many(project.dependencies, "project", "dependencies");
      for (const [k, v] of Object.entries(table(project["optional-dependencies"]))) many(v, "project", "optional-dependencies", k);
      for (const [k, v] of Object.entries(table(data["dependency-groups"]))) many(v, "dependency-groups", k);
      const named = (v: unknown, ...path: string[]): void => { for (const [k, d] of Object.entries(table(v))) if (k !== "python") out.thirdParty.push({ name: k, version: text(d) ?? text(table(d).version) ?? "*", file, line: lineAt(lines, ...path, k), ecosystem: "python" }); };
      named(poetry.dependencies, "tool", "poetry", "dependencies");
      named(poetry["dev-dependencies"], "tool", "poetry", "dev-dependencies");
      for (const g of Object.keys(table(poetry.group))) named(table(table(poetry.group)[g]).dependencies, "tool", "poetry", "group", g, "dependencies");
    }],
    [/^setup\.cfg$/, (file, s, root) => {
      let section = "", key = "";
      const found = new Map<string, { value: string; line: number }[]>();
      s.split("\n").forEach((l, n) => {
        const head = /^\[([^\]]+)\]/.exec(l), pair = /^([\w.-]+)\s*[=:]\s*(.*)$/.exec(l);
        if (/^\s*([#;]|$)/.test(l)) return;
        if (head) section = head[1];
        else if (pair) { key = `${section}.${pair[1]}`; found.set(key, pair[2] ? [{ value: pair[2].trim(), line: n + 1 }] : []); }
        else if (/^\s/.test(l)) found.get(key)?.push({ value: l.trim(), line: n + 1 });
      });
      const name = found.get("metadata.name")?.[0];
      if (name) add({ ecosystem: "python", name: name.value, root, manifest: file, line: name.line });
      for (const r of found.get("options.install_requires") ?? []) { const q = requirement(r.value); if (q) out.thirdParty.push({ ...q, file, line: r.line, ecosystem: "python" }); }
    }],
    [/^setup\.py$/, (file, s, root) => {
      if (!/\bsetup\s*\(/.test(s)) return;
      const lineOf = lineFinder(s), name = /\bname\s*=\s*(["'])([^"']+)\1/.exec(s), requires = /\binstall_requires\s*=\s*(\[[^\]]*\])?/.exec(s);
      add({ ecosystem: "python", name: name?.[2] ?? byFolder(root, "python"), root, manifest: file, line: name ? lineOf(name.index) : 1 });
      if (!name && !known.has(joined(root, "setup.cfg")) && !known.has(joined(root, "pyproject.toml"))) out.problems.push({ file, why: "its name is worked out when it runs" });
      if (requires && requires[1] === undefined) out.problems.push({ file, why: "its dependencies are worked out when it runs" });
      for (const m of (requires?.[1] ?? "").matchAll(/(["'])([^"']+)\1/g)) { const q = requirement(m[2]); if (q) out.thirdParty.push({ ...q, file, line: lineOf(requires!.index + requires![0].indexOf(m[0])), ecosystem: "python" }); }
    }],
    [/^requirements[\w.-]*\.txt$/, (file, s) => s.split("\n").forEach((l, n) => { if (/^\s*([#-]|$)/.test(l) || /^\s*(\.|\/|\w+:\/\/|git\+)/.test(l)) return; const q = requirement(l); if (q) out.thirdParty.push({ ...q, file, line: n + 1, ecosystem: "python" }); })],
    [/^Cargo\.toml$/, (file, s, root) => {
      const { data, lines } = readToml(s), pkg = table(data.package);
      const shared = table(table(data.workspace).dependencies);
      if (data.workspace) rustShared.push({ root, deps: shared });
      for (const [k, d] of Object.entries(shared)) if (!text(table(d).path)) out.thirdParty.push({ name: text(table(d).package) ?? k, version: text(d) ?? text(table(d).version) ?? "*", file, line: lineAt(lines, "workspace", "dependencies", k), ecosystem: "rust" });
      const name = text(pkg.name);
      if (!name) return;
      const made = add({ ecosystem: "rust", name, root, manifest: file, line: lineAt(lines, "package", "name"), data: data as Table });
      const from = (t: unknown, ...path: string[]): void => {
        for (const section of ["dependencies", "dev-dependencies", "build-dependencies"]) for (const [k, d] of Object.entries(table(table(t)[section]))) {
          const at = lineAt(lines, ...path, section, k);
          const own = rustShared.filter((w) => w.root === "" || root === w.root || root.startsWith(`${w.root}/`)).sort((a, b) => b.root.length - a.root.length)[0];
          const inherited = table(d).workspace === true;
          const dep = inherited ? own?.deps[k] : d;
          const path_ = text(table(dep).path);
          if (path_ !== undefined) { const to = normal(joined(inherited ? own!.root : root, path_)); if (to !== null) made.uses.push({ path: to, as: k, line: at }); }
          else if (!inherited) out.thirdParty.push({ name: text(table(d).package) ?? k, version: text(d) ?? text(table(d).version) ?? "*", file, line: at, ecosystem: "rust" });
        }
      };
      from(data);
      for (const [k, t] of Object.entries(table(data.target))) from(t, "target", k);
    }],
    [/\.csproj$/, (file, source, root) => {
      const s = source.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " ")), lineOf = lineFinder(s);
      const made = add({ ecosystem: "csharp", name: nameOf(file).replace(/\.csproj$/, ""), root, manifest: file, line: 1 });
      for (const m of s.matchAll(/<(ProjectReference|PackageReference)\b[^>]*>(?:(?:(?!<\/?(?:ProjectReference|PackageReference)\b)[\s\S])*?<Version>([^<]*)<\/Version>)?/g)) {
        const a = attributes(m[0].slice(0, m[0].indexOf(">") + 1)), line = lineOf(m.index);
        if (!a.Include) continue;
        if (m[1] === "PackageReference") { out.thirdParty.push({ name: a.Include, version: a.Version ?? m[2] ?? versions.get(a.Include) ?? "*", file, line, ecosystem: "csharp" }); continue; }
        const to = /\$\(/.test(a.Include) ? null : normal(joined(root, a.Include.replace(/\\/g, "/")));
        if (to !== null && known.has(to)) made.uses.push({ path: folderOf(to), line });
        else out.problems.push({ file, why: `line ${line}: the project ${a.Include} is not in this repository` });
      }
    }],
    [/\.sln$/, (file, s, root) => { for (const m of s.matchAll(/^Project\([^)]*\)\s*=\s*"[^"]*",\s*"([^"]+\.csproj)"/gm)) { const to = normal(joined(root, m[1].replace(/\\/g, "/"))); if (to === null || !known.has(to)) out.problems.push({ file, why: `the project ${m[1]} is not in this repository` }); } }],
    [/^go\.mod$/, (file, source, root) => {
      const replace: Record<string, string> = {};
      let block = "", made: Package | undefined;
      source.split("\n").forEach((raw, n) => {
        const l = raw.replace(/\/\/.*$/, "").trim();
        if (l === ")") { block = ""; return; }
        const open = /^(\w+)\s*\($/.exec(l);
        if (open) { block = open[1]; return; }
        const [word, ...rest] = block ? [block, ...l.split(/\s+/)] : l.split(/\s+/);
        const plain = rest.map((r) => r.replace(/^["`]|["`]$/g, ""));
        if (word === "module" && plain[0]) made = add({ ecosystem: "go", name: plain[0], root, manifest: file, line: n + 1, data: { replace } });
        else if (word === "require" && plain[1]) out.thirdParty.push({ name: plain[0], version: plain[1], file, line: n + 1, ecosystem: "go" });
        else if (word === "replace") { const arrow = plain.indexOf("=>"), to = plain[arrow + 1]; if (arrow > 0 && to?.startsWith(".")) { const folder = normal(joined(root, to)); if (folder !== null) replace[plain[0]] = folder; } }
      });
      if (!made) out.problems.push({ file, why: "it names no module" });
    }],
    [/^go\.work$/, (file, s, root) => { for (const m of s.replace(/\/\/.*$/gm, "").matchAll(/(?:^\s*use\s+|^\s+)(\.[^\s()]*)\s*$/gm)) { const to = normal(joined(root, m[1])); if (to === null || !known.has(joined(to, "go.mod"))) out.problems.push({ file, why: `the module ${m[1]} is not in this repository` }); } }],
  ];
  // Shared versions and the outer Cargo workspaces are needed by what is below them.
  const order = paths.filter(isManifest).sort((a, b) => Number(!a.endsWith(".props")) - Number(!b.endsWith(".props")) || a.split("/").length - b.split("/").length || (a < b ? -1 : 1));
  for (const file of order) {
    const source = await read(file);
    if (source === null) continue;
    try {
      readers.find(([re]) => re.test(nameOf(file)))![1](file, source, folderOf(file));
    } catch (e) {
      out.problems.push({ file, why: `it cannot be read: ${(e as Error).message}` });
    }
  }
  // One Python folder may have all three files; the first one that names it counts.
  const seen = new Map<string, Package>();
  for (const p of out.packages) {
    const key = `${p.ecosystem} ${p.root}${p.ecosystem === "csharp" ? ` ${p.name}` : ""}`, first = seen.get(key);
    if (!first) seen.set(key, p);
    else if (first.ecosystem === "python" && first.name === byFolder(first.root, "python") && p.name !== first.name) seen.set(key, { ...p, data: first.data });
  }
  out.packages = [...seen.values()];
  const own = new Set(out.packages.map((p) => `${p.ecosystem} ${p.name}`));
  const once = new Set<string>();
  out.thirdParty = out.thirdParty.filter((t) => { const k = `${t.ecosystem} ${t.name} ${t.version}`; if (own.has(`${t.ecosystem} ${t.name}`) || once.has(k)) return false; once.add(k); return true; });
  return out;
}
