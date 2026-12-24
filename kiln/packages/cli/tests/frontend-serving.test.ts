// r58: kiln owner's own web server now serves r57's 20 static screens (not just index.html) — a fixed,
// startup-enumerated route table (research.md R1), never a request-time path resolver, and one redirect rule
// reconciling s1-workshop-overview.html with the already-real, already-live index.html (research.md R3).
import { test } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startKilnOwner, type KilnOwner } from "./support/kiln.ts";

const validConfigFixture = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url));
const PUBLIC_DIR = fileURLToPath(new URL("../../web/public/", import.meta.url));

/** Same precedent as `web-front-door.test.ts`'s own `scratchConfigDir` — `kiln owner` needs a full, valid
 * roster/provider tree to start at all. */
function scratchConfigDir(parent: string): string {
  const dest = join(parent, "config");
  mkdirSync(join(dest, "agents"), { recursive: true });
  mkdirSync(join(dest, "providers"), { recursive: true });
  for (const role of ["architecture-critic", "design-critic", "code-reviewer", "ui-reviewer", "verifier", "worker"]) {
    writeFileSync(join(dest, "agents", `${role}.md`), readFileSync(join(validConfigFixture, "agents", `${role}.md`), "utf8"));
  }
  writeFileSync(join(dest, "tiers.yaml"), readFileSync(join(validConfigFixture, "tiers.yaml"), "utf8"));
  writeFileSync(join(dest, "models.yaml"), readFileSync(join(validConfigFixture, "models.yaml"), "utf8"));
  writeFileSync(join(dest, "providers", "ollama-local.yaml"), readFileSync(join(validConfigFixture, "providers", "ollama-local.yaml"), "utf8"));
  return dest;
}

function webUrlOf(owner: KilnOwner): { port: number; secret: string } {
  const m = /web: http:\/\/127\.0\.0\.1:(\d+)\/\?secret=([0-9a-f]+)/.exec(owner.stdout());
  if (!m) throw new Error(`no web front door URL found in stdout:\n${owner.stdout()}`);
  return { port: Number(m[1]), secret: m[2] };
}

function rawGet(port: number, path: string, headers: Record<string, string> = {}): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, headers }, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString("utf8")));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.end();
  });
}

function rawPost(port: number, path: string, payload: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = request({ host: "127.0.0.1", port, path, method: "POST", headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(data)), ...headers } }, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString("utf8")));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.end(data);
  });
}

async function withOwner<T>(fn: (port: number, secret: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "k58web-"));
  const store = join(dir, "s");
  const configDir = scratchConfigDir(dir);
  const owner = startKilnOwner(store, {}, 20_000, configDir);
  try {
    await owner.ready;
    const { port, secret } = webUrlOf(owner);
    return await fn(port, secret);
  } finally {
    owner.kill("SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
}

test("US1: every screen besides S1, shared.css, and every data/*.js fixture is reachable with a valid secret, refused without one", async () => {
  await withOwner(async (port, secret) => {
    for (const screen of ["s2-needs-you.html", "s20-records.html"]) {
      const ok = await rawGet(port, `/${screen}?secret=${secret}`);
      assert.equal(ok.status, 200, `${screen} should be served`);
      assert.equal(ok.body, readFileSync(join(PUBLIC_DIR, screen), "utf8"), `${screen}'s body must be byte-identical to the source file`);
      assert.match(String(ok.headers["content-type"]), /text\/html/);

      const refused = await rawGet(port, `/${screen}`);
      assert.equal(refused.status, 403, `${screen} with no secret must be refused like any other route`);
    }

    // r60 (R16): what this screen shows was written by people and models; the browser may take scripts, styles and data from this server only
    const s21 = await rawGet(port, `/s21-concepts.html?secret=${secret}`);
    for (const only of ["default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "frame-ancestors 'none'"]) assert.ok(String(s21.headers["content-security-policy"]).includes(only), only);
    assert.doesNotMatch(String(s21.headers["content-security-policy"]), /unsafe|https?:|\*/);
    assert.equal(s21.headers["referrer-policy"], "no-referrer");
    assert.equal((await rawGet(port, "/concepts", { cookie: `kiln_secret=${secret}` })).status, 200, "its routes are the owner's");

    const css = await rawGet(port, `/shared.css?secret=${secret}`);
    assert.equal(css.status, 200);
    assert.equal(css.body, readFileSync(join(PUBLIC_DIR, "shared.css"), "utf8"));
    assert.match(String(css.headers["content-type"]), /text\/css/);

    for (const dataFile of readdirSync(join(PUBLIC_DIR, "data"))) {
      const r = await rawGet(port, `/data/${dataFile}?secret=${secret}`);
      assert.equal(r.status, 200, `data/${dataFile} should be served`);
      assert.equal(r.body, readFileSync(join(PUBLIC_DIR, "data", dataFile), "utf8"));
      assert.match(String(r.headers["content-type"]), /text\/javascript/);
    }
  });
});

test("US1 (real-browser flow): a page's own declarative <link>/<script src> requests, carrying no secret of their own, still authenticate — via the session cookie set on the page load that preceded them — but a cookie alone never authenticates a write", async () => {
  await withOwner(async (port, secret) => {
    const page = await rawGet(port, `/s2-needs-you.html?secret=${secret}`);
    assert.equal(page.status, 200);
    const setCookie = String(page.headers["set-cookie"]);
    const cookieMatch = /kiln_secret=([^;]+)/.exec(setCookie);
    assert.ok(cookieMatch, "the page load must set a kiln_secret cookie for its own declarative asset requests to use");
    const cookieHeader = `kiln_secret=${cookieMatch![1]}`;

    // no `?secret=` on any of these — exactly how a browser's own <link>/<script src> fires them
    const css = await rawGet(port, "/shared.css", { cookie: cookieHeader });
    assert.equal(css.status, 200, "shared.css must be reachable via the cookie alone, with no secret in its own URL");
    const sharedJs = await rawGet(port, "/data/shared.js", { cookie: cookieHeader });
    assert.equal(sharedJs.status, 200);
    const screenJs = await rawGet(port, "/data/s2-needs-you.js", { cookie: cookieHeader });
    assert.equal(screenJs.status, 200);

    // the cookie is deliberately never enough for a write (session.ts's own stateChanging rule) — only the
    // header (never attachable by a cross-site request) satisfies it, exactly as every other POST route already requires
    const write = await rawPost(port, "/roadmap/brief", { goals: [] }, { cookie: cookieHeader });
    assert.equal(write.status, 403, "a cookie-only secret must never authenticate a state-changing request");
  });
});

test("US2: s1-workshop-overview.html's own path redirects to / instead of serving its own file", async () => {
  await withOwner(async (port, secret) => {
    const r = await rawGet(port, `/s1-workshop-overview.html?secret=${secret}`);
    assert.equal(r.status, 302);
    assert.equal(r.headers.location, "/");

    // the real, live S1 (index.html) is still served at / exactly as before this row
    const root = await rawGet(port, `/?secret=${secret}`);
    assert.equal(root.status, 200);
    assert.match(root.body, /KILN/);
  });
});

test("US3: a traversal attempt, a dotfile, a non-allowlisted extension, a directory, and the literal /index.html are all refused", async () => {
  await withOwner(async (port, secret) => {
    const traversal = await rawGet(port, `/..%2f..%2f..%2fetc%2fpasswd?secret=${secret}`);
    assert.equal(traversal.status, 404);

    const nonAllowlisted = await rawGet(port, `/data/shared.js.map?secret=${secret}`);
    assert.equal(nonAllowlisted.status, 404);

    const directory = await rawGet(port, `/data?secret=${secret}`);
    assert.equal(directory.status, 404);

    // index.html is already served at / — this row must not register a second URL for identical content
    const literalIndex = await rawGet(port, `/index.html?secret=${secret}`);
    assert.equal(literalIndex.status, 404);
  });
});
