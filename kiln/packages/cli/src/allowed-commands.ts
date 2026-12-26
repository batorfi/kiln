// r63 T030 (FR-033, FR-034, research R9): which commands KILN may run for a factory. A file of this machine, one for each factory, so that two of them never write the same one. It never travels with the project: whoever clones it allows them for themselves.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { AllowedCommands, CommandSet } from "#durable/types.ts";
import { commandsFault } from "#durable/walk/commands.ts";

/** A name of a factory as a name of a file, also where it has signs that no file may have. */
const fileOf = (dir: string, factory: string): string => join(dir, `${factory.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80)}-${createHash("sha256").update(factory).digest("hex").slice(0, 8)}.json`);
const digestOf = (s: CommandSet, lists: string | null): string => createHash("sha256").update(JSON.stringify([s.commands, s.packages ?? null, s.local ?? null, s.variables ?? [], s.minutes ?? 10, lists])).digest("hex").slice(0, 16);
/** Null: nobody allowed any. A file that cannot be understood allows nothing, and says so. */
export async function readAllowed(dir: string, factory: string): Promise<(AllowedCommands & { lists: string | null }) | null> {
  let text: string; try { text = await readFile(fileOf(dir, factory), "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw new Error(`the list of allowed commands cannot be read: ${(e as Error).message}`); }
  let x: Record<string, unknown>; try { x = JSON.parse(text) as Record<string, unknown>; } catch { throw new Error("the list of allowed commands cannot be understood. Allow them again"); }
  const { factory: f, by, at, lists, ...set } = x; if (f !== factory || typeof by !== "string" || typeof at !== "number" || !(lists === null || typeof lists === "string") || commandsFault(set) !== null) throw new Error("the list of allowed commands cannot be understood. Allow them again");
  const s = set as unknown as CommandSet; return { commands: s.commands, packages: s.packages ?? null, ...(s.local !== undefined ? { local: s.local } : {}), variables: s.variables ?? [], minutes: s.minutes ?? 10, by, at, lists, digest: digestOf(s, lists) };
}
export async function writeAllowed(dir: string, factory: string, set: CommandSet, o: { by: string; at: number; lists: string | null }): Promise<void> {
  await mkdir(dir, { recursive: true, mode: 0o700 }); const to = fileOf(dir, factory), part = `${to}.${process.pid}.new`; await rm(part, { force: true });
  await writeFile(part, `${JSON.stringify({ factory, ...set, by: o.by, at: o.at, lists: o.lists }, null, 2)}\n`, { flag: "wx", mode: 0o600 }); await rename(part, to);
}

/** The files that say which packages a project has, or what runs while they are fetched. A change in one of them asks for a new yes. */
const LISTS = /^(?:package\.json|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc|\.yarnrc(?:\.yml)?|\.pnpmfile\.c?js|bun\.lockb?|deno\.(?:json|jsonc|lock)|go\.(?:mod|sum|work)|Cargo\.(?:toml|lock)|build\.rs|requirements[^/]*\.(?:txt|in)|pyproject\.toml|setup\.(?:py|cfg)|uv\.lock|poetry\.lock|Pipfile(?:\.lock)?|Gemfile(?:\.lock)?|[^/]+\.(?:csproj|fsproj|vbproj|sln|slnx|props|targets)|packages\.(?:lock\.json|config)|nuget\.config|composer\.(?:json|lock)|pom\.xml|(?:build|settings)\.gradle(?:\.kts)?|Makefile)$/i;
export const isList = (path: string): boolean => LISTS.test(basename(path));
/** A digest over these files. `paths` are all files of the project, as Git names them. */
export async function listsOf(paths: readonly string[], read: (path: string) => Promise<Buffer | null>): Promise<string> {
  const h = createHash("sha256"); for (const p of [...new Set(paths)].filter((x) => isList(x) && !/(?:^|\/)node_modules\//.test(x)).sort()) { const b = await read(p); h.update(`${p}\0${b === null ? "none" : createHash("sha256").update(b).digest("hex")}\0`); } return h.digest("hex");
}

/** What this project most likely needs, for a person to look at. Nothing of it runs without their yes. */
export async function suggest(paths: readonly string[], read: (path: string) => Promise<Buffer | null>): Promise<{ commands: string[]; packages: string | null }> {
  const top = new Set(paths.filter((p) => !p.includes("/")));
  if (top.has("package.json")) {
    let p: { scripts?: Record<string, unknown>; dependencies?: object; devDependencies?: object; packageManager?: unknown } = {}; try { p = JSON.parse((await read("package.json"))!.toString("utf8")) as typeof p; } catch { /* the person writes them */ }
    const tool = top.has("pnpm-lock.yaml") ? "pnpm" : top.has("yarn.lock") ? "yarn" : "npm", has = (n: string): boolean => typeof p.scripts?.[n] === "string" && !/no test specified/.test(String(p.scripts[n]));
    const packages = tool === "pnpm" ? "pnpm install --frozen-lockfile" : tool === "yarn" ? "yarn install --immutable" : top.has("package-lock.json") || top.has("npm-shrinkwrap.json") ? "npm ci" : "npm install", needs = Object.keys({ ...p.dependencies, ...p.devDependencies }).length > 0;
    return { commands: [...(has("test") ? [`${tool} test`] : []), ...["build", "typecheck", "lint"].filter(has).map((n) => `${tool} run ${n}`)], packages: needs ? packages : null };
  }
  if (top.has("Cargo.toml")) return { commands: ["cargo test --offline"], packages: "cargo fetch" };
  if (top.has("go.mod")) return { commands: ["go vet ./...", "go test ./..."], packages: top.has("go.sum") ? "go mod download" : null };
  if ([...top].some((p) => /\.(?:slnx?|csproj)$/i.test(p))) return { commands: ["dotnet test --no-restore"], packages: "dotnet restore" };
  if (top.has("pyproject.toml") || top.has("requirements.txt")) return top.has("uv.lock") ? { commands: ["uv run --offline pytest"], packages: "uv sync --frozen" } : { commands: [".venv/bin/python -m pytest"], packages: `python3 -m venv .venv && .venv/bin/pip install ${top.has("requirements.txt") ? "-r requirements.txt" : "-e ."}` };
  return { commands: [], packages: null };
}
