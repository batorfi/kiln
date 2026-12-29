// r32 T010 (FR-020, FR-022, research R10): what KILN asks of GitHub for its releases, and what it believes. GitHub is played on this machine.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compare } from "#record/release.ts";
import { fetchTo, NoRelease, offered, offeredIn } from "../src/releases.ts";
import { playReleases } from "../../../release/tests/support/played-releases.ts";

const dir = mkdtempSync(join(tmpdir(), "k32r-")), data = Buffer.alloc(3_000_000, "tea"), sha = createHash("sha256").update(data).digest("hex");
const list = (version: string, more: object = {}) => ({ schema: 1, version, commit: "a".repeat(40), at: "2027-03-02T00:00:00.000Z", form: 1, needs: { node: ">=22.19.0", system: "darwin", chip: "arm64" }, package: { name: `kiln-${version}.tgz`, bytes: data.length, sha256: sha }, demo: null, news: ["A gate can be read aloud"], wrong: [], withdrawn: {}, ...more });
const put = (version: string, more: object = {}, file: Buffer = data): void => { mkdirSync(join(dir, version), { recursive: true }); writeFileSync(join(dir, version, "release.json"), JSON.stringify(list(version, more))); writeFileSync(join(dir, version, `kiln-${version}.tgz`), file); };
put("1.0.0"); put("1.1.0", { withdrawn: { "1.0.0": "It could lose a comment.\u001b[2J" }, news: ["One\nline", 7, ""] }); const web = await playReleases(dir, "1.1.0"), env = { KILN_RELEASES: web.base };
after(async () => { await web.close(); rmSync(dir, { recursive: true, force: true }); });
const why = (w: string) => (e: unknown): boolean => e instanceof NoRelease && e.why === w;

test("the newest one, one by its number, and its package; only the file is asked for", async () => {
  const x = await offered(null, { env }); assert.equal(x.version, "1.1.0"); assert.equal(x.node, "22.19.0"); assert.deepEqual(x.news, ["One line"]); assert.equal(x.withdrawn["1.0.0"]!.includes("\u001b"), false); assert.equal((await offered("1.0.0", { env })).version, "1.0.0");
  const to = join(dir, "got.tgz"); let far = 0; await fetchTo(x, x.package, to, { env, far: (n) => { far = n; } }); assert.equal(far, data.length); assert.ok(readFileSync(to).equals(data));
  assert.deepEqual([...new Set(web.asked.filter((a) => a.startsWith("/releases")))], ["/releases/latest/download/release.json", "/releases/download/v1.0.0/release.json", "/releases/download/v1.1.0/kiln-1.1.0.tgz"]);
});
test("no answer, no such version, and what is not what was published: each has its reason, and no file is left", async () => {
  web.down = true; await assert.rejects(offered(null, { env }), why("none")); web.down = false; await assert.rejects(offered("9.0.0", { env }), why("none")); await assert.rejects(offered("../x", { env }), why("none")); await assert.rejects(offered(null, { env: { KILN_RELEASES: "http://127.0.0.1:1/x" } }), why("silent"));
  put("1.2.0", {}, Buffer.from("another")); put("1.3.0", {}, Buffer.concat([data, data])); for (const v of ["1.2.0", "1.3.0"]) { const x = await offered(v, { env }), to = join(dir, `bad-${v}`); await assert.rejects(fetchTo(x, x.package, to, { env }), why("wrong")); assert.equal(existsSync(to), false); }
  const x = await offered("1.0.0", { env }), to = join(dir, "cut"); web.cut = 100_000; await assert.rejects(fetchTo(x, x.package, to, { env }), why("silent")); web.cut = null; web.slow = 400; await assert.rejects(fetchTo(x, x.package, to, { env, quietMs: 150 }), why("silent")); web.slow = 0; assert.equal(existsSync(to), false);
});
test("a list that is not one, or that names another file or a package without end, is not believed", () => {
  const good = list("1.0.0"); assert.equal(offeredIn(JSON.stringify(good)).version, "1.0.0");
  for (const bad of ["", "[]", ...[{ schema: 2 }, { version: "1.0.0;rm" }, { version: undefined }, { commit: "main" }, { form: "1" }, { form: 0 }, { needs: { node: "any" } }, { needs: undefined }, { at: "soon" }, { package: { ...good.package, name: "../../x.tgz" } }, { package: { ...good.package, name: "kiln-1.0.1.tgz" } }, { package: { ...good.package, bytes: 1e12 } }, { package: { ...good.package, sha256: "x" } }, { package: undefined }].map((m) => JSON.stringify({ ...good, ...m }))]) assert.throws(() => offeredIn(bad), why("wrong"), bad.slice(0, 80));
});
test("it is not led elsewhere: neither by a variable nor by an answer", async () => {
  const other = createServer((_q, a) => a.end("{}")), first = createServer((_q, a) => a.writeHead(302, { location: `http://127.0.0.1:${(other.address() as AddressInfo).port}/x` }).end()); await Promise.all([other, first].map((s) => new Promise<void>((y) => s.listen(0, "127.0.0.1", y)))); let asked = 0; other.on("request", () => { asked++; });
  try { await assert.rejects(offered(null, { env: { KILN_RELEASES: `http://127.0.0.1:${(first.address() as AddressInfo).port}/releases` } }), why("wrong")); assert.equal(asked, 0); } finally { for (const s of [other, first]) { s.closeAllConnections(); s.close(); } }
  const text = readFileSync(new URL("../src/releases.ts", import.meta.url), "utf8"); assert.match(text, /\^http:\\\/\\\/127\\\.0\\\.0\\\.1:/, "the variable counts for this machine only");
});
test("which of two versions is older", () => { for (const [a, b] of [["1.0.0", "1.0.1"], ["1.9.0", "1.10.0"], ["1.0.0-rc.1", "1.0.0"], ["1.0.0-rc.2", "1.0.0-rc.10"], ["1.9.9", "2.0.0-rc.1"]] as const) { assert.ok(compare(a, b) < 0); assert.ok(compare(b, a) > 0); } assert.equal(compare("1.0.0", "1.0.0"), 0); });
