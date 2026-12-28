// r44 T007 (FR-004, FR-007, research R1): the one place that starts an editor, or the person's browser with a page of KILN. Its command is started with a list of arguments and never through a shell, so no file name can become a command.
import { spawn } from "node:child_process";
import { accessSync, constants, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";

const runs = (p: string): boolean => { try { accessSync(p, constants.X_OK); return statSync(p).isFile(); } catch { return false; } };
/** What Zed is given of KILN's own environment. The keys of model providers are not among it: Zed hands what it gets to its terminals and agents. */
const KEEPS = /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_[A-Z]+|TMPDIR|DISPLAY|WAYLAND_DISPLAY|XDG_[A-Z_]+|DBUS_SESSION_BUS_ADDRESS)$/;
const environment = (): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(process.env).filter(([k]) => KEEPS.test(k)));

/** Zed's own command. `KILN_ZED` names another one. In a test the installed Zed is never found: it would hand the files to the Zed that a person is working in (tried 2026-12-26). */
export function findZed(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.KILN_ZED !== undefined) return isAbsolute(env.KILN_ZED) && runs(env.KILN_ZED) ? env.KILN_ZED : null;
  if (env.NODE_TEST_CONTEXT !== undefined) return null;
  const path = (env.PATH ?? "").split(delimiter).filter(isAbsolute), app = "Zed.app/Contents/MacOS/cli";
  // on Linux `zed` can also be the event daemon of ZFS, in a folder for the system; `zeditor` is what distributions call the editor
  const all = [...path.filter((d) => !/\/sbin$/.test(d)).flatMap((d) => [join(d, "zeditor"), join(d, "zed")]), join(homedir(), ".local/bin/zed"), ...(process.platform === "darwin" ? [join("/Applications", app), join(homedir(), "Applications", app)] : [])];
  return all.find(runs) ?? null;
}

/** T029: what opens a page in the person's own browser. `KILN_BROWSER` names another one. A test never opens a page in the browser a person is working in. */
export function findBrowser(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.KILN_BROWSER !== undefined) return isAbsolute(env.KILN_BROWSER) && runs(env.KILN_BROWSER) ? env.KILN_BROWSER : null;
  if (env.NODE_TEST_CONTEXT !== undefined) return null;
  return (process.platform === "darwin" ? ["/usr/bin/open"] : (env.PATH ?? "").split(delimiter).filter(isAbsolute).map((d) => join(d, "xdg-open"))).find(runs) ?? null;
}
/** Only a page of KILN on this machine. Its address holds no secret: whoever sees the list of programs that run could read it there. Whether it opened. */
export function openPage(command: string, url: string, waitMs = 4000): Promise<boolean> {
  if (!/^http:\/\/127\.0\.0\.1:\d{2,5}\/[^\s"'<>\\]*$/.test(url) || url.includes("secret=")) return Promise.resolve(false);
  return new Promise((done) => {
    const child = spawn(command, [url], { stdio: "ignore", shell: false, detached: true, env: environment() }), timer = setTimeout(() => end(true), waitMs), end = (ok: boolean): void => { clearTimeout(timer); child.unref(); done(ok); };
    child.once("error", () => end(false)); child.once("exit", (code) => end(code === 0));
  });
}
/** Undefined: it opened. Zed's command ends as soon as Zed has taken the file; one that goes on for longer has started Zed itself. */
export function startZed(command: string, folder: string, file?: { path: string; line: number }, waitMs = 8000): Promise<string | undefined> {
  return new Promise((done) => {
    const child = spawn(command, [folder, ...(file ? [`${file.path}:${file.line}`] : [])], { stdio: "ignore", shell: false, detached: true, cwd: folder, env: environment() });
    const timer = setTimeout(() => end(undefined), waitMs), end = (said: string | undefined): void => { clearTimeout(timer); child.unref(); done(said); };
    child.once("error", () => end("it could not be started")); child.once("exit", (code) => end(code === 0 ? undefined : "it ended with an error"));
  });
}
/** r67 (d11): a text in the editor that a person set for their terminal (`VISUAL` or `EDITOR`). The file is only theirs, and is gone afterwards. Null: none is set. */
export async function editText(text: string, name: string, env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const [command, ...args] = (env.VISUAL || env.EDITOR || "").split(/\s+/).filter(Boolean); if (!command) return null;
  const at = mkdtempSync(join(tmpdir(), "kiln-edit-")), file = join(at, name);
  try {
    writeFileSync(file, text, { mode: 0o600 });
    const code = await new Promise<number | null>((done) => { const child = spawn(command, [...args, file], { stdio: "inherit", shell: false, env: { ...environment(), ...(env.TERM ? { TERM: env.TERM } : {}) } }); child.once("error", () => done(-1)); child.once("exit", done); });
    if (code !== 0) throw new Error(code === -1 ? `"${command}" could not be started: set EDITOR to the editor you use` : "the editor ended with an error: nothing was changed");
    return readFileSync(file, "utf8");
  } finally { rmSync(at, { recursive: true, force: true }); }
}
