// Somebody with an empty account, for the tests of the installer and of the update: a home of their own, with a quote and a blank in its name, and played programs that go before those of the machine.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PlayedReleases } from "./played-releases.ts";

let n = 0;
export interface Place { home: string; root: string; bin: string; kiln: string; env: NodeJS.ProcessEnv; tools: string; play(name: string, script: string): void }
export function person(dir: string, web: PlayedReleases): Place {
  const home = join(dir, `it's home ${++n}`), tools = join(home, ".tools"), bin = join(home, ".local/bin"); mkdirSync(tools, { recursive: true }); // a quote and a blank in the name
  const play = (name: string, script: string): void => { writeFileSync(join(tools, name), `#!/bin/sh\n${script}\n`); chmodSync(join(tools, name), 0o755); }; play("specify", "echo specify 1.0"); play("node", `exec '${process.execPath}' "$@"`);
  return { home, root: join(home, ".local/share/kiln"), bin, kiln: join(bin, "kiln"), tools, play, env: { HOME: home, PATH: `${tools}:/usr/bin:/bin:/usr/sbin`, TMPDIR: process.env.TMPDIR, SHELL: "/bin/zsh", KILN_RELEASES: web.base } };
}
/** As a person does it: the script comes from the net into `sh`. */
export const run = (p: Place, args: string[], script: string) => new Promise<{ code: number | null; out: string; err: string }>((yes) => { const c = spawn("/bin/sh", ["-s", "--", ...args], { env: p.env, cwd: p.home }); let out = "", err = ""; c.stdout.on("data", (d) => { out += d; }); c.stderr.on("data", (d) => { err += d; }); c.on("close", (code) => yes({ code, out, err })); c.stdin.on("error", () => {}); c.stdin.end(script); });
export const kiln = (p: Place, ...a: string[]) => spawnSync(p.kiln, a, { env: p.env, cwd: p.home, encoding: "utf8" });
export const wrote = (p: Place): string[] => readdirSync(p.home).filter((x) => x !== ".tools").sort();
/** The same without holding up this process: the releases may be played in it. */
export const later = (p: Place, ...a: string[]): Promise<{ code: number | null; out: string; err: string }> => new Promise((yes) => { const c = spawn(p.kiln, a, { env: p.env, cwd: p.home, stdio: ["ignore", "pipe", "pipe"] }); let out = "", err = ""; c.stdout.on("data", (d) => { out += d; }); c.stderr.on("data", (d) => { err += d; }); c.on("close", (code) => yes({ code, out, err })); });
