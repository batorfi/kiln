// r36 T037 (design 5; FR-060, FR-070, FR-071, SC-006): every flow with its gates in words, KILN's own and those of files; a broken file is named with its reason and hides no other. The same in the terminal, and nothing is changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { customFlowOf } from "#durable/gate/flow.ts";
import { min, Story, T0, write } from "../../server/tests/support/made-record.ts";
import { AUDIT, CHROME, pictured, withChrome } from "./support/chrome.ts";
import { kiln } from "./support/kiln.ts";
import { atDoor, workshop, type Workshop } from "./support/workshop-room.ts";

const SECURITY = "---\nid: security\nname: Security review\nquestion: Does this change open a way in?\nphase: build-and-prove\nafter: 6a-ui-review\njudges: code-reviewer\napplies_when:\n  paths: [\"src/auth/**\", \"src/pay/**\"]\nmoves: { approve: {}, revise: {}, reject: {} }\n---\nLook for a way in.\n";
function files(w: Workshop, broken = true): void { mkdirSync(join(w.configDir, "flows")); mkdirSync(join(w.configDir, "gates")); w.write("gates/security.md", SECURITY); w.write("flows/careful.yaml", "extends: standard\nadd: [security]\nno_triage_skip: true\n"); if (broken) w.write("flows/mobile.yaml", "extends: standard\nadd: [store-check]\n"); }
const admitted = (name: string, flow: string, applies: Record<string, boolean>): Story => { const a = Math.round((Date.now() - T0) / min) - 1440, s = new Story(name).gate(a, a + 1, "gate0").admit(a + 1, applies); (s.all.at(-1)!.data as { flow: string }).flow = flow; return s; }, room = (run: (w: Workshop) => Promise<void>): Promise<void> => workshop(run, { noted: false });
const sums = (dir: string): string => execFileSync("sh", ["-c", "find . -type f ! -path '*/store/*' ! -path './workshop/*' | sort | xargs shasum"], { cwd: dir, encoding: "utf8" });

test("each flow says its gates, when they apply, who used it and how often; a broken file says why, and hides none", () => room(async (w) => {
  files(w); const two = { "2a-experience": true, "6a-ui-review": false }; await write(w.store, admitted("a", "careful", { ...two, security: true }), admitted("b", "careful", { ...two, security: false }), admitted("c", "careful", { ...two, security: true }), admitted("d", "old", two), admitted("e", "v2", two)); const was = sums(w.configDir);
  await atDoor(w, async (a) => {
    const d = (await a.get("/policy/flows?factory=billing")).body, by = (n: string) => d.flows.find((f: any) => f.name === n); assert.deepEqual(d.flows.map((f: any) => [f.name, f.file, f.held, f.used.map((u: any) => `${u.name} ${u.features}`)]), [["standard", null, false, ["billing 1"]], ["careful", "flows/careful.yaml", true, ["billing 3"]], ["mobile", "flows/mobile.yaml", false, []]]);
    assert.deepEqual(by("standard").gates.map((g: any) => [g.name, g.small]), [["Roadmap", null], ["Concept", null], ["Architecture", null], ["Experience design", "if pages change"], ["Specification", null], ["Work plan", null], ["Implementation", null], ["Code review", null], ["UI review", "if pages change"], ["Verification", null], ["Documentation", null], ["Merge", null]]);
    const c = by("careful"); assert.equal(c.trouble, null); assert.equal(by("standard").gates[1].when, "always"); const s = c.gates[9]; assert.deepEqual(s, { key: "security", name: "Security review", look: "added", small: "added, for src/auth and src/pay", question: "Does this change open a way in?", after: "UI review", when: "a file in src/auth or src/pay changes", judge: "code reviewer", may: ["approve", "ask for a revision", "reject"], cases: { all: 3, applied: 2 } });
    assert.deepEqual(by("mobile").trouble, { why: "It names a gate “store-check” that has no file", unread: true }); assert.deepEqual(d.gone, [{ name: "old", features: 1 }]);
    // what the page says of the other files is so
    assert.equal(customFlowOf("careful", w.configDir), undefined); rmSync(join(w.configDir, "flows/mobile.yaml")); assert.ok(customFlowOf("careful", w.configDir)); assert.equal((await a.get("/policy/flows?factory=billing")).body.flows[1].held, false); w.write("flows/mobile.yaml", "extends: standard\nadd: [store-check]\n");
  }); assert.equal(sums(w.configDir), was);
}));
test("files that are broken in other ways: a gate file, no YAML, a rule that is broken, a name that KILN has", () => room(async (w) => {
  files(w, false); w.write("gates/half.md", "no front\n"); w.write("flows/a.yaml", "[: \n"); w.write("flows/b.yaml", "extends: other\n"); w.write("gates/late.md", SECURITY.replace("id: security", "id: late").replace("after: 6a-ui-review", "after: 9-pr")); w.write("flows/c.yaml", "extends: standard\nadd: [late]\n"); w.write("flows/v2.yaml", "extends: standard\n");
  const r = await kiln(["flow", "list", "--host-dir", w.hostDir, "--config-dir", w.configDir, "--json"]); assert.equal(r.code, 0, r.stderr); const d = JSON.parse(r.stdout), t = (n: string) => d.flows.find((f: any) => f.name === n).trouble; assert.match(t("a").why, /not valid YAML/); assert.doesNotMatch(t("a").why, /flows\//); assert.match(t("b").why, /"extends" must be "standard"/); assert.equal(t("c").unread, false); assert.match(t("c").why, /nothing comes after Merge/); assert.match(t("v2").why, /never read/); assert.deepEqual(d.gates.map((g: any) => g.file), ["gates/half.md"]); assert.equal(t("careful"), null);
  const said = (await kiln(["flow", "list", "--host-dir", w.hostDir, "--config-dir", w.configDir])).stdout; assert.match(said, /KILN begins no feature with it as it is/); assert.doesNotMatch(said, /kiln check|skipped/); // an installed KILN has no `check flow`
}));
test("the terminal says the same", () => room(async (w) => {
  files(w); await write(w.store, admitted("a", "careful", { security: true })); const at = ["--host-dir", w.hostDir, "--config-dir", w.configDir]; let r = await kiln(["flow", "list", ...at]); assert.equal(r.code, 0, r.stderr); assert.match(r.stdout, /standard {3}KILN’s own, no feature began with it yet\n {2}Roadmap → Concept → Architecture → /); assert.match(r.stdout, /careful {3}flows\/careful\.yaml, used by billing/); assert.match(r.stdout, /Security review \(added, for src\/auth and src\/pay\) → Verification/); assert.match(r.stdout, /Cannot be used\. It names a gate “store-check” that has no file\./);
  r = await kiln(["flow", "list", "--flow", "careful", ...at]); assert.match(r.stdout, /Security review \(added\)\n {4}Does this change open a way in\?\n {4}Applies: a file in src\/auth or src\/pay changes\n {4}Judge: code reviewer\n {4}A person may: approve, ask for a revision, reject\n {4}So far: 1 case: applied 1 time/); r = await kiln(["flow", "list", "--flow", "nope", ...at]); assert.equal(r.code, 1); assert.match(r.stderr, /There are: standard, careful, mobile/); assert.equal((await kiln(["flow", "edit"])).code, 2);
  // a workshop without a factory has counted nothing, so it does not say that no feature began; a record can be named
  const none = ["--host-dir", join(w.dir, "nobody"), "--config-dir", w.configDir]; r = await kiln(["flow", "list", ...none]); assert.equal(r.code, 0, r.stderr); assert.doesNotMatch(r.stdout, /no feature began/); assert.match(r.stdout, /careful {3}flows\/careful\.yaml, who used it is not known/); assert.match(r.stdout, /--store names a record/); r = await kiln(["flow", "list", "--store", w.store, ...none]); assert.match(r.stdout, /careful {3}flows\/careful\.yaml, used by /);
}));
test("in the browser: a gate is opened and closed by keyboard, wide, dark and narrow", { skip: CHROME ? false : "no Chrome on this machine" }, () => room(async (w) => {
  files(w); await write(w.store, admitted("a", "careful", { security: true })); const has = (t: string): string => `document.querySelector("main").innerText.includes(${JSON.stringify(t)})`;
  await atDoor(w, (a) => withChrome(`http://127.0.0.1:${a.door.port}/policy?secret=${a.door.secret}#/billing/flows`, async (p) => {
    await p.until(has("What the frames mean") + ` || ${has("WHAT THE FRAMES MEAN")}`); await p.run(`const b = document.querySelector('[data-key="gate:careful security"]'); b.focus(); b.click();`); await p.until(has("Does this change open a way in?")); assert.equal(await p.run("return document.activeElement.dataset.key;"), "gate:careful security"); assert.equal(await p.run("return document.activeElement.getAttribute('aria-pressed');"), "true"); assert.ok(await p.run(`return ${has("a file in src/auth or src/pay changes")} && ${has("1 case: applied 1 time")} && ${has("No feature can begin with a flow of these files")};`)); assert.equal(await p.run("return document.querySelectorAll('main input, main textarea').length;"), 0, "it only shows them");
    for (const [name, width, dark] of [["flows", 1280, false], ["flows-dark", 1280, true], ["flows-narrow", 390, false]] as const) { await p.look(width, dark); assert.deepEqual(await p.run<string[]>(AUDIT), [], name); await pictured(p, name, width); }
    await p.run("document.activeElement.click();"); await p.until(has("Choose a gate to see its question")); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []);
  }));
}));
