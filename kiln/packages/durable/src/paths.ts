// r25 (research.md R3): the workshop supervisor's own store path — shared by `host` and `workshop` (neither
// imports the other; both already import `durable`, so this is the natural common home), the SAME relative
// `import.meta.url` pattern `factory.ts`'s own `DEFAULT_CONFIG_DIR`/`DEFAULT_VAULT_PATH` already use.
export const DEFAULT_HOST_STORE_PATH = new URL("../../../../kiln.host/", import.meta.url).pathname;
