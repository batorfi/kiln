// r44 T003: a stand-in for Zed. It writes down its arguments and what it was given of the environment. No test may start the real one: it would open files in the Zed that a person is working in.
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface PlayedZed { command: string; /** Each start: its arguments. */ starts(): string[][]; environment(): string }
export function playedZed(dir: string, exit = 0): PlayedZed {
  const command = join(dir, "zed"), log = join(dir, "zed-starts"), env = join(dir, "zed-environment");
  writeFileSync(command, `#!/bin/sh\nfor a in "$@"; do printf '%s\\0' "$a" >> '${log}'; done\nprintf '\\n\\0' >> '${log}'\nenv > '${env}'\nexit ${exit}\n`); chmodSync(command, 0o755);
  return { command, environment: () => (existsSync(env) ? readFileSync(env, "utf8") : ""), starts: () => { if (!existsSync(log)) return []; const out: string[][] = []; let one: string[] = []; for (const a of readFileSync(log, "utf8").split("\0").slice(0, -1)) if (a === "\n") { out.push(one); one = []; } else one.push(a); return out; } };
}
