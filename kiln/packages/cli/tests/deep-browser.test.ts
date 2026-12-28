// r67 T036 (SC-009, designs d1 to d10): a deep research in the Chrome of this machine: every place and state light and dark, wide and narrow, the whole way with the keyboard alone, and what harmful words can do. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withReader } from "#durable/record/tools.ts";
import { ANSWERS } from "../../bench/tests/support/deep.ts";
import { until } from "./support/concept.ts";
import { AUDIT, CHROME, pictured, type Page } from "./support/chrome.ts";
import { GIVEN } from "./support/deep.ts";
import { SECRET, withDeepWeb, type DeepWeb } from "./support/deep-web.ts";
import { onPage } from "./support/door.ts";

const none = CHROME ? false : "there is no Chrome on this machine", BAD = `<img src=x onerror="document.title='owned'">`, PAGE = "research/how-apps-work-without-a-connection";
type Open = (at: string, ready?: string, screen?: string) => Promise<void>;
const linker = (told: string): string => (told.startsWith("Step 1") ? '{"pages": ["concept/docs/capture"]}' : JSON.stringify({ related: [{ page: "concept/docs/capture", kind: "is the ground for", reason: "The research compares the ways to do it.", here: "The designs differ in what they keep", there: "can be brought back for 30 days" }] }));
const has = (s: string): string => `document.querySelector('main').textContent.includes(${JSON.stringify(s)})`, text = (p: Page): Promise<string> => p.run("return document.querySelector('main').textContent;");
const screen = (go: (p: Page, x: DeepWeb, open: Open, audit: (name: string) => Promise<void>) => Promise<void>, o: Parameters<typeof withDeepWeb>[1] = {}): Promise<void> => withDeepWeb((x) => onPage(x.origin, SECRET, "f/shop/bench", async (p) => {
  await p.until("document.querySelector('h1')"); const found: string[] = [];
  await go(p, x, async (at, ready = "true", page = "bench") => {
    await p.run(`document.getElementById("view").replaceChildren(); const to = ${JSON.stringify(`/f/shop/${page}#${at}`)}; if (location.pathname + location.hash === to) location.reload(); else location.href = to;`).catch(() => {});
    await p.until(`location.pathname.endsWith(${JSON.stringify(`/${page}`)}) && document.querySelector('h1') && (${ready})`);
  }, async (name) => {
    for (const [width, dark] of [[1280, false], [1280, true], [390, false], [390, true]] as const) { await p.look(width, dark); for (const f of await p.run<string[]>(AUDIT)) found.push(`${name} ${width} ${dark ? "dark" : "light"}: ${f}`); if (width === 1280 ? !dark : dark) await pictured(p, `${name}-${width}`, width); }
    await p.look(1280, false); assert.equal(await p.run("return document.querySelectorAll('main img').length;"), 0, name);
  });
  assert.deepEqual([...new Set(found)], []); assert.doesNotMatch(await p.run("return document.title;"), /^owned/); assert.deepEqual(p.dialogs, []); assert.deepEqual(p.errors.filter((e) => !/404|409|422|favicon/.test(e)), []);
  assert.ok(p.requests.every((u) => u.startsWith(p.place!) || u === "about:blank"), "nothing is asked of another machine");
}), { linker, ...o });
const walker = (p: Page, unseen: string[]) => async (name: string): Promise<void> => {
  for (let i = 0; i < 200; i++) {
    await p.key("Tab");
    const f = await p.run<{ name: string; shown: boolean }>(`const e = document.activeElement, s = getComputedStyle(e); return { name: (e.getAttribute("aria-label") || [...(e.labels ?? [])].map((l) => l.textContent).join(" ") || e.textContent).trim(), shown: e === document.body || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" };`);
    if (!f.shown) unseen.push(`${f.name.slice(0, 40)} on the way to ${name}`); if (f.name.startsWith(name)) return;
  }
  throw new Error(`"${name}" cannot be reached with the Tab key\n${(await text(p)).slice(0, 1500)}`);
};
const linked = (x: DeepWeb) => until(async () => (await withReader(x.c.w.storeDir, (r) => r.docs<{ looked?: object }>("kiln.concept-link"))).some((d) => d.value.looked));

test("every place and state can be read and used: light and dark, wide and narrow, and harmful words stay words", { skip: none, timeout: 180_000 }, () => {
  let free = (): void => {}; const held = new Promise<void>((r) => { free = r; }); let hold = false;
  return screen(async (p, x, open, audit) => { try {
    await open("/research", has("Start a deep research")); await audit("d1-empty"); await open("/research/new", has("What happens next")); await audit("d2");
    const { id } = await x.did("start", { ...GIVEN, scope: `${GIVEN.scope} ${BAD}`, go: true }); await x.ends(id); await open(`/research/${id}`, has("Question 1 of 1")); await audit("d3");
    await open(`/research/${id}/brief`, has("Change the brief")); await audit("d2-change");
    await x.did("answer", { id, n: 1, how: "take" }); await x.ends(id); await open(`/research/${id}`, has("Before it runs")); await audit("d4");
    hold = true; await x.did("approve", { id, digest: (await x.get(`/bench/deep/one?id=${id}`)).body.plan.digest }); await open(`/research/${id}`, has("Read so far")); await audit("d5"); await open("/research", has("Which one?")); await audit("d1");
    await x.did("stop", { id }); free(); hold = false; await x.ends(id); await open(`/research/${id}`, has("Stopped after")); await audit("d10-stopped");
    await x.did("go-on", { id }); assert.equal(await x.ends(id), "review"); await open(`/research/${id}`, has("Your review")); await audit("d6");
    await p.run("[...document.querySelectorAll('main details')].forEach((d) => { d.open = true; });"); await audit("d6-open");
    const v = (await x.get(`/bench/deep/one?id=${id}`)).body.version; await x.did("comment", { id, part: "answers/2", text: `Still true? ${BAD}` }); await x.did("edit", { id, part: "answers/1", text: `One way is enough. ${BAD}`, digest: v.digest });
    await open(`/research/${id}`, has("different from version 1")); await audit("d6-comment"); await open(`/research/${id}/changes`, "document.querySelector('ins')"); await audit("d7"); await open(`/research/${id}/version/1`, has("Take this version again")); await audit("version");
    await x.did("back-to", { id, n: 1 }); await open(`/research/${id}/complete`, has("What is added")); await audit("d8-complete");
    const c = (await x.get(`/bench/deep/completing?id=${id}`)).body; await x.did("complete", { id, digest: c.digest, name: c.name }); await linked(x);
    await open(`/research/${id}`, has("KILN would add one line")); await audit("d8");
    await open("/", has("KILN suggests a link to a research"), "concepts"); await audit("concepts"); await open("/c/capture", has("KILN suggests a link to a research"), "concepts"); await audit("concept");
    await open(`workshop/${PAGE}`.split("/").map(encodeURIComponent).join("/"), "document.querySelector('.for-factory')", "knowledge"); await audit("d9"); assert.ok(await p.run("return document.querySelectorAll('main .passage').length > 0;")); assert.doesNotMatch(await text(p), /==|\^p\d|\[\d+\]\(#/);
    await open("/", "document.getElementById('page-kind')", "knowledge"); await p.run("const e = document.getElementById('page-kind'); e.value = 'research'; e.dispatchEvent(new Event('change'));"); assert.deepEqual(await p.run("return [...document.querySelectorAll('main h3.group')].map((e) => e.textContent);"), ["Research"]); await audit("knowledge-filter");
  } finally { free(); /* or the factory would wait for the model when it stops */ } }, { answers: { source: async (b: string, n: number, i: never) => { if (hold) await held; return ANSWERS.source!(b, n, i); } } });
});

test("the whole way with the keyboard alone, from the brief to the link of a concept", { skip: none, timeout: 180_000 }, () => screen(async (p, x, open) => {
  const unseen: string[] = [], to = walker(p, unseen), press = async (name: string): Promise<void> => { await to(name); await p.key("Enter"); }, state = (s: string) => until(async () => x.s.list()[0]?.state === s); await p.look(1280, false);
  await open("/research", has("Which one?")); await press("Start a deep research"); await p.until(has("What happens next"));
  await to("What is it about?"); await p.type(GIVEN.scope!); await to("1"); await p.type(GIVEN.questions![0]!); await to("2 (optional)"); await p.type(GIVEN.questions![1]!); await to("Who reads it?"); await p.type(GIVEN.audience!); await press("Go on");
  await p.until(has("Question 1 of 1")); const id = x.s.list()[0]!.id; await press("Take the suggestion"); await p.until(has("Before it runs"));
  await press("Move down section 1"); await p.until(`${has("1. Topic 2")} && document.activeElement.getAttribute("aria-label") === "Move up section 2, Topic 1"`); assert.equal(x.s.planOf(id)!.sections[0]!.title, "Topic 2"); await press("Approve and start"); await state("review"); await p.until(has("Your review"));
  await press("Read the passage behind"); assert.equal(await p.run("return document.activeElement.className;"), "passage"); await open(`/research/${id}`, has("Your review")); await press("Source 1"); assert.equal(await p.run("return document.activeElement.hasAttribute('data-source');"), true);
  await open(`/research/${id}`, has("Your review")); await press("Comment on a part"); await p.until(has("Comment on this")); await press("Comment on the answer to question 2"); await p.type("Is this still true?"); await press("Keep it"); await p.until(has("1 comment")); await press("Revise the part with a comment"); await until(async () => x.s.list()[0]!.state === "review" && x.s.deep.version(id)!.n === 2); await p.until(has("This is version 2.")); await press("See what is new"); await p.until(has("Everything else"));
  await press("Complete the research"); await p.until(has("What is added")); await press("Complete"); await p.until(has("It is in the knowledge base")); await linked(x); await open(`/research/${id}`, has("KILN would add one line")); await press("Approve version 2");
  await until(async () => readFileSync(join(x.vault, "pages/concept/docs/capture.md"), "utf8").includes("[[how-apps-work-without-a-connection]]")); await p.until("!document.querySelector('main').textContent.includes('KILN would add one line')"); assert.deepEqual(unseen, []);
}));

test("a plan that has changed is not started, and a limit, a missing key and what is typed are told and kept", { skip: none, timeout: 180_000 }, () => screen(async (p, x, open) => {
  const click = (name: string) => p.run(`const b = [...document.querySelectorAll("main button")].find((e) => e.textContent.trim() === ${JSON.stringify(name)}); if (!b) throw new Error("no " + ${JSON.stringify(name)}); b.click();`);
  await open("/research/new", has("What is it about?")); await p.run("document.querySelector('main textarea').focus();"); await p.type("Half a scope"); await open("/research", has("Which one?")); await p.run("location.hash = '#/research/new';"); await p.until(has("What is it about?")); 
  const { id } = await x.did("start", { ...GIVEN, go: true }); await x.ends(id); await x.did("answer", { id, n: 1, how: "enough" }); await x.ends(id); await open(`/research/${id}`, has("Before it runs"));
  const plan = x.s.planOf(id)!; await x.did("plan", { id, digest: plan.digest, title: plan.title, sections: [plan.sections[0]] }); await click("Approve and start"); await p.until(has("The plan is another one now.")); assert.equal(x.s.must(id).state, "plan"); assert.match(await text(p), /No section answers question 2\./);
  const key = process.env.PARALLEL_API_KEY; delete process.env.PARALLEL_API_KEY; try { await open("/research/new", has("Search needs a key.")); assert.match(await text(p), /KILN never asks for it here/); } finally { process.env.PARALLEL_API_KEY = key; }
  assert.doesNotMatch(p.requests.join("\n"), /Half|connection/);
}));
