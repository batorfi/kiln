// `kiln owner` and `kiln gate open|move|state` (FR-046, contracts/owner-channel.md): the thin command line over the owner's private local channel. A completer NEVER opens the store: every gate
// command is one request to the owner and one JSON line out. Exit codes: 0 any ANSWERED request (a refusal is an answer), 2 usage, 3 the owner cannot be reached, 4 outcome unknown (retry the same key).
// The CLI imports three modules of the durable package: the owner runner, the channel client and the pure socket-path arithmetic (a completer uses only the last two).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { startOwner } from "#durable/owner.ts";
import { loadOrCreateSecret } from "#server/session.ts";
import { startWebServer, type Route, type WebServer } from "#server/http.ts";
import { makeReadModelConsumer, newReadModel, waitForCaughtUp } from "#server/read-model.ts";
import { makeSseHub } from "#server/sse.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";
import { createRealWorkers } from "./real-workers.ts";
import { startConfigWatch } from "./config-watch.ts";

// `packages/web/public/index.html` — read once at startup (r19 T018/T026/T032: the one static page serving
// all three in-scope screens as regions, never a second routing/build mechanism, WEB-1's own words).
const INDEX_HTML_PATH = fileURLToPath(new URL("../../web/public/index.html", import.meta.url));

function webRoutes(secret: string, storeDir: string): { routes: Route[]; model: ReturnType<typeof newReadModel>; sseHub: ReturnType<typeof makeSseHub> } {
  const model = newReadModel();
  const sseHub = makeSseHub(model, storeDir);
  const indexHtml = readFileSync(INDEX_HTML_PATH, "utf8");
  const routes: Route[] = [
    { path: "/", handle: (_req, res) => { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(indexHtml); } },
    { path: "/events", handle: (req, res) => sseHub.handle(req, res) },
    {
      path: "/feature",
      handle: (req, res) => {
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const name = url.searchParams.get("name") ?? "";
        const history = model.features.get(name);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(history ? { found: true, ...history } : { found: false }));
      },
    },
  ];
  return { routes, model, sseHub };
}

/** `kiln owner --store <dir>`: runs until SIGTERM/SIGINT. Prints `listening`, then the web front door's own
 * URL (r19 T007), then `ready`. */
export async function ownerCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f || need(f, ["store"])) return usage("error" in f ? f.error : need(f, ["store"])!);
  let owner;
  let real;
  let web: WebServer | undefined;
  let secret = "";
  try {
    // r16 T037: a real lane and real workers, so a role unit run from THIS binary (not only a test harness) has
    // somewhere to acquire a lease and open a conversation — additive, never required: a feature with no `role`
    // unit never calls into either (notes.md, found at T004).
    real = createRealWorkers(f["config-dir"]); // undefined when --config-dir is absent — falls through to the repository's own kiln.config/ (real-workers.ts's own default)
    owner = await startOwner({ store: f.store, lane: real.lane.api, tasks: real.lane.kinds, workers: real.workers });
    // r19 T007: the web front door runs INSIDE this process (research R1) — the same Factory the Unix channel
    // already shares, never a second process with its own view of state. The secret survives a restart of
    // THIS SAME store (research R3); a different store gets its own.
    secret = await loadOrCreateSecret(owner.factory.commands);
    const { routes, model, sseHub } = webRoutes(secret, f.store);
    // r19 T015: registered AFTER startOwner resolves (research R1's own tested "late consumer" path) — the
    // read model and the live push share the SAME batches the backbone hands every consumer, never a second read.
    owner.factory.backbone.register(makeReadModelConsumer(model, (batch) => sseHub.broadcast(batch)));
    // `register` starts the catch-up loop in the background and returns at once — waited out here so the
    // web server never accepts a connection whose snapshot could reflect a still-backfilling read model.
    await waitForCaughtUp(owner.factory.backbone, "web-read-model");
    web = await startWebServer({ secret, routes });
  } catch (e) {
    console.error(`${(e as Error).name}: ${(e as Error).message}`);
    // r19: startOwner can succeed and a LATER step (the secret, the static asset read, the web server itself)
    // can still throw — owner must be stopped too, or its channel socket/lease stays held for nothing.
    await Promise.all([owner?.stop(), web?.stop()]);
    return 1;
  }
  // r17 T043 (research R18): the owner has no in-process way to notice a commit from config-commands.ts's/
  // model-commands.ts's own, separate writer connection — this polls for one and refreshes config-roster.ts's
  // cache so the NEXT step sees it, without altering a step already running. `real.configDir` is the SAME
  // directory `createRealWorkers` just validated against, above — never a second, independently-derived default.
  const configWatch = startConfigWatch(f.store, real.configDir);
  // the stop handlers are in place BEFORE anything is announced: whoever reads "ready" may signal at once, and a signal that arrives first would kill the owner without a clean close
  let stopFailed = false;
  const stopped = new Promise<void>((resolve) => {
    const stop = (): void => void Promise.all([owner.stop(), web!.stop()]).catch((e) => { console.error(`stop failed: ${(e as Error).message}`); stopFailed = true; }).finally(() => { configWatch.stop(); resolve(); });
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  });
  console.log("listening");
  console.log(`web: http://127.0.0.1:${web.port}/?secret=${secret}`);
  try {
    await owner.ready;
  } catch (e) {
    console.error(`not ready: ${(e as Error).message}`);
    configWatch.stop();
    await Promise.all([owner.stop(), web.stop()]);
    return 1;
  }
  console.log("ready");
  await stopped;
  return stopFailed ? 1 : 0;
}

export async function gateCommand(sub: string | undefined, args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const wants = sub === "open" ? ["store", "key", "gate", "gate-key", "flow", "brief"] : sub === "move" ? ["store", "gate", "key", "kind", "by", "brief-ref"] : sub === "state" ? ["store", "gate"] : null;
  if (!wants) return usage(`unknown gate command "${String(sub)}"`);
  const bad = need(f, wants);
  if (bad) return usage(bad);
  // a malformed --admit file is a usage error: it is found BEFORE any connection, so nothing is sent (a malformed --brief is found once connected; either way nothing reaches the owner)
  let admit: unknown;
  if (sub === "move" && f.admit !== undefined) {
    try { admit = JSON.parse(readFileSync(f.admit, "utf8")); } catch (e) { return usage(`--admit: ${(e as Error).message}`); }
  }
  let client;
  try {
    client = await connect(channelSocketPath(f.store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
  try {
    let result: unknown;
    if (sub === "open") {
      let brief: unknown;
      try { brief = JSON.parse(readFileSync(f.brief, "utf8")); } catch (e) { return usage(`--brief: ${(e as Error).message}`); }
      // r14: `--returns-to a,b` opens the gate with the walk's move semantics (a note on every corrective move; the listed places a reject may name). Without it the gate is r13's.
      const returnsTo = f["returns-to"] === undefined ? undefined : f["returns-to"].split(",").filter((x) => x !== "");
      result = await client.open(f.key, { gateId: f.gate, gateKey: f["gate-key"] as never, flow: f.flow as never, brief: brief as never, openedBy: f.by ?? "system", ...(returnsTo ? { returnsTo: returnsTo as never } : {}) });
    } else if (sub === "move") {
      // r14: the optional fields of a move. The owner judges them (by name); the command line only carries them (`admit` was read above, before connecting).
      result = await client.submit(f.gate, f.key, {
        kind: f.kind as never, decidedBy: f.by, briefRef: f["brief-ref"],
        ...(f.note !== undefined ? { note: f.note } : {}), ...(f.target !== undefined ? { target: f.target as never } : {}), ...(admit !== undefined ? { admit: admit as never } : {}),
      });
    }
    else result = await client.state(f.gate);
    console.log(JSON.stringify(result));
    const unknown = (result as { status?: string; reason?: string; detail?: string })?.reason === "store-error" && ["connection-lost", "timeout"].includes((result as { detail?: string }).detail ?? "");
    return unknown ? 4 : 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}

function usage(why: string): number {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
}
