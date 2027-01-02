// r13 T058 — "no network beyond loopback" is observed, not only promised (FR-045, SC-007): while the owner serves, after a move, and after a SIGKILL and restart, the operating system lists NO
// non-loopback network socket for the owner process (r19: it DOES now hold exactly one loopback-only TCP listener — the web front door, by design, never a second escape hatch); a control proves the
// probe can see a real TCP listener (so an empty answer means something); and the sources are scanned for `listen`/`connect` with a port or host, independently of the lint's own rule — r19's one real
// HTTP listener (`packages/server/src/http.ts`, on the SAME `checks/network-allowlist.json` the fetch-pattern check already reads) must bind the named `LOOPBACK_HOST` constant, never a variable or a
// different literal; every other file is held to the original, unmodified rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { kiln, json, startKilnOwner, type KilnOwner } from "./support/kiln.ts";

const kilnDir = fileURLToPath(new URL("../../..", import.meta.url));
const BRIEF = join(kilnDir, "fixtures", "demo-brief.json");

/** What the OS says this process has open on the network (IPv4/IPv6, TCP/UDP): lines after the header, "" when none. */
function networkFiles(pid: number): string {
  const r = spawnSync("lsof", ["-nP", "-a", "-i", "-p", String(pid)], { encoding: "utf8" });
  assert.ok(r.status === 0 || r.status === 1, `lsof failed to run: ${r.stderr}`); // 1 = nothing matched
  return r.stdout.split("\n").slice(1).join("\n").trim();
}
/** Unix-domain sockets of the process (the channel is one of them). */
const unixFiles = (pid: number): string => spawnSync("lsof", ["-nP", "-a", "-U", "-p", String(pid)], { encoding: "utf8" }).stdout;

/** r19: the owner may now hold exactly one TCP listener — the web front door — and it must be loopback-only.
 * An empty answer is still fine (whatever moment this is sampled at); any non-empty line must be a LISTEN on
 * 127.0.0.1, never 0.0.0.0, never any other interface. r61: an owner that runs alone holds the front door too,
 * and the door talks to the owner: a connection is allowed only where one end is a port this very process listens on. */
function assertOnlyLoopbackListener(pid: number, label: string): void {
  const seen = networkFiles(pid);
  if (seen === "") return;
  const own = new Set([...seen.matchAll(/TCP 127\.0\.0\.1:(\d+)\s*\(LISTEN\)/g)].map((m) => m[1]!));
  for (const line of seen.split("\n")) {
    if (line.trim() === "") continue;
    const link = /TCP 127\.0\.0\.1:(\d+)->127\.0\.0\.1:(\d+)\s*\([A-Z_0-9]+\)$/.exec(line);
    if (link && (own.has(link[1]!) || own.has(link[2]!))) continue;
    assert.match(line, /TCP 127\.0\.0\.1:\d+\s*\(LISTEN\)/, `${label}: a network socket that is not a loopback LISTEN: "${line}"`);
  }
}

test("the probe sees a real TCP listener (control: an empty answer for the owner means something)", async (t) => {
  const child = spawn(process.execPath, ["-e", "require('node:net').createServer().listen(0, '127.0.0.1', () => console.log('up')); setInterval(() => {}, 1000)"], { stdio: ["ignore", "pipe", "inherit"] });
  t.after(() => child.kill("SIGKILL"));
  await new Promise<void>((res) => child.stdout.on("data", (d) => String(d).includes("up") && res()));
  const seen = networkFiles(child.pid!);
  assert.match(seen, /TCP .*LISTEN/, `the probe must list the listener; it printed: "${seen}"`);
});

test("the owner has no network socket beyond its own loopback-only web front door while serving, after a move, and after a SIGKILL and restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k13nn-"));
  const env = { TMPDIR: dir };
  const store = join(dir, "s");
  const owners: KilnOwner[] = [];
  t.after(() => {
    for (const o of owners) o.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  });
  const start = async (): Promise<KilnOwner> => {
    const o = startKilnOwner(store, env);
    owners.push(o);
    await o.ready;
    return o;
  };

  const first = await start();
  assertOnlyLoopbackListener(first.pid, "serving");
  assert.match(unixFiles(first.pid), /\.sock/, "the owner does hold its Unix-domain socket (the probe is looking at the right process)");

  const o = await kiln(["gate", "open", "--store", store, "--key", "o1", "--gate", "gate:demo:gate0:1", "--gate-key", "gate0", "--flow", "v2", "--brief", BRIEF, "--by", "factory"], env);
  const ref = json(o).gate.briefRef as string;
  const briefOut = await kiln(["gate", "brief", "--store", store, "--gate", "gate:demo:gate0:1"], env);
  const sv = /^state-version: (.+)$/m.exec(briefOut.stdout)?.[1] ?? "";
  const m = await kiln(["gate", "move", "--store", store, "--gate", "gate:demo:gate0:1", "--key", "m1", "--kind", "approve", "--by", "p@test", "--brief-ref", ref, "--state-version", sv], env);
  assert.equal(json(m).status, "committed");
  assertOnlyLoopbackListener(first.pid, "after a move");

  first.kill("SIGKILL");
  await first.exited;
  const second = await start();
  assert.notEqual(second.pid, first.pid);
  assertOnlyLoopbackListener(second.pid, "after a SIGKILL and restart");
  assert.equal(json(await kiln(["gate", "state", "--store", store, "--gate", "gate:demo:gate0:1"], env)).state, "settled", "and it still serves what was settled");
});

test("no source file anywhere listens or connects with a port or host — except the one, named, loopback-only exception (asserted independently of the lint)", () => {
  // r16: `checks/network-allowlist.json` is the one place a loopback-only fetch is reviewed and named; this
  // independent check reads the SAME allowlist (not a second hardcoded exception) so the two can never silently
  // diverge — a file only skips the fetch-pattern assertion below if it is actually listed there, loopback-only.
  // r19: the SAME allowlist now also names `packages/server/src/http.ts` — the web front door's own, real TCP
  // listener. It is not merely skipped: its `.listen(...)` call is held to its OWN concrete rule (the host
  // argument must be the literal `LOOPBACK_HOST` identifier, never a variable or a different literal), and it
  // may import `node:http`/`node:https` only — never `node:http2`/`dgram`/`tls`/`dns`, which this row has no
  // use for and would be a wider escape hatch than the one actually reviewed.
  const allowlist = JSON.parse(readFileSync(join(kilnDir, "checks", "network-allowlist.json"), "utf8")) as { entries: Array<{ path: string; loopbackOnly?: boolean; egress?: string }> };
  // r34: the one file that may read the public web, by policy. It listens nowhere, and has its own proof (packages/bench/tests/web.test.ts).
  const byPolicy = allowlist.entries.filter((e) => e.egress === "policy").map((e) => e.path);
  assert.deepEqual([...byPolicy].sort(), ["packages/bench/src/web.ts", "packages/cli/src/releases.ts", "packages/cli/src/update.ts", "packages/workers/src/credit.ts"]); // r32: GitHub when a person asks for a version or the demo, and what is left at OpenRouter; each has a test of its own, named in the list
  const allowedFetch = new Set(allowlist.entries.filter((e) => e.loopbackOnly).map((e) => e.path));
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "tests" || e.name === ".git") continue;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|js|mjs)$/.test(e.name)) files.push(p);
    }
  };
  walk(join(kilnDir, "packages"));
  assert.ok(files.length > 20, `the scan saw ${files.length} files`);
  let channelCalls = 0;
  for (const f of files) {
    const relPath = relative(kilnDir, f);
    const text = readFileSync(f, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    // r63: the one file that tries to get out of KILN's own containment, from inside it. It may name this machine and the address that is reserved for documentation (RFC 5737), and nothing else.
    if (relPath === "packages/bench/src/spike/contained.ts") {
      const raw = readFileSync(f, "utf8"); // the line above leaves out what follows "http://"
      assert.deepEqual([...new Set(raw.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g))].sort(), ["127.0.0.1", "192.0.2.1"], relPath); assert.doesNotMatch(raw, /https:|node:(http|https|http2|dgram|tls|dns)\b/, relPath);
      assert.deepEqual([...raw.matchAll(/\bhost: ([^,}\s]+)/g)].map((m) => m[1]).sort(), ['"127.0.0.1"', '"192.0.2.1"'], relPath);
      assert.deepEqual([...raw.matchAll(/http:\/\/[^"/]*/g)].map((m) => m[0]), ["http://127.0.0.1:"], relPath); continue;
    }
    const isAllowedListener = allowedFetch.has(relPath);
    for (const m of text.matchAll(/\.(listen|connect|createConnection)\s*\(([^)]*)\)/g)) {
      const args = m[2].split(",").map((s) => s.trim());
      if (isAllowedListener) {
        assert.equal(args[1], "LOOPBACK_HOST", `${relPath}: .${m[1]}(${m[2]}) — the host argument must be the named LOOPBACK_HOST constant, never a variable or a different literal`);
        channelCalls++;
        continue;
      }
      assert.doesNotMatch(args[0], /^\d|^\{|port|host/i, `${relPath}: .${m[1]}(${m[2]}) looks like a port or host`);
      assert.match(args[0], /^(socketPath|path)$/, `${relPath}: .${m[1]}(${args[0]}) is not a socket PATH variable`);
      channelCalls++;
    }
    if (byPolicy.includes(relPath)) assert.doesNotMatch(text, /createServer|\.listen\(|node:(http2|dgram|tls)\b/, relPath);
    else if (isAllowedListener) {
      assert.doesNotMatch(text, /node:(http2|dgram|tls|dns)\b/, relPath);
    } else {
      assert.doesNotMatch(text, /\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/, relPath);
      assert.doesNotMatch(text, /node:(http|https|http2|dgram|tls|dns)\b/, relPath);
    }
  }
  assert.equal(channelCalls, 5, "exactly five listen/connect calls were seen (the factory's own Unix channel server+client, r25's second supervisor channel server+client, and the web front door's one loopback HTTP listen) — the scan is not vacuous");
  assert.ok(allowedFetch.size >= 1, "the allowlist-aware skip above is exercised for real, not vacuously");
});
