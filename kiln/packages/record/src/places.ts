// r32 T001 (FR-008 to FR-010, research R1): where things lie. The one place that knows it; everything else takes it from here, and a test holds that.
// From its source folder KILN keeps everything beside itself, as it always did. Installed, the program is only read, and what is the person's lies in one folder of theirs.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve, sep } from "node:path";
import { listIn, PROGRAM, versionsAt } from "./release.ts";

export interface Places {
  /** The one folder of the person. Null: from source there is none. */ home: string | null;
  settings: string; host: string; factoryPages: string; workshopPages: string; code: string;
  /** What KILN brings with it. Only read, and always in the program. */ delivered: string;
}
export interface From { program: string; env: Record<string, string | undefined>; userHome: string; cwd: string }
/** The file beside the versions that names the person's folder, if it is not `~/kiln`. */
export const HOME_FILE = "home";
const folder = (p: string): string => (p.endsWith(sep) ? p : p + sep);

/** The person's folder of an installed KILN: the variable, else what was chosen in setup, else `~/kiln`. */
export function homeOf(f: Pick<From, "program" | "env" | "userHome">): string {
  const said = f.env.KILN_HOME; if (said) { if (!isAbsolute(said)) throw new Error("KILN_HOME has to name a folder from the top, for example /Users/you/kiln"); return resolve(said); }
  let chosen = ""; try { chosen = readFileSync(join(versionsAt(f.program), HOME_FILE), "utf8").trim(); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
  if (chosen !== "" && !isAbsolute(chosen)) throw new Error(`${join(versionsAt(f.program), HOME_FILE)} has to name a folder from the top`);
  return chosen === "" ? join(f.userHome, "kiln") : resolve(chosen);
}
export function placesOf(f: From): Places {
  const delivered = folder(join(f.program, "kiln.config"));
  if (listIn(f.program) === null) return { home: null, settings: delivered, host: folder(join(f.program, "kiln.host")), factoryPages: folder(join(f.program, "knowledge", "factory")), workshopPages: folder(join(f.program, "knowledge", "workshop")), code: folder(f.program), delivered };
  const home = homeOf(f), at = (...p: string[]): string => folder(join(home, ...p));
  return { home, settings: folder(home), host: at("host"), factoryPages: at("knowledge", "factory"), workshopPages: at("workshop", "wiki"), code: folder(f.cwd), delivered }; // the workshop's pages are where setup puts them
}
export const PLACES: Places = placesOf({ program: PROGRAM, env: process.env, userHome: homedir(), cwd: process.cwd() });
export const DEFAULT_CONFIG_DIR = PLACES.settings, DEFAULT_HOST_STORE_PATH = PLACES.host, DEFAULT_FACTORY_VAULT_PATH = PLACES.factoryPages, DEFAULT_WORKSHOP_VAULT_PATH = PLACES.workshopPages, DEFAULT_CODE_ROOT = PLACES.code, DELIVERED = PLACES.delivered;
