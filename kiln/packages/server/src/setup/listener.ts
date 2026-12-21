// `kiln init`'s own browser-mode listener (r28, SETUP-1, contracts/first-run.md, research.md R2): reuses
// `http.ts`'s `startWebServer` as-is — loopback, Host/Origin + secret checked on every request before any
// route handler runs (`session.ts`'s own `checkRequest`), the SAME mechanism `kiln owner`'s own web server
// already uses. The secret here is truly ONE-TIME (FR-002): minted fresh in memory for this one process, never
// persisted — no store exists yet when setup's first two steps run (research.md R8), and a restart after a
// kill simply mints a new secret and prints a new URL, consistent with "one-time" rather than "per-store."
import { randomBytes } from "node:crypto";
import { startWebServer, type Route, type WebServer } from "../http.ts";
import { readSetupState, type SetupStateFile } from "#record/config/read.ts";

export interface SetupListener {
  readonly url: string;
  readonly secret: string;
  stop(): Promise<void>;
}

function currentStepRoute(configDir: string): Route {
  return {
    path: "/",
    handle(_req, res) {
      const state: SetupStateFile | undefined = readSetupState(configDir);
      const steps = state?.steps ?? {};
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ steps }));
    },
  };
}

/** Starts the listener and prints nothing itself — `init-commands.ts` owns what the person sees. */
export async function startSetupListener(opts: { configDir: string; port?: number }): Promise<SetupListener> {
  const secret = randomBytes(32).toString("hex");
  const server: WebServer = await startWebServer({ secret, port: opts.port, routes: [currentStepRoute(opts.configDir)] });
  return {
    url: `http://127.0.0.1:${server.port}/?secret=${secret}`,
    secret,
    stop: () => server.stop(),
  };
}
