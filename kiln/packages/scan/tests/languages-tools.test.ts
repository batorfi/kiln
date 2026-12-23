// r43 T013–T016 (SC-003): the readers beside the languages' own tools, over real code. A tool that is not installed skips its test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { go } from "#scan/lang/go.ts";
import { readManifests } from "#scan/lang/manifests.ts";
import { python } from "#scan/lang/python.ts";

const run = (cmd: string, args: string[], cwd?: string): string | null => {
  try {
    return execFileSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "ignore"], timeout: 110_000, env: { ...process.env, GOFLAGS: "-mod=mod", GOPROXY: "off", GOTOOLCHAIN: "local", CARGO_NET_OFFLINE: "true", DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" } });
  } catch {
    return null;
  }
};
/** What only one side has. */
const differences = (ours: Iterable<string>, theirs: Iterable<string>): { missed: string[]; invented: string[] } => { const a = new Set(ours), b = new Set(theirs); return { missed: [...b].filter((x) => !a.has(x)), invented: [...a].filter((x) => !b.has(x)) }; };
const FIXTURES = join(import.meta.dirname, "fixtures/languages");

const AST = `
import ast, json, os, sys, sysconfig, warnings
warnings.simplefilter("ignore")
root = sysconfig.get_paths()["stdlib"]
for folder, dirs, files in os.walk(root):
    dirs[:] = sorted(d for d in dirs if d not in ("site-packages", "__pycache__", "lib2to3", "test", "tests"))
    for name in sorted(files):
        if not name.endswith(".py"): continue
        path = os.path.join(folder, name)
        try:
            text = open(path, encoding="utf-8", newline="").read(); tree = ast.parse(text)
        except (SyntaxError, UnicodeDecodeError, ValueError): continue
        found = []
        for n in ast.walk(tree):
            if isinstance(n, ast.Import): found += ["import %d %s" % (n.lineno, a.name) for a in n.names]
            elif isinstance(n, ast.ImportFrom): found.append("import %d %s%s %s" % (n.lineno, "." * n.level, n.module or "", ",".join(a.name for a in n.names)))
            elif isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)): found.append("def %s %d-%d" % (n.name, n.lineno, n.end_lineno))
        print(json.dumps([path, found]))
`;
test("Python: every import and definition of the standard library, as Python's own parser sees them", (t) => {
  const out = run("python3", ["-I", "-c", AST]);
  if (out === null) return t.skip("python3 is not installed");
  const missed: string[] = [], invented: string[] = [];
  let total = 0, files = 0;
  for (const line of out.trim().split("\n")) {
    const [path, theirs] = JSON.parse(line) as [string, string[]];
    const f = python.read(path, readFileSync(path, "utf8"));
    const ours = [...f.imports.filter((i) => !i.computed).map((i) => `import ${i.line} ${i.name}${i.names ? ` ${i.names.join(",")}` : ""}`), ...f.definitions.filter((d) => d.kind !== "constant").map((d) => `def ${d.name} ${d.line}-${d.endLine}`)];
    const d = differences(ours, theirs);
    const lines = readFileSync(path, "utf8").split("\n");
    missed.push(...d.missed.map((x) => `${path}: ${x}`));
    invented.push(...d.invented.filter((x) => !/import_module|__import__/.test(lines[Number(/ (\d+)/.exec(x)?.[1] ?? 1) - 1] ?? "")).map((x) => `${path}: ${x}`));
    total += theirs.length;
    files++;
  }
  t.diagnostic(`${files} files, ${total} facts, ${missed.length} missed, ${invented.length} invented`);
  assert.ok(files > 100);
  assert.deepEqual({ missed: missed.slice(0, 20), invented: invented.slice(0, 20) }, { missed: [], invented: [] });
});

test("Go: every import of the standard library, as `go list` reports it", (t) => {
  const root = run("go", ["env", "GOROOT"])?.trim();
  const out = root ? run("go", ["list", "-e", "-json=Dir,GoFiles,CgoFiles,Imports,ImportMap,TestGoFiles,TestImports,XTestGoFiles,XTestImports", "std"], join(root, "src")) : null;
  if (out === null) return t.skip("go is not installed");
  interface Pkg { Dir: string; GoFiles?: string[]; CgoFiles?: string[]; Imports?: string[]; ImportMap?: Record<string, string>; TestGoFiles?: string[]; TestImports?: string[]; XTestGoFiles?: string[]; XTestImports?: string[] }
  const packages = JSON.parse(`[${out.trim().replace(/\n\}\n\{/g, "\n},\n{")}]`) as Pkg[];
  const wrong: string[] = [];
  let total = 0;
  for (const p of packages) {
    const back = new Map(Object.entries(p.ImportMap ?? {}).map(([a, b]) => [b, a]));
    for (const [files, imports] of [[[...(p.GoFiles ?? []), ...(p.CgoFiles ?? [])], p.Imports], [p.TestGoFiles, p.TestImports], [p.XTestGoFiles, p.XTestImports]] as const) {
      const ours = (files ?? []).flatMap((f) => go.read(f, readFileSync(join(p.Dir, f), "utf8")).imports.map((i) => i.name));
      const d = differences(ours, (imports ?? []).map((i) => (back.get(i) ?? i).replace(/^vendor\//, ""))); // the standard library keeps copies, under names of its own
      total += imports?.length ?? 0;
      wrong.push(...d.missed.map((x) => `${p.Dir}: missed ${x}`), ...d.invented.map((x) => `${p.Dir}: invented ${x}`));
    }
  }
  t.diagnostic(`${packages.length} packages, ${total} imports, ${wrong.length} wrong`);
  assert.ok(packages.length > 100);
  assert.deepEqual(wrong.slice(0, 20), []);
});

test("Rust: packages, their folders and local dependencies, as `cargo metadata` reports them", async (t) => {
  const repo = join(FIXTURES, "rust/repo");
  const out = run("cargo", ["metadata", "--no-deps", "--format-version", "1", "--offline"], repo);
  if (out === null) return t.skip("cargo is not installed");
  const theirs = (JSON.parse(out) as { packages: { name: string; manifest_path: string; dependencies: { name: string; path?: string | null }[] }[] }).packages;
  const files = ["Cargo.toml", ...theirs.map((p) => p.manifest_path.slice(repo.length + 1))];
  const ours = (await readManifests(files, async (p) => readFileSync(join(repo, p), "utf8"))).packages;
  assert.deepEqual(ours.map((p) => `${p.name} ${p.manifest} ${p.uses.map((u) => u.path).sort().join(",")}`).sort(), theirs.map((p) => `${p.name} ${p.manifest_path.slice(repo.length + 1)} ${p.dependencies.filter((d) => d.path).map((d) => d.path!.slice(repo.length + 1)).sort().join(",")}`).sort());
});

test("C#: project references, as `dotnet` reports them", async (t) => {
  const repo = join(FIXTURES, "csharp/repo");
  if (run("dotnet", ["--version"]) === null) return t.skip("dotnet is not installed");
  const files = ["Shop.Api", "Shop.Orders", "Shop.Pricing", "Shop.Stock"].map((n) => `src/${n}/${n}.csproj`);
  const ours = (await readManifests(files, async (p) => readFileSync(join(repo, p), "utf8"))).packages;
  for (const p of ours) {
    const out = run("dotnet", ["list", join(repo, p.manifest), "reference"]);
    if (out === null) return t.skip("dotnet could not list the references");
    assert.deepEqual(p.uses.map((u) => u.path), [...out.matchAll(/^\.\.[\\/](\S+?)[\\/]\S+\.csproj$/gm)].map((m) => `src/${m[1]}`), p.name);
  }
});
