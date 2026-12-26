// r44 T023, T025 (SC-004 to SC-007): `kiln agent` as a person types it, and `kiln mcp` as another agent starts it: a real process, asked everything, while what it may and the rules change.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { gitIn } from "../../scan/tests/support/repo.ts";
import { NEW } from "../src/agent-protocol.ts";
import { TOOLS } from "../src/agent-answers.ts";
import { agentRoom, page, SECRET, type AgentRoom } from "./support/agent-room.ts";
import { kiln, MAIN, type Ran } from "./support/kiln.ts";

const dirs = (r: AgentRoom): string[] => ["--host-dir", r.w.hostDir, "--config-dir", r.w.configDir], agent = (r: AgentRoom, ...a: string[]): Promise<Ran> => kiln(["agent", ...a, ...dirs(r)]);
interface Started { ask(tool: string, args?: object): Promise<any>; raw: string[]; err(): string; end(): Promise<number | null> }
function started(r: AgentRoom, name: string): Started {
  const p = spawn(process.execPath, [MAIN, "mcp", "--client", name, ...dirs(r)], { env: { ...process.env, NODE_TEST_CONTEXT: undefined, KILN_ZED: "" }, stdio: "pipe", cwd: r.w.dir }), waits = new Map<number, (m: any) => void>(), raw: string[] = []; let rest = "", err = "", id = 0; const gone = new Promise<number | null>((done) => p.once("exit", done));
  p.stderr.setEncoding("utf8").on("data", (d) => { err += d; }); p.stdout.setEncoding("utf8").on("data", (d) => { rest += d; const lines = rest.split("\n"); rest = lines.pop()!; for (const l of lines) { raw.push(l); const m = JSON.parse(l); waits.get(m.id)?.(m); waits.delete(m.id); } });
  return { raw, err: () => err, ask: (tool, args = {}) => new Promise((ok, no) => { const n = ++id; waits.set(n, ok); void gone.then(() => no(new Error(`it ended: ${err}`))); p.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: n, method: "tools/call", params: { name: tool, arguments: args, _meta: { "io.modelcontextprotocol/protocolVersion": NEW, "io.modelcontextprotocol/clientCapabilities": {} } } })}\n`); }), end: () => { p.stdin.end(); return gone; } };
}
/** Everything that is not KILN's own home: the repository, the work folder, the knowledge base, the settings, and every line of the factory's record. */
function snapshot(r: AgentRoom): string {
  const out: string[] = [], walk = (dir: string): void => { for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const at = join(dir, e.name); if (at === r.w.hostDir || e.name === ".git") continue; if (e.isDirectory()) { walk(at); continue; } if (/-(?:wal|shm|journal)$/.test(e.name)) continue;
    if (/\.(?:sqlite|db)$/.test(e.name)) { const db = new DatabaseSync(at, { readOnly: true }); try { for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]) out.push(`${at} ${t.name} ${createHash("sha256").update(JSON.stringify(db.prepare(`SELECT * FROM "${t.name}"`).all(), (_, v) => (typeof v === "bigint" ? String(v) : v))).digest("hex")}`); } finally { db.close(); } } else out.push(`${at} ${createHash("sha256").update(readFileSync(at)).digest("hex")}`); } };
  walk(r.w.dir); for (const g of [r.repo, r.wiki, join(r.w.configDir, "factories", "billing", "worktree")]) out.push(gitIn(g, "rev-parse", "HEAD"), gitIn(g, "status", "--porcelain")); return out.join("\n");
}
const ALL: [string, object][] = [["kiln_who_builds", { paths: ["packages/orders/"] }], ["kiln_search", { words: "late fee" }], ["kiln_module", { file: "packages/orders/index.js" }], ["kiln_calls", { from: "packages/orders/index.js:3" }], ["kiln_territory", {}], ["kiln_status", {}], ["kiln_ask", { question: "What is a late fee?" }]];

test("a person allows an agent in the terminal: it is shown first, done with --yes, listed, changed and ended", () => agentRoom(async (r) => {
  let x = await agent(r, "list"); assert.equal(x.code, 0, x.stderr); assert.match(x.stdout, /No agent is allowed[\s\S]*--about <billing \| shop, in Explore>/);
  x = await agent(r, "allow", "claude", "--about", "billing", "--runs", "elsewhere"); assert.equal(x.code, 0, x.stderr); assert.match(x.stdout, /claude may read what KILN knows about billing\.[\s\S]*Held back: pages that are marked as restricted[\s\S]*Nothing was changed/); assert.match((await agent(r, "list")).stdout, /No agent is allowed/);
  x = await agent(r, "allow", "claude", "--about", "billing", "--runs", "elsewhere", "--yes"); assert.match(x.stdout, /claude may ask now[\s\S]*"context_servers"[\s\S]*"--client",\s+"claude"[\s\S]*"mcpServers"/); assert.match((await agent(r, "list")).stdout, /- claude: its model runs elsewhere; may ask about billing; asked 0 times/);
  x = await agent(r, "change", "claude", "--about", "billing", "--about", "shop", "--runs", "here", "--yes"); assert.equal(x.code, 0, x.stderr); assert.match((await agent(r, "show", "claude")).stdout, /runs on this machine; may ask about billing, shop, in Explore[\s\S]*Allowed by anna[\s\S]*It has asked nothing yet/);
  assert.equal(JSON.parse((await agent(r, "show", "claude", "--json")).stdout).where, "here"); assert.match((await agent(r, "end", "claude")).stdout, /may not ask any more/); assert.match((await agent(r, "show", "claude")).stdout, /It may not ask any more, since/); assert.deepEqual(r.events().map((e) => e.type), ["client.allowed", "client.changed", "client.ended"]);
  for (const [a, code, says] of [[["allow", "claude"], 2, /say what it may ask about/], [["allow", "claude", "--about", "nothing", "--runs", "here"], 1, /no factory and no space called "nothing"/], [["allow", "../x", "--about", "billing", "--runs", "here"], 1, /at most 40 letters/], [["show", "nobody"], 1, /no agent of this name/], [["show"], 2, /name the agent/], [["give", "claude"], 2, /is none of these/], [["leave", "nobody"], 1, /not on the list/]] as const) { const y = await agent(r, ...a); assert.equal(y.code, code, `${a.join(" ")}: ${y.stderr}`); assert.match(y.stderr, says); }
}));

test("an agent asks everything, allowed and not, while permission and rules change; and nothing but KILN's own home is different afterwards", () => agentRoom(async (r) => {
  r.w.write("factories/billing.yaml", "profile: hybrid\negress:\n  rules:\n    - { category: source, locality: remote, allow: true }\n"); r.pages({ "pages/late-fees.md": page("Late fees", `A late fee is five percent. token = "${SECRET}"`), "pages/margin.md": page("Late fee margin", "PLANTED-MARGIN late fee.", "restricted: true\n") }); await r.feature("r1", "Late fees", ["packages/orders/**"]);
  const before = snapshot(r), a = started(r, "claude"), none = async (says: RegExp): Promise<void> => { for (const [t, args] of ALL) { const m = await a.ask(t, args); assert.equal(m.result.isError, true, t); assert.equal(m.result.structuredContent, undefined, t); assert.match(m.result.content[0].text, says, t); assert.doesNotMatch(JSON.stringify(m), /Late fee|five percent|"orders"/, t); } };
  try {
    assert.deepEqual(ALL.map((x) => x[0]).sort(), TOOLS.map((t) => t.name).sort(), "every tool is asked"); await none(/Nobody has allowed "claude"/);
    assert.equal((await agent(r, "allow", "claude", "--about", "billing", "--runs", "elsewhere", "--yes")).code, 0); const got = new Map<string, any>(); for (const [t, args] of ALL.slice(0, -1)) { const m = await a.ask(t, args); assert.ok(m.result.structuredContent, `${t}: ${JSON.stringify(m)}`); got.set(t, m.result.structuredContent); }
    assert.equal(got.get("kiln_who_builds").verdict, "somebody"); assert.match(JSON.stringify(got.get("kiln_who_builds")), /Late fees/); assert.match(JSON.stringify(got.get("kiln_search")), /five percent/); assert.equal(got.get("kiln_search").heldBack, true); assert.match((await a.ask("kiln_ask", { question: "What is a late fee?" })).result.content[0].text, /does not run now/);
    assert.match((await a.ask("kiln_status", { about: "shop" })).result.content[0].text, /You may ask only about: billing/); assert.equal((await a.ask("write_file")).error.code, -32602); assert.equal((await a.ask("kiln_search", { words: "x", run: "rm" })).result.isError, true);
    const rules = r.w.read("factories/billing.yaml"); r.w.edit("factories/billing.yaml", "profile: hybrid", "profile: local-only"); await none(/works only on this machine/); r.w.write("factories/billing.yaml", rules); assert.ok((await a.ask("kiln_status")).result.structuredContent);
    assert.equal((await agent(r, "end", "claude")).code, 0); await none(/Nobody has allowed "claude"/);
    assert.ok(!a.raw.join("\n").includes(SECRET)); assert.doesNotMatch(a.raw.join("\n"), /MARGIN|margin/);
  } finally { assert.equal(await a.end(), 0); } assert.equal(a.err(), ""); assert.equal(snapshot(r), before);
  const e = r.events(), answered = e.filter((x) => x.type === "client.answered"); assert.equal(answered.length, 7); assert.ok(answered.every((x) => x.data.name === "claude" && x.actor === "script:claude")); assert.ok(!readFileSync(join(r.w.hostDir, "events.jsonl"), "utf8").includes("five percent"));
}));

test("`kiln mcp` without a name, with a wrong one, or where there is no KILN says so and writes nothing to its output", () => agentRoom(async (r) => {
  for (const [a, code, says] of [[[], 2, /--client <name>/], [["--client", "a/b"], 2, /at most 40/], [["--client", "x", "--quick"], 2, /unknown option/], [["--client", "x", "--host-dir", join(r.w.dir, "nowhere")], 1, /no KILN at/]] as const) { const x = await kiln(["mcp", ...a]); assert.deepEqual([x.code, x.stdout], [code, ""], x.stderr); assert.match(x.stderr, says); } assert.ok(!existsSync(join(r.w.dir, "nowhere")));
}));
