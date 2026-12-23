// r34: a notebook in a temporary KILN home, and a small git repository — for the tests of capture, the notebook and promotion.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Notebook, type SharedPlace } from "#bench/notebook.ts";
import { BenchStore } from "#bench/store.ts";

export const gitIn = (cwd: string, ...args: string[]): string =>
  execFileSync("git", ["-c", "user.name=T", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
export function write(root: string, files: Record<string, string | Uint8Array>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}
export function repository(root: string, files: Record<string, string>): string {
  write(root, files);
  gitIn(root, "init", "-q");
  gitIn(root, "add", "-A");
  gitIn(root, "commit", "-q", "-m", "first");
  return gitIn(root, "rev-parse", "HEAD").trim();
}

export interface Desk { root: string; home: string; store: BenchStore; notebook: Notebook }
export async function withDesk(run: (d: Desk) => void | Promise<void>, shared: (root: string) => SharedPlace[] = () => []): Promise<void> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k34desk-")));
  const home = join(root, "home");
  const store = new BenchStore(home);
  try {
    await run({ root, home, store, notebook: new Notebook(store, { defaultFolders: [join(home, "notebook")], shared: shared(root) }) });
  } finally {
    store.close();
    rmSync(root, { recursive: true, force: true });
  }
}
