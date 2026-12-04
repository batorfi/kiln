// r19 T012/T020/T024: the web front door, end to end, through the REAL `kiln owner` subprocess and the REAL
// `kiln gate`/`kiln feature` CLI — never a synthetic server or a hand-built Event.
import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { json, kiln, startKilnOwner, type KilnOwner } from "./support/kiln.ts";

function webUrlOf(owner: KilnOwner): { port: number; secret: string } {
  const m = /web: http:\/\/127\.0\.0\.1:(\d+)\/\?secret=([0-9a-f]+)/.exec(owner.stdout());
  if (!m) throw new Error(`no web front door URL found in stdout:\n${owner.stdout()}`);
  return { port: Number(m[1]), secret: m[2] };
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

test("the real web front door: session refused identically for no/wrong/mismatched-Host, served for the correct secret (US1 T012)", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k19web-"));
  const store = join(dir, "s");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const owner = startKilnOwner(store);
  t.after(() => owner.kill("SIGKILL"));
  await owner.ready;
  const { port, secret } = webUrlOf(owner);

  const noSecret = await rawGet(port, "/");
  assert.equal(noSecret.status, 403);
  const wrongSecret = await rawGet(port, "/?secret=wrong");
  assert.equal(wrongSecret.status, 403);
  assert.equal(wrongSecret.body, noSecret.body, "the refusal must be identical, naming no distinguishing detail");
  const badHost = await rawGet(port, `/?secret=${secret}`, { host: "evil.example" });
  assert.equal(badHost.status, 403);

  const ok = await rawGet(port, `/?secret=${secret}`);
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
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const owner = startKilnOwner(store);
  t.after(() => owner.kill("SIGKILL"));
  await owner.ready;
  const { port, secret } = webUrlOf(owner);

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
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const owner1 = startKilnOwner(store);
  t.after(() => owner1.kill("SIGKILL"));
  await owner1.ready;
  const first = webUrlOf(owner1);

  const openResult = json(await kiln(["gate", "open", "--store", store, "--key", "k1", "--gate", "gate:f1:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", brief]));
  assert.equal(openResult.status, "opened");
  const beforeRestart = await rawGet(first.port, `/feature?name=f1&secret=${first.secret}`);
  assert.equal((JSON.parse(beforeRestart.body) as { found: boolean }).found, true);
  const lastSeq = 1; // this test's one prior move (gate.open) is the very first event ever committed on a fresh store — always seq 1

  owner1.kill("SIGKILL");
  await owner1.exited;

  const owner2 = startKilnOwner(store);
  t.after(() => owner2.kill("SIGKILL"));
  await owner2.ready;
  const second = webUrlOf(owner2);
  assert.equal(second.secret, first.secret, "the SAME store must reuse the SAME secret across a restart (Clarifications)");

  // reconnect naming the seq already seen before the restart — everything since must still replay, never lost
  const admitFile = join(dir, "admit.json");
  writeFileSync(admitFile, "{}");
  const moveResult = json(await kiln(["gate", "move", "--store", store, "--gate", "gate:f1:gate0:1", "--key", "k2", "--kind", "approve", "--by", "human@test", "--brief-ref", (openResult as { gate: { briefRef: string } }).gate.briefRef, "--admit", admitFile]));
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
