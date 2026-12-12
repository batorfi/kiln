// r23 (research.md R6): the factory wiki vault lives at a fixed, conventional path — a self-contained git
// repository, never a config field, never a Durable document. Resolved the SAME way `cli/src/real-workers.ts`'s
// own `DEFAULT_CONFIG_DIR` finds `kiln.config/` — relative to this source file via `import.meta.url`, not the
// process's current working directory. A later row (r37, factories-anywhere) may make this configurable; out
// of scope here (spec.md Assumptions).
export const DEFAULT_FACTORY_VAULT_PATH = new URL("../../../../knowledge/factory/", import.meta.url).pathname;

// r24 (research.md R2): the workshop wiki is a second, separate self-contained git repository, sibling to the
// factory vault — same resolution pattern, same "fixed path, not configurable yet" scope.
export const DEFAULT_WORKSHOP_VAULT_PATH = new URL("../../../../knowledge/workshop/", import.meta.url).pathname;
