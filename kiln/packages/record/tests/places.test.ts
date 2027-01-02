import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { homeOf, placesOf, PLACES } from "../src/places.ts";
import { listIn, PROGRAM, release, releaseInWords, releaseOf } from "../src/release.ts";

const LIST = { schema: 1, version: "1.2.0", commit: "a".repeat(40), at: "2026-12-29T00:00:00Z", form: 1, needs: { node: "22.19.0", system: "darwin", chip: "arm64" } };
/** A folder of versions with one in it, installed or as source. */
function made(installed: boolean): { versions: string; program: string; user: string; from: (env?: Record<string, string>) => Parameters<typeof placesOf>[0] } {
  const top = mkdtempSync(join(tmpdir(), "kiln-places-")), versions = join(top, "share", "kiln"), program = join(versions, "1.2.0"), user = join(top, "user");
  mkdirSync(join(program, "kiln"), { recursive: true }); mkdirSync(user); writeFileSync(join(program, "kiln", "package.json"), `{"version":"0.2.0"}`);
  if (installed) writeFileSync(join(program, "release.json"), JSON.stringify(LIST));
  return { versions, program, user, from: (env = {}) => ({ program, env, userHome: user, cwd: "/work/shop" }) };
}

test("from its source folder KILN keeps its places beside itself, whatever KILN_HOME says", () => {
  const m = made(false), p = placesOf(m.from({ KILN_HOME: "/elsewhere" })), at = (x: string): string => `${join(m.program, x)}/`;
  assert.deepEqual(p, { home: null, settings: at("kiln.config"), host: at("kiln.host"), factoryPages: at("knowledge/factory"), workshopPages: at("knowledge/workshop"), code: `${m.program}/`, delivered: at("kiln.config") });
});
test("an installed KILN keeps everything of the person in one folder of theirs, and reads what it brings from the program", () => {
  const m = made(true), p = placesOf(m.from()), home = join(m.user, "kiln");
  assert.deepEqual(p, { home, settings: `${home}/`, host: `${home}/host/`, factoryPages: `${home}/knowledge/factory/`, workshopPages: `${home}/workshop/wiki/`, code: "/work/shop/", delivered: `${join(m.program, "kiln.config")}/` });
  for (const [k, v] of Object.entries(p)) if (k !== "delivered") assert.ok(!v!.startsWith(m.program), `${k} is outside the program`);
});
test("another folder is the one of KILN_HOME, or the one that was chosen, and has to be named from the top", () => {
  const m = made(true); writeFileSync(join(m.versions, "home"), "/Volumes/work/my kiln\n");
  assert.equal(homeOf(m.from()), "/Volumes/work/my kiln"); assert.equal(homeOf(m.from({ KILN_HOME: "/other" })), "/other");
  assert.throws(() => homeOf(m.from({ KILN_HOME: "kiln" })), /from the top/); writeFileSync(join(m.versions, "home"), "kiln"); assert.throws(() => homeOf(m.from()), /from the top/);
});
test("a broken list is a damaged package, and never KILN from source", () => {
  const m = made(true); for (const bad of ["", "{", "null", "{}", JSON.stringify({ ...LIST, version: "../1" }), JSON.stringify({ ...LIST, form: "1" })]) { writeFileSync(join(m.program, "release.json"), bad); assert.throws(() => listIn(m.program), /is damaged/, bad); }
});
test("the version is the one of the list, and from source the one of package.json with the commit that git has", () => {
  assert.equal(releaseInWords(releaseOf(made(true).program)), "kiln 1.2.0 (aaaaaaa, installed)");
  const m = made(false); assert.equal(releaseInWords(releaseOf(m.program)), "kiln 0.2.0 (from source)");
  const git = join(m.program, ".git"); mkdirSync(join(git, "refs", "heads"), { recursive: true }); writeFileSync(join(git, "HEAD"), "ref: refs/heads/main\n");
  writeFileSync(join(git, "packed-refs"), `# pack-refs\n${"b".repeat(40)} refs/heads/main\n`); assert.equal(releaseOf(m.program).commit, "b".repeat(40));
  writeFileSync(join(git, "refs", "heads", "main"), `${"c".repeat(40)}\n`); assert.equal(releaseInWords(releaseOf(m.program)), "kiln 0.2.0 (ccccccc, from source)");
  writeFileSync(join(git, "HEAD"), `${"d".repeat(40)}\n`); assert.equal(releaseOf(m.program).commit, "d".repeat(40));
});
test("this KILN runs from source, and its places are where they always were", () => {
  assert.equal(release().installed, false); assert.equal(PLACES.settings, `${PROGRAM}kiln.config/`); assert.match(release().commit, /^[0-9a-f]{40}$/);
});
test("no other file works out by itself where KILN's folders are", () => {
  const packages = join(PROGRAM, "kiln", "packages"), own = ["record/src/places.ts", "record/src/release.ts"], found: string[] = [];
  for (const f of readdirSync(packages, { recursive: true, encoding: "utf8" })) if (/^[^/]+\/src\/.*\.ts$/.test(f) && !own.includes(f)) for (const [i, l] of readFileSync(join(packages, f), "utf8").split("\n").entries()) if (/import\.meta\.(url|dirname)/.test(l) && /(\.\.\/){4}/.test(l)) found.push(`${f}:${i + 1}`);
  assert.deepEqual(found, []);
});
