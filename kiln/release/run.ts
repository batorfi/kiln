// r32 (FR-026 to FR-031, design p9): for us. `npm run release -- make|try|publish <version>`, and `-- demo` makes the demo anew.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { make, NotMade } from "./make.ts";
import { nextBecomes, NOTES, notesOf } from "./notes.ts";
import { NotPublished, publish } from "./publish.ts";
import { agentsHere, tryIt } from "./try.ts";

const KILN = join(import.meta.dirname, ".."), OUT = join(KILN, "dist"), DEMO = join(KILN, "fixtures/demo/kiln-demo.tgz"), USAGE = "usage: npm run release -- notes <version>       \"Next\" in RELEASE-NOTES.md becomes this version\n       npm run release -- make <version>        from the commit that is here, twice, and compared\n       npm run release -- try <version>         installs it on an empty account, builds a feature, updates, goes back, removes\n       npm run release -- publish <version>     a person only, in a terminal\n       npm run release -- pages                 makes the pages of the documentation that come from KILN itself\n       npm run release -- bundle <folder>       the documentation for AI assistants, to look at it\n       npm run release -- demo                  makes the demo anew";
const [what, version, ...more] = process.argv.slice(2), ok = (s: string): void => console.log(`${s}  ✓`);
try {
  if (what === "demo" && version === undefined) { const { makeDemo } = await import("./demo.ts"), d = await makeDemo({ program: [process.execPath, "--disable-warning=ExperimentalWarning", await (await import("./tests/support/installed.ts")).programAt(join(OUT, ".for-demo"), "0.0.0") + "/kiln/packages/cli/src/main.ts"], agents: agentsHere(), out: DEMO, said: ok }); ok(`${d.files} files, ${(d.bytes / 1e6).toFixed(1)} MB`); }
  else if (what === "pages" && version === undefined) { const { pages } = await import("./reference.ts"); for (const l of pages()) ok(l); }
  else if (what === "bundle" && version !== undefined) { const { bundle, wrongBundle } = await import("./bundle.ts"), { SITE } = await import("./pages.ts"), files = bundle(SITE, (JSON.parse(readFileSync(join(KILN, "package.json"), "utf8")) as { version: string }).version), wrong = wrongBundle(files); if (wrong.length > 0) throw new NotMade(wrong.join("\n")); if (existsSync(version)) throw new NotMade(`${version} is there already`); for (const f of files) { const at = join(version, f.path); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, f.data); } ok(`${files.length} files in ${version}`); }
  else if (version === undefined || more.length > 0 || !["notes", "make", "try", "publish"].includes(what ?? "")) { console.error(USAGE); process.exitCode = 2; }
  else if (what === "notes") { writeFileSync(NOTES, nextBecomes(version, readFileSync(NOTES, "utf8"))); ok(`RELEASE-NOTES.md has a part for ${version}`); console.log("Read it, and answer what stands there as TODO. The same number belongs into kiln/package.json"); }
  else {
    const notes = notesOf(version), folder = join(OUT, version);
    if (what === "make") { const { behind } = await import("./reference.ts"), { faults } = await import("./pages.ts"), wrong = [...behind(), ...faults()]; if (wrong.length > 0) throw new NotMade(`the documentation is not ready:\n${wrong.slice(0, 30).map((w) => `  ${w}`).join("\n")}`); const m = make({ repo: join(KILN, ".."), version, out: OUT, demo: DEMO, ...notes }); ok(`From commit ${m.list.commit.slice(0, 7)}, nothing changed beside it`); ok(`${(m.list.package.bytes / 1e6).toFixed(0)} MB. No key, no address, no path of a machine, no unknown file`); ok("Made twice, and it is the same"); if (m.list.docs) ok(`The documentation for assistants, ${(m.list.docs.bytes / 1e6).toFixed(1)} MB`); console.log(m.folder); }
    else if (!existsSync(folder)) throw new NotMade(`there is no ${version} here yet. First: npm run release -- make ${version}`);
    else if (what === "try") await tryIt({ folder, agents: agentsHere(), said: ok }); else await publish({ folder, notes });
  }
} catch (e) { if (!(e instanceof NotMade || e instanceof NotPublished)) throw e; console.error(`Stopped: ${e.message}`); process.exitCode = 1; }
