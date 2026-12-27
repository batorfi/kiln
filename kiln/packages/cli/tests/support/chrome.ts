// r60 T075: the Chrome that is installed on this machine, without a window and with an empty profile, driven over its own debugging port. Nothing is downloaded.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { join } from "node:path";

export const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => existsSync(p));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
export interface Page { /** The address of KILN that it was opened at. */ place?: string; requests: string[]; dialogs: string[]; errors: string[]; send(method: string, params?: object): Promise<Any>; run<T = Any>(code: string): Promise<T>; until(code: string): Promise<void>; key(name: string, modifiers?: number): Promise<void>; type(text: string): Promise<void>; look(width: number, dark: boolean): Promise<void> }
const CODES: Record<string, [number, string?]> = { Tab: [9], Enter: [13, "\r"], Escape: [27], " ": [32, " "] };

export async function withChrome(url: string, run: (p: Page) => Promise<void>): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), "k60chrome-"));
  const child = spawn(CHROME!, ["--headless=new", "--disable-gpu", "--no-first-run", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, HOME: userInfo().homedir } }); // it does not start with a test's own home
  const gone = new Promise<void>((r) => child.once("exit", () => r()));
  try {
    const port = await new Promise<string>((resolve, reject) => { let all = ""; const late = setTimeout(() => reject(new Error(`Chrome did not start: ${all.slice(-400)}`)), 30_000); child.stderr!.on("data", (d) => { all += d; const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(all); if (m) { clearTimeout(late); resolve(m[1]); } }); });
    const target = ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as Any[]).find((t) => t.type === "page"), ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let id = 0; const waiting = new Map<number, (m: Any) => void>();
    const p: Page = {
      requests: [], dialogs: [], errors: [],
      send: (method, params = {}) => new Promise((resolve, reject) => { const n = ++id; waiting.set(n, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result))); ws.send(JSON.stringify({ id: n, method, params })); }),
      run: async (code) => { const r = await p.send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
      until: async (code) => { let why = ""; for (let i = 0; i < 200; i++) { try { if (await p.run(`return Boolean(${code});`)) return; why = ""; } catch (e) { why = (e as Error).message; } /* a page that is still loading has no `main` yet */ await new Promise((r) => setTimeout(r, 50)); } throw new Error(`it did not come: ${code}\n${why}\n${await p.run("return location.hash + ' ' + (document.querySelector('main')?.innerText ?? 'the page has no main').slice(0, 600);")}`); },
      key: async (name, modifiers = 0) => { const [code, text] = CODES[name], e = { key: name, code: name === " " ? "Space" : name, windowsVirtualKeyCode: code, modifiers }; await p.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", ...e, ...(text ? { text } : {}) }); await p.send("Input.dispatchKeyEvent", { type: "keyUp", ...e }); },
      type: async (text) => { await p.send("Input.insertText", { text }); },
      look: async (width, dark) => { await p.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false }); await p.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }, { name: "prefers-reduced-motion", value: "reduce" }] }); await p.run("await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));"); },
    };
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(String(e.data)) as Any;
      if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); return; }
      if (m.method === "Network.requestWillBeSent" && !m.params.request.url.startsWith("data:")) /* a picture that stands in its own address, as the calendar that Chrome draws in a date field: nobody is asked for it */ p.requests.push(m.params.request.url);
      if (m.method === "Page.javascriptDialogOpening") { p.dialogs.push(m.params.message); void p.send("Page.handleJavaScriptDialog", { accept: true }); }
      if (m.method === "Runtime.exceptionThrown") p.errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Log.entryAdded" && m.params.entry.level === "error") p.errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`);
    });
    for (const d of ["Page", "Network", "Runtime", "Log"]) await p.send(`${d}.enable`);
    await p.send("Page.navigate", { url });
    await run(p);
    ws.close();
  } finally { child.kill(); await gone; rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}

/** What a person would trip over: too little contrast, a control without a name, a heading level left out, an id that stands twice, a picture without words, a page wider than its window. */
export const AUDIT = String.raw`
  const out = [], seen = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return m.length > 3 ? m : [...m, 1]; };
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const behind = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0.5) return c; } return [255, 255, 255, 1]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  for (const e of document.querySelectorAll("nav *, main *")) {
    if (!seen(e)) continue;
    if (!e.closest("svg") && !e.disabled && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { const s = getComputedStyle(e), r = ratio(rgb(s.color), behind(e)); if (r < 4.5 && !(r >= 3 && parseFloat(s.fontSize) >= 24)) out.push("contrast " + r.toFixed(2) + ": " + e.tagName + "." + e.className + " " + e.textContent.slice(0, 40)); }
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.tagName) && !(e.getAttribute("aria-label") || [...(e.labels ?? [])].map((l) => l.textContent).join("") || e.textContent).trim()) out.push("no name: " + e.outerHTML.slice(0, 100));
    if (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX) && e.tabIndex < 0 && !e.querySelector("a, button, input, select, textarea")) out.push("scrolls, but not by keyboard: " + e.className);
  }
  const ids = [...document.querySelectorAll("[id]")].map((e) => e.id); for (const x of new Set(ids.filter((y, i) => ids.indexOf(y) !== i))) out.push("an id twice: " + x);
  let level = 0; for (const h of document.querySelectorAll("h1, h2, h3, h4")) if (seen(h)) { const n = Number(h.tagName[1]); if (level && n > level + 1) out.push("a heading level left out before: " + h.textContent.slice(0, 40)); level = n; }
  if (document.querySelectorAll("h1").length !== 1) out.push("not one h1");
  for (const s of document.querySelectorAll("svg")) if (!s.closest("[aria-hidden=true]") && !s.getAttribute("aria-label")) out.push("a picture without words");
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push("wider than its window: " + document.documentElement.scrollWidth + " of " + innerWidth);
  return out;`;
/** The whole page as a picture, for a person to look at: only when `KILN_PICTURES` names a folder. */
export async function pictured(p: Page, name: string, width: number): Promise<void> {
  const dir = process.env.KILN_PICTURES; if (!dir) return; await new Promise((r) => setTimeout(r, 250));
  const m = await p.send("Page.getLayoutMetrics"), r = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(2400, Math.max(700, m.cssContentSize.height)), scale: 1 } }); writeFileSync(join(dir, `${name}.png`), Buffer.from(r.data, "base64"));
}
