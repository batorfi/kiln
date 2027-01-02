// `kiln owner` and `kiln gate open|move|state` (FR-046, contracts/owner-channel.md): the thin command line over the owner's private local channel. A completer NEVER opens the store: every gate
// command is one request to the owner and one JSON line out. Exit codes: 0 any ANSWERED request (a refusal is an answer), 2 usage, 3 the owner cannot be reached, 4 outcome unknown (retry the same key).
// The CLI imports three modules of the durable package: the owner runner, the channel client and the pure socket-path arithmetic (a completer uses only the last two).
import { isBehind, itRuns, whenAskedAgain } from "./start-again.ts";
import { reasonsOf } from "./gate-paper-commands.ts";
import { ensureRoadmapGate, makeFeatureWork } from "./feature-start.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { startOwner } from "#durable/owner.ts";
import type { Factory } from "#durable/factory.ts";
import { makeCourses } from "#server/insight/course.ts";
import { loadOrCreateSecret } from "#server/session.ts";
import { startWebServer, readJsonBody, type IncomingMessage, type Route, type ServerResponse, type WebServer } from "#server/http.ts";
import { fillFromRecord, historyOf, makeReadModelConsumer, newReadModel, waitForCaughtUp, type ReadModel } from "#server/read-model.ts";
import { makeSseHub } from "#server/sse.ts";
import { makeNeedsApi } from "#server/needs.ts";
import { teamNeeds } from "./concept-team-view.ts";
import { NEEDS_ORDERS, type NeedsOrder } from "#durable/types.ts";
import { GateService } from "./gate-service.ts";
import { RoadmapService } from "./roadmap-service.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need, unknown } from "./cli-flags.ts";
import { createRealWorkers } from "./real-workers.ts";
import { makeRealRoadmapPort } from "./roadmap-port.ts";
import { makeEvidencePort } from "./roadmap-evidence.ts";
import { knowledgeAt, type KnowledgeCtx } from "./knowledge-service.ts";
import { json } from "./concept-routes.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { describeStanding, standingOf } from "#scan/claims-changed.ts";
import { makeRealLabelsPort } from "./labels-port.ts";
import { makeRealCharterPort } from "./charter-port.ts";
import { makeCleanClonePort } from "./clean-clone-port.ts";
import { factoryHome, vaultOf } from "./factory-home.ts";
import { whenFree } from "./when-free.ts";
import { leftOutIn, reviewPort } from "./review-port.ts";
import { requestsIn } from "./related-service.ts";
import { makeWikiPort, reviewAges } from "./wiki-port.ts";
import { listFindings } from "#knowledge/operations.ts";
import { makeRealTeamPort } from "./team-port.ts";
import { makeRealBaselinePort } from "./baseline-port.ts";
import { makeRealCodeOwnersPort } from "./codeowners-port.ts";
import { makeRealPullRequestPort } from "#server/pull-request-port.ts";
import { makeRealBench, type RealBench } from "./bench-port.ts";
import { conceptRoutes } from "./concept-routes.ts";
import { doorForOwner } from "./front-door.ts";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { rings } from "#durable/focus.ts";
import { namesSomebody, NO_NAME, personHere } from "./web-operator.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { benchRoutes } from "./bench-routes.ts";
import { pagesFor } from "./gate-links.ts";
import { knowledgeRoutes } from "./knowledge-routes.ts";
import { makeRealRebasePort } from "#server/rebase-port.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { readTeamConfig } from "#record/config/read.ts";
import { makeDigestConsumer, makeLearningConsumer } from "#knowledge/digest-consumer.ts";
import { DEFAULT_FACTORY_VAULT_PATH, DEFAULT_WORKSHOP_VAULT_PATH } from "#knowledge/paths.ts";
import { makeReferenceConsumer } from "#knowledge/reference.ts";
import { resumeLooks } from "#knowledge/related/look.ts";
import { completeIndex } from "#knowledge/index-lines.ts";
import { commitIndexCompleted } from "#knowledge/store.ts";
import { nameTurns } from "#durable/turns.ts";
import { makeConceptLinkConsumer } from "#knowledge/concepts/suggest.ts";
import { makeRelatedConsumer, type Linking } from "#knowledge/related/after-adding.ts";
import { makeStoryConsumer, nextEvent } from "#knowledge/story.ts";
import { makeTeamPinConsumer } from "#knowledge/team-pin.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { makeWorkshopPinConsumer } from "#knowledge/workshop-pin.ts";
import { startConfigWatch } from "./config-watch.ts";
import { currentConfig } from "#workers/config-roster.ts";
import { askedBy } from "./acting.ts";
import { renderBrief } from "./brief-text.ts";
import { creditOver } from "./credit-view.ts";
import { inWordsOnly } from "./meet-view.ts";
import { feedRoutes } from "./feed-routes.ts";
import { FoundationService } from "./foundation-service.ts";
import { ScanService, type Stops } from "./scan-service.ts";
import { FactoryPlaces, PlaceService } from "./place-service.ts";
import { scanKind } from "#scan/task.ts";
import { prepareFactorySettings, type FactorySettingsPatch } from "#record/config/factory-settings.ts";
import { writeFactoryFile } from "#record/config/read.ts";
import { modelsAndPolicyScreenData } from "./models-and-policy-screen.ts";

// r20 (research.md R8): there is no multi-person web identity system yet (confirmed: no `person`/`identity`
// document kind anywhere in `packages/durable/src/types.ts`) — this store's ONE browser session derives
// `decidedBy` from this one, fixed, named actor, never from a value the request body supplies (FR-031).

/** A `"POST"` route's own JSON body, read once and reported as a `400 bad-request` on malformed JSON — the
 * one try/catch every state-changing route needs, written once (code review finding: `/gate/move` and
 * `/gate/evidence` used to duplicate this exact block). `undefined` means the 400 response is already sent;
 * the caller returns at once without reading `res` again. */
async function readBody(req: IncomingMessage, res: ServerResponse): Promise<unknown | undefined> {
  try {
    const body = await readJsonBody(req);
    if (!namesSomebody(body)) return body; // r61 (FR-008)
    res.writeHead(400, { "content-type": "application/json" }).end(JSON.stringify({ error: NO_NAME }));
    return undefined;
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
async function applyFactoryPatch(factory: Factory, patch: FactorySettingsPatch, by: string): Promise<{ status: number; body: unknown }> {
  const { configDir, factoryId } = factory, prepared = prepareFactorySettings(configDir, factoryId, patch);
  if (!prepared.ok) return { status: 400, body: { error: "refused", detail: prepared.detail } };
  writeFactoryFile(configDir, factoryId, prepared.file);
  const result = await factory.configApply(by);
  if ("refused" in result) return { status: 400, body: { error: "refused", detail: result.refused } };
  return { status: 200, body: { applied: result.applied } };
}

function webRoutes(secret: string, storeDir: string, factory: Factory, model: ReadModel, configDir: string, hostDir: string, repoPath: string, own: Route[], places: FactoryPlaces, pages: () => KnowledgeCtx, bench: Pick<ReturnType<typeof benchRoutes>, "needs" | "focus">): { routes: Route[]; sseHub: ReturnType<typeof makeSseHub> } {
  const me = (): string => personHere(hostDir, configDir); // looked at each time: the settings can be changed while this runs
  // r21 WEB-5 (contracts/notifications.md): kept in-memory, updated synchronously the moment the preference
  // actually changes (below) — `sse.ts`'s own broadcast hot path must stay synchronous (research.md R6 note,
  // refined during implementation: an async durable read there would race the strict seq-ascending write
  // order a batch's own events require). Filled again from the durable
  // `kiln.notify-prefs` document when the owner starts (r61).
  const notifySet = new Set<string>(), gates = new GateService({ f: factory, storeDir, hostDir, configDir, repoPath, me, places }), roadmap = new RoadmapService({ f: factory, storeDir, configDir, repoPath, me, pages }); // r61 T018, T032
  void gates.prefs().then((p) => { for (const k of (p as { on: string[] }).on) notifySet.add(k); }, () => {}); // r61: what a person chose stands over a restart
  const judged = (key: string, flow?: string): boolean => { let gates; try { gates = flowOf(flow ?? CURRENT_FLOW).gates; } catch { gates = flowOf(CURRENT_FLOW).gates; } return gates.find((g) => g.key === key)?.judge !== undefined; };
  const sseHub = makeSseHub(model, storeDir, (key, flow) => rings({ key, judged: judged(key, flow) }, notifySet, bench.focus())); // r35 (FR-066): with focus on, only where a judge has looked
  const routes: Route[] = [
    { path: "/events", handle: (req, res) => sseHub.handle(req, res) },
    {
      // r20 (US1, FR-001…007): the real ten-part brief, read directly in-process — the browser and the owner
      // share this SAME process (research.md R9's own reasoning), so no channel round-trip is needed here.
      path: "/gate",
      handle: async (req, res) => {
        const url = new URL(req.url ?? "/", "http://127.0.0.1");
        const gateId = url.searchParams.get("id") ?? "";
        const brief = await factory.brief(gateId);
        res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(brief && inWordsOnly(brief as never)));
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
        const outcome = await factory.setNotifyPrefs(me(), b.notifyOn as string[]);
        notifySet.clear();
        for (const k of b.notifyOn as string[]) notifySet.add(k);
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
      // r33 (US6, T041, research.md R10): each of these four writes `factories/<factory.factoryId>.yaml`,
      // runs `checkConfig`, and applies-and-commits `config.changed` on success — refusing, by name, anything
      // a direct config edit or `kiln factory set-profile` would also refuse (FR-065's "one seam, not two").
      path: "/factory/profile",
      method: "POST",
      handle: async (req, res) => {
        const body = await readBody(req, res);
        if (body === undefined) return;
        const b = body as { profile?: unknown };
        const result = await applyFactoryPatch(factory, { profile: b.profile }, me());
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
        const result = await applyFactoryPatch(factory, { egress: b.egress }, me());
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
        const result = await applyFactoryPatch(factory, { budget: b.budget }, me());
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
        const result = await applyFactoryPatch(factory, { tierOverrides: b.tierOverrides }, me());
        res.writeHead(result.status, { "content-type": "application/json" }).end(JSON.stringify(result.body));
      },
    },
  ];
  return { routes: [...routes, ...conceptRoutes({ storeDir, hostDir, configDir, places }), ...gates.routes(), ...roadmap.routes(), ...places.service.routes(), ...own], sseHub };
}

/** `kiln owner --store <dir>`: runs until SIGTERM/SIGINT. Prints `listening`, then the web front door's own
 * URL (r19 T007), then `ready`. */
export async function ownerCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const wrong = need(f, ["store"]) ?? unknown(f, ["store", "config-dir", "host-dir", "factory-id", "vault-path"]);
  if (wrong) return usage(wrong);
  // r61 T058: setup has started this one and keeps a line to it. When that breaks, whoever setup was is gone
  let alone = (): void => process.exit(0);
  if (process.channel) process.once("disconnect", () => alone());
  let owner;
  let real;
  let web: WebServer | undefined;
  let bench: RealBench | undefined;
  let known: ReturnType<typeof knowledgeRoutes> | undefined, atBench: ReturnType<typeof benchRoutes> | undefined, atFeed: ReturnType<typeof feedRoutes> | undefined;
  let linking: Linking | undefined, lists: ("factory" | "workshop")[] = [];
  const stops: Stops = { now: false }; // r61 T061
  let secret = "", knowledge = "", front: Awaited<ReturnType<typeof doorForOwner>> | undefined;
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
    nameTurns(`The factory ${factoryId}`); // r66: what others read while they wait for this one to finish a page
    const [treesIn, treeOf] = home ? [home.configDir, home.factoryId] : [hostDir, factoryId];
    if (home) await ensureVault(home.vault); // setup may have had nothing to read into it
    const baseline = makeRealBaselinePort(repo);
    const pullRequest = makeRealPullRequestPort(treesIn, treeOf);
    const rebase = makeRealRebasePort(treesIn, treeOf);
    const codeOwners = makeRealCodeOwnersPort(repo);
    // r29 (research.md R4/R9): THIS factory's own charter/design system (never KILN's) and the clean-clone runner.
    const charter = makeRealCharterPort(repo);
    const cleanClone = makeCleanClonePort(treesIn, treeOf);
    // r63: a feature that begins at this factory's Roadmap gate gets a copy of the project of its own, beside the factory's
    const work = makeFeatureWork({ repo, copies: home ? join(home.configDir, "factories", home.factoryId, "features") : resolve(hostDir, "features", factoryId), factory: factoryId, allowed: resolve(hostDir, "allowed-commands"), config: currentConfig, bases: [{ scope: "factory", path: vault }, { scope: "workshop", path: workshopVault }], board: { hostDir, store: resolve(f.store) } });
    // r34: the private sessions of whoever owns this workshop's bench.
    const lane = real.lane;
    const privateBench = await makeRealBench({ hostDir, configDir: real.configDir, repoPath: repo, factoryId, vaults: { factory: vault, workshop: workshopVault } });
    bench = privateBench;
    const benchAt = { vaults: { factory: vault, workshop: workshopVault }, hostDir, configDir: real.configDir, repoPath: repo }, knowledgeOf = (store: string) => knowledgeAt(benchAt, store); // r35
    owner = await whenFree(() => startOwner({ ...(real.health ? { health: real.health } : {}), review: reviewPort, bench: privateBench.port, store: f.store, lane: lane.api, tasks: (s) => [...lane.kinds(s), ...privateBench.kinds(s), scanKind(s, () => stops.now)], workers: real.workers, courses: makeCourses(hostDir), needs: { ...makeNeedsApi(model, hostDir, real.pauseRules), waitingOnYou: async () => teamNeeds(hostDir, real.configDir) }, policy: real.policy, configDir: real.configDir, factoryId, vaultPath: vault, workshopVaultPath: workshopVault, roadmap: makeRealRoadmapPort(repo, { vault, configDir: real.configDir }, knowledgeOf), evidence: makeEvidencePort(knowledgeOf, f.store, (feature, gate) => { let desk: Desk; try { desk = openDesk(benchAt); } catch { return []; /* this bench is somebody else's */ } try { return pagesFor(desk, factoryId, feature, gate); } finally { desk.store.close(); } }), wiki: makeWikiPort(repo, hostDir),  team, baseline, pullRequest, rebase, codeOwners, charter, cleanClone, work, labels: makeRealLabelsPort(vault, repo, { findings: () => listFindings(f.store), reviewAfterDays: () => reviewAges(real!.configDir) }), concepts: makeConceptsPort(vault, async (page) => describeStanding(await standingOf(page, repo))) }), {
      waitMs: home ? 10 * 60_000 : 0, worthIt: (e) => e.silent, // right after `kiln init` its worker still reads the first sources; an owner that serves is never waited for
      waiting: (e) => console.log(`note: this factory is in use by process ${e.pid}, probably setup reading its first sources; the owner starts when it has ended`),
    });
    // r19 T007: the web front door runs INSIDE this process (research R1) — the same Factory the Unix channel
    // already shares, never a second process with its own view of state. The secret survives a restart of
    // THIS SAME store (research R3); a different store gets its own.
    secret = await loadOrCreateSecret(owner.factory.commands);
    const places = new FactoryPlaces(new PlaceService({ hostDir, me: () => personHere(hostDir, real!.configDir) }), factoryId, repo); // r44: one for all pages of this factory, since only it can read its seals
    known = knowledgeRoutes({ places, f: owner.factory, storeDir: f.store, hostDir, configDir: real.configDir, repoPath: repo, vaults: { factory: vault, workshop: workshopVault } });
    atBench = benchRoutes({ f: owner.factory, storeDir: f.store, hostDir, configDir: real.configDir, repoPath: repo, vaults: { factory: vault, workshop: workshopVault } }); // r35
    atFeed = feedRoutes({ f: owner.factory, storeDir: f.store, hostDir, configDir: real.configDir, repoPath: repo, vaults: { factory: vault, workshop: workshopVault } }); // r54
    const { routes, sseHub } = webRoutes(secret, f.store, owner.factory, model, real.configDir, hostDir, repo, [...known.routes, ...atBench.routes, ...atFeed.routes, ...new FoundationService({ f: owner.factory, storeDir: f.store, configDir: real.configDir, repoPath: repo, vaultPath: vault, me: () => personHere(hostDir, real!.configDir), cleanClone }).routes(), ...new ScanService({ places, f: owner.factory, storeDir: f.store, configDir: real.configDir, repoPath: repo, vaultPath: vault, me: () => personHere(hostDir, real!.configDir), stops }).routes()], places, () => knowledgeOf(f.store), atBench);
    // r19 T015: registered AFTER startOwner resolves (research R1's own tested "late consumer" path) — the
    // read model and the live push share the SAME batches the backbone hands every consumer, never a second read.
    await fillFromRecord(model, f.store); // r61: before the consumer, which only knows what it has not read yet
    owner.factory.backbone.register(makeReadModelConsumer(model, (batch) => sseHub.broadcast(batch)));
    // r24 (research.md R5): the automatic digest/learning trigger — registered right alongside the read-model
    // consumer above, the SAME `Factory["backbone"].register` extension point, no new walk-engine hook.
    // `resolveModel` is a thunk, not a frozen string, so a live `tiers.yaml` edit reaches the very next
    // delivery — the SAME lazy-resolution precedent `durable/src/factory.ts`'s own `wikiIngest` wiring uses.
    const resolveKeeperModel = () => real.policy.resolveModelFor("keeper");
    owner.factory.backbone.register(makeStoryConsumer(owner.factory, f.store, vault, await nextEvent(f.store)));
    owner.factory.backbone.register(makeDigestConsumer(owner.factory, f.store, vault, resolveKeeperModel, repo, leftOutIn(repo)));
    owner.factory.backbone.register(makeLearningConsumer(owner.factory, f.store, vault, resolveKeeperModel));
    lists = home || !f["vault-path"] ? ["factory", "workshop"] : ["factory"]; // a base that was named by itself says nothing about the workshop's: that would be the one beside KILN
    linking = { f: owner.factory, vaults: { factory: vault, workshop: workshopVault }, storeDir: f.store, model: () => real!.policy.resolveModelFor("page-linker"), requests: requestsIn(hostDir, owner.factory.factoryId) };
    owner.factory.backbone.register(makeRelatedConsumer(linking, await nextEvent(f.store))); // r64: what belongs with a page that was just added
    owner.factory.backbone.register(makeConceptLinkConsumer(linking, await nextEvent(f.store))); // r67: which concepts belong with a research that was completed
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
    owner.factory.serveAt({ port: web.port, secret }); // r61: for the front door, over the factory's own socket
    front = await doorForOwner({ storeDir: f.store, hostDir, configDir: real.configDir, factoryId }); if (front.door === null) isBehind();
  } catch (e) {
    console.error(`${(e as Error).name}: ${(e as Error).message}`);
    // r19: startOwner can succeed and a LATER step (the secret, the static asset read, the web server itself)
    // can still throw — owner must be stopped too, or its channel socket/lease stays held for nothing.
    await Promise.all([front?.door?.close(), owner?.stop(), web?.stop()]);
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
    const stop = (): void => void Promise.all([front?.door?.close(), owner.stop(), web!.stop(), atBench?.stop(), atFeed?.stop()]).catch((e) => { console.error(`stop failed: ${(e as Error).message}`); stopFailed = true; }).finally(() => { configWatch.stop(); alone = () => {}; if (process.connected) process.disconnect(); resolve(); });
    alone = stop;
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop); whenAskedAgain(stop); // r32
  });
  console.log("listening");
  for (const n of front.notes) console.error(`note: ${n}`);
  console.log(`web: ${front.url}`);
  console.log(`knowledge base: ${knowledge}`); // a page that is approved here is written there
  try {
    await owner.ready;
  } catch (e) {
    console.error(`not ready: ${(e as Error).message}`);
    configWatch.stop();
    await Promise.all([front.door?.close(), owner.stop(), web.stop(), atBench?.stop()]);
    bench?.close();
    real?.close();
    return 1;
  }
  void ensureRoadmapGate(owner.factory, owner.factory.factoryId).then((opened) => { if (opened) console.log("the Roadmap gate waits: choose the next feature"); }).catch((e: Error) => console.error(`note: the Roadmap gate could not be opened: ${e.message}`)); // r63
  void known?.acts.resume().catch((e: Error) => console.error(`note: a document that was being read could not be taken up again: ${e.message}`)); // r56: what a person gave, or a check they started, before this process ended
  // r66 (FR-020): once for each start and each base
  if (linking) { const { vaults } = linking; void (async () => { for (const scope of lists) if (existsSync(join(vaults[scope], ".git"))) { const { added, commit } = await completeIndex(vaults[scope]); if (added.length > 0) { await commitIndexCompleted(owner.factory.commands, scope, added.length, commit); console.log(`the list of the ${scope === "factory" ? "factory's" : "workshop's"} knowledge base is complete again: ${added.length} ${added.length === 1 ? "page was" : "pages were"} missing`); } } })().catch((e: Error) => console.error(`note: the list of a knowledge base could not be looked through: ${e.message}`)); }
  if (linking) void resumeLooks(linking).catch((e: Error) => console.error(`note: a look for new links could not go on: ${e.message}`)); // r64
  bench?.startTending((name, text, focus, by) => owner.factory.wikiIngest(name, text, focus, by) as never); // r54: a choice that was half done; r34 T052: the keeper's daily look over the notebook, in the background
  console.log("ready"); itRuns();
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
  // r63 (FR-001, FR-050): the two that the Roadmap gate of a factory asks for, without a file
  if (sub === "move" && (f.begin !== undefined || f.limit !== undefined || f.shows !== undefined)) {
    if (f.kind !== "approve") return usage("--begin, --shows and --limit go with --kind approve");
    if (admit !== undefined && (typeof admit !== "object" || admit === null || Array.isArray(admit))) return usage("--admit: the file has no settings in it");
    if (f.limit !== undefined && (f.limit.trim() === "" || !Number.isFinite(Number(f.limit)))) return usage("--limit is an amount in dollars");
    if (f.shows !== undefined && !["yes", "no"].includes(f.shows)) return usage("--shows is yes or no");
    admit = { ...(admit as object | undefined), ...(f.begin !== undefined ? { row: f.begin } : {}), ...(f.shows !== undefined ? { require: f.shows === "yes" ? flowOf(CURRENT_FLOW).gates.filter((g) => g.appliesWhen).map((g) => g.key) : [] } : {}), ...(f.limit !== undefined ? { limitUsd: Number(f.limit) } : {}) };
  }
  let accepts: { n: number; reason: string }[] | undefined;
  if (sub === "move" && f.accept !== undefined) { if (f.kind !== "approve") return usage("--accept goes with --kind approve"); try { accepts = reasonsOf(f.accept.split(/;\s*(?=O\d+\s*:)/)); } catch (e) { return usage(`--accept: ${(e as Error).message}`); } }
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
        ...(f.note !== undefined ? { note: f.note } : {}), ...(f.target !== undefined ? { target: f.target as never } : {}), ...(admit !== undefined ? { admit: admit as never } : {}), ...(accepts ? { accepts } : {}),
      });
    } else if (sub === "brief") {
      // r20 (WEB-6, FR-027): the ten-part brief as readable text — the same facts, at the same moment, the browser's rendering of the same gate would carry (research.md R10).
      const brief = await client.brief(f.gate);
      const usual = brief ? await (await import("./insight-commands.ts")).usually(f.store, brief.headline.gateKey, f["host-dir"], f["config-dir"]) : ""; // r36: only for information, after the ten parts
      const begins = (brief?.evidence as { begins?: { next: object | null; missing: string[]; limitUsd: number } } | null | undefined)?.begins, left = begins?.next && begins.missing.length === 0 && askedBy() === null ? await creditOver(client, begins.limitUsd) : ""; // r32: what the account has left is for the person
      console.log(brief ? renderBrief(brief as never) + left + usual : "no open gate to brief (it does not exist, or has already settled)");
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
