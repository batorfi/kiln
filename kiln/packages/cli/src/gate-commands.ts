// `kiln owner` and `kiln gate open|move|state` (FR-046, contracts/owner-channel.md): the thin command line over the owner's private local channel. A completer NEVER opens the store: every gate
// command is one request to the owner and one JSON line out. Exit codes: 0 any ANSWERED request (a refusal is an answer), 2 usage, 3 the owner cannot be reached, 4 outcome unknown (retry the same key).
// The CLI imports three modules of the durable package: the owner runner, the channel client and the pure socket-path arithmetic (a completer uses only the last two).
import { readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { startOwner } from "#durable/owner.ts";
import type { Factory } from "#durable/factory.ts";
import { loadOrCreateSecret } from "#server/session.ts";
import { startWebServer, readJsonBody, type IncomingMessage, type Route, type ServerResponse, type WebServer } from "#server/http.ts";
import { makeReadModelConsumer, newReadModel, waitForCaughtUp, type ReadModel } from "#server/read-model.ts";
import { makeSseHub } from "#server/sse.ts";
import { makeNeedsApi } from "#server/needs.ts";
import { teamNeeds } from "./concept-team-view.ts";
import { NEEDS_ORDERS, type NeedsOrder } from "#durable/types.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need, unknown } from "./cli-flags.ts";
import { createRealWorkers } from "./real-workers.ts";
import { makeRealRoadmapPort } from "./roadmap-port.ts";
import { flagRow, makeEvidencePort, roadmapEvidence, settleCorrection } from "./roadmap-evidence.ts";
import { knowledgeAt, type KnowledgeCtx } from "./knowledge-service.ts";
import { json } from "./concept-routes.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { describeStanding, standingOf } from "#scan/claims-changed.ts";
import { makeRealLabelsPort } from "./labels-port.ts";
import { makeRealCharterPort } from "./charter-port.ts";
import { makeCleanClonePort } from "./clean-clone-port.ts";
import { factoryHome, vaultOf } from "./factory-home.ts";
import { whenFree } from "./when-free.ts";
import { reviewPort } from "./review-port.ts";
import { makeWikiPort, reviewAges } from "./wiki-port.ts";
import { listFindings } from "#knowledge/operations.ts";
import { makeRealTeamPort } from "./team-port.ts";
import { makeRealBaselinePort } from "./baseline-port.ts";
import { makeRealCodeOwnersPort } from "./codeowners-port.ts";
import { makeRealPullRequestPort } from "#server/pull-request-port.ts";
import { makeRealBench, type RealBench } from "./bench-port.ts";
import { conceptRoutes, CONTENT_POLICY } from "./concept-routes.ts";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { rings } from "#durable/focus.ts";
import { WEB_OPERATOR } from "./web-operator.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { benchRoutes } from "./bench-routes.ts";
import { pagesFor } from "./gate-links.ts";
import { knowledgeRoutes } from "./knowledge-routes.ts";
import { makeRealRebasePort } from "#server/rebase-port.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { readTeamConfig, readWorkshopConfig } from "#record/config/read.ts";
import { rosterEntries } from "#record/config/roster.ts";
import { makeDigestConsumer, makeLearningConsumer } from "#knowledge/digest-consumer.ts";
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { makeReferenceConsumer } from "#knowledge/reference.ts";
import { makeTeamPinConsumer } from "#knowledge/team-pin.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { makeWorkshopPinConsumer } from "#knowledge/workshop-pin.ts";
import { EMPTY_BRIEF, writeRoadmapBrief } from "#record/config/roadmap-brief.ts";
import { startConfigWatch } from "./config-watch.ts";
import { renderBrief } from "./brief-text.ts";
import { feedScreenData } from "./feed-screen.ts";
import { createHash } from "node:crypto";
import { findSecretLike } from "#record/config/secrets.ts";
import { WorkshopStore, captureItem, writeRawContent } from "#server/feed-store.ts";
import { prepareFactorySettings, type FactorySettingsPatch } from "#record/config/factory-settings.ts";
import { writeFactoryFile } from "#record/config/read.ts";
import { modelsAndPolicyScreenData } from "./models-and-policy-screen.ts";
import { peopleScreenData } from "./people-screen.ts";
import { teamSpaceScreenData } from "./team-space-screen.ts";

// `packages/web/public/index.html` — read once at startup (r19 T018/T026/T032: the one static page serving
// all three in-scope screens as regions, never a second routing/build mechanism, WEB-1's own words).
const INDEX_HTML_PATH = fileURLToPath(new URL("../../web/public/index.html", import.meta.url));

// r58 (research.md R1/R2): the 20 screens r57 built, and r60's Concepts, plus their shared stylesheet and data fixtures.
const PUBLIC_DIR = fileURLToPath(new URL("../../web/public/", import.meta.url));
const STATIC_CONTENT_TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

/** r58 (research.md R1): a fixed route per eligible file, read once — never a request-time path resolved
 * against the filesystem, so path traversal is closed as a class rather than checked for per request. Only
 * the top-level entries of `dirPath` are walked (confirmed flat: `public/` and `public/data/` are the only two
 * directories, research.md R2); `exclude` keeps a file (e.g. `index.html`) at its own existing route only. */
function staticRoutesForDir(dirPath: string, urlPrefix: string, exclude: ReadonlySet<string> = new Set()): Route[] {
  return readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && extname(entry.name) in STATIC_CONTENT_TYPES && !exclude.has(entry.name))
    .map((entry) => {
      const contents = readFileSync(join(dirPath, entry.name), "utf8");
      const contentType = STATIC_CONTENT_TYPES[extname(entry.name)];
      const policy = ["s21-concepts.html", "s8-knowledge.html", "s17-bench.html"].includes(entry.name) ? { "content-security-policy": CONTENT_POLICY, "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" } : {}; // r60: it shows texts that a model wrote
      return { path: urlPrefix + entry.name, handle: (_req, res) => { res.writeHead(200, { "content-type": contentType, ...policy }).end(contents); } };
    });
}

/** r58 (research.md R3, data-model.md §2): `index.html` and `s1-workshop-overview.html` are two separately-
 * authored implementations of S1 — this is the one route whose handler is a redirect, never a file read, so
 * following it (from any of the 21 screens' own nav-rail "Factories" link) always lands on the one, real, live
 * Workshop overview `/` already serves. The file on disk is untouched; opened any other way it still renders
 * its own full, real mock content exactly as r57 left it. */
export function staticFileRoutes(): Route[] {
  const routes = [...staticRoutesForDir(PUBLIC_DIR, "/", new Set(["index.html"])), ...staticRoutesForDir(join(PUBLIC_DIR, "data"), "/data/")].filter((r) => r.path !== "/s1-workshop-overview.html");
  routes.push({ path: "/s1-workshop-overview.html", handle: (_req, res) => { res.writeHead(302, { location: "/" }).end(); } });
  return routes;
}

// r20 (research.md R8): there is no multi-person web identity system yet (confirmed: no `person`/`identity`
// document kind anywhere in `packages/durable/src/types.ts`) — this store's ONE browser session derives
// `decidedBy` from this one, fixed, named actor, never from a value the request body supplies (FR-031).

/** A `"POST"` route's own JSON body, read once and reported as a `400 bad-request` on malformed JSON — the
 * one try/catch every state-changing route needs, written once (code review finding: `/gate/move` and
 * `/gate/evidence` used to duplicate this exact block). `undefined` means the 400 response is already sent;
 * the caller returns at once without reading `res` again. */
async function readBody(req: IncomingMessage, res: ServerResponse): Promise<unknown | undefined> {
  try {
    return await readJsonBody(req);
  } catch {
    res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request" }));
    return undefined;
  }
}

/** r33 (data-model.md §12, research.md R10): `POST /factory/profile|egress|budget|routing`'s own ONE write
 * path — the EXACT `prepareFactorySettings` → `writeFactoryFile` → `applyConfigChange` seam
 * `durable/src/gate/move.ts`'s gate0 admission handler and `kiln factory set-profile` (config-commands.ts)
 * already use, never a second, looser way to change a factory's own settings from the browser (FR-065,
 * "one seam, not two"). `factoryId` is always THIS running process's own factory (`factory.factoryId`), never
 * a client-supplied value — `kiln owner` is single-factory per process, so there is no other factory a web
 * request against THIS front door could legitimately name. */
async function applyFactoryPatch(factory: Factory, patch: FactorySettingsPatch): Promise<{ status: number; body: unknown }> {
  const { configDir, factoryId } = factory, prepared = prepareFactorySettings(configDir, factoryId, patch);
  if (!prepared.ok) return { status: 400, body: { error: "refused", detail: prepared.detail } };
  writeFactoryFile(configDir, factoryId, prepared.file);
  const result = await factory.configApply(WEB_OPERATOR);
  if ("refused" in result) return { status: 400, body: { error: "refused", detail: result.refused } };
  return { status: 200, body: { applied: result.applied } };
}

function webRoutes(secret: string, storeDir: string, factory: Factory, model: ReadModel, configDir: string, hostDir: string, own: Route[], pages: () => KnowledgeCtx, bench: Pick<ReturnType<typeof benchRoutes>, "needs" | "focus">): { routes: Route[]; sseHub: ReturnType<typeof makeSseHub> } {
  // r21 WEB-5 (contracts/notifications.md): kept in-memory, updated synchronously the moment the preference
  // actually changes (below) — `sse.ts`'s own broadcast hot path must stay synchronous (research.md R6 note,
  // refined during implementation: an async durable read there would race the strict seq-ascending write
  // order a batch's own events require). Resets empty across an owner restart — a real, acknowledged limit,
  // not a lost preference: the durable `kiln.notify-prefs` document itself is unaffected.
  const notifySet = new Set<string>();
  const judged = (key: string, flow?: string): boolean => { let gates; try { gates = flowOf(flow ?? CURRENT_FLOW).gates; } catch { gates = flowOf(CURRENT_FLOW).gates; } return gates.find((g) => g.key === key)?.judge !== undefined; };
  const sseHub = makeSseHub(model, storeDir, (key, flow) => rings({ key, judged: judged(key, flow) }, notifySet, bench.focus())); // r35 (FR-066): with focus on, only where a judge has looked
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
    {
      // r20 (US1, FR-001…007): the real ten-part brief, read directly in-process — the browser and the owner
      // share this SAME process (research.md R9's own reasoning), so no channel round-trip is needed here.
      path: "/gate",
      handle: async (req, res) => {
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const gateId = url.searchParams.get("id") ?? "";
        const brief = await factory.brief(gateId);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(brief));
      },
    },
    {
      // r20 (DIR-6, US3): Needs you, read directly in-process — same reasoning as `/gate` above (research.md
      // R9): the browser and the owner share this SAME process, so no channel round-trip is needed here.
      path: "/needs",
      handle: async (req, res) => {
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const raw = url.searchParams.get("order") ?? undefined;
        // code review finding: this used to cast `raw` straight to `NeedsOrder` with no validation, unlike
        // `kiln needs --order`'s own check (needs-commands.ts) — the SAME closed vocabulary is checked here now.
        if (raw !== undefined && !(NEEDS_ORDERS as readonly string[]).includes(raw)) {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: `order must be one of ${NEEDS_ORDERS.join("|")}` }));
          return;
        }
        const items = bench.needs(await factory.needs(raw as NeedsOrder | undefined), raw as NeedsOrder | undefined); // r35 (FR-061): what waits at this person's own bench is added here, for them alone
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(items));
      },
    },
    {
      // r53 (FR-040, contracts/feed.md): S19 Feed's own real data, read directly from the workshop's own
      // store (`hostDir` — workshop-level, never any one factory's own durable store, same reasoning as
      // `kiln health`'s offline precedent) — the SAME shape `data/s19-feed.js`'s own fixture used
      // (contracts/data-source-module.md FR-006: a fixture is a subset, never a different shape).
      path: "/feed",
      handle: async (_req, res) => {
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(feedScreenData(hostDir)));
      },
    },
    {
      // r53 (FR-001's web surface, text only): `readJsonBody`'s own 1 MiB cap (http.ts) is "not a file upload
      // surface" by its own doc comment — a screenshot/voice/file capture from the browser needs a new
      // binary-upload convention this row does not invent (flagged in the implementation report, not silently
      // dropped). A free-text note is the common case and fits the existing convention untouched.
      path: "/feed/capture",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { text?: string };
        if (typeof b.text !== "string" || b.text.length === 0) {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "text is required" }));
          return;
        }
        const content = Buffer.from(b.text, "utf8");
        const contentHash = createHash("sha256").update(content).digest("hex");
        const secretFlagged = findSecretLike(b.text) !== null;
        const store = new WorkshopStore(hostDir);
        try {
          const item = captureItem(hostDir, store, { kind: "text", contentHash, source: "web-text", secretFlagged }, Date.now());
          writeRawContent(hostDir, item.id, content);
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(item));
        } finally {
          store.close();
        }
      },
    },
    {
      // r20 (US1, FR-006…010/028/031): the only state-changing route this row adds besides evidence. Requires
      // the header-sourced secret (enforced by http.ts's own session check, since this route is POST) and
      // derives `decidedBy` from the session — NEVER from the body, so a hostile page cannot forge a decider.
      path: "/gate/move",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { gateId?: string; key?: string; kind?: string; briefRef?: string; stateVersion?: string; note?: string; target?: string; admit?: unknown };
        if (typeof b.gateId !== "string" || typeof b.key !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "gateId and key are required" }));
          return;
        }
        const outcome = await factory.gates.submit(b.gateId, b.key, {
          kind: b.kind as never, decidedBy: WEB_OPERATOR, briefRef: b.briefRef as never, stateVersion: b.stateVersion as never,
          ...(b.note !== undefined ? { note: b.note } : {}), ...(b.target !== undefined ? { target: b.target as never } : {}), ...(b.admit !== undefined ? { admit: b.admit as never } : {}),
        });
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r20 (US6, T045, BRIEF-6, contracts/more-evidence.md): the one other state-changing route this row
      // adds. `requestedBy` is session-derived like `/gate/move`'s own `decidedBy` — never client-supplied.
      path: "/gate/evidence",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { gateId?: string; key?: string; model?: string; workspace?: string };
        if (typeof b.gateId !== "string" || typeof b.key !== "string" || typeof b.model !== "string" || typeof b.workspace !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "gateId, key, model and workspace are required" }));
          return;
        }
        const outcome = await factory.requestEvidence(b.gateId, b.key, WEB_OPERATOR, b.model, b.workspace);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r20 (US6, T042, BRIEF-6): KILN's own opinion, only on explicit request from the browser — the SAME
      // `factory.askOpinion` the CLI's `kiln gate opinion` already calls (research.md R10). Never blended
      // into `/gate`'s own brief output; the browser renders it under its own, separately-labelled heading
      // (contracts/more-evidence.md "No recommendation, ever").
      path: "/gate/opinion",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { gateId?: string; key?: string; model?: string; workspace?: string };
        if (typeof b.gateId !== "string" || typeof b.key !== "string" || typeof b.model !== "string" || typeof b.workspace !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "gateId, key, model and workspace are required" }));
          return;
        }
        const outcome = await factory.askOpinion(b.gateId, b.key, b.model, b.workspace);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r21 GATE-4 (contracts/delegation.md): arm the unattended tail. `by` is session-derived like every
      // other decider field on this front door — never a client-supplied value.
      path: "/gate/delegate/arm",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { feature?: string; specGateId?: string; key?: string; mergeIncluded?: boolean };
        if (typeof b.feature !== "string" || typeof b.specGateId !== "string" || typeof b.key !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "feature, specGateId and key are required" }));
          return;
        }
        const outcome = await factory.armDelegation(b.feature, b.specGateId, b.key, WEB_OPERATOR, b.mergeIncluded === true);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      path: "/gate/delegate/disarm",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { feature?: string; key?: string };
        if (typeof b.feature !== "string" || typeof b.key !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "feature and key are required" }));
          return;
        }
        const outcome = await factory.disarmDelegation(b.feature, b.key, WEB_OPERATOR);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r21 HITL-1 (contracts/steering.md): a short message to a running work step. `by` session-derived.
      path: "/unit/steer",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { unit?: number; text?: string };
        if (typeof b.unit !== "number" || typeof b.text !== "string" || b.text.trim() === "") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "unit and a non-empty text are required" }));
          return;
        }
        const outcome = await factory.steer(b.unit, b.text, WEB_OPERATOR);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r21 HITL-2 (contracts/risky-action-approval.md): a person's allow/refuse of one waiting risky call. `decidedBy` session-derived.
      path: "/unit/decide-risky",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { unit?: number; callId?: string; tool?: string; decision?: string };
        if (typeof b.unit !== "number" || typeof b.callId !== "string" || typeof b.tool !== "string" || (b.decision !== "allow" && b.decision !== "refuse")) {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "unit, callId, tool and decision (allow|refuse) are required" }));
          return;
        }
        const outcome = await factory.decideRisky(b.unit, b.callId, b.tool, b.decision, WEB_OPERATOR);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r21 WEB-5 (contracts/notifications.md): a person's own per-gate-kind notification preference.
      path: "/notify/set-prefs",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { notifyOn?: unknown };
        if (!Array.isArray(b.notifyOn) || b.notifyOn.some((x) => typeof x !== "string")) {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "notifyOn is a list of gate keys" }));
          return;
        }
        const outcome = await factory.setNotifyPrefs(WEB_OPERATOR, b.notifyOn as string[]);
        notifySet.clear();
        for (const k of b.notifyOn as string[]) notifySet.add(k);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r22 (US1): the current roadmap brief, read directly in-process — same reasoning as `/gate`/`/needs`.
      path: "/roadmap/brief",
      handle: async (_req, res) => {
        const brief = await factory.roadmapBrief();
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(brief));
      },
    },
    {
      // r22 (US1): S7's own R2 "Your inputs" region writes the SAME file `kiln roadmap brief edit` writes —
      // a plain `kiln.config/` file op, validated by `writeRoadmapBrief` (FR-002), no owner/channel involved.
      path: "/roadmap/brief",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as Partial<typeof EMPTY_BRIEF>;
        const result = writeRoadmapBrief(configDir, { ...EMPTY_BRIEF, ...b });
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(result));
      },
    },
    {
      // r22 (US3/US4): every current row and version, read directly in-process — S7's own R4 region.
      path: "/roadmap",
      handle: async (_req, res) => {
        const [rows, versions] = await Promise.all([factory.roadmapRows(), factory.roadmapVersions()]);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ rows, versions }));
      },
    },
    {
      // r35 (FR-050, FR-051): what speaks for each row that waits, what was learned, and what speaks against a planned feature.
      path: "/roadmap/evidence",
      handle: async (_req, res) => {
        try { json(res, 200, await roadmapEvidence(pages(), storeDir)); } catch (e) { json(res, 500, { error: `the evidence could not be read: ${(e as Error).message}` }); }
      },
    },
    {
      // r35 (FR-054): what a person does there. By name, never a command line.
      path: "/roadmap/act",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { command?: unknown; row?: string; page?: string; because?: string; id?: string };
        try {
          if (b.command !== "flag" && b.command !== "settle") return json(res, 400, { error: "this is nothing that can be done here" });
          const r = b.command === "flag" ? await flagRow(pages(), (c, by) => factory.correction(c, by), { row: String(b.row), page: String(b.page), because: String(b.because ?? "") }, WEB_OPERATOR) : await settleCorrection((c, by) => factory.correction(c, by), String(b.id), String(b.because ?? ""), WEB_OPERATOR);
          json(res, 200, r);
        } catch (e) { json(res, 422, { error: (e as Error).message }); }
      },
    },
    {
      // r22 (US3): a direct row edit/pin — `by` is session-derived, never client-supplied (same discipline as `/gate/move`'s own `decidedBy`).
      path: "/roadmap/row",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { rowId?: string; short?: string; deps?: string[]; pinned?: boolean; territory?: string[] };
        if (typeof b.rowId !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "rowId is required" }));
          return;
        }
        const patch: { short?: string; deps?: string[]; pinned?: boolean; territory?: string[] } = {};
        if (b.short !== undefined) patch.short = b.short;
        if (b.deps !== undefined) patch.deps = b.deps;
        if (b.pinned !== undefined) patch.pinned = b.pinned;
        // r31 (BROWN-3): territory is set through this SAME direct-row-edit endpoint, like short/deps/pinned above.
        if (b.territory !== undefined) patch.territory = b.territory;
        const outcome = await factory.editRoadmapRow(b.rowId, patch, WEB_OPERATOR);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r22 (US2): schedules a roadmap-proposal planner step and waits for it to settle (S7's own R3 region).
      path: "/roadmap/shape",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { key?: string; model?: string; workspace?: string; tier?: string; sessionId?: string };
        if (typeof b.key !== "string" || typeof b.model !== "string" || typeof b.workspace !== "string" || typeof b.tier !== "string" || typeof b.sessionId !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "key, model, workspace, tier and sessionId are required" }));
          return;
        }
        const result = await factory.shapeRoadmap(b.key, b.model, b.workspace, b.tier, b.sessionId);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(result));
      },
    },
    {
      // r22 (US2): a supported template answers instantly; anything else schedules a synthesis step. `askedBy` is session-derived.
      path: "/roadmap/ask",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { sessionId?: string; question?: string; args?: Record<string, string>; model?: string; workspace?: string };
        if (typeof b.sessionId !== "string" || typeof b.question !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "sessionId and question are required" }));
          return;
        }
        const result = await factory.askRoadmap(b.sessionId, b.question, b.args ?? {}, WEB_OPERATOR, b.model, b.workspace);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(result));
      },
    },
    {
      // r22 (US2): the cost is shown by `/roadmap/shape`'s own planner-role estimate before this is ever called (FR-012) — the browser's own job, same as `/gate/evidence`'s cost-first discipline.
      path: "/roadmap/alternative",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { sessionId?: string; request?: string; model?: string; workspace?: string; tier?: string };
        if (typeof b.sessionId !== "string" || typeof b.request !== "string" || typeof b.model !== "string" || typeof b.workspace !== "string" || typeof b.tier !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "sessionId, request, model, workspace and tier are required" }));
          return;
        }
        const result = await factory.alternativeRoadmap(b.sessionId, b.request, WEB_OPERATOR, b.model, b.workspace, b.tier);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(result));
      },
    },
    {
      // r22 (US3/US4): accept/reject a pending proposal against a roadmap row — reuses `decideProposal` (r18,
      // unmodified) via the SAME `Factory`/channel surface `kiln director accept|reject` already calls; an
      // accepted proposal's own version-producing follow-up (research.md R3) is made here too.
      path: "/roadmap/proposal",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { draftId?: string; proposalId?: string; decision?: "accepted" | "rejected"; key?: string };
        if (typeof b.draftId !== "string" || typeof b.proposalId !== "string" || (b.decision !== "accepted" && b.decision !== "rejected") || typeof b.key !== "string") {
          res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: "bad-request", detail: "draftId, proposalId, decision and key are required" }));
          return;
        }
        const outcome = await factory.decideProposal(b.key, b.draftId, b.proposalId, b.decision, WEB_OPERATOR);
        if (b.decision === "accepted" && outcome.status !== "refused") await factory.produceRoadmapVersionAfterProposal(b.proposalId);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(outcome));
      },
    },
    {
      // r33 (US6, T040, data-model.md §12): the already-approved S9 "Models & policy" screen's own real data —
      // every region `data/s9-models-and-policy.js`'s fixture shows, assembled from `kiln.config/` plus this
      // row's own new events, never a second fixture-shaped mock left in place alongside the real one.
      path: "/models-and-policy",
      handle: async (_req, res) => {
        const data = await modelsAndPolicyScreenData(storeDir, hostDir, factory.factoryId);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data));
      },
    },
    {
      // r39 (US6, T047, research.md R10): the already-approved S10 Team space screen's own real data — a
      // team space absent (no `kiln.config/team.yaml` yet) degrades to the SAME "not yet joined" header pill
      // `team-space-screen.ts` itself already reports, never a 404/500.
      path: "/team-space",
      handle: (_req, res) => {
        const teamConfig = readTeamConfig(configDir);
        if (!teamConfig) {
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ headerPills: [{ kind: "warning", glyph: "?", word: "No team space joined" }], workshops: [], teamRoadmap: [], proposal: null, requestsNote: null, published: [], teamRulesNote: "no team space joined yet", claims: [] }));
          return;
        }
        const data = teamSpaceScreenData(join(hostDir, "team-space"), String(teamConfig.memberId), hostDir);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data));
      },
    },
    {
      // r39 (US6, T046/T047, research.md R10, FR-013): the already-approved S18 People screen's own real
      // data — this workshop's own roster alone, independent of whether a team space exists.
      path: "/people",
      handle: (_req, res) => {
        const workshop = readWorkshopConfig(configDir);
        const entries = rosterEntries(workshop);
        const data = peopleScreenData(entries, hostDir, WEB_OPERATOR);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(data));
      },
    },
    {
      // r33 (US6, T041, research.md R10): each of these four writes `factories/<factory.factoryId>.yaml`,
      // runs `checkConfig`, and applies-and-commits `config.changed` on success — refusing, by name, anything
      // a direct config edit or `kiln factory set-profile` would also refuse (FR-065's "one seam, not two").
      path: "/factory/profile",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { profile?: unknown };
        const result = await applyFactoryPatch(factory, { profile: b.profile });
        res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.body));
      },
    },
    {
      path: "/factory/egress",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { egress?: unknown };
        const result = await applyFactoryPatch(factory, { egress: b.egress });
        res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.body));
      },
    },
    {
      path: "/factory/budget",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { budget?: unknown };
        const result = await applyFactoryPatch(factory, { budget: b.budget });
        res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.body));
      },
    },
    {
      // r33: "routing" is this screen's own name for `tierOverrides` (a factory's own per-role tier override,
      // data-model.md §3) — the SAME field `FACTORY_SETTINGS_KEYS`/`FactorySettingsPatch` already name, never
      // a second, differently-spelled concept.
      path: "/factory/routing",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { tierOverrides?: unknown };
        const result = await applyFactoryPatch(factory, { tierOverrides: b.tierOverrides });
        res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.body));
      },
    },
  ];
  return { routes: [...routes, ...conceptRoutes({ storeDir, hostDir, configDir }), ...own, ...staticFileRoutes()], sseHub };
}

/** `kiln owner --store <dir>`: runs until SIGTERM/SIGINT. Prints `listening`, then the web front door's own
 * URL (r19 T007), then `ready`. */
export async function ownerCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const wrong = need(f, ["store"]) ?? unknown(f, ["store", "config-dir", "host-dir", "factory-id", "vault-path"]);
  if (wrong) return usage(wrong);
  let owner;
  let real;
  let web: WebServer | undefined;
  let bench: RealBench | undefined;
  let known: ReturnType<typeof knowledgeRoutes> | undefined, atBench: ReturnType<typeof benchRoutes> | undefined;
  let secret = "", knowledge = "";
  try {
    // r16 T037: a real lane and real workers, so a role unit run from THIS binary (not only a test harness) has
    // somewhere to acquire a lease and open a conversation — additive, never required: a feature with no `role`
    // unit never calls into either (notes.md, found at T004).
    const home = factoryHome(f.store), factoryId = f["factory-id"] ?? home?.factoryId ?? "default"; // a factory that `kiln init` made says itself where everything is
    real = createRealWorkers(f["config-dir"] ?? home?.configDir, { hostDir: f["host-dir"] ?? DEFAULT_HOST_STORE_PATH, name: factoryId, log: console.log }); // undefined when --config-dir is absent — falls through to the repository's own kiln.config/ (real-workers.ts's own default)
    // r20 (DIR-6, research.md R9): built BEFORE `startOwner` and injected as the `needs` port, so the SAME
    // `model` instance `webRoutes` reads below is also what `kiln needs`/`kiln status` see over the channel —
    // never two independently-folded copies. Empty until the read-model consumer below is registered and
    // catches up; that happens before the web server starts accepting connections.
    const model = newReadModel();
    const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;
    // r38 (data-model.md §9): a team port is wired only when this workshop has actually joined a team space
    // (`kiln.config/team.yaml` present) — absent otherwise, the SAME "absent degrades to never acting"
    // discipline every other optional port here documents for itself. The team-space working copy's own path
    // is the SAME fixed, host-dir-relative convention `team-commands.ts`'s own `teamSpacePath` uses.
    const teamConfig = readTeamConfig(real.configDir);
    const team = teamConfig ? makeRealTeamPort(join(hostDir, "team-space"), String(teamConfig.memberId)) : undefined;
    // r31 (BROWN-2): the product's code is the factory's own worktree; without one, the repository that `kiln.config/` is in. The registry that knows the worktree is beside the settings then, not in the host's folder.
    const repo = home?.repo ?? dirname(real.configDir), vault = vaultOf(home, f["vault-path"], DEFAULT_FACTORY_VAULT_PATH), workshopVault = home?.workshopVault ?? DEFAULT_WORKSHOP_VAULT_PATH;
    knowledge = vault;
    const [treesIn, treeOf] = home ? [home.configDir, home.factoryId] : [hostDir, factoryId];
    if (home) await ensureVault(home.vault); // setup may have had nothing to read into it
    const baseline = makeRealBaselinePort(repo);
    const pullRequest = makeRealPullRequestPort(treesIn, treeOf);
    const rebase = makeRealRebasePort(treesIn, treeOf);
    const codeOwners = makeRealCodeOwnersPort(repo);
    // r29 (research.md R4/R9): THIS factory's own charter/design system (never KILN's) and the clean-clone runner.
    const charter = makeRealCharterPort(repo);
    const cleanClone = makeCleanClonePort(treesIn, treeOf);
    // r34: the private sessions of whoever owns this workshop's bench.
    const lane = real.lane;
    const privateBench = await makeRealBench({ hostDir, configDir: real.configDir, repoPath: repo, factoryId, vaults: { factory: vault, workshop: workshopVault } });
    bench = privateBench;
    const benchAt = { vaults: { factory: vault, workshop: workshopVault }, hostDir, configDir: real.configDir, repoPath: repo }, knowledgeOf = (store: string) => knowledgeAt(benchAt, store); // r35
    owner = await whenFree(() => startOwner({ ...(real.health ? { health: real.health } : {}), review: reviewPort, bench: privateBench.port, store: f.store, lane: lane.api, tasks: (s) => [...lane.kinds(s), ...privateBench.kinds(s)], workers: real.workers, needs: { ...makeNeedsApi(model, hostDir, real.pauseRules), waitingOnYou: async () => teamNeeds(hostDir, real.configDir) }, policy: real.policy, configDir: real.configDir, factoryId, vaultPath: vault, workshopVaultPath: workshopVault, roadmap: makeRealRoadmapPort(repo, { vault, configDir: real.configDir }, knowledgeOf), evidence: makeEvidencePort(knowledgeOf, f.store, (feature, gate) => { let desk: Desk; try { desk = openDesk(benchAt); } catch { return []; /* this bench is somebody else's */ } try { return pagesFor(desk, factoryId, feature, gate); } finally { desk.store.close(); } }), wiki: makeWikiPort(repo),  team, baseline, pullRequest, rebase, codeOwners, charter, cleanClone, labels: makeRealLabelsPort(vault, repo, { findings: () => listFindings(f.store), reviewAfterDays: () => reviewAges(real!.configDir) }), concepts: makeConceptsPort(vault, async (page) => describeStanding(await standingOf(page, repo))) }), {
      waitMs: home ? 10 * 60_000 : 0, worthIt: (e) => e.silent, // right after `kiln init` its worker still reads the first sources; an owner that serves is never waited for
      waiting: (e) => console.log(`note: this factory is in use by process ${e.pid}, probably setup reading its first sources; the owner starts when it has ended`),
    });
    // r19 T007: the web front door runs INSIDE this process (research R1) — the same Factory the Unix channel
    // already shares, never a second process with its own view of state. The secret survives a restart of
    // THIS SAME store (research R3); a different store gets its own.
    secret = await loadOrCreateSecret(owner.factory.commands);
    known = knowledgeRoutes({ f: owner.factory, storeDir: f.store, hostDir, configDir: real.configDir, repoPath: repo, vaults: { factory: vault, workshop: workshopVault } });
    atBench = benchRoutes({ f: owner.factory, storeDir: f.store, hostDir, configDir: real.configDir, repoPath: repo, vaults: { factory: vault, workshop: workshopVault } }); // r35
    const { routes, sseHub } = webRoutes(secret, f.store, owner.factory, model, real.configDir, hostDir, [...known.routes, ...atBench.routes], () => knowledgeOf(f.store), atBench);
    // r19 T015: registered AFTER startOwner resolves (research R1's own tested "late consumer" path) — the
    // read model and the live push share the SAME batches the backbone hands every consumer, never a second read.
    owner.factory.backbone.register(makeReadModelConsumer(model, (batch) => sseHub.broadcast(batch)));
    // r24 (research.md R5): the automatic digest/learning trigger — registered right alongside the read-model
    // consumer above, the SAME `Factory["backbone"].register` extension point, no new walk-engine hook.
    // `resolveModel` is a thunk, not a frozen string, so a live `tiers.yaml` edit reaches the very next
    // delivery — the SAME lazy-resolution precedent `durable/src/factory.ts`'s own `wikiIngest` wiring uses.
    const resolveKeeperModel = () => real.policy.resolveModelFor("keeper");
    owner.factory.backbone.register(makeDigestConsumer(owner.factory, f.store, vault, resolveKeeperModel, repo));
    owner.factory.backbone.register(makeLearningConsumer(owner.factory, f.store, vault, resolveKeeperModel));
    // r24 T024 (contracts/workshop-wiki.md): pins `knowledge/workshop/` into the factory vault's own
    // `workshop/` subdirectory at every feature's admission (gate0 settling) — the SAME backbone extension
    // point, no new walk-engine hook.
    owner.factory.backbone.register(makeWorkshopPinConsumer(vault, workshopVault));
    // r39 (TEAM-7, T041, FR-041): the SAME pin, one tier up — `knowledge/` into the factory vault's own
    // `team/` subdirectory — registered ONLY when this workshop has actually joined a team space (`teamConfig`
    // already read above for the team port itself); guarded so a solo workshop with no team space never gets
    // a stray `team/` directory scaffolded into its own vault.
    if (teamConfig) owner.factory.backbone.register(makeTeamPinConsumer(vault, join(hostDir, "team-space", "knowledge")));
    // r24 T032 (research.md R8): the reference page — NO kiln.unit task, NO model call, generated straight
    // from the code at the Merge gate's own gate.settled.
    owner.factory.backbone.register(makeReferenceConsumer(f.store, vault, repo));
    owner.factory.backbone.register(privateBench.merged); // r60 T046: what was built beside what the concept says, afterwards and in the background
    // `register` starts the catch-up loop in the background and returns at once — waited out here so the
    // web server never accepts a connection whose snapshot could reflect a still-backfilling read model.
    await waitForCaughtUp(owner.factory.backbone, "web-read-model");
    web = await startWebServer({ secret, routes });
  } catch (e) {
    console.error(`${(e as Error).name}: ${(e as Error).message}`);
    // r19: startOwner can succeed and a LATER step (the secret, the static asset read, the web server itself)
    // can still throw — owner must be stopped too, or its channel socket/lease stays held for nothing.
    await Promise.all([owner?.stop(), web?.stop()]);
    bench?.close();
    real?.close();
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
    const stop = (): void => void Promise.all([owner.stop(), web!.stop(), atBench?.stop()]).catch((e) => { console.error(`stop failed: ${(e as Error).message}`); stopFailed = true; }).finally(() => { configWatch.stop(); resolve(); });
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  });
  console.log("listening");
  console.log(`web: http://127.0.0.1:${web.port}/?secret=${secret}`);
  console.log(`knowledge base: ${knowledge}`); // a page that is approved here is written there
  try {
    await owner.ready;
  } catch (e) {
    console.error(`not ready: ${(e as Error).message}`);
    configWatch.stop();
    await Promise.all([owner.stop(), web.stop(), atBench?.stop()]);
    bench?.close();
    real?.close();
    return 1;
  }
  void known?.acts.resume().catch((e: Error) => console.error(`note: a document that was being read could not be taken up again: ${e.message}`)); // r56: what a person gave, or a check they started, before this process ended
  bench?.startTending((name, text, focus, by) => owner.factory.wikiIngest(name, text, focus, by) as never); // r54: a choice that was half done; r34 T052: the keeper's daily look over the notebook, in the background
  console.log("ready");
  await stopped;
  bench?.close();
  real.close();
  return stopFailed ? 1 : 0;
}

/** r21 GATE-4: `kiln gate delegate arm|disarm` — a nested sub-action, dispatched before the flat `wants`
 * lookup below (its first positional word is the action, never a flag). */
async function delegateCommand(action: string | undefined, args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const wants = action === "arm" ? ["store", "feature", "spec-gate", "key", "by"] : action === "disarm" ? ["store", "feature", "key", "by"] : null;
  if (!wants) return usage(`unknown gate delegate command "${String(action)}"`);
  const bad = need(f, wants);
  if (bad) return usage(bad);
  let client;
  try {
    client = await connect(channelSocketPath(f.store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
  try {
    const result = action === "arm"
      ? await client.armDelegation(f.feature, f["spec-gate"], f.key, f.by, (f["merge-included"] ?? "false") === "true")
      : await client.disarmDelegation(f.feature, f.key, f.by);
    console.log(JSON.stringify(result));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}

export async function gateCommand(sub: string | undefined, args: string[]): Promise<number> {
  if (sub === "delegate") return delegateCommand(args[0], args.slice(1));
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  // r20 (WEB-6, FR-008): a move is bound to the state version the brief it was made against carried — `--state-version` is as required as `--brief-ref` itself, never optional or defaulted.
  const wants = sub === "open" ? ["store", "key", "gate", "gate-key", "flow", "brief"] : sub === "move" ? ["store", "gate", "key", "kind", "by", "brief-ref", "state-version"] : sub === "state" ? ["store", "gate"] : sub === "brief" ? ["store", "gate"] : sub === "evidence" ? ["store", "gate", "key", "by", "model", "workspace"] : sub === "opinion" ? ["store", "gate", "key", "model", "workspace"] : null;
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
      // r20: `--state-version` carries the digest `kiln gate brief`'s own last rendering showed (FR-008) — the owner judges it against the gate's CURRENT live facts, never trusted as-is.
      result = await client.submit(f.gate, f.key, {
        kind: f.kind as never, decidedBy: f.by, briefRef: f["brief-ref"], stateVersion: f["state-version"],
        ...(f.note !== undefined ? { note: f.note } : {}), ...(f.target !== undefined ? { target: f.target as never } : {}), ...(admit !== undefined ? { admit: admit as never } : {}),
      });
    } else if (sub === "brief") {
      // r20 (WEB-6, FR-027): the ten-part brief as readable text — the same facts, at the same moment, the browser's rendering of the same gate would carry (research.md R10).
      const brief = await client.brief(f.gate);
      console.log(brief ? renderBrief(brief as never) : "no open gate to brief (it does not exist, or has already settled)");
      return 0;
    } else if (sub === "evidence") {
      // r20 (US6, T045, BRIEF-6): the real request/grant — the SAME check and the SAME `kiln.evidence`
      // document the web route's `/gate/evidence` commits through (research.md R10).
      result = await client.requestEvidence(f.gate, f.key, f.by, f.model, f.workspace);
    } else if (sub === "opinion") {
      // r20 (US6, T042, BRIEF-6): KILN's own opinion, only on explicit request — never part of `kiln gate brief`'s own output.
      result = await client.askOpinion(f.gate, f.key, f.model, f.workspace);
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
