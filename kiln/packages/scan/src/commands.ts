// r43 T025 (FR-016, FR-017): the commands with which a repository says it is built, tested and started, in six languages, each with the file it was found in. Found, never run.
// The Merge gate and a factory's own baseline keep `buildBuildAndTest` (npm scripts in the top folder only): what a gate runs does not change because a scan learned more.
import { looksVendored } from "./kilnignore.ts";
import { folderOf, joined, nameOf } from "./lang/reader.ts";
import { shown } from "./profile.ts";
import type { Reader } from "./source.ts";
import { outOfMap } from "./structure.ts";
import { isTestFile } from "./tests.ts";

export interface FoundCommands {
  buildCommands: string[];
  testCommands: string[];
  runCommands: string[];
  /** Command → the file and line that say so. */
  from: Record<string, string>;
}
const quoted = (folder: string): string => (/^[\w./-]+$/.test(folder) ? folder : `'${folder.replaceAll("'", "'\\''")}'`);

export async function findCommands(source: Reader, paths: string[]): Promise<FoundCommands> {
  const out: FoundCommands = { buildCommands: [], testCommands: [], runCommands: [], from: {} };
  const files = paths.filter((p) => !looksVendored(p) && !outOfMap(p));
  const add = (kind: "buildCommands" | "testCommands" | "runCommands", folder: string, command: string, at: string): void => {
    const full = folder === "" ? command : `cd ${quoted(folder)} && ${command}`;
    if (out[kind].includes(full)) return;
    out[kind].push(full);
    out.from[full] = at;
  };
  /** The outermost of these files: a workspace's own manifest speaks for its members. */
  const outermost = (is: (name: string) => boolean): string[] => {
    const all = files.filter((p) => is(nameOf(p))).sort((a, b) => a.split("/").length - b.split("/").length);
    const taken: string[] = [];
    return all.filter((p) => { const f = folderOf(p); if (taken.some((t) => t === "" || f === t || f.startsWith(`${t}/`))) return false; taken.push(f); return true; });
  };
  const hasTests = (folder: string, ending: RegExp): boolean => files.some((p) => (folder === "" || p.startsWith(`${folder}/`)) && ending.test(p) && isTestFile(p));

  for (const file of outermost((n) => /^(GNUm|M|m)akefile$/.test(n))) {
    for (const [i, l] of ((await source.text(file)) ?? "").split("\n").entries()) {
      const target = /^(build|test|check|run|start|dev|serve|setup|install)\s*:(?!=)/.exec(l)?.[1];
      if (target) add(/test|check/.test(target) ? "testCommands" : /run|start|dev|serve/.test(target) ? "runCommands" : "buildCommands", folderOf(file), `make ${target}`, `${file}:${i + 1}`);
    }
  }
  for (const file of outermost((n) => n === "package.json")) {
    const text = (await source.text(file)) ?? "";
    let scripts: Record<string, unknown> = {};
    try { scripts = (JSON.parse(text) as { scripts?: Record<string, unknown> }).scripts ?? {}; } catch { continue; } // the structure pass names a manifest that cannot be read
    for (const [name, script] of Object.entries(scripts)) {
      if (typeof script !== "string" || !/^[\w:.-]+$/.test(name)) continue;
      const kind = /build/.test(name) ? "buildCommands" : /test/.test(name) ? "testCommands" : /^(start|dev|serve)$/.test(name) ? "runCommands" : null;
      const line = text.split("\n").findIndex((l) => l.includes(`"${name}"`)) + 1;
      if (kind) add(kind, folderOf(file), shown(name, script), `${file}:${Math.max(1, line)}`);
    }
  }
  for (const file of outermost((n) => n === "Cargo.toml")) { add("buildCommands", folderOf(file), "cargo build", `${file}:1`); add("testCommands", folderOf(file), "cargo test", `${file}:1`); }
  for (const file of outermost((n) => n === "go.work" || n === "go.mod")) {
    // `./...` stops at the edge of a module, so in a work space each module has its own command.
    const modules = nameOf(file) === "go.work" ? files.filter((p) => nameOf(p) === "go.mod" && (folderOf(file) === "" || p.startsWith(`${folderOf(file)}/`))) : [file];
    for (const m of modules) { add("buildCommands", folderOf(m), "go build ./...", `${m}:1`); if (hasTests(folderOf(m), /\.go$/)) add("testCommands", folderOf(m), "go test ./...", `${m}:1`); }
  }
  const solutions = outermost((n) => /\.slnx?$/.test(n));
  for (const file of solutions.length > 0 ? solutions : outermost((n) => n.endsWith(".csproj"))) {
    add("buildCommands", folderOf(file), `dotnet build ${quoted(nameOf(file))}`, `${file}:1`);
    if (hasTests(folderOf(file), /\.cs$/)) add("testCommands", folderOf(file), `dotnet test ${quoted(nameOf(file))}`, `${file}:1`);
  }
  for (const file of outermost((n) => /^(pyproject\.toml|setup\.py|setup\.cfg|tox\.ini|pytest\.ini|requirements[\w.-]*\.txt)$/.test(n))) {
    const folder = folderOf(file);
    if (!hasTests(folder, /\.py$/)) continue;
    let at: string | undefined;
    for (const p of files.filter((f) => folderOf(f) === folder && /^(pyproject\.toml|setup\.cfg|setup\.py|tox\.ini|pytest\.ini|conftest\.py|requirements[\w.-]*\.txt)$/.test(nameOf(f)))) {
      const line = ((await source.text(p)) ?? "").split("\n").findIndex((l) => /\bpytest\b/.test(l));
      if (line >= 0) { at = `${p}:${line + 1}`; break; }
    }
    if (at) add("testCommands", folder, "python3 -m pytest", at);
    else add("testCommands", folder, "python3 -m unittest", `${file}:1`);
  }
  return out;
}
