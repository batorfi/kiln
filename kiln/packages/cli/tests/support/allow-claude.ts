// r68: the person has allowed Claude Code to ask about a factory, whose rules let a model elsewhere read it.
import { cpSync, existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { enterFactory, WorkshopStore } from "#server/factory-registry.ts";
import { atClients } from "../../src/agent-service.ts";
import { thingsOf, whereIs } from "../../src/agent-things.ts";

export const OPEN = "profile: hybrid\negress:\n  rules:\n    - { category: source, locality: remote, allow: true }\n    - { category: spec, locality: remote, allow: true }\n    - { category: design, locality: remote, allow: true }\n";
export async function allowClaude(host: string, config: string, store: string, by = "human@anna"): Promise<void> {
  if (!existsSync(config)) cpSync(fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url)), config, { recursive: true });
  let t = (await thingsOf(host, config)).find((x) => x.store === resolve(store)); if (!t) { const s = new WorkshopStore(host); try { enterFactory(host, s, store, "played"); } finally { s.close(); } t = (await thingsOf(host, config)).find((x) => x.store === resolve(store))!; }
  const at = await whereIs(t, host, config); for (const own of new Set([at.own, t.key.slice("factory:".length)])) writeFileSync(join(at.configDir, "factories", `${own}.yaml`), OPEN);
  atClients(host, (s) => s.setClient({ name: "Claude Code", where: "elsewhere", about: [{ key: t.key, place: t.place }], allowedBy: by, allowedAt: Date.now() }));
}
