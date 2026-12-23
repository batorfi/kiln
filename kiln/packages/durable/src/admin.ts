// `admin.ts` (r17, T033 — research R17): a one-shot, direct writer for a CLI command that commits through
// `runCommand` WITHOUT becoming the store's owner. `openFactory`/`owner-lock.ts`'s exclusive lock is a KILN
// convention layered OVER `openStore` — it is not enforced by `openStore` or the library itself
// (`owner-lock.ts`'s own header: "neither the database nor the library stops a second process from opening
// the store and taking its write lock"). This module calls `openStore` directly, registers zero task kinds
// and never calls `.resume()`, so it never schedules or resumes a task — the same "no owner, reads through a
// bare session" category `library/open.ts`'s `openReader` already occupies for READS (`kiln record show`'s
// own tools), just writable. It coexists with a live `kiln owner` process through SQLite's own busy-timeout
// (the exact mechanism `library/open.ts`'s own header already documents for a second connection "that meets
// the owner mid-commit").
//
// Found during implementation: data-model.md §7 and research.md's R4/R5 describe `model-commands.ts`/
// `config-commands.ts` calling `runCommand(s, ...)` directly, but neither document addressed HOW a bare CLI
// command gets a `Services` object without opening the store as the owner (which `StoreOwned`-refuses while
// `kiln owner` is live — confirmed by reading `owner-lock.ts`'s `acquireLock`: a live pid is never overridden).
// quickstart.md's own US2/US3 steps run `check config --apply`/`check model` against a `--store` that already
// has a live `kiln owner` running in the background, so the intended mechanism cannot be `openFactory`. This
// file is that mechanism, shared by both commands rather than duplicated.
import { openStore } from "./library/open.ts";
import { NO_HOOKS } from "./hooks.ts";
import { Slots } from "./gate/slots.ts";
import { RiskySlots } from "./tasks/risky-slots.ts";
import { Watch } from "./walk/watch.ts";
import { runCommand } from "./commands.ts";
import type { Services } from "./services.ts";
import type { CommandOutcome, JSON, Key } from "./types.ts";
import type { DocName, Tx } from "./store.ts";

/** Same resolution as `factory.ts`'s own `DEFAULT_CONFIG_DIR` — an admin writer never reads `kiln.config/`
 * itself (only `runCommand`), so this is a placeholder default, never actually read through this path. */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

export interface AdminWriter {
  run<T extends JSON>(key: Key, kind: string, request: JSON, effect: (tx: Tx) => Promise<T>, actor?: string): Promise<CommandOutcome<T>>;
  /** r59: one document as it is now. */
  snapshot<T extends object>(name: DocName, key: string): Promise<T | undefined>;
  close(): Promise<void>;
}

/** Opens `dir` as a bare, ownerless writer: no task kinds registered, `.resume()` never called. Safe beside
 * a live `kiln owner` process on the same store (a second SQLite connection, not a second scheduler). */
export async function openAdminWriter(dir: string): Promise<AdminWriter> {
  const store = await openStore({ dir, kinds: [], now: Date.now });
  // r33: an admin writer never does gate0 admission (it only ever runs `model.check`/`config.apply`-style
  // ownerless commands), so its own factory name is never read — "default" purely for Services' own shape.
  const services: Services = { store, hooks: NO_HOOKS, now: Date.now, ready: true, slots: new Slots(), riskySlots: new RiskySlots(), watch: new Watch(), configDir: DEFAULT_CONFIG_DIR, factoryId: "default", storeDir: dir };
  return {
    run: (key, kind, request, effect, actor) => runCommand(services, key, kind, request, effect, actor),
    snapshot: (name, key) => store.snapshot(name, key),
    close: () => store.close(),
  };
}
