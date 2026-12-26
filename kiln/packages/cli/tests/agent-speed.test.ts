// r44 T026 (SC-008): lookups in a repository of 5,000 files, each in under a second: the first one of a program that just began, and the ones after it. The best of up to three tries counts: other tests run at the same time, and what is asked here is what KILN needs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentAnswers } from "../src/agent-answers.ts";
import { agentRoom, page } from "./support/agent-room.ts";
import { ME } from "./support/workshop-room.ts";

const MODULES = 50, EACH = 100, files: Record<string, string> = { "package.json": '{ "name": "big", "workspaces": ["packages/*"] }\n' };
for (let m = 0; m < MODULES; m++) { files[`packages/m${m}/package.json`] = `{ "name": "m${m}", "main": "f0.js" }\n`; for (let f = 0; f < EACH; f++) files[`packages/m${m}/f${f}.js`] = `import { g${f + 1} } from "./f${f + 1}.js";\nimport { g0 as other } from "m${(m + 1) % MODULES}";\nexport function g${f}(x) {\n  return ${f + 1 < EACH ? `g${f + 1}(x)` : "x"} + other(${f});\n}\n`; }

test("every lookup is answered in under a second", () => agentRoom(async (r) => {
  r.allow("zed", "here", ["factory:billing", "space:shop"]); r.pages(Object.fromEntries(Array.from({ length: 1000 }, (_, n) => [`pages/p${n}.md`, page(`Page ${n}`, `The fee of case ${n} is ${n} percent. `.repeat(30))]))); for (let n = 0; n < 40; n++) await r.feature(`r${n}`, `Feature ${n}`, [`packages/m${n}/**`]);
  const slow: string[] = [], said: string[] = []; for (const about of ["billing", "shop"]) {
    const fresh = (): AgentAnswers => new AgentAnswers({ hostDir: r.w.hostDir, configDir: r.w.configDir, client: "zed", me: () => ME }), a = fresh(); for (const round of ["first", "again"]) for (const [t, args] of [["kiln_calls", { from: "packages/m3/f5.js:3" }], ["kiln_module", { file: "packages/m3/f5.js" }], ["kiln_search", { words: "fee case 17" }], ...(about === "billing" ? [["kiln_who_builds", { paths: ["packages/m7/f1.js"] }], ["kiln_status", {}], ["kiln_territory", {}]] : [])] as [string, object][]) {
      let ms = Infinity; for (let n = 0; n < 3 && ms > 1000; n++) { const from = performance.now(), x = await (n > 0 && round === "first" ? fresh() : a).call(t, { ...args, about }, new AbortController().signal); ms = Math.min(ms, performance.now() - from); assert.ok(x.data, `${t}, ${about}: ${x.text}`); } said.push(`${about} ${t} ${round} ${ms.toFixed(0)} ms`); if (ms > 1000) slow.push(said.at(-1)!); } }
  assert.deepEqual(slow, [], said.join("\n"));
}, { files }));
