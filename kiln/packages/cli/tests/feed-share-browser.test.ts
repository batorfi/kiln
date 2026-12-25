// r54 T033, T036 (SC-011): the watched folder and sharing in the Chrome of this machine, wide and narrow, light and dark. Left out, and said so, where there is no Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, realpathSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { benchScreen, twoBenches } from "./support/bench-shops.ts";
import { SECRET } from "./support/bench-web.ts";
import { AUDIT, CHROME, withChrome } from "./support/chrome.ts";

const BAD = `<img src=x onerror="document.title='owned'">`, KEY = ["AKIA", "Z7Q2M4X9", "K1T8W3PD"].join("");
test("a folder turned on and off, and an item shared, with a secret, without the team, and as the other member sees it", { skip: CHROME ? false : "there is no Chrome on this machine" }, () => twoBenches(async ({ ann, ben, remote }) => {
  const feed = async (text: string): Promise<string> => (await ann.data("feed", "capture", "--text", text)).id, id = await feed(`Streaming large files ${BAD}`), secret = await feed(`one\nid ${KEY}`), later = await feed("A thought for later"), theirs = (await ben.data("feed", "share", "--id", (await ben.data("feed", "capture", "--text", `From Ben ${BAD}`)).id, "--store", ben.s.w.storeDir, "--yes")).id;
  const dir = join(realpathSync(ann.s.w.root), "for-kiln"); mkdirSync(dir); writeFileSync(join(dir, "before.txt"), "x");
  await benchScreen(ann, async (x) => {
    await x.did("team look");
    await withChrome(`${x.origin}/s19-feed.html?secret=${SECRET}`, async (p) => {
      const has = (t: string) => `document.querySelector('main') && document.querySelector('main').textContent.includes(${JSON.stringify(t)})`, press = (name: string) => p.run(`const b = [...document.querySelectorAll("main button")].find((e) => e.textContent.trim() === ${JSON.stringify(name)}); if (!b) throw new Error("no button " + ${JSON.stringify(name)} + ": " + document.querySelector("main").textContent.slice(0, 600)); b.click();`);
      const found: string[] = [], check = async (at: string): Promise<void> => { assert.equal(await p.run("return document.querySelectorAll('main img').length;"), 0, at); for (const [width, dark] of [[1280, false], [1280, true], [390, false], [390, true]] as const) { await p.look(width, dark); found.push(...(await p.run<string[]>(AUDIT)).map((f) => `${at} ${width} ${dark ? "dark" : "light"}: ${f}`)); } };
      const open = async (at: string, ready: string): Promise<void> => { await p.run(`document.getElementById("view").replaceChildren(); if (location.hash === ${JSON.stringify(`#${at}`)}) location.reload(); else location.hash = ${JSON.stringify(`#${at}`)};`).catch(() => {}); await p.until(has(ready)); };
      const folder = async (path: string): Promise<void> => { await p.run(`document.querySelector("[data-key=folder]").value = ${JSON.stringify(path)};`); await press("Look at it first"); };
      await p.until(has("Feed KILN"));
      await open("/settings", "one folder of your choice"); await check("off"); await folder(ann.s.w.host); await p.until(has("KILN's own folder")); await check("refused");
      await folder(dir); await p.until(has("The file that is there now is not.")); await check("before"); await press("Turn it on"); await p.until(has("Turned on by you"));
      symlinkSync("/etc/hosts", join(dir, "hosts")); mkdirSync(join(dir, `a ${BAD.replaceAll("/", "")}`));
      await open("/settings", "The file that was there before"); await check("on"); renameSync(dir, `${dir}-away`); await open("/settings", "is not there."); await check("gone"); renameSync(`${dir}-away`, dir); await press("Turn it off"); await p.until(has("one folder of your choice"));

      await open(`/item/${id}`, "Share with the team…"); await check("item"); await open(`/item/${id}/share`, "This is what leaves"); await check("share"); assert.ok((await p.run<string>("return document.querySelector('.given').textContent;")).includes(BAD)); await press("Share it, signed by you"); await p.until(has("You shared it"));
      await open(`/item/${secret}/share`, "Line 2 looks like"); await press("Show line 2"); await check("secret"); await press("I looked: it is no secret"); await p.until(has("This is what leaves"));
      await open(`/item/${later}/share`, "This is what leaves"); renameSync(remote, `${remote}-away`); await press("Share it, signed by you"); await p.until(has("Signed and ready.")); await check("later"); renameSync(`${remote}-away`, remote);
      assert.doesNotMatch(await p.run("return document.title;"), /^owned/); assert.deepEqual(p.errors.filter((e) => !/favicon|status of 422/.test(e)), []); assert.deepEqual([...new Set(found)], []);
    });
    await withChrome(`${x.origin}/s17-bench.html?secret=${SECRET}#/shared/${theirs}`, async (p) => {
      await p.until("document.querySelector('main')?.textContent.includes('Feed it to my KILN')"); const found: string[] = []; for (const [w, dark] of [[1280, false], [390, true]] as const) { await p.look(w, dark); found.push(...await p.run<string[]>(AUDIT)); } assert.deepEqual(found, []); assert.equal(await p.run("return document.querySelectorAll('main img').length;"), 0);
      await p.run("[...document.querySelectorAll('main button')].find((b) => b.textContent === 'Feed it to my KILN').click();"); await p.until("document.body.textContent.includes('It is in your Feed.')"); assert.equal((await x.get("/feed")).items[0].origin.page, "Shared by ben"); assert.deepEqual(p.errors.filter((e) => !/favicon/.test(e)), []);
    });
  });
}));
