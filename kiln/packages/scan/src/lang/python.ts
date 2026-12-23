// r43 T013: Python.
import { callsIn, withoutDeclarations, closing, emptyFacts, Blanker, folderOf, joined, lineFinder, nameOf, under, type CodeIndex, type FileFacts, type LanguageReader, type Resolution, type Resolver } from "./reader.ts";

const NOT_A_CALL = new Set("if elif while for return and or not in is lambda assert del with yield await print def class except raise import from".split(" ").filter((w) => w !== "print"));
/** `sys.stdlib_module_names`. A folder of this repository without `__init__.py` does not hide one of these. */
const STANDARD = new Set("abc aifc antigravity argparse array ast asynchat asyncio asyncore atexit audioop base64 bdb binascii bisect builtins bz2 cProfile calendar cgi cgitb chunk cmath cmd code codecs codeop collections colorsys compileall concurrent configparser contextvars copy copyreg crypt csv ctypes curses dataclasses datetime dbm decimal difflib dis distutils doctest email encodings ensurepip enum errno faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc genericpath getopt getpass gettext glob graphlib grp gzip hashlib heapq hmac html http idlelib imaplib imghdr imp importlib inspect io ipaddress itertools json keyword lib2to3 linecache locale logging lzma mailbox mailcap marshal math mimetypes mmap modulefinder msilib msvcrt multiprocessing netrc nis nntplib nt ntpath nturl2path numbers opcode operator optparse os ossaudiodev pathlib pdb pickle pickletools pipes pkgutil platform plistlib poplib posix posixpath pprint profile pstats pty pwd py_compile pyclbr pydoc pydoc_data pyexpat queue quopri random re readline reprlib resource rlcompleter runpy sched secrets select selectors shelve shlex shutil signal site smtpd smtplib sndhdr socket socketserver spwd sqlite3 sre_compile sre_constants sre_parse ssl stat statistics string stringprep struct subprocess sunau symtable sys sysconfig syslog tabnanny tarfile telnetlib tempfile termios textwrap this threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle turtledemo types typing unicodedata unittest urllib uu uuid venv warnings wave weakref webbrowser winreg winsound wsgiref xdrlib xml xmlrpc zipapp zipfile zipimport zlib zoneinfo __future__ _thread compression annotationlib".split(" "));

/** `spans` gets each text that goes over several lines. */
export function blankPython(text: string, spans: [number, number][] = []): string {
  const b = new Blanker(text);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "#") { const end = text.indexOf("\n", i); b.blank(i, end < 0 ? text.length : end); if (end < 0) break; i = end; }
    else if (c === '"' || c === "'") {
      const long = text.startsWith(c.repeat(3), i), mark = long ? c.repeat(3) : c;
      // A text over several lines without three quotes: a backslash before the line's end, which `closing` steps over.
      const end = closing(text, i + mark.length, mark, { lines: long });
      b.blank(i + mark.length, end);
      if (text.slice(i, end).includes("\n")) spans.push([i, end]);
      i = end + (long ? 2 : 0);
    }
  }
  return b.done();
}

function read(_path: string, source: string): FileFacts {
  const text = source.replace(/\r\n?/g, (m) => (m.length === 2 ? " \n" : "\n"));
  const spans: [number, number][] = [];
  const code = blankPython(text, spans), lineOf = lineFinder(text), facts = emptyFacts();
  const flat = code.replace(/\\\n/g, "  "); // a continued line, with every position where it was
  const found: { at: number; name: string; names?: string[]; computed?: boolean }[] = [];
  const names = (list: string): string[] => list.replace(/[()]/g, " ").split(",").map((n) => n.trim().split(/\s+/)[0]).filter((n) => n !== "");
  for (const m of flat.matchAll(/(?:^|[;:])[ \t\f]*(from[ \t]+(\.[. \t]*)?([^\W\d][\w.]*(?:[ \t]*\.[ \t]*\w+)*)?[ \t]*import\b[ \t]*(\([^)]*\)|[^\n;]*))/gm)) found.push({ at: m.index + m[0].indexOf(m[1]), name: (m[2] ?? "").replace(/\s/g, "") + (m[3] ?? "").replace(/\s/g, ""), names: names(m[4]) });
  for (const m of flat.matchAll(/(?:^|[;:])[ \t\f]*(import[ \t]+([^\W\d][^\n;]*))/gm)) for (const name of m[2].split(",").map((n) => n.trim().split(/\s+as\s+/)[0].replace(/\s/g, ""))) if (/^[\w.]+$/.test(name)) found.push({ at: m.index + m[0].indexOf(m[1]), name });
  for (const m of code.matchAll(/(?<![\w])(?:import_module|__import__)\s*\(\s*(?:[rubf]*(["'])([^"'\n]*)\1\s*([,)]))?/gi)) {
    const end = m.index + m[0].length;
    if (m[3]) found.push({ at: m.index, name: text.slice(end - m[0].length, end).replace(/^[^"']*["']/, "").replace(/["'][^"']*$/, "") });
    else if (!/\bdef\s+$/.test(code.slice(Math.max(0, m.index - 8), m.index))) { const shown = /^\s*[rub]*(["'])(.*?)\1/i.exec(text.slice(end)); found.push({ at: m.index, name: shown ? `${shown[2]} + …` : "(built at run time)", computed: true }); }
  }
  facts.imports = found.sort((a, b) => a.at - b.at).map(({ at, ...i }) => ({ ...i, line: lineOf(at) }));

  const lines = code.split("\n"), indentOf = (l: string): number => { let n = 0; for (const c of l) { if (c === " ") n++; else if (c === "\t") n += 8 - (n % 8); else break; } return n; };
  /** Lines inside open brackets or a long text, or after a backslash, do not end a block, whatever their indent. */
  const depthAt: number[] = [];
  let depth = 0;
  for (const l of lines) { depthAt.push(depth); for (const c of l) { if ("([{".includes(c)) depth++; else if (")]}".includes(c)) depth = Math.max(0, depth - 1); } }
  for (const [a, z] of spans) for (let n = lineOf(a); n < lineOf(z); n++) depthAt[n] ||= 1;
  lines.forEach((l, n) => { if (/\\\s*$/.test(l) && n + 1 < lines.length) depthAt[n + 1] ||= 1; });
  const classes: number[] = []; // indents of the classes that are open
  lines.forEach((l, n) => {
    if (l.trim() === "" || depthAt[n] > 0) return;
    const indent = indentOf(l);
    while (classes.length > 0 && indent <= classes.at(-1)!) classes.pop();
    const m = /^\s*(?:async\s+)?(def|class)\s+(\w+)/.exec(l), constant = /^([^\W\d]\w*)\s*(?::[^=]+)?=(?!=)/.exec(l);
    if (m) {
      let end = n;
      for (let k = n + 1; k < lines.length; k++) { if (lines[k].trim() === "" && depthAt[k] === 0) continue; if (depthAt[k] === 0 && indentOf(lines[k]) <= indent) break; end = k; }
      facts.definitions.push({ name: m[2], kind: m[1] === "class" ? "class" : classes.length > 0 ? "method" : "function", line: n + 1, endLine: end + 1 });
      if (m[1] === "class") classes.push(indent);
    } else if (constant) { let end = n; while (end + 1 < lines.length && depthAt[end + 1] > 0) end++; facts.definitions.push({ name: constant[1], kind: "constant", line: n + 1, endLine: end + 1 }); }
  });
  facts.calls = withoutDeclarations(callsIn(code, lineOf, NOT_A_CALL), facts.definitions);
  return facts;
}

async function resolver(index: CodeIndex): Promise<Resolver> {
  const files = [...index.files].filter((f) => /\.pyi?$/.test(f));
  const isPackage = (folder: string): boolean => index.files.has(joined(folder, "__init__.py")) || index.files.has(joined(folder, "__init__.pyi"));
  const pythonFolders = new Set<string>();
  for (const f of files) for (let d = folderOf(f); ; d = folderOf(d)) { pythonFolders.add(d); if (d === "") break; }
  /** Folders from which names are counted: what a package's outermost folder is in, each declared package's folder and its `src`, and the repository. */
  const roots = new Set<string>(["", "src"]);
  for (const p of index.packages) if (p.ecosystem === "python") roots.add(p.root).add(joined(p.root, "src"));
  for (const f of files) { let d = folderOf(f); if (d === "" || !isPackage(d)) continue; while (d !== "" && isPackage(folderOf(d))) d = folderOf(d); roots.add(folderOf(d)); }
  const fileOf = (path: string): string | null => [`${path}.py`, `${path}.pyi`, joined(path, "__init__.py"), joined(path, "__init__.pyi")].find((p) => index.files.has(p)) ?? null;
  const exists = (path: string): boolean => fileOf(path) !== null || pythonFolders.has(path);
  const near = (from: string) => (a: string, b: string): number => shared(b, from) - shared(a, from) || b.length - a.length;
  const shared = (root: string, from: string): number => { let n = 0; const x = root.split("/"), y = from.split("/"); while (n < x.length && x[n] === y[n] && x[n] !== "") n++; return n; };

  /** What `from <base> import <names>` or `import <base>` leads to, below one folder. */
  const lead = (base: string, names: string[] | undefined): Resolution[] => {
    const own = fileOf(base);
    if (!names) return own ? [{ file: own }] : pythonFolders.has(base) ? [{ folder: base }] : [{ unresolved: "there is no such module in this commit" }];
    const out: Resolution[] = [];
    for (const n of names) {
      const sub = n === "*" ? null : fileOf(joined(base, n));
      if (sub) out.push({ file: sub });
      else if (own) out.push({ file: own });
      else if (n !== "*" && pythonFolders.has(joined(base, n))) out.push({ folder: joined(base, n) });
      else out.push({ unresolved: pythonFolders.has(base) ? `${n} is not in this commit` : "there is no such module in this commit" });
    }
    return out;
  };
  return (imp, from) => {
    if (imp.computed) return [{ unresolved: "the name is built at run time" }];
    const dots = /^\.*/.exec(imp.name)![0].length, path = imp.name.slice(dots).replaceAll(".", "/");
    if (dots > 0) {
      let folder: string | null = folderOf(from);
      for (let i = 1; i < dots; i++) folder = folder === "" ? null : folderOf(folder!);
      return folder === null ? [{ unresolved: "it leads out of the repository" }] : lead(joined(folder, path), imp.names);
    }
    const first = path.split("/")[0], here = folderOf(from);
    // A script finds what lies beside it; a module of a package does not.
    const from_ = [...(isPackage(here) ? [] : [here]), ...[...roots].filter((r) => r !== here || isPackage(here)).sort(near(from))].filter((r) => exists(joined(r, first)));
    const real = from_.filter((r) => fileOf(joined(r, first)) !== null);
    if (from_.length === 0 || (STANDARD.has(first) && real.length === 0)) return [{ external: first }];
    for (const r of [...real, ...from_]) { const found = lead(joined(r, path), imp.names); if (!found.some((x) => "unresolved" in x)) return found; }
    if (real.length === 0 && !index.packages.some((p) => p.ecosystem === "python" && under(p.root, joined(from_[0], first)) && p.name.replaceAll("-", "_") === first)) {
      // Only a folder has this name, and it does not hold what is asked for: more likely a package of others, such as `docker` beside a folder `docker/`.
      return exists(joined(from_[0], path.split("/").slice(0, 2).join("/"))) && path.includes("/") ? lead(joined(from_[0], path), imp.names) : [{ external: first }];
    }
    return lead(joined((real[0] ?? from_[0]), path), imp.names);
  };
}

export const python: LanguageReader = {
  languages: ["Python"], extensions: [".py", ".pyi"], blank: (t) => blankPython(t), read, resolver,
  isEntry: (path) => /^(__main__|main|cli|manage|wsgi|asgi)\.py$/.test(nameOf(path)),
};
