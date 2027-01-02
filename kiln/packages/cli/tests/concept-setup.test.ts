// r59 T047, T049 (FR-050, FR-051, FR-053, FR-054, R9, R18): what may leave the machine is a person's recorded choice, for named roles only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureBenchRoles } from "#server/setup/knowledge.ts";
import { showRecord } from "#durable/record/tools.ts";
import { checkConfig } from "#record/config/check.ts";
import { readConfig } from "#record/config/read.ts";
import { researchPolicy, webChosen, webPolicyFor } from "#record/config/research-policy.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { checkEgress } from "#workers/conversation.ts";
import { benchModelFor } from "../src/bench-port.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld as emptyWorld, openResearch, reply, type World } from "./support/research.ts";

const MODEL = "gemma4:12b";
/** The support's world, with a configuration that passes `kiln check config`: setup changes nothing in one that does not. */
function makeWorld(): ReturnType<typeof emptyWorld> {
  const w = emptyWorld();
  for (const x of ["models.yaml", "tiers.yaml", "providers", "agents"]) rmSync(join(w.config, x), { recursive: true });
  cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), w.config, { recursive: true });
  ensureBenchRoles(w.config);
  return w;
}
const factoryFile = (w: World, id = "alpha"): string => join(w.config, "factories", `${id}.yaml`);
const concept = (w: World, ...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config, "--factory", "alpha", "--vault-path", join(w.root, "wiki")], { PARALLEL_API_KEY: undefined });
async function world(run: (w: World) => Promise<void>, factory: string | null = null): Promise<void> {
  const w = makeWorld();
  try {
    const o = await openResearch(w, async (i) => reply(i, [""])); // makes the factory's store
    await o.close();
    if (factory === null) rmSync(factoryFile(w)); else writeFileSync(factoryFile(w), factory);
    await run(w);
  } finally { w.remove(); }
}
const CLOUD = `- id: cloud-large
  provider: cloudy
  family: other
  version: "1"
  tier: concept
  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 100000 }
`;
function addCloud(w: World): void {
  writeFileSync(join(w.config, "models.yaml"), readFileSync(join(w.config, "models.yaml"), "utf8") + CLOUD);
  writeFileSync(join(w.config, "providers", "cloudy.yaml"), "type: anthropic\nlocality: remote\ncredentials: env:CLOUDY_KEY\ndata_handling: { training: false, retention_days: 0, region: eu }\n");
}

test("search is proposed with all it means, changes nothing until it is accepted, and then is recorded for two roles and as the default", () => world(async (w) => {
  const shown = await concept(w, "setup");
  assert.equal(shown.code, 1);
  assert.match(shown.stdout, /not chosen yet: nothing leaves this machine[\s\S]*search +public search as well \(proposed\)/);
  const before = await concept(w, "setup", "--research", "search");
  assert.equal(before.code, 1);
  assert.match(before.stdout, /eu\.parallel\.ai[\s\S]*can reveal parts of a private draft[\s\S]*Customer Terms \(2026-11-10\) do not confirm it[\s\S]*\$1 for 1,000 searches[\s\S]*New factories in this workshop will start with it[\s\S]*Nothing was changed/);
  assert.deepEqual([existsSync(factoryFile(w)), existsSync(join(w.config, "policies"))], [false, false]);

  const done = await concept(w, "setup", "--research", "search", "--yes");
  assert.equal(done.code, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /by human@zsolt[\s\S]*public search with Parallel[\s\S]*PARALLEL_API_KEY is not set in this terminal/);
  const p = readConfig(w.config);
  assert.deepEqual(checkConfig(w.config, v2.roster).failures ?? [], []);
  assert.deepEqual([p.factories.get("alpha")!.profile, researchPolicy(p).search, researchPolicy(p).searchByDefault], ["hybrid", { provider: "parallel", credentialEnv: "PARALLEL_API_KEY", perMonth: 1000 }, true]);
  assert.deepEqual([...p.roles.keys(), undefined].filter((r) => webPolicyFor(p, "alpha", r).search), ["concept-maker", "researcher"]);
  const changed = (await showRecord(w.storeDir)).filter((e) => e.type === "config.changed" && e.actor === "human@zsolt").map((e) => (e.data as { file: string }).file);
  assert.ok(changed.includes("factories/alpha.yaml") && changed.includes("policies/research.yaml"), changed.join());
}));

test("named pages and off need no confirmation; what else is set stays, and one factory can choose for itself alone", () => world(async (w) => {
  mkdirSync(join(w.config, "policies"));
  writeFileSync(join(w.config, "policies", "research.yaml"), "# our own limits\nlimits: { max_pages: 4 }\n");
  assert.equal((await concept(w, "setup", "--research", "named")).code, 0);
  let p = readConfig(w.config);
  assert.deepEqual([webPolicyFor(p, "alpha", "researcher").allow, webPolicyFor(p, "alpha", "researcher").search, researchPolicy(p).search], [true, false, undefined]);
  assert.equal((await concept(w, "setup", "--research", "search", "--this-factory-only", "--yes")).code, 0);
  p = readConfig(w.config);
  assert.deepEqual([webPolicyFor(p, "alpha", "researcher").search, researchPolicy(p).searchByDefault, researchPolicy(p).limits.maxPages], [true, false, 4]);
  assert.match(readFileSync(join(w.config, "policies", "research.yaml"), "utf8"), /# our own limits/);
  assert.equal((await concept(w, "setup", "--research", "off")).code, 0);
  assert.equal(webPolicyFor(readConfig(w.config), "alpha", "researcher").allow, false);
}));

test("other factories that would gain searching are listed; a workshop that forbids it is not changed at all", () => world(async (w) => {
  writeFileSync(factoryFile(w, "beta"), "profile: hybrid\negress: { rules: [], web: { allow: true } }\n");
  writeFileSync(factoryFile(w, "gamma"), "profile: hybrid\negress: { rules: [], web: { allow: true, search: false } }\n");
  const asked = await concept(w, "setup", "--research", "search");
  assert.match(asked.stdout, /Also: beta may read the web already/);
  assert.doesNotMatch(asked.stdout, /gamma/);
  rmSync(factoryFile(w, "beta")); rmSync(factoryFile(w, "gamma"));
  mkdirSync(join(w.config, "policies"));
  writeFileSync(join(w.config, "policies", "egress.yaml"), "web: { allow: false }\n");
  const no = await concept(w, "setup", "--research", "search", "--yes");
  assert.equal(no.code, 1);
  assert.match(no.stderr, /nothing was changed: .*forbids/);
  assert.deepEqual([existsSync(factoryFile(w)), existsSync(join(w.config, "policies", "research.yaml"))], [false, false]);
}));

test("a cloud model is never proposed as the default; accepted, only the concept-maker may use it, and a secret stops the message", () => world(async (w) => {
  addCloud(w);
  const unknown = await concept(w, "setup", "--model", "nope");
  assert.match(unknown.stderr, /not in models\.yaml[\s\S]*never asks for a provider's key/);
  const asked = await concept(w, "setup", "--model", "cloud-large");
  assert.equal(asked.code, 1);
  assert.match(asked.stdout, /in the cloud: what you write there is sent to it[\s\S]*your draft, the conversation[\s\S]*its profile becomes hybrid[\s\S]*Nothing was changed/);
  const done = await concept(w, "setup", "--model", "cloud-large", "--yes");
  assert.equal(done.code, 0, done.stdout + done.stderr);
  const p = readConfig(w.config);
  assert.deepEqual(["concept-maker", "researcher", "notebook-keeper"].map((r) => benchModelFor(p, "alpha", r).model), ["cloud-large", MODEL, MODEL]);
  const send = (role: string, content: string) => checkEgress({ role, content, locality: "remote", factory: p.factories.get("alpha") });
  for (const text of ["# A draft\n\nwords", "## Research\n\nwords", "## Requirements\n\n- FR-001: words"]) assert.equal(send("concept-maker", text), text);
  assert.throws(() => send("concept-maker", "the key is sk-abcdefghijklmnopqrstuvwxyz123456"), /secret/);
  for (const role of ["worker", "researcher", "verifier"]) assert.throws(() => send(role, "words"), /egress\.blocked/, role);
  assert.equal((await concept(w, "setup", "--local")).code, 0);
  assert.equal(benchModelFor(readConfig(w.config), "alpha", "concept-maker").model, MODEL);
  assert.throws(() => checkEgress({ role: "concept-maker", content: "words", locality: "remote", factory: readConfig(w.config).factories.get("alpha") }), /egress\.blocked/);
}));

test("no conversation before the choice; on a cloud model it is named first, and when it cannot be reached no other answers", async () => {
  const w = makeWorld();
  const used: string[] = [];
  const o = await openResearch(w, async (i) => { used.push(i.model); assert.equal(i.noFallback, true); throw Object.assign(new Error("unreachable"), { name: "ModelUnavailableError" }); });
  const c = (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
  try {
    rmSync(factoryFile(w));
    assert.equal((await c("start", "vision")).code, 0);
    for (const args of [["say", "vision", "hello"], ["talk", "vision"], ["write-up", "vision"]]) {
      const r = await c(...args);
      assert.equal(r.code, 1);
      assert.match(r.stderr, /choose what may leave this machine\. Nothing was sent/, args[0]);
    }
    assert.deepEqual(used, []);
    addCloud(w);
    assert.equal((await c("setup", "--model", "cloud-large", "--research", "off", "--yes")).code, 0);
    const r = await c("say", "vision", "hello");
    assert.equal(r.code, 1);
    assert.notEqual(r.stdout, "", r.stderr);
    assert.match(r.stdout, /^The concept-maker runs on cloud-large, in the cloud: what you write is sent there\./);
    assert.match(r.stderr, /the model could not be reached[\s\S]*What you wrote is kept/);
    assert.deepEqual([...new Set(used)], ["cloud-large"]);
  } finally { await o.close(); w.remove(); }
});

test("a note with restricted knowledge begins no concept", async () => {
  const w = makeWorld();
  const o = await openResearch(w, async (i) => reply(i, [""]));
  try {
    const { openDesk } = await import("#bench/desk.ts");
    const desk = openDesk({ hostDir: w.host, configDir: w.config, by: "zsolt", vaults: { factory: join(w.root, "wiki"), workshop: join(w.root, "shop") } });
    const n = desk.notebook.add({ source: "research", text: "# Kept close\n\nwords\n", lines: [], restricted: true, sourceVault: "factory" });
    desk.store.close();
    const r = await kiln(["concept", "start", "vision", "--note", n.id, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /restricted knowledge/);
  } finally { await o.close(); w.remove(); }
});

test("a factory that worked only on this machine says that this setting changes: before search, and after pages were named", () => world(async (w) => {
  const asked = await concept(w, "setup", "--research", "search"); assert.equal(asked.code, 1); assert.match(asked.stdout, /worked only on this machine until now.*elsewhere where it is allowed/s); assert.equal(readConfig(w.config).factories.get("alpha")!.profile, "local-only");
  const named = await concept(w, "setup", "--research", "named"); assert.equal(named.code, 0, named.stderr); assert.match(named.stdout, /"alpha" worked only on this machine until now/); assert.equal(readConfig(w.config).factories.get("alpha")!.profile, "hybrid");
  assert.doesNotMatch((await concept(w, "setup", "--research", "named")).stdout, /until now/, "said once, when it changes");
}, "profile: local-only\n"));

test("a local-only factory that takes a cloud model still reads nothing from the web", () => world(async (w) => {
  addCloud(w);
  assert.equal((await concept(w, "setup", "--model", "cloud-large", "--yes")).code, 0);
  const p = readConfig(w.config);
  assert.deepEqual([p.factories.get("alpha")!.profile, webPolicyFor(p, "alpha", "concept-maker").allow, webChosen(p.factories.get("alpha"))], ["hybrid", false, true]);
}, "profile: local-only\n"));
