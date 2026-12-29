// From the rehearsal of 2026-12-29 (design g01f): a feature begins from the main branch, and setup leaves Spec Kit and the constitution on the factory's own branch. Here a person puts them on main, on the page of the Roadmap gate or in the terminal, by the same functions.
import { requireDecider } from "#server/setup/approver.ts";
import * as copiesPort from "#server/copies-port.ts";
import { factoryHome } from "./factory-home.ts";
import { HOME, latestVersion } from "./foundation-service.ts";
import { named, plain } from "./team-words.ts";
import { recordOf } from "./which-record.ts";

type Kind = keyof typeof HOME;
const CALLED: Record<Kind, string> = { constitution: "the constitution", charter: "the experience charter", "design-system": "the design system" };
export interface OnMain { name: string; branch: string; files: { path: string; isNew: boolean }[]; kept: string[]; /** Something of Spec Kit itself is among them. */ kit: boolean; /** The approved documents among them, by name. */ documents: string[]; seen: string }
const approvedIn = async (store: string): Promise<Kind[]> => { const out: Kind[] = []; for (const k of Object.keys(HOME) as Kind[]) if ((await latestVersion(store, k)) !== undefined) out.push(k); return out; };
/** Null: main has all of it, or the factory works on main itself, where only the person commits. */
export async function notOnMain(o: { repo: string; store: string }): Promise<OnMain | null> {
  const kinds = await approvedIn(o.store), x = await copiesPort.lookToMain(o.repo, kinds.map((k) => HOME[k])).catch(() => null); if (!x || x.files.length === 0 || x.branch === null || x.branch === x.name) return null;
  const documents = kinds.filter((k) => x.files.some((f) => f.path === HOME[k])); return { name: x.name, branch: x.branch, files: x.files, kept: x.kept, kit: x.files.length > documents.length, documents: documents.map((k) => CALLED[k]), seen: x.seen };
}
export const listOf = (x: Pick<OnMain, "kit" | "documents">): string => { const all = [...(x.kit ? ["Spec Kit"] : []), ...x.documents]; return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`; };
/** One commit on main. It throws in words. */
export async function putOnMain(o: { repo: string; store: string; configDir: string; by: string; seen: string }): Promise<{ commit: string; name: string; files: number }> {
  const who = requireDecider(o.configDir, o.by); if (!who.ok) throw new copiesPort.CopyError("only somebody who may decide in this workshop puts this on the main branch");
  const x = await notOnMain(o); if (!x) throw new copiesPort.CopyError("the main branch has all of it already"); const what = listOf(x);
  return copiesPort.bringToMain(o.repo, (await approvedIn(o.store)).map((k) => HOME[k]), { seen: o.seen, subject: what.charAt(0).toUpperCase() + what.slice(1), body: `Set up by KILN on the branch ${x.branch}, and put on ${x.name} because every feature begins from there.` });
}

export const TO_MAIN_USAGE = `usage: kiln factory spec-kit [--in <factory>|--store <dir>]                     what setup made and the main branch does not have yet
       kiln factory spec-kit --to-main [--yes]                                   puts it there, as one commit. Nothing is sent to a code host`;
export async function specKitCommand(args: string[], o: { ask?: ((q: string) => Promise<string | null>) | null } = {}): Promise<number> {
  const f: Record<string, string> = {}, on = new Set<string>(); for (let i = 0; i < args.length; i++) { const n = args[i]!.replace(/^--/, ""); if (["to-main", "yes"].includes(n)) on.add(n); else if (["in", "store", "host-dir", "config-dir"].includes(n) && args[i + 1] !== undefined) f[n] = args[++i]!; else { console.error(`${named(args[i]!, 60)} is not an option of this command\n${TO_MAIN_USAGE}`); return 2; } }
  const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  const home = factoryHome(of.store); if (!home) { console.error("this factory works in the project's own folder. Commit Spec Kit there yourself"); return 1; }
  const at = { repo: home.repo, store: of.store }, x = await notOnMain(at); if (!x) { console.log("The main branch has all that setup made."); return 0; }
  const count = `${x.files.length} file${x.files.length === 1 ? "" : "s"}`; console.log(plain([`Not on ${x.name} yet: ${listOf(x)}, ${count}:`, ...x.files.map((y) => `  ${y.isNew ? "new    " : "changed"} ${y.path}`), ...(x.kept.length > 0 ? [`${x.name} has another text of these, and they stay as they are there:`, ...x.kept.map((p) => `  ${p}`)] : [])].join("\n")));
  if (!on.has("to-main")) { console.log(`\nA feature begins from ${x.name}, so its copy would not have them. To put them there: kiln factory spec-kit --to-main`); return 0; }
  if (!on.has("yes")) {
    const { createInterface } = await import("node:readline/promises"), ask = o.ask !== undefined ? o.ask : process.stdin.isTTY ? async (q: string): Promise<string | null> => { const r = createInterface({ input: process.stdin, output: process.stdout }); try { return await r.question(q); } finally { r.close(); } } : null;
    const a = await ask?.(`KILN makes one commit on ${x.name} of this project. Nothing is sent to a code host. Do it? [y/N] `); if (a === undefined || a === null) { console.error("nobody can be asked here. --yes says that you have read it"); return 2; } if (!/^y(es)?$/i.test(a.trim())) { console.log("Nothing was changed."); return 1; }
  }
  try { const r = await putOnMain({ ...at, configDir: home.configDir, by: of.me, seen: x.seen }); console.log(`Done: commit ${r.commit.slice(0, 8)} on ${r.name}. Nothing was sent to a code host.`); return 0; } catch (e) { if (e instanceof copiesPort.CopyError) { console.error(plain(e.message)); return 1; } throw e; }
}
