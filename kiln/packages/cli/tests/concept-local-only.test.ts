// r59 T051 (FR-056, SC-007): a local-only factory in a workshop that searches by default. Concept work goes on; nothing leaves, and what is not available is named.
import "./support/outside.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply } from "./support/research.ts";
import { BRIEF_HEADINGS } from "#director/framing-checks.ts";
import { OUTLINE } from "#knowledge/concepts/outline.ts";

const GUARD = `--import=${fileURLToPath(new URL("./support/outside.ts", import.meta.url))}`;
test("a set from conversation to approval, with research, in a local-only factory whose workshop has a search provider", async () => {
  const w = makeWorld();
  const outside = join(w.root, "outside.txt");
  const before = process.env.KILN_TEST_OUTSIDE;
  process.env.KILN_TEST_OUTSIDE = outside;
  mkdirSync(join(w.config, "policies"));
  writeFileSync(join(w.config, "policies", "research.yaml"), "search: { provider: parallel, default: on }\n");
  const env = { NODE_OPTIONS: GUARD, KILN_TEST_OUTSIDE: outside, PARALLEL_API_KEY: "test-key" };
  const tools: string[] = [];
  const o = await openResearch(w, (i) => {
    if (i.role === "concept-maker") return reply(i, [JSON.stringify({ say: "Who is it for?", proposals: [{ op: "add", section: "Who it is for", text: "Inspectors without a signal." }] })]);
    tools.push(String((i.checkpoint.toolCalls ?? []).at(-1)?.result ?? ""));
    return reply(i, [{ tool: "read-web", args: { query: "signal" } }, { tool: "read-web", args: { url: "https://study.example/" } }, { tool: "read-source", args: { ref: "code:src/lease.ts" } }, JSON.stringify({ findings: [{ text: "A lease lasts 30 seconds", sources: ["S1"] }], confidence: { level: "high", why: "" }, notFound: [] })]);
  });
  const base = ["--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config];
  const c = async (...args: string[]) => { const r = await kiln(["concept", ...args, ...base], env); assert.equal(r.code, 0, r.stdout + r.stderr); return r; };
  try {
    const { path } = json(await c("start", "vision", "--with-brief", "--json"));
    const said = await c("say", "vision", "Inspections should go on anywhere");
    assert.match(said.stdout, /on this machine\./);
    await c("accept", "vision", "1");
    const planned = await c("research", "vision", "how long is a lease?", "--web", "https://study.example/");
    assert.match(planned.stdout, /not allowed \(profile: local-only\)[\s\S]*nothing leaves this machine[\s\S]*Research cannot read the web here \(profile: local-only\)/);
    const [, id, digest] = /kiln research confirm (\S+) --digest (\S+)/.exec(planned.stdout)!;
    const ran = await kiln(["research", "confirm", id, "--digest", digest, "--wait", ...base], env);
    assert.equal(ran.code, 0, ran.stdout + ran.stderr);
    assert.ok(tools.filter((t) => /not (part of|allowed)|no web|web/i.test(t)).length >= 2, `asked for the web anyway, it was told no: ${tools.join(" | ")}`);
    await c("take", "vision", id, "1", "--section", "What we believe");

    const has = readFileSync(path, "utf8");
    const rest = [...OUTLINE.vision.sections, ...BRIEF_HEADINGS].filter((h) => !has.includes(`## ${h}\n`)).map((h) => `## ${h}\n\nText of ${h}.\n`).join("\n");
    writeFileSync(path, `${has.trimEnd()}\n\n${rest}\n**In one sentence:** Inspections go on anywhere.\n`);
    const digestOf = async (name: string, ...more: string[]): Promise<string> => { const r = await kiln(["concept", "check", name, ...more, ...base], env); const m = /--digest ([0-9a-f]+)/.exec(r.stdout); assert.ok(m, r.stdout + r.stderr); return m[1]; };
    await c("approve", "vision", "--digest", await digestOf("vision", "--interface", "false"), "--interface", "false");
    writeFileSync(join(w.root, "prd.md"), "# Product requirements\n\n## Goals\n\n- As the [[vision]] says.\n\n## Requirements\n\n- **CAP** (Must) Records without a signal.\n\n**In one sentence:** What it must do.\n");
    await c("import", join(w.root, "prd.md"), "--as", "prd");
    await c("approve", "prd", "--digest", await digestOf("prd"));
    assert.deepEqual(json(await c("list", "--json")).missing, []);
    assert.equal(existsSync(outside) ? readFileSync(outside, "utf8") : "", "", "nothing left this machine");
  } finally {
    await o.close();
    if (before === undefined) delete process.env.KILN_TEST_OUTSIDE; else process.env.KILN_TEST_OUTSIDE = before;
    w.remove();
  }
});
