// r32 T009, T016 (FR-007, FR-020 to FR-024, designs p1, p6): `kiln update`: what is new on GitHub, a question, and the new version. `kiln uninstall`: the program goes and everything of the person stays. What they do is in `update.ts` and `settled.ts`.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { PLACES } from "#record/places.ts";
import { compare, release, VERSION, versionsAt } from "#record/release.ts";
import { benchArgs } from "./bench-args.ts";
import { factoriesOf } from "./factory-service.ts";
import { removeAll, running, sizeOf, versionsIn } from "./settled.ts";
import { terminal, type Asker } from "./spike-commands.ts";
import { NoRelease } from "./releases.ts";
import { againstSource, backPlan, goBack, look, lookAtSource, NotUpdated, setLook, update, updateSource, type Back, type Doing, type Plan, type Source } from "./update.ts";

export const UNINSTALL_USAGE = "usage: kiln uninstall [--yes]     removes the program. Your settings, factories and knowledge stay";
export const BIN = (): string => join(homedir(), ".local/bin");
const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`, mb = (n: number): string => `${Math.max(1, Math.round(n / 1e6))} MB`;
export const short = (path: string): string => (path === homedir() || path.startsWith(`${homedir()}/`) ? `~${path.slice(homedir().length)}` : path);

export async function uninstallCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const a = benchArgs(args, { values: [], switches: ["yes"] }); if ("error" in a || a.words.length > 0) { console.error(`${"error" in a ? a.error : `"${a.words[0]}" is no word of this command`}\n${UNINSTALL_USAGE}`); return 2; }
  if (!release().installed) { console.error("This KILN runs from its source folder, and nothing of it was installed. To be rid of it, remove the folder."); return 1; }
  const root = versionsAt(), runs = running(root); if (runs.length > 0) { console.error(`KILN ${runs.join(" and ")} runs just now. End it first, with Ctrl+C in its terminal. Nothing was removed.`); return 1; }
  const all = versionsIn(root), mine = existsSync(PLACES.home), n = mine ? factoriesOf(PLACES.host, PLACES.settings).length : 0;
  console.log(`This removes the program, ${many(all.length, "version")}, ${mb(sizeOf(root))}.${mine ? `\nYour workshop stays: ${short(PLACES.home)}, ${many(n, "factory", "factories")}.` : ""}`);
  if (!a.has("yes")) { const said = await asker.ask("Remove KILN? [y/N] "); if (said === null) { console.error("Nobody can be asked here, so nothing was removed. --yes removes it."); return 1; } if (!/^y(es)?$/i.test(said.trim())) { console.log("Nothing was removed."); return 1; } }
  removeAll(root, BIN()); console.log(`KILN is removed.${mine ? ` ${short(PLACES.home)} is as it was, and a KILN that you install again finds it.` : ""}`); return 0;
}

export const UPDATE_USAGE = `usage: kiln update [--to <version>] [--file <package>] [--yes]     the newest version from GitHub: what is new, a question, and then it is in use
       kiln update --look                    only says what there is
       kiln update --back [--yes]            the version before
       kiln update --weekly on|off           asks GitHub once a week whether there is a newer one. It never installs by itself. Off at first`;
const list = (all: string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`), cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), dot = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
/** What a version brings, for the terminal. */
export function planText(p: Plan): string[] {
  const o = p.offer, own = p.roles.filter((r) => r.own).map((r) => `${r.role}.md`), newer = p.roles.filter((r) => !r.own).map((r) => `${r.role}.md`), is = (n: string[]): string => (n.length === 1 ? "is" : "are");
  return [...(p.withdrawn ? [`${p.now} was withdrawn. ${dot(p.withdrawn)}`] : []), `KILN ${o.version} is there, you have ${p.now}.`, ...(p.bad ? [`  It was withdrawn. ${dot(p.bad)}`] : []), ...(o.news.length > 0 ? [`  ${o.news.map(dot).join(" ")}`] : []), ...(o.wrong.length > 0 ? [`  Known to be wrong in it: ${o.wrong.map(dot).join(" ")}`] : []),
    ...(p.form ? [`  The records of ${many(p.form.factories, "factory", "factories")} get a new form. A copy of the old one is kept, ${mb(p.form.bytes)}.`] : []), ...(newer.length > 0 ? [`  ${list(newer)} ${is(newer)} newer. You have not changed yours: take it under Models & policy when you want.`] : []), ...(own.length > 0 ? [`  ${list(own)} ${is(own)} newer. You changed yours, so it stays.`] : [])];
}
export function backText(b: Back): string[] {
  if (b.copy === null) return [`KILN ${b.to} is still there and reads your workshop as it is. Nothing of yours changes.`]; const n = b.copy.missing.reduce((s, m) => s + m.decisions.length, 0);
  return [`KILN ${b.to} cannot read what was written since ${new Date(b.copy.at).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. It takes the copy from then.`, ...(b.copy.missing.length === 0 ? ["  Nothing was decided or built since."] : [`  Then ${many(n, "decision")} ${n === 1 ? "is" : "are"} missing, and what was built after ${n === 1 ? "it" : "them"}:`, ...b.copy.missing.flatMap((m) => [`  ${m.factory}`, ...m.decisions.slice(-12).map((d) => `    ${new Date(d.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}  ${d.what}`), ...(m.commits ? [`    ${many(m.commits, "step")} that built something`] : []), ...(m.begun ? [`    ${many(m.begun, "feature")} begun`] : [])])]), "  What is there now is put aside and not deleted. Your code, your knowledge and your notes stay as they are."];
}
export const sourceText = (s: Source): string => `KILN runs from its folder ${short(s.folder)}, ${s.behind === 0 ? "and has everything of the main branch on GitHub" : `${many(s.behind, "commit")} behind the main branch on GitHub`}.`;

export async function updateCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const a = benchArgs(args, { values: ["to", "file", "weekly"], switches: ["yes", "look", "back"] }), wrong = (why: string): number => { console.error(`${why}\n${UPDATE_USAGE}`); return 2; }; if ("error" in a) return wrong(a.error); if (a.words.length > 0) return wrong(`"${a.words[0]}" is no word of this command`);
  const to = a.one("to")?.replace(/^v/, ""), file = a.one("file"), week = a.one("weekly"); if ([a.has("look"), a.has("back"), week !== undefined, to !== undefined || file !== undefined].filter(Boolean).length > 1) return wrong("one of these at a time"); if (to !== undefined && !VERSION.test(to)) return wrong(`"${to}" is no version of KILN, such as 0.1.2`); if (week !== undefined && week !== "on" && week !== "off") return wrong("--weekly is on or off");
  const says: Record<string, string> = { checking: `${file === undefined ? "Fetched, and it" : "It"} is what was published  ✓` }, d: Doing = { step: (s) => { if (says[s]) console.log(says[s]); } };
  const sure = async (question: string): Promise<boolean> => { if (a.has("yes")) return true; const x = await asker.ask(`${question} [y/N] `); if (x === null) console.error("Nobody can be asked here, so nothing was changed. --yes does it."); else if (!/^y(es)?$/i.test(x.trim())) console.log("Nothing was changed."); return x !== null && /^y(es)?$/i.test(x.trim()); };
  const runs = (v: string, gates: number, back = false): void => console.log(`KILN ${v} runs${back ? " again" : ""}.${gates > 0 ? ` ${many(gates, "gate")} ${gates === 1 ? "waits" : "wait"} as before.` : ""}`);
  try {
    if (!release().installed) {
      if (to !== undefined || file !== undefined || a.has("back") || week !== undefined) { console.error("This KILN runs from its source folder. It takes the newest commits of the main branch and has no versions beside each other: kiln update"); return 1; }
      const s = await lookAtSource(), no = againstSource(s); console.log(sourceText(s)); if (s.behind === 0) return 0; if (no) { console.error(dot(no)); return 1; } if (a.has("look")) return 0; if (!(await sure("Take them?"))) return 1;
      const r = await updateSource(s); console.log(`KILN is at ${r.commit} now${r.parts ? ", with the parts of others that belong to it" : ""}. What runs has to be started again.`); return 0;
    }
    if (week !== undefined) { await setLook(week === "on" ? "weekly" : "never"); console.log(week === "on" ? "KILN asks GitHub once a week whether there is a newer version, and shows it in Health. It installs nothing by itself." : "KILN looks for a newer version only when you ask."); return 0; }
    if (a.has("back")) { const b = await backPlan(); console.log(backText(b).join("\n")); if (!(await sure(`Go back to ${b.to}?`))) return 1; const r = await goBack(b, d); runs(b.to, r.gates, true); if (r.aside) console.log(`What was there is in ${short(r.aside)}.`); return 0; }
    const p = await look(to ?? (file === undefined ? null : /kiln-([\w.-]+)\.tgz$/.exec(file)?.[1] ?? null)), c = compare(p.offer.version, p.now);
    if (c === 0) { console.log(`${p.withdrawn ? `${p.now} was withdrawn. ${dot(p.withdrawn)} There is no newer one yet.` : `KILN ${p.now} is ${to === undefined && file === undefined ? "the newest" : "what you have"}.`}`); return 0; }
    if (c < 0 && to === undefined && file === undefined) { console.log(`KILN ${p.now} is newer than ${p.offer.version}, the newest one on GitHub.`); return 0; } if (c < 0) { console.error(`KILN ${p.offer.version} is older than what you have. kiln update --back goes to the version before.`); return 1; }
    console.log(planText(p).join("\n")); if (p.against) { console.error(dot(p.against)); return 1; } if (a.has("look")) return 0; if (p.bad && to === undefined) { console.error("It is not taken."); return 1; }
    if (file !== undefined && (!existsSync(file) || createHash("sha256").update(readFileSync(file)).digest("hex") !== p.offer.package.sha256)) { console.error(existsSync(file) ? `The file is not the one that was published. Nothing was changed. You still have ${p.now}.` : `There is no file ${file}.`); return 1; }
    if (!(await sure(file === undefined ? `Fetch ${mb(p.offer.package.bytes)} from github.com and update?` : "Update?"))) return 1; const r = await update(p, d, file === undefined ? {} : { file }); runs(p.offer.version, r.gates); return 0;
  } catch (e) { if (e instanceof NoRelease && e.why === "silent") { console.error("GitHub could not be reached, so KILN does not know whether there is a newer version. Everything works as before."); return 1; } if (e instanceof NotUpdated || e instanceof NoRelease) { console.error(dot(cap(e.message))); return 1; } throw e; }
}
