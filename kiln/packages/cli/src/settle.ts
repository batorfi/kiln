// r32 T007: the last steps of `install.sh`, done by the KILN that was just unpacked: it looks at each of its files, puts itself in its place, and becomes what `kiln` starts.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { release, PROGRAM } from "#record/release.ts";
import { isOurs, NotSettled, onPath, place, tidy, use, writeLauncher } from "./settled.ts";

const [root, bin, rc = ""] = process.argv.slice(2);
try {
  if (root === undefined || bin === undefined || !release().installed) throw new NotSettled("this is a step of install.sh");
  const version = await place(PROGRAM.replace(/\/$/, ""), root); if (existsSync(join(bin, "kiln")) && !isOurs(join(bin, "kiln"))) throw new NotSettled(`${join(bin, "kiln")} is not from KILN`); use(root, version); writeLauncher(root, bin); tidy(root);
  const hint = onPath(bin, rc); console.log(`KILN ${version} is installed.\n  kiln init      set up your workshop, in the browser\n  kiln demo      look at a finished feature first${hint === null ? "" : `\n\n${hint}`}`);
} catch (e) { if (!(e instanceof NotSettled)) throw e; console.error(`${e.message}. Nothing was installed.`); process.exitCode = 1; }
