// r35 T047 to T049 (FR-063): the team's pages of the Bench screen in the Chrome of this machine. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { benchScreen, twoBenches } from "./support/bench-shops.ts";
import { SECRET } from "./support/bench-web.ts";
import { AUDIT, CHROME } from "./support/chrome.ts";
import { onPage } from "./support/door.ts";

const BAD = `<img src=x onerror="document.title='owned'">`;
test("the pages: read and used in light and dark, wide and narrow, and what others wrote is text", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => twoBenches(async ({ ann, ben }) => {
  const note = await ann.note(`# Exports ${BAD}\n\nThree products use a cursor.\n`), c = (await ann.data("candidate", "propose", "--name", "Fast exports", "--sentence", "In seconds.", "--assumes", "It fits", "--yes")).id;
  await ben.ok("team", "research", "say", `queues ${BAD}`, "--yes"); const theirs = (await ben.data("team", "share", await ben.note(`# Queues ${BAD}\n\nOne queue is enough.\n`), "--yes")).id;
  const s = await ben.data("spike", "start", `One queue? ${BAD}`, "--judged-by", "it holds"); await ben.ok("spike", "run", s.id, "--", "echo", BAD); await ben.ok("spike", "hand-on", s.id, "--to", "ann", "--outputs", "--yes");
  const own = await ann.data("spike", "start", "Can it be faster?", "--judged-by", "under a second"); await ann.ok("spike", "run", own.id, "--", "echo", "12 ms");
  await benchScreen(ann, async (x) => {
    await x.did("team look");
    await onPage(x.origin, SECRET, "f/shop/bench", async (p) => {
      const has = (t: string) => `document.querySelector('main') && document.querySelector('main').textContent.includes(${JSON.stringify(t)})`, press = (name: string) => p.run(`const b = [...document.querySelectorAll("main button")].find((e) => e.textContent.trim() === ${JSON.stringify(name)}); if (!b) throw new Error("no button " + ${JSON.stringify(name)}); b.click();`);
      const found: string[] = [], check = async (at: string): Promise<void> => { assert.equal(await p.run("return document.querySelectorAll('main img').length;"), 0, at); for (const [width, dark] of [[1280, false], [1280, true], [400, false], [400, true]] as const) { await p.look(width, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${at} ${width} ${dark ? "dark" : "light"}: ${f}`)); } };
      const open = async (at: string, ready: string): Promise<void> => { await p.run(`document.getElementById("view").replaceChildren(); location.hash = ${JSON.stringify(`#${at}`)};`); await p.until(has(ready)); };
      await p.until(has("In your team")); await open("/team", "Handed to you"); await check("team");
      await open(`/shared/${theirs}`, "One queue is enough"); await check("shared");
      await open(`/team/share/${note}`, "This is what leaves"); assert.ok((await p.run<string>(`return document.querySelector("[aria-label='This is what leaves']").textContent;`)).includes(BAD), "the title leaves too"); await check("share"); await press("Share it, signed by you"); await p.until(has("Shared by"));
      await open(`/candidate/${c}`, "Propose it to the team"); await press("Propose it to the team"); await p.until(has("Everybody in the team will see")); await check("to-team");
      await open(`/team/hand-on/${own.id}`, "What happens"); await p.run(`document.querySelector("main input[type=checkbox]").click();`); await press("See what leaves"); await p.until(has("This is what leaves")); await check("hand-on");
      await open("/team", "Go on with it"); await press("Go on with it"); await p.until(has("This is somebody else’s code")); await check("taken");
      assert.doesNotMatch(await p.run("return document.title;"), /^owned/); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []); assert.deepEqual([...new Set(found)], []);
    });
  });
}));
