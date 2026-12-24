// r60 T075 (FR-051, FR-055–FR-057, SC-009, SC-010): the Concepts screen in the Chrome of this machine: contrast, names, focus, the keyboard alone, and what a harmful page can do. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { conceptRoutes, CONTENT_POLICY } from "../src/concept-routes.ts";
import { staticFileRoutes } from "../src/gate-commands.ts";
import { startWebServer } from "#server/http.ts";
import { AUDIT, CHROME, withChrome, type Page } from "./support/chrome.ts";
import { FOUND, merged, withFactory, type C } from "./support/concept.ts";

const none = CHROME ? false : "there is no Chrome on this machine";
const ANSWER = JSON.stringify({ say: "Two things are not decided.", question: { text: "Who is told?", why: "It decides whether a warning is needed." }, open: ["Who may delete it"], proposals: [
  { op: "add", section: "Principles", text: "A note is on the phone until the office has it.", reason: "You said so." },
  { op: "picture", kind: "flow", section: "How it works", source: "sequenceDiagram\n  participant P as Phone\n  participant O as Office\n  P->>O: Send", sentence: "The phone sends it." },
  { op: "picture", kind: "mockup", section: "How it works", source: "screen: Record\n  field: Note\n  button: Save", sentence: "One field and Save." }] });
async function screen(run: (p: Page, c: C, origin: string, open: (at: string, ready?: string) => Promise<void>) => Promise<void>): Promise<void> {
  await withFactory(async (c) => {
    Object.defineProperty(c.reply, "now", { get: () => (c.asked.at(-1)!.role === "explorer" ? FOUND : ANSWER) });
    const s = await startWebServer({ secret: "test-secret", routes: [...conceptRoutes({ storeDir: c.w.storeDir, hostDir: c.w.host, configDir: c.w.config }), { path: "/needs", handle: (_q, r) => { r.writeHead(200, { "content-type": "application/json" }).end("[]"); } }, ...staticFileRoutes()] });
    const origin = `http://127.0.0.1:${s.port}`;
    try {
      await withChrome(`${origin}/s21-concepts.html?secret=test-secret`, async (p) => {
        await p.until("document.querySelector('h1')");
        await run(p, c, origin, async (at, ready = "document.querySelector('h1')") => { await p.run(`document.getElementById("view").replaceChildren(); location.hash = "#/start-again"; location.hash = ${JSON.stringify(`#${at}`)};`); await p.until(`location.hash === ${JSON.stringify(`#${at}`)} && (${ready}) && !document.querySelector('h1').textContent.includes('no such page')`); });
      });
    } finally { await s.stop(); }
  });
}
const act = (p: Page, command: string, name: string, more: object = {}) => p.run(`const d = await fetch("/concepts/draft?name=${name}").then((r) => (r.ok ? r.json() : {})); const r = await fetch("/concepts/act", { method: "POST", headers: { "content-type": "application/json", "x-kiln-secret": sessionStorage.getItem("kiln_secret") }, body: JSON.stringify({ command: ${JSON.stringify(command)}, name: ${JSON.stringify(name)}, read: d.digest, ...${JSON.stringify(more)} }) }); if (!r.ok) throw new Error(JSON.stringify(await r.json())); return r.json();`);

test("every page of the screen can be read and used: light and dark, wide and narrow", { skip: none }, () => screen(async (p, c, _origin, open) => {
  await merged(c); await c.settled();
  await act(p, "start", "notes"); await act(p, "text", "notes", { options: { text: "# Notes\n\nKept, see [[capture]].\n\n## Principles\n\n- None is lost.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n**In one sentence:** Kept.\n" } });
  await act(p, "share", "notes"); await p.run("const c = await fetch('/concepts/check?name=notes').then((r) => r.json()); window.digest = c.digest;");
  await act(p, "start", "capture"); await act(p, "text", "capture", { options: { text: "# Capture\n\nA deleted note can be brought back for 60 days. ^i1\n\n## Principles\n\n- None is lost.\n\n**In one sentence:** Capture.\n" } }); await act(p, "say", "capture", { words: ["Nothing may be lost."] });
  const pages: [string, string?][] = [["/", "document.querySelector('.scene')"], ["/start"], ["/import"], ["/as-is"], ["/prd", "document.querySelector('table')"], ["/differences", "document.querySelector('.said')"], ["/c/capture", "document.querySelector('.trail')"], ["/c/capture/versions"], ["/feature/one", "document.querySelector('.trail')"], ["/c/capture/work", "document.querySelectorAll('.idea--suggested').length === 3"], ["/c/capture/picture/s3", "document.querySelector('#source')"], ["/c/capture/approve", "document.querySelector('.checks')"], ["/c/nowhere"], ["/c/notes/shared", "document.querySelector('.doc table')"], ["/c/notes", "document.querySelector('.doc table')"]];
  const found: string[] = [];
  for (const [at, ready] of pages) {
    if (at === "/c/notes") await act(p, "approve", "notes", { options: { digest: await p.run("return window.digest;") } });
    await open(at, ready);
    await p.run("document.querySelectorAll('details').forEach((d) => { d.open = true; });");
    for (const [width, dark] of [[1280, false], [1280, true], [400, false], [400, true]] as const) { await p.look(width, dark); for (const x of await p.run<string[]>(AUDIT)) found.push(`${at} ${width} ${dark ? "dark" : "light"}: ${x}`); }
  }
  assert.deepEqual(found, []);
  assert.deepEqual(p.errors.filter((e) => !/404/.test(e)), [], "nothing went wrong in the page");
}));

test("with the keyboard alone: a concept is begun, written, checked and approved; what has the focus can always be seen", { skip: none }, () => screen(async (p, _c, _origin, open) => {
  await p.look(1280, false);
  const unseen: string[] = [];
  /** Goes on with the Tab key until the control with this name has the focus. */
  const to = async (name: string): Promise<void> => {
    for (let i = 0; i < 90; i++) {
      await p.key("Tab");
      const f = await p.run<{ name: string; shown: boolean }>(`const e = document.activeElement, s = getComputedStyle(e); return { name: (e.getAttribute("aria-label") || [...(e.labels ?? [])].map((l) => l.textContent).join(" ") || e.textContent).trim(), shown: e === document.body || (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none" };`);
      if (!f.shown) unseen.push(f.name.slice(0, 40));
      if (f.name.startsWith(name)) return;
    }
    throw new Error(`"${name}" cannot be reached with the Tab key`);
  };
  await open("/", "document.querySelector('.scene')");
  await to("Start a concept"); await p.key("Enter"); await p.until("location.hash === '#/start' && document.querySelector('#name')");
  assert.equal(await p.run("return document.activeElement.tagName;"), "H1", "a new page is read from its heading");
  await to("Its name"); await p.type("offline work"); await p.key("Enter");
  await p.until("location.hash === '#/c/offline-work/work' && document.querySelector('#say')");
  await to("Edit the text"); await p.key("Enter"); await p.until("document.querySelector('textarea.whole')");
  assert.equal(await p.run("return document.activeElement.className;"), "whole");
  await p.run("document.activeElement.select();"); await p.type("# Offline work\n\nA note is kept, see [[capture]].\n\n**In one sentence:** Notes are kept.\n");
  await to("Save to the draft"); await p.key("Enter"); await p.until("document.querySelector('.idea') && !document.querySelector('textarea.whole')");
  await p.run("document.querySelector('h1').focus();"); await to("Your message"); await p.type("Nothing may be lost."); await p.key("Enter", 2);
  await p.until("document.querySelectorAll('.idea--suggested').length === 3");
  await to("Accept suggestion 1"); await p.key("Enter"); await p.until("document.querySelectorAll('.idea--suggested').length === 2");
  assert.notEqual(await p.run("return document.activeElement.tagName;"), "BODY", "the place is not lost when a part is built again");
  await p.run("document.querySelector('h1').focus();"); await to("Check and approve"); await p.key("Enter"); await p.until("[...document.querySelectorAll('button')].some((b) => b.textContent === 'Approve version 1')");
  await to("Approve version 1"); await p.key("Enter"); await p.until("location.hash === '#/c/offline-work' && document.querySelector('.status-pill--ok')");
  assert.deepEqual(unseen, []);
}));

test("a harmful page does nothing: no request leaves for another place, nothing is run, no markup comes about", { skip: none }, () => screen(async (p, _c, origin, open) => {
  const bad = '<img src="https://evil.example/a.png" onerror="alert(1)"><script>window.taken = 1</script>';
  await act(p, "start", "bad");
  await act(p, "text", "bad", { options: { text: `# Bad ${bad}\n\nText ${bad} ![x](https://evil.example/b.png) [y](javascript:alert(2)) [[capture|${bad.replace(/[|\]]/g, "")}]].\n\n<iframe src="https://evil.example/c"></iframe>\n\n| ${bad.replaceAll("|", "")} | b |\n|---|---|\n| 1 | 2 |\n\n\`\`\`mermaid\nflowchart TB\n  a["${bad.replaceAll('"', "'")}"] --> b["url(https://evil.example/d)"]\n\`\`\`\n**Picture:** ${bad}\n\n\`\`\`mermaid\n%%{init: {"securityLevel": "loose"}}%%\nflowchart TB\n  a --> b\n  click a "https://evil.example/e"\n\`\`\`\n**Picture:** Another.\n\n**In one sentence:** ${bad}\n` } });
  p.requests.length = 0;
  for (const [at, ready] of [["/c/bad/work", "document.querySelectorAll('figure').length === 2"], ["/c/bad/approve", "document.querySelector('.checks')"], ["/", "document.querySelector('.scene')"]] as const) {
    await open(at, ready); await new Promise((r) => setTimeout(r, 300));
    assert.deepEqual(await p.run("return [window.taken ?? null, document.querySelectorAll('main img, main script, main iframe, main object, main foreignObject, main image, main use, main style').length, [...document.querySelectorAll('main a')].filter((a) => !/^(#|\\/)/.test(a.getAttribute('href'))).length, [...document.querySelectorAll('main *')].flatMap((e) => e.getAttributeNames()).filter((n) => n.startsWith('on')).length];"), [null, 0, 0, 0], at);
  }
  assert.ok(p.requests.length > 3);
  assert.deepEqual([p.requests.filter((u) => !u.startsWith(`${origin}/`)), p.dialogs], [[], []]);
  assert.match(await p.run("return document.querySelector('main').textContent;"), /<img src=/, "it is shown as the text it is");
  // the second wall: were markup ever to come about, the browser itself would refuse
  assert.equal(await p.run("const s = document.createElement('script'); s.textContent = 'window.taken = 2'; document.body.append(s); return window.taken ?? null;"), null);
  assert.equal(await p.run("return fetch('https://evil.example/f').then(() => 'went out', () => 'refused');"), "refused");
  assert.match(CONTENT_POLICY, /connect-src 'self'/);
}));
