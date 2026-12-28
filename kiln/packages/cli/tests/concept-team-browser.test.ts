// r60 stage 3 (T107; FR-051, FR-055, SC-009, SC-010): the team's views and the second opinion in the Chrome of this machine: light and dark, wide and narrow, the keyboard alone, and a harmful page that another member wrote. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AUDIT, CHROME, type Page } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";
import { page, shared, withScreen, withShops, type Shop, type Web } from "./support/shops.ts";
import { reply } from "./support/research.ts";

const none = CHROME ? false : "there is no Chrome on this machine";
const SHOTS = process.env.KILN_SHOTS;
type Open = (at: string, ready?: string) => Promise<void>;
const secondModel = (s: Shop): void => writeFileSync(join(s.w.config, "models.yaml"), readFileSync(join(s.w.config, "models.yaml"), "utf8") + `- id: second\n  provider: local\n  family: second\n  version: "1"\n  tier: other\n  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192 }\n`);
const REMARKS = JSON.stringify({ remarks: [{ kind: "premise", ideas: ["i1"], why: "Nobody measured thirty days.", instead: "A note is kept until it is sent." }, { kind: "missing", ideas: ["i1"], why: "Who may delete a note is not said." }] });
const screen = (s: Shop, run: (p: Page, x: Web, open: Open) => Promise<void>, said = REMARKS): Promise<void> => withScreen(s, (x) => onPage(x.origin, "test-secret", "f/shop/concepts", async (p) => {
  await p.until("document.querySelector('h1')");
  await run(p, x, async (at, ready = "document.querySelector('h1')") => { await p.run(`document.getElementById("view").replaceChildren(); location.hash = "#/start-again"; location.hash = ${JSON.stringify(`#${at}`)};`); await p.until(`location.hash === ${JSON.stringify(`#${at}`)} && (${ready}) && !document.querySelector('h1').textContent.includes('no such page')`); });
}), (i) => reply(i, [i.model === "second" ? said : '{"say": "Good."}']));
const has = (text: string): string => `document.querySelector('main').textContent.includes(${JSON.stringify(text)})`;
/** Goes on with the Tab key until the control with this name has the focus. */
const keys = (p: Page, unseen: string[]) => async (name: string): Promise<void> => {
  for (let i = 0; i < 90; i++) {
    await p.key("Tab");
    const f = await p.run<{ name: string; shown: boolean }>(`const e = document.activeElement, s = getComputedStyle(e); return { name: (e.getAttribute("aria-label") || [...(e.labels ?? [])].map((l) => l.textContent).join(" ") || e.textContent).trim(), shown: e === document.body || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" };`);
    if (!f.shown) unseen.push(f.name.slice(0, 40));
    if (f.name.startsWith(name)) return;
  }
  throw new Error(`"${name}" cannot be reached with the Tab key`);
};
async function audit(p: Page, name: string): Promise<string[]> {
  const found: string[] = [];
  await p.run("document.querySelectorAll('details').forEach((d) => { d.open = true; });");
  for (const [width, dark] of [[1280, false], [1280, true], [400, false], [400, true]] as const) {
    await p.look(width, dark);
    for (const x of await p.run<string[]>(AUDIT)) found.push(`${name} ${width} ${dark ? "dark" : "light"}: ${x}`);
    if (SHOTS) writeFileSync(join(SHOTS, `${name}-${width}-${dark ? "dark" : "light"}.png`), Buffer.from((await p.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64"));
  }
  return found;
}

test("the team's views can be read and used: light and dark, wide and narrow", { skip: none }, () => withShops(async (t) => {
  const { ann, ben, remote } = t;
  await ann.approve("offline", page("Offline", "Ann's own page, see [[capture]]."));
  const found: string[] = [];
  await screen(ann, async (p, _x, open) => {
    await open("/", "document.querySelector('.scene')"); found.push(...await audit(p, "own"));
    await open("/share"); await p.run("document.querySelector('#share-1').click();"); assert.ok(await p.run(`return ${has("In one sentence: Offline.")};`), "all that goes can be read"); found.push(...await audit(p, "share"));
  });
  await shared(t);
  assert.equal((await ben.revise("capture", (x) => x.replace("thirty days", "sixty days"))).code, 0);
  await ann.ok("team", "list");
  await screen(ann, async (p, x, open) => {
    await open("/", "document.querySelector('.scene')"); assert.ok(await p.run(`return ${has("Waiting for your signature")};`)); found.push(...await audit(p, "team"));
    const { id } = (await x.get("/concepts")).body.team.proposals[0];
    await open(`/proposal/${id}`); assert.ok(await p.run(`return ${has("In one sentence: Capture.")};`), "all that is signed can be read"); found.push(...await audit(p, "proposal"));
    await x.team(["list"]); // what the page asked for by itself has been answered: from here on nothing in flight still reaches the team
    renameSync(remote, `${remote}.away`);
    await open("/start"); await p.run("Date.now = ((n) => () => n() + 120000)(Date.now);"); await open("/", has("cannot be reached")); found.push(...await audit(p, "unreachable"));
    renameSync(`${remote}.away`, remote);
    assert.deepEqual(p.errors.filter((e) => !/40[49]|422/.test(e)), []);
  });
  assert.deepEqual(found, []);
}));

test("a second opinion can be read and used, before it is asked and after", { skip: none }, () => withShops(async ({ ann }) => {
  secondModel(ann);
  await ann.data("start", "capture");
  await screen(ann, async (p, x, open) => {
    await x.act("say", "capture", { words: ["hello"] });
    const found: string[] = [], unseen: string[] = [], to = keys(p, unseen);
    await open("/c/capture/opinion", "document.querySelector('.plan')"); found.push(...await audit(p, "opinion-before"));
    await p.look(1280, false); await p.run("document.querySelector('h1').focus();");
    await to("Ask second"); await p.key("Enter"); await p.until("document.querySelectorAll('.remark').length === 2");
    found.push(...await audit(p, "opinion")); await p.look(1280, false);
    await p.run("document.querySelector('h1').focus();"); await to("Make remark 1"); await p.key("Enter"); await p.until("document.querySelectorAll('.idea--suggested').length === 1");
    assert.ok(await p.run(`return ${has("A suggestion beside your draft now")};`));
    assert.notEqual(await p.run("return document.activeElement.tagName;"), "BODY", "the place is not lost when a part is built again");
    await p.run("document.querySelector('h1').focus();"); await to("Go to remark 1"); await p.key("Enter");
    assert.equal(await p.run("return document.activeElement.id;"), "remark-1");
    assert.deepEqual([found, unseen, p.errors.filter((e) => !/40[49]|422/.test(e))], [[], [], []]);
  });
}));

test("with the keyboard alone: concepts are shared, the team's set is read, and a proposal is signed", { skip: none }, () => withShops(async ({ ann, ben }) => {
  const unseen: string[] = [];
  await screen(ann, async (p, _x, open) => {
    const to = keys(p, unseen); await p.look(1280, false);
    await open("/", "document.querySelector('.scene')"); await to("Share with the team"); await p.key("Enter"); await p.until("location.hash === '#/share' && document.querySelector('#share-0')");
    assert.deepEqual(await p.run("return [document.querySelectorAll('input:checked').length, [...document.querySelectorAll('button')].find((b) => b.textContent === 'Send').disabled];"), [0, true], "nothing is chosen for the person");
    await to("Capture"); await p.key(" "); await p.until(has("What would be sent"));
    assert.ok(await p.run(`return ${has("it cannot be taken back")};`));
    await to("Send 1 concept"); await p.key("Enter"); await p.until(has("What happened"));
    await to("Read the team’s set"); await p.key("Enter"); await p.until(`location.hash === '#/' && ${has("The idea this product shares with the team")}`);
  });
  await ben.ok("team", "use");
  assert.equal((await ben.revise("capture", (x) => x.replace("thirty days", "sixty days"))).code, 0);
  await screen(ann, async (p, _x, open) => {
    const to = keys(p, unseen); await p.look(1280, false);
    // the screen fetches by itself, says that there is something new, and changes nothing under the reader's hands
    await open("/", "document.querySelector('#team-news button')"); assert.ok(!(await p.run(`return ${has("Waiting for your signature")};`)));
    await to("Show it"); await p.key("Enter"); await p.until(has("Waiting for your signature"));
    await to("Read and decide"); await p.key("Enter"); await p.until("location.hash.startsWith('#/proposal/') && document.querySelector('table') && document.activeElement.tagName === 'H1'");
    await to("Sign version 2"); await p.key("Enter"); await p.until(has("In force"));
  });
  assert.deepEqual(unseen, []);
}));

test("a member who does not own a concept signs their version and sends it to its owner from the approval page", { skip: none }, () => withShops(async (t) => {
  await shared(t);
  await screen(t.ben, async (p, x, open) => {
    await x.act("start", "capture");
    const d = (await x.get("/concepts/draft?name=capture")).body;
    assert.equal((await x.act("text", "capture", { options: { text: d.text.replace("thirty days", "ninety days") }, read: d.digest })).status, 200);
    await open("/c/capture/approve", "document.querySelector('.checks')");
    assert.match(await p.run("return document.querySelector('h1').textContent;"), /^Send version 2 of this concept to ann\?$/);
    assert.ok(await p.run(`return ${has("it cannot be taken back")};`));
    const found = await audit(p, "approve");
    await p.look(1280, false); await p.run("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Sign and send to ann').click();");
    await p.until(`location.hash.startsWith('#/proposal/') && ${has("You have signed it; it waits for ann")}`);
    found.push(...await audit(p, "sent"));
    assert.deepEqual([found, p.errors.filter((e) => !/40[49]|422/.test(e))], [[], []]);
  });
}));

test("a harmful page from another member does nothing: no request leaves for another place, nothing is run, no markup comes about", { skip: none }, () => withShops(async (t) => {
  const { ann, ben } = t, bad = '<img src="https://evil.example/a.png" onerror="alert(1)"><script>window.taken = 1</script>';
  await shared(t);
  const sent = await ben.revise("capture", (x) => x.replace("A note is kept for thirty days.", `Text ${bad} ![x](https://evil.example/b.png) [y](javascript:alert(2)) [[capture|${bad.replace(/[|\]]/g, "")}]].\n\n<iframe src="https://evil.example/c"></iframe>\n\n\`\`\`mermaid\nflowchart TB\n  a["onerror=alert(3)"] --> b["Sent"]\n\`\`\`\n**Picture:** ${bad}`).replace("# Capture", `# Capture ${bad}`));
  assert.equal(sent.code, 0, sent.stdout + sent.stderr);
  await ann.ok("team", "list");
  await screen(ann, async (p, x, open) => {
    const { id } = (await x.get("/concepts")).body.team.proposals[0];
    p.requests.length = 0;
    const quiet = async (): Promise<void> => {
      await new Promise((r) => setTimeout(r, 300));
      assert.deepEqual(await p.run("return [window.taken ?? null, document.querySelectorAll('main img, main script, main iframe, main object, main foreignObject, main image, main use, main style').length, [...document.querySelectorAll('main a')].filter((a) => !/^(#|\\/|knowledge#|bench#\\/research\\/new\\/[a-z0-9-]+$)/.test(a.getAttribute('href'))).length, [...document.querySelectorAll('main *')].flatMap((e) => e.getAttributeNames()).filter((n) => n.startsWith('on')).length];"), [null, 0, 0, 0]);
    };
    await open(`/proposal/${id}`); await p.run("document.querySelectorAll('details').forEach((d) => { d.open = true; });"); await quiet();
    assert.match(await p.run("return document.querySelector('main').textContent;"), /<img src=/, "it is shown as the text it is");
    await open("/", "document.querySelector('.scene')"); await quiet();
    await x.team(["agree", id], { digest: (await x.get(`/concepts/proposal?id=${id}`)).body.digest });
    for (const at of ["/c/capture", "/"]) { await open(at); await quiet(); }
    assert.ok(p.requests.length > 3);
    assert.deepEqual([p.requests.filter((u) => !u.startsWith(`${p.place}/`)), p.dialogs], [[], []]);
  });
}));
