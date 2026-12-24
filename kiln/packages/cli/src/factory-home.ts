// Where a factory's own things are. A factory that `kiln init` made keeps them together, in `<settings>/factories/<id>/`: store, wiki and worktree, whatever repository it is for. From its store alone all the rest follows.
// Before (found 2026-12-24) the owner took the folder above the settings for the product's code, and KILN's own knowledge base for the factory's: right only where the settings are inside the product's repository.
import { existsSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

export interface FactoryHome { factoryId: string; configDir: string; repo: string; vault: string; workshopVault: string }
/** Undefined: a factory that `kiln init` did not make. Its settings are in the product's own repository, or its commands name the folders. */
export function factoryHome(store: string): FactoryHome | undefined {
  const at = resolve(store), folder = dirname(at), factories = dirname(folder), configDir = dirname(factories);
  if (basename(at) !== "store" || basename(factories) !== "factories" || !existsSync(join(configDir, "workshop", "workshop.sqlite"))) return undefined;
  const repo = join(folder, "worktree");
  if (!existsSync(repo)) throw new Error(`the factory's own copy of the product's code is gone: ${repo}. Nothing was started, because KILN would read another folder in its place`);
  return { factoryId: basename(folder), configDir, repo, vault: join(folder, "wiki"), workshopVault: join(configDir, "workshop", "wiki") };
}
/** The knowledge base of a factory that `kiln init` made is its own, and the same for every command: naming another one here is a mistake, not a choice. Without either, KILN's own. */
export function vaultOf(home: FactoryHome | undefined, named: string | undefined, otherwise: string): string {
  if (home && named !== undefined && resolve(named) !== home.vault) throw new Error(`this factory's knowledge base is ${home.vault}, and --vault-path names ${resolve(named)}: leave the option out`);
  return home?.vault ?? (named === undefined ? otherwise : resolve(named));
}
/** The product's code: the factory's own worktree, or the repository that the settings are in. */
export const codeOf = (store: string, configDir: string): string => factoryHome(store)?.repo ?? dirname(resolve(configDir));
