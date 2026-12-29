// A small repository in the shape of KILN's own, with an invented part of somebody else: enough to make a package from.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { How } from "../../make.ts";

export const git = (cwd: string, ...a: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
export const put = (root: string, files: Record<string, string>): void => { for (const [p, text] of Object.entries(files)) { mkdirSync(dirname(join(root, p)), { recursive: true }); writeFileSync(join(root, p), text); } };
export const PART = { "kiln/package-lock.json": JSON.stringify({ packages: { "": {}, "node_modules/tea": { version: "2.0.0", license: "MIT" } } }) };
export function small(version: string, more: Record<string, string> = {}): { root: string; repo: string; how: How; commit(files: Record<string, string>): void } {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "k32-make-"))), repo = join(root, "repo"); mkdirSync(repo);
  put(repo, { LICENSE: "Apache\n", NOTICE: "KILN\n", "README.md": "# KILN\n", "specs/1/spec.md": "secret plans\n", "kiln/package.json": JSON.stringify({ version, engines: { node: ">=22.19.0" } }), ...PART, "kiln/packages/cli/src/main.ts": "console.log(1);\n", "kiln/packages/cli/tests/a.test.ts": "", "kiln.config/tiers.yaml": "worker: cheap\n", "kiln.config/models.yaml": "- id: x\n", ...more });
  git(repo, "init", "-q", "-b", "main"); git(repo, "add", "-A"); git(repo, "commit", "-qm", "first");
  const parts = (kiln: string): void => put(kiln, { "node_modules/tea/index.js": "export const tea = 1;\n", "node_modules/tea/index.d.ts": "export {};\n", "node_modules/tea/index.js.map": "{}", "node_modules/.bin/tea": "#!/bin/sh\n", "node_modules/tea/LICENSE": "MIT\n" });
  return { root, repo, how: { repo, version, out: join(root, "out"), parts }, commit: (files) => { put(repo, files); git(repo, "add", "-A"); git(repo, "commit", "-qm", "more"); } };
}
