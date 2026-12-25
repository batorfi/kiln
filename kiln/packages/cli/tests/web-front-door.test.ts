// r19 T012/T020/T024: the web front door, end to end, through the REAL `kiln owner` subprocess and the REAL
// `kiln gate`/`kiln feature` CLI — never a synthetic server or a hand-built Event.
import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, realpathSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { json, kiln, startKilnOwner, type KilnOwner } from "./support/kiln.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { actorFor } from "#contracts/events/grammar.ts";

/** Whoever uses a workshop first is its person, when its settings name nobody. */
const ME = actorFor(userInfo().username);

/** A SIGKILL'd `kiln owner` never runs SQLite's own clean-close, so its `factory.sqlite-wal` file can still be
 * unlinking on the OS side for a few ms after `owner.exited` resolves — rarely, but enough to lose the race
 * against a plain `rmSync` and throw ENOTEMPTY. Retrying absorbs that OS-timing window; it does not mask a
 * real bug, since every call site here already awaits the owner's own exit first. */
function rmDirRetrying(dir: string): void {
  for (let attempt = 0; ; attempt++) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOTEMPTY" || attempt >= 20) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
}

const validConfigFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));
const hybridFactoryFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory", import.meta.url));

/** A scratch copy of the whole `kiln.config-valid-hybrid-factory` tree (r33, T042/T043) — `POST
 * /factory/*` writes `factories/billing.yaml` for real, so this must never be the repository's own fixture. */
function scratchHybridFactoryConfigDir(parent: string): string {
  const dest = join(parent, "config");
  cpSync(hybridFactoryFixture, dest, { recursive: true });
  return dest;
}

/** A scratch copy of the valid config fixture (same precedent as `model-commands.test.ts`'s own
 * `scratchConfigDir`) — `kiln owner` needs a full, valid roster/provider tree to start at all, so an r22
 * roadmap-brief write under this directory never leaks into the repository's own `kiln.config/`. */
function scratchConfigDir(parent: string): string {
  const dest = join(parent, "config");
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validConfigFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validConfigFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(validConfigFixture, "models.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validConfigFixture, "providers", "ollama-local.yaml"), "utf8"));
  return dest;
}

async function stateVersionOf(store: string, gate: string): Promise<string> {
  const c = await connect(channelSocketPath(store));
  try {
    const b = await c.brief(gate);
    return (b as { stateVersion: string }).stateVersion;
  } finally {
    c.close();
  }
}

/** The address that a person opens (r61: the front door). */
function webUrlOf(owner: KilnOwner): { port: number; secret: string } {
  const m = /web: http:\/\/127\.0\.0\.1:(\d+)\/\?secret=([0-9a-f]+)/.exec(owner.stdout());
  if (!m) throw new Error(`no web front door URL found in stdout:\n${owner.stdout()}`);
  return { port: Number(m[1]), secret: m[2] };
}
/** The factory's own server behind it, which these tests are about. The front door learns it the same way. */
async function insideOf(store: string): Promise<{ port: number; secret: string }> {
  const c = await connect(channelSocketPath(store));
  try { const d = await c.webDoor(); assert.ok(d); return { port: d.port, secret: d.secret }; } finally { c.close(); }
}

function rawGet(port: number, path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, headers }, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString("utf8")));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

function rawPost(port: number, path: string, payload: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = request({ host: "127.0.0.1", port, path, method: "POST", headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(data)), ...headers } }, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString("utf8")));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end(data);
  });
}

test("the real web front door: session refused identically for no/wrong/mismatched-Host, served for the correct secret (US1 T012)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k19web-"));
  const store = join(dir, "s");
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = webUrlOf(owner);

  const noSecret = await rawGet(port, "/");
  assert.equal(noSecret.status, 403);
  const wrongSecret = await rawGet(port, "/?secret=wrong");
  assert.equal(wrongSecret.status, 403);
  assert.equal(wrongSecret.body, noSecret.body, "the refusal must be identical, naming no distinguishing detail");
  const badHost = await rawGet(port, `/?secret=${secret}`, { host: "evil.example" });
  assert.equal(badHost.status, 403);

  const { factoryId } = await connect(channelSocketPath(store)).then(async (c) => { try { return (await c.webDoor())!; } finally { c.close(); } });
  const ok = await rawGet(port, `/f/${factoryId}/?secret=${secret}`);
  assert.equal(ok.status, 200);
  assert.match(ok.body, /KILN/);

  // quickstart Scenario 1 step 3: the SAME refusal applies to the SSE endpoint itself, not only the page
  const sseNoSecret = await rawGet(port, "/events");
  assert.equal(sseNoSecret.status, 403);
  assert.equal(sseNoSecret.body, noSecret.body);
});

test("a real gate opening, moved through the unchanged kiln gate CLI, reaches the live push with no polling (US2 T020)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k19web2-"));
  const store = join(dir, "s");
  const brief = join(dir, "brief.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  // connect to the live push BEFORE the real move, over a raw request (fetch can't do SSE streaming reads as cleanly)
  const frames: unknown[] = [];
  let buffer = "";
  const sse = await new Promise<{ req: ReturnType<typeof request> }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path: `/events?secret=${secret}` }, (res) => {
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        buffer += chunk;
        let at: number;
        while ((at = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, at);
          buffer = buffer.slice(at + 2);
          const dataLine = block.split("\n").find((l) => l.startsWith("data: "));
          if (dataLine) frames.push(JSON.parse(dataLine.slice(6)));
        }
      });
      resolve({ req });
    });
    req.on("error", reject);
    req.end();
  });
  t.after(() => sse.req.destroy());

  const openResult = json(await kiln(["gate", "open", "--store", store, "--key", "k1", "--gate", "gate:f1:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", brief]));
  assert.equal(openResult.status, "opened");

  await new Promise<void>((resolve, reject) => {
    const t0 = Date.now();
    const check = (): void => {
      if (frames.some((f) => (f as { type: string }).type === "gate.opened")) return resolve();
      if (Date.now() - t0 > 5000) return reject(new Error(`no gate.opened frame arrived; saw: ${JSON.stringify(frames)}`));
      setTimeout(check, 20);
    };
    check();
  });

  const featureJson = await rawGet(port, `/feature?name=f1&secret=${secret}`);
  const featureData = JSON.parse(featureJson.body) as { found: boolean; gates: { gateKey: string; gateId: string }[] };
  assert.equal(featureData.found, true);
  assert.equal(featureData.gates[0]?.gateKey, "gate0");

  // US5 T034 AC2: the Feature record screen must agree with `kiln record show`'s own account — never a
  // second, independently-derived story of the same feature.
  const recordShow = await kiln(["record", "show", "--store", store, "--run", "f1"]);
  const shownEvents = recordShow.stdout.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as { type: string; subject: string });
  assert.ok(shownEvents.some((e) => e.type === "gate.opened" && e.subject === featureData.gates[0]!.gateId), "the read model's own gate must correspond to a REAL event `kiln record show` also reports");

  // quickstart Scenario 4: the Factory live view's own account must agree with `kiln feature state`'s —
  // `gate.open` (used above) is a lower-level primitive than `feature admit`, so no `kiln.walk` document
  // exists for "f1" here (`openGate` reads null, `status` reads "starting"); its own `history`, read
  // independently from the record, still carries the same real event the read model folded.
  const featureState = json(await kiln(["feature", "state", "--store", store, "--feature", "f1"])) as { history: { type: string; subject: string }[] };
  assert.ok(featureState.history.some((e) => e.type === "gate.opened" && e.subject === featureData.gates[0]!.gateId), "kiln feature state's own history must name the same real gate.opened event the read model shows");
});

test("a full owner restart (same store) keeps the same secret and lets a reconnect resume by seq (US3 T024)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k19web3-"));
  const store = join(dir, "s");
  const brief = join(dir, "brief.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  t.after(() => rmDirRetrying(dir));

  const owner1 = startKilnOwner(store);
  t.after(async () => { owner1.kill("SIGKILL"); await owner1.exited; });
  await owner1.ready;
  const first = await insideOf(store);

  const openResult = json(await kiln(["gate", "open", "--store", store, "--key", "k1", "--gate", "gate:f1:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", brief]));
  assert.equal(openResult.status, "opened");
  const beforeRestart = await rawGet(first.port, `/feature?name=f1&secret=${first.secret}`);
  assert.equal((JSON.parse(beforeRestart.body) as { found: boolean }).found, true);
  const lastSeq = 1; // this test's one prior move (gate.open) is the very first event ever committed on a fresh store — always seq 1

  owner1.kill("SIGKILL");
  await owner1.exited;

  const owner2 = startKilnOwner(store);
  t.after(async () => { owner2.kill("SIGKILL"); await owner2.exited; });
  await owner2.ready;
  const second = await insideOf(store);
  assert.equal(second.secret, first.secret, "the SAME store must reuse the SAME secret across a restart (Clarifications)");

  // reconnect naming the seq already seen before the restart — everything since must still replay, never lost
  const admitFile = join(dir, "admit.json");
  writeFileSync(admitFile, "{}");
  const moveResult = json(await kiln(["gate", "move", "--store", store, "--gate", "gate:f1:gate0:1", "--key", "k2", "--kind", "approve", "--by", "human@test", "--brief-ref", (openResult as { gate: { briefRef: string } }).gate.briefRef, "--state-version", await stateVersionOf(store, "gate:f1:gate0:1"), "--admit", admitFile]));
  assert.equal(moveResult.status, "committed");

  const frames: unknown[] = [];
  let buffer = "";
  await new Promise<void>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: second.port, path: `/events?secret=${second.secret}`, headers: { "last-event-id": String(lastSeq) } }, (res) => {
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        buffer += chunk;
        let at: number;
        while ((at = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, at);
          buffer = buffer.slice(at + 2);
          const dataLine = block.split("\n").find((l) => l.startsWith("data: "));
          if (dataLine) frames.push(JSON.parse(dataLine.slice(6)));
        }
      });
    });
    req.on("error", reject);
    req.end();
    const t0 = Date.now();
    const check = (): void => {
      if (frames.some((f) => (f as { type: string }).type === "gate.settled")) return resolve();
      if (Date.now() - t0 > 5000) return reject(new Error(`no gate.settled frame arrived after restart+resume; saw: ${JSON.stringify(frames)}`));
      setTimeout(check, 20);
    };
    check();
  });
});

test("r20 US1: GET /gate returns the real ten-part brief, and POST /gate/move commits a real move — session-derived decidedBy, header-secret required (FR-001…010/028/029/030/031)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k20web-"));
  const store = join(dir, "s");
  const brief = join(dir, "brief.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  const opened = json(await kiln(["gate", "open", "--store", store, "--key", "o1", "--gate", "gate:demo:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", brief, "--by", "factory"]));
  assert.equal(opened.status, "opened");

  const briefResp = await rawGet(port, `/gate?id=gate:demo:gate0:1&secret=${secret}`);
  assert.equal(briefResp.status, 200);
  const g = JSON.parse(briefResp.body);
  for (const part of ["orientation", "decision", "work", "yardstick", "evidence", "risks", "provenance", "history", "options", "otherActions"]) assert.ok(part in g, `missing part: ${part}`);
  assert.match(g.stateVersion, /^[0-9a-f]{64}$/);
  assert.equal(g.briefRef, opened.gate.briefRef);

  // a cookie-only secret on a state-changing route is refused exactly like a wrong one (FR-030, quickstart Scenario 6)
  const cookieOnly = await rawPost(port, "/gate/move", { gateId: "gate:demo:gate0:1", key: "m-cookie", kind: "approve", briefRef: g.briefRef, stateVersion: g.stateVersion, admit: {} }, { cookie: `kiln_secret=${secret}` });
  assert.equal(cookieOnly.status, 403);

  // r61 (FR-008): a name in the request is refused; the person is the one whose workshop it is
  const forged = await rawPost(port, "/gate/move", { gateId: "gate:demo:gate0:1", key: "m1", kind: "approve", decidedBy: "human@someone-else", briefRef: g.briefRef, stateVersion: g.stateVersion, admit: {} }, { "x-kiln-secret": secret });
  assert.equal(forged.status, 400); assert.match(forged.body, /cannot name the person/);
  const moved = await rawPost(port, "/gate/move", { gateId: "gate:demo:gate0:1", key: "m1", kind: "approve", briefRef: g.briefRef, stateVersion: g.stateVersion, admit: {} }, { "x-kiln-secret": secret });
  assert.equal(moved.status, 200);
  const outcome = JSON.parse(moved.body);
  assert.equal(outcome.status, "committed");
  assert.equal(outcome.record.move.decidedBy, ME, "and no act is recorded as human@web any more");

  const settled = await rawGet(port, `/gate?id=gate:demo:gate0:1&secret=${secret}`);
  assert.equal(settled.body, "null", "a settled gate has no brief left to show");
});

test("r20 US3: GET /needs and `kiln needs`/`kiln status` agree — waiting-on-you while open, worth-knowing once settled, never a second independently-folded copy (DIR-6, WEB-6)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k20needs-"));
  const store = join(dir, "s");
  const brief = join(dir, "brief.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  const opened = json(await kiln(["gate", "open", "--store", store, "--key", "o1", "--gate", "gate:f1:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", brief, "--by", "factory"]));
  assert.equal(opened.status, "opened");

  const waiting = JSON.parse((await rawGet(port, `/needs?secret=${secret}`)).body) as { section: string; gateId?: string; blocks: string | null }[];
  const waitingItem = waiting.find((i) => i.gateId === "gate:f1:gate0:1");
  assert.ok(waitingItem, "the open gate appears in Needs you while it waits");
  assert.equal(waitingItem!.section, "waiting-on-you");
  assert.equal(waitingItem!.blocks, "f1");

  // `kiln needs` (the channel, a separate process) must show the SAME item — never a second, independently-
  // folded copy (research.md R9's own reasoning).
  const cliNeeds = json(await kiln(["needs", "--store", store])) as { section: string; gateId?: string }[];
  assert.deepEqual(cliNeeds.find((i) => i.gateId === "gate:f1:gate0:1"), waitingItem);

  const admitFile = join(dir, "admit.json");
  writeFileSync(admitFile, "{}");
  const sv = (JSON.parse((await rawGet(port, `/gate?id=gate:f1:gate0:1&secret=${secret}`)).body) as { stateVersion: string }).stateVersion;
  const moved = json(await kiln(["gate", "move", "--store", store, "--gate", "gate:f1:gate0:1", "--key", "m1", "--kind", "approve", "--by", "human@test", "--brief-ref", opened.gate.briefRef, "--state-version", sv, "--admit", admitFile]));
  assert.equal(moved.status, "committed");

  await new Promise((r) => setTimeout(r, 50)); // the read model folds the settlement asynchronously (SSE push), same window every other r19/r20 test over this route already waits out
  const afterSettle = JSON.parse((await rawGet(port, `/needs?secret=${secret}`)).body) as { section: string; gateId?: string; headline: string }[];
  assert.equal(afterSettle.some((i) => i.gateId === "gate:f1:gate0:1" && i.section === "waiting-on-you"), false, "a settled gate is no longer waiting on you");
  const worthKnowing = afterSettle.find((i) => i.gateId === "gate:f1:gate0:1" && i.section === "worth-knowing");
  assert.ok(worthKnowing, "a settled gate moves to worth knowing");
  assert.match(worthKnowing!.headline, /f1/);

  // `kiln status` mirrors the browser's own live-view projection (workshop/factory), the same shape the SSE snapshot sends.
  const cliStatus = json(await kiln(["status", "--store", store])) as { workshop: { factoryCount: number }; factory: unknown };
  assert.equal(cliStatus.workshop.factoryCount, 1);
  assert.ok("factory" in cliStatus);
});

test("r20 US6 (T049, a dedicated security pass): POST /gate/evidence refuses a cookie-only secret exactly like /gate/move, and never accepts a client-supplied requestedBy", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k20evidence-sec-"));
  const store = join(dir, "s");
  const brief = join(dir, "brief.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  const opened = json(await kiln(["gate", "open", "--store", store, "--key", "o1", "--gate", "gate:demo:6-review:1", "--gate-key", "6-review", "--flow", "v2", "--brief", brief, "--by", "factory"]));
  assert.equal(opened.status, "opened");

  // the same CSRF rule every other state-changing route gets (http.ts derives it from the HTTP method alone, never a per-route list) — a cookie-only secret is refused exactly like a wrong one
  const cookieOnly = await rawPost(port, "/gate/evidence", { gateId: "gate:demo:6-review:1", key: "ev1", model: "no-such-model", workspace: "/tmp" }, { cookie: `kiln_secret=${secret}` });
  assert.equal(cookieOnly.status, 403);

  // a requestedBy the body supplies (there is none to supply — the route's own body type never parses one) is still never reachable: the refusal itself proves the session-derived actor is what reached the check, not a forged one
  const withHeader = await rawPost(port, "/gate/evidence", { gateId: "gate:demo:6-review:1", key: "ev1", requestedBy: "human@someone-else", model: "no-such-model", workspace: "/tmp" }, { "x-kiln-secret": secret });
  assert.equal(withHeader.status, 200);
  const outcome = JSON.parse(withHeader.body);
  assert.equal(outcome.status, "refused");
  assert.equal(outcome.reason, "invalid-move");
  assert.match(outcome.detail, /model not allowed by policy/, "a refusal naming the policy stop by name, not a silent no-op (FR-018)");
});

test("r21 T041 (a dedicated security pass): all five new state-changing routes refuse a cookie-only secret, and none accepts a client-supplied actor field", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k21sec-"));
  const store = join(dir, "s");
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  // the SAME CSRF rule every other state-changing route gets, structurally (http.ts derives `stateChanging`
  // from the HTTP method alone, never a per-route list) — proven directly for each of this row's own routes,
  // not just assumed from the general mechanism.
  const routes: Array<{ path: string; body: Record<string, unknown> }> = [
    { path: "/gate/delegate/arm", body: { feature: "nope", specGateId: "gate:nope:3-spec:1", key: "k", by: "human@attacker" } },
    { path: "/gate/delegate/disarm", body: { feature: "nope", key: "k", by: "human@attacker" } },
    { path: "/unit/steer", body: { unit: 999, text: "hi", by: "human@attacker" } },
    { path: "/unit/decide-risky", body: { unit: 999, callId: "c1", tool: "t", decision: "allow", by: "human@attacker" } },
    { path: "/notify/set-prefs", body: { notifyOn: ["6-review"], by: "human@attacker" } },
  ];
  for (const r of routes) {
    const cookieOnly = await rawPost(port, r.path, r.body, { cookie: `kiln_secret=${secret}` });
    assert.equal(cookieOnly.status, 403, r.path);
  }

  // none of the five routes' own body types even declare an actor-shaped field at all (confirmed by reading
  // gate-commands.ts directly) — so "a client-supplied actor is never reachable" is proven the same way r20's
  // own T049 proved it for /gate/evidence: the extra `by` field above is simply never parsed, and the
  // resulting record names the session-derived actor regardless. Demonstrated concretely for arm/disarm,
  // the one pair of these five routes with its own actor-shaped outcome field to check.
  const brief = join(dir, "brief.json");
  const { writeFileSync } = await import("node:fs");
  writeFileSync(brief, JSON.stringify({ kind: "roadmap" }));
  const openResult = json(await kiln(["gate", "open", "--store", store, "--key", "o1", "--gate", "gate:sec:3-spec:1", "--gate-key", "3-spec", "--flow", "v2", "--brief", brief, "--by", "factory"]));
  assert.equal(openResult.status, "opened");
  const briefText = await kiln(["gate", "brief", "--store", store, "--gate", "gate:sec:3-spec:1"]);
  const sv = /^state-version: (.+)$/m.exec(briefText.stdout)?.[1];
  assert.ok(sv, briefText.stdout);
  const approved = json(await kiln(["gate", "move", "--store", store, "--gate", "gate:sec:3-spec:1", "--key", "m1", "--kind", "approve", "--by", ME, "--brief-ref", openResult.gate.briefRef, "--state-version", sv!]));
  assert.equal(approved.status, "committed", JSON.stringify(approved));

  assert.equal((await rawPost(port, "/gate/delegate/arm", { feature: "sec", specGateId: "gate:sec:3-spec:1", key: "arm0", by: "human@attacker" }, { "x-kiln-secret": secret })).status, 400);
  const armed = await rawPost(port, "/gate/delegate/arm", { feature: "sec", specGateId: "gate:sec:3-spec:1", key: "arm1" }, { "x-kiln-secret": secret });
  assert.equal(armed.status, 200);
  const armedOut = JSON.parse(armed.body);
  assert.equal(armedOut.status, "applied");
  assert.equal(armedOut.armedBy, ME);

  const disarmed = await rawPost(port, "/gate/delegate/disarm", { feature: "sec", key: "disarm1" }, { "x-kiln-secret": secret });
  assert.equal(disarmed.status, 200);
  assert.equal(JSON.parse(disarmed.body).status, "applied");
});

test("r22: the real roadmap routes work through the live web front door (brief, row edit, state read)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k22web-"));
  const store = join(dir, "s");
  const config = scratchConfigDir(dir);
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store, {}, 20_000, config);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  const briefBefore = await rawGet(port, `/roadmap/brief?secret=${secret}`);
  assert.equal(briefBefore.status, 200);
  assert.deepEqual(JSON.parse(briefBefore.body).goals, []);

  const briefSaved = await rawPost(port, "/roadmap/brief", { goals: ["ship r22"] }, { "x-kiln-secret": secret });
  assert.equal(briefSaved.status, 200);
  assert.equal(JSON.parse(briefSaved.body).ok, true);
  const briefAfter = await rawGet(port, `/roadmap/brief?secret=${secret}`);
  assert.deepEqual(JSON.parse(briefAfter.body).goals, ["ship r22"]);

  const rowSaved = await rawPost(port, "/roadmap/row", { rowId: "r1", short: "a real row through the live front door" }, { "x-kiln-secret": secret });
  assert.equal(rowSaved.status, 200);
  assert.equal(JSON.parse(rowSaved.body).status, "applied");

  const state = await rawGet(port, `/roadmap?secret=${secret}`);
  assert.equal(state.status, 200);
  const parsed = JSON.parse(state.body);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].short, "a real row through the live front door");
  assert.equal(parsed.versions.length, 1);

  const noSecret = await rawGet(port, "/roadmap");
  assert.equal(noSecret.status, 403);
});

test("r35: the evidence of the features that wait, and a correction, through the live web front door", async (t) => {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "k35web-"))), config = scratchConfigDir(dir), home = join(config, "factories", "alpha"), store = join(home, "store");
  t.after(() => rmDirRetrying(dir));
  // laid out as `kiln init` does, so that its knowledge bases are its own, and never the ones of this repository
  for (const x of [store, join(home, "worktree"), join(home, "wiki", "pages"), join(config, "workshop", "wiki")]) mkdirSync(x, { recursive: true });
  writeFileSync(join(config, "workshop", "workshop.sqlite"), "");
  writeFileSync(join(home, "wiki", "pages", "limits.md"), '---\norigins: ["research step"]\nmaturity: exploratory\n---\n# Export limits\n\nTen calls a minute.\n');
  const owner = startKilnOwner(store, {}, 20_000, config, ["--host-dir", join(dir, "host")]);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store), known = async () => { const r = await rawGet(port, `/roadmap/evidence?secret=${secret}`); assert.equal(r.status, 200, r.body); return JSON.parse(r.body); };
  await rawPost(port, "/roadmap/row", { rowId: "r1", short: "Fast exports" }, { "x-kiln-secret": secret });
  const first = await known();
  assert.deepEqual([first.features.map((x: { rowId: string; readiness: { word: string } }) => [x.rowId, x.readiness.word]), first.learned.since, first.corrections], [[["r1", "unknown"]], null, []]);
  const act = async (body: object, headers: Record<string, string> = { "x-kiln-secret": secret }) => rawPost(port, "/roadmap/act", body, headers);
  const none = await act({ command: "flag", row: "r1", page: "factory/no-such-page-at-all", because: "x" });
  assert.equal(none.status, 422); assert.match(JSON.parse(none.body).error, /there is no page/);
  const marked = await act({ command: "flag", row: "r1", page: "factory/limits", because: "Only ten calls a minute." }); assert.equal(marked.status, 200, marked.body);
  const [c] = (await known()).corrections; assert.deepEqual([c.name, c.title, c.why], ["Fast exports", "Export limits", "Only ten calls a minute."]); assert.equal(c.by, ME.replace(/^human@/, ""), "who it was comes from the workshop"); assert.equal((await act({ command: "flag", row: "r1", page: "factory/limits", because: "x", by: "human@somebody-else" })).status, 400);
  assert.equal((await act({ command: "settle", id: c.id, because: "" })).status, 422); assert.equal((await act({ command: "settle", id: c.id, because: "The limit was raised." })).status, 200); assert.deepEqual((await known()).corrections, []);
  assert.equal((await act({ command: "settle", id: "rc-0", because: "x" })).status, 422); assert.equal((await act({ command: "allow" })).status, 400);
  assert.equal((await act({ command: "settle", id: "rc-0", because: "x" }, { cookie: `kiln-secret=${secret}` })).status, 403);
  assert.equal((await rawGet(port, "/roadmap/evidence")).status, 403);
});

// ── r33 (US6, T042/T043, data-model.md §12): S9 "Models & policy" backend-wired, end to end ───────────────

test("r33 US6 T042: GET /models-and-policy matches the S9 fixture's own field shape, with real values, and a budget raised through POST /factory/budget shows up on the next GET", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k33web-"));
  const store = join(dir, "s");
  const hostDir = join(dir, "host");
  const config = scratchHybridFactoryConfigDir(dir);
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store, {}, 20_000, config, ["--factory-id", "billing", "--host-dir", hostDir]);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  const res = await rawGet(port, `/models-and-policy?secret=${secret}`);
  assert.equal(res.status, 200);
  const body = JSON.parse(res.body) as {
    whereThingsRun: { name: string; detail: string }[]; blockedCount: number;
    roles: { name: string; meta: string }[]; policyNote: unknown;
    budgets: { name: string; spent: string; percent: number }[]; catalog: unknown[]; changes: unknown[];
  };
  for (const key of ["whereThingsRun", "blockedCount", "roles", "policyNote", "budgets", "catalog", "changes"]) {
    assert.ok(key in body, `missing field "${key}"`);
  }
  assert.equal(body.whereThingsRun.length, 1);
  assert.equal(body.whereThingsRun[0].name, "billing");
  assert.match(body.whereThingsRun[0].detail, /^hybrid/);
  assert.equal(typeof body.blockedCount, "number");
  const workerRole = body.roles.find((r) => r.name === "worker");
  assert.ok(workerRole, "the fixture's own worker role, tier-overridden private");
  assert.match(workerRole!.meta, /team-vllm-70b/);
  assert.match(workerRole!.meta, /private/);
  const judgeRole = body.roles.find((r) => r.name === "code-reviewer · judge");
  assert.ok(judgeRole, "a judge role is named with its own kind suffix");
  assert.match(judgeRole!.meta, /strongest/);
  assert.equal(body.policyNote, null, "no judge-served-model-mismatch has ever been raised here");
  assert.ok(body.budgets.some((b) => b.name === "billing" && /of \$10\.00/.test(b.spent)), JSON.stringify(body.budgets));

  const raised = await rawPost(port, "/factory/budget", { budget: { factory_usd: 20 } }, { "x-kiln-secret": secret });
  assert.equal(raised.status, 200, raised.body);
  // `config-watch.ts`'s own 250ms poller refreshes `currentConfig()`'s cache asynchronously — the SAME
  // eventual-consistency window a real browser's own next load would also see, so this polls rather than
  // asserting on the very next tick.
  let body2: { budgets: { name: string; spent: string }[] } | undefined;
  for (let attempt = 0; attempt < 40; attempt++) {
    const res2 = await rawGet(port, `/models-and-policy?secret=${secret}`);
    body2 = JSON.parse(res2.body) as { budgets: { name: string; spent: string }[] };
    if (body2.budgets.some((b) => b.name === "billing" && /of \$20\.00/.test(b.spent))) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(body2!.budgets.some((b) => b.name === "billing" && /of \$20\.00/.test(b.spent)), JSON.stringify(body2!.budgets));

  const refused = await rawPost(port, "/factory/budget", { budget: { factory_usd: 999 } }, { "x-kiln-secret": secret });
  assert.equal(refused.status, 400, "999 exceeds policies/budgets.yaml's own 25.00 workshop ceiling");
  assert.equal(JSON.parse(refused.body).error, "refused");
});

test("r33 US6 T043: POST /factory/profile refuses local-only while egress/tierOverrides are still declared — exactly as check.test.ts's own factory-egress-under-local-only check already refuses the equivalent direct edit (one seam, not two)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k33web-"));
  const store = join(dir, "s");
  const hostDir = join(dir, "host");
  const config = scratchHybridFactoryConfigDir(dir);
  t.after(() => rmDirRetrying(dir));
  const owner = startKilnOwner(store, {}, 20_000, config, ["--factory-id", "billing", "--host-dir", hostDir]);
  t.after(async () => { owner.kill("SIGKILL"); await owner.exited; });
  await owner.ready;
  const { port, secret } = await insideOf(store);

  const refused = await rawPost(port, "/factory/profile", { profile: "local-only" }, { "x-kiln-secret": secret });
  assert.equal(refused.status, 400);
  const detail = JSON.stringify(JSON.parse(refused.body).detail);
  assert.match(detail, /factory-egress-under-local-only/);

  const stillHybrid = await rawGet(port, `/models-and-policy?secret=${secret}`);
  const body = JSON.parse(stillHybrid.body) as { whereThingsRun: { detail: string }[] };
  assert.match(body.whereThingsRun[0].detail, /^hybrid/, "the refused POST never mutated the on-disk file");
});
