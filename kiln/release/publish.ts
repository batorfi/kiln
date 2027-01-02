// r32 T030 (FR-031, research R11): only a person makes a version public, and only the one whose number they type. Claude Code is refused, and so is a package that was not tried as it lies there. A draft comes first; what arrived is compared; then it is made public. A tag that is out cannot be taken back.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { askedBy } from "../packages/cli/src/acting.ts";
import type { Published } from "./make.ts";
import type { Notes } from "./notes.ts";
import { TRIED, type Tried } from "./try.ts";

export const REPOSITORY = "batorfi/kiln";
export class NotPublished extends Error { override name = "NotPublished"; }
export interface PublishHow { folder: string; notes: Notes; env?: NodeJS.ProcessEnv; /** `gh` with these words. */ gh?: (args: string[]) => string; /** Null: nobody can be asked. */ ask?: (question: string) => Promise<string | null>; said?: (line: string) => void }
const real = (args: string[]): string => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const inTerminal = async (q: string): Promise<string | null> => { if (!process.stdin.isTTY || !process.stdout.isTTY) return null; const r = createInterface({ input: process.stdin, output: process.stdout }); try { return await r.question(q); } finally { r.close(); } };
const size = (n: number): string => (n < 1e5 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);

export async function publish(h: PublishHow): Promise<void> {
  const gh = h.gh ?? real, say = h.said ?? ((l: string) => console.log(l)), stop = (why: string): never => { throw new NotPublished(why); };
  if (askedBy(h.env ?? process.env) !== null) stop("only a person publishes KILN. Type this line in a terminal of your own");
  const list = JSON.parse(readFileSync(join(h.folder, "release.json"), "utf8")) as Published, v = list.version, tag = `v${v}`, sum = (f: string): string => createHash("sha256").update(readFileSync(join(h.folder, f))).digest("hex");
  if (!existsSync(join(h.folder, TRIED))) stop(`this package was not tried. First: npm run release -- try ${v}`); const tried = JSON.parse(readFileSync(join(h.folder, TRIED), "utf8")) as Tried, files = readdirSync(h.folder).filter((f) => f !== TRIED && !f.startsWith(".")).sort();
  if (tried.version !== v || files.join() !== Object.keys(tried.files).sort().join() || files.some((f) => tried.files[f] !== sum(f))) stop("these are not the files that were tried. Make them and try them again");
  const onMain = (() => { try { return (JSON.parse(gh(["api", `repos/${REPOSITORY}/compare/${list.commit}...main`])) as { status: string }).status; } catch { return null; } })(); if (onMain !== "ahead" && onMain !== "identical") stop(`commit ${list.commit.slice(0, 7)} is not in main at github.com/${REPOSITORY}, or GitHub did not answer`);
  let there = true; try { gh(["release", "view", tag, "--repo", REPOSITORY, "--json", "isDraft"]); } catch (e) { if (!/not found/i.test(String((e as { stderr?: string }).stderr ?? (e as Error).message))) stop("GitHub did not say whether this version is there already"); there = false; } if (there) stop(`there is a release ${tag} already, perhaps a draft that was broken off. Look at github.com/${REPOSITORY}/releases. A version that is out is never changed: take the next number`);
  say(`This makes version ${v} public at github.com/${REPOSITORY}. Others can fetch it at once.\n${files.map((f) => `  ${f.padEnd(26)}${size(statSync(join(h.folder, f)).size)}`).join("\n")}\nThe tag ${tag} is put on commit ${list.commit.slice(0, 7)}.\n\n${h.notes.text}\n`);
  const typed = await (h.ask ?? inTerminal)("Type the version to publish it: "); if (typed === null) stop("nobody can be asked here. Type this line in a terminal of your own"); if (typed!.trim() !== v) stop("that is not the version, so nothing was published");
  gh(["release", "create", tag, ...files.map((f) => join(h.folder, f)), "--repo", REPOSITORY, "--target", list.commit, "--title", `KILN ${v}`, "--notes", h.notes.text, "--draft", ...(v.includes("-") ? ["--prerelease"] : [])]);
  const came = (JSON.parse(gh(["release", "view", tag, "--repo", REPOSITORY, "--json", "assets"])) as { assets: { name: string; size: number; digest?: string }[] }).assets; for (const f of files) { const a = came.find((x) => x.name === f); if (!a || a.size !== statSync(join(h.folder, f)).size || (a.digest && a.digest !== `sha256:${sum(f)}`)) stop(`${f} did not arrive as it was sent. The release is a draft that only you see. Remove it at GitHub, and publish again`); }
  gh(["release", "edit", tag, "--repo", REPOSITORY, "--draft=false", ...(v.includes("-") ? [] : ["--latest"])]); say(`KILN ${v} is public: github.com/${REPOSITORY}/releases/tag/${tag}`);
}
