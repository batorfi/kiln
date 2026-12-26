// r61 T058 (research R12, SC-006): the factory that setup has made is run by setup itself, so nobody needs a second command. It is `kiln owner` as its own process, tied to this one: when KILN ends, also by a kill, the owner sees its line to it break, and ends too.
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
export type OwnerState = { state: "none" | "starting" | "runs" } | { state: "ended"; why: string };
export interface Runs { start(store: string): void; stop(): Promise<void>; now(): OwnerState }
export class OwnerProcess implements Runs {
  private child: ChildProcess | null = null; private state: OwnerState = { state: "none" }; private ending = false;
  private readonly hostDir: string; private readonly changed: () => void;
  constructor(hostDir: string, changed: () => void = () => {}) { this.hostDir = hostDir; this.changed = changed; }
  now(): OwnerState { return this.state; }
  private to(s: OwnerState): void { this.state = s; this.changed(); }
  start(store: string): void {
    if (this.child) return;
    const child = spawn(process.execPath, [MAIN, "owner", "--store", store, "--host-dir", this.hostDir], { stdio: ["ignore", "pipe", "pipe", "ipc"] }); let said = "", wrong = "";
    this.child = child; this.ending = false; this.to({ state: "starting" });
    child.stdout!.setEncoding("utf8").on("data", (d: string) => { if (this.state.state !== "starting") return; said = (said + d).slice(-4000); if (/^ready$/m.test(said)) this.to({ state: "runs" }); });
    child.stderr!.setEncoding("utf8").on("data", (d: string) => { wrong = (wrong + d).slice(-4000); });
    const over = (why: string): void => { if (this.child !== child) return; this.child = null; this.to(this.ending ? { state: "none" } : { state: "ended", why }); };
    child.on("error", (e) => over(e.message)); child.on("exit", (code) => over(wrong.trim().split("\n").filter((l) => !l.startsWith("note:")).at(-1)?.replace(/^\w*Error: /, "").slice(0, 400) || `it ended by itself${code === null ? "" : `, with code ${code}`}`));
  }
  /** Ends it as a person would. One that does not end in ten seconds is killed. */
  async stop(): Promise<void> {
    const child = this.child; if (!child) return; this.ending = true;
    const gone = new Promise<void>((yes) => { child.once("exit", () => yes()); if (child.exitCode !== null || child.signalCode !== null) yes(); });
    child.kill("SIGTERM"); const timer = setTimeout(() => child.kill("SIGKILL"), 10_000); await gone; clearTimeout(timer);
  }
}
