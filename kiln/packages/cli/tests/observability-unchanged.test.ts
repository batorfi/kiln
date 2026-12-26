// r36 T038 (FR-072, SC-006): after everything that r36 added was opened, on the page and in the terminal, each file is what it was: the settings with their gates and flows, the record, the roadmap, and what the workshop keeps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { ask, use } from "../../server/tests/support/traced.ts";
import { kiln } from "./support/kiln.ts";
import { atDoor, workshop } from "./support/workshop-room.ts";

/** What SQLite makes beside a database while somebody reads it is not the database. */
const files = (dir: string): Record<string, string> => Object.fromEntries((readdirSync(dir, { recursive: true }) as string[]).filter((f) => !/-(shm|wal)$/.test(f) && statSync(join(dir, f)).isFile()).sort().map((f) => [f, createHash("sha256").update(readFileSync(join(dir, f))).digest("hex")]));

test("to look at everything changes nothing", () => workshop(async (w) => {
  mkdirSync(join(w.configDir, "flows")); mkdirSync(join(w.configDir, "gates")); w.write("gates/half.md", "no front\n"); w.write("flows/mobile.yaml", "extends: standard\nadd: [store-check]\n");
  const a = Math.round((Date.now() - T0) / min) - 1440, s = new Story("retry").gate(a, a + 1, "gate0").admit(a + 1), u = s.begin(a + 1, "build:1"); s.end(a + 40, u, "build:1").gate(a + 40, a + 50, "6-review", "revise").back(a + 50, "6-review", "@build", ["6-review"], "revise").step(a + 50, a + 60, "build:2").open(a + 60, "6-review"); await write(w.store, s); ask(w.hostDir, "billing", "retry", { at: a + 9, unit: u, took: 3 }); use(w.hostDir, "billing", "retry", { at: a + 12, unit: u, tool: "read-file" });
  await atDoor(w, async (d) => {
    await d.get("/factories"); const was = files(w.dir); assert.ok(Object.keys(was).length > 15); const n = 6, f = async (path: string): Promise<{ status: number; text: string }> => { const r = await fetch(`http://127.0.0.1:${d.door.port}${path}`, { headers: { "x-kiln-secret": d.door.secret } }); return { status: r.status, text: await r.text() }; };
    const seen = await Promise.all(["/api/insights", "/api/insights?days=0&factory=billing", "/api/policy?factory=billing", "/api/policy/flows?factory=billing", "/api/health", ...["feature?name=retry", `feature?name=retry&entry=${n}`, "trace?name=retry", `at?entry=${n}`, `why?entry=${n}`, "entries?feature=retry", "whole?feature=retry"].map((x) => `/f/billing/api/record/${x}`)].map(async (p) => [p, (await f(p)).status])); assert.deepEqual(seen.filter(([, x]) => x !== 200), []);
    const at = ["--host-dir", w.hostDir, "--config-dir", w.configDir]; for (const some of [[["insights"], ["feature", "journey", "retry"], ["feature", "trace", "retry"], ["feature", "trace", "retry", "--step", String(u)]], [["record", "at", String(n)], ["record", "why", String(n)], ["flow", "list"], ["trace", "export"], ["trace", "keep"]]]) for (const r of await Promise.all(some.map(async (x) => ({ x, r: await kiln([...x, ...at]) })))) assert.equal(r.r.code, 0, `${r.x.join(" ")}: ${r.r.stderr}`);
    // a second look at what would be sent, without a yes, and one that is refused
    for (const body of [{ act: "traces", address: "127.0.0.1:4318" }, { act: "traces", address: "example.com:4318" }, { act: "tools-kept", days: 3 }, { act: "traces-again" }]) await d.post("/policy/act", { ...body, factory: "billing" }); assert.deepEqual(files(w.dir), was);
  });
}, { noted: false }));
