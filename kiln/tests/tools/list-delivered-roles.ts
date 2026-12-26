// r63 T045: after a change to a file in `kiln.config/agents` and to its version, this adds it to the list of what KILN has delivered. Nothing is taken off the list: older projects have those files.
// Run from kiln/: node tests/tools/list-delivered-roles.ts
import { readFileSync, writeFileSync } from "node:fs";
import { digestOfRole, shippedRole, shippedRoles, versionIn } from "#server/setup/roles.ts";

const at = new URL("../../packages/server/src/setup/delivered-roles.json", import.meta.url), list = JSON.parse(readFileSync(at, "utf8")) as Record<string, [number, string][]>;
for (const role of shippedRoles()) { const text = shippedRole(role), entry: [number, string] = [versionIn(text), digestOfRole(text)], all = (list[role] ??= []); if (all.at(-1)?.[0] !== entry[0] || all.at(-1)?.[1] !== entry[1]) { all.push(entry); console.log(`${role} ${entry[0]}`); } }
writeFileSync(at, `{\n${Object.keys(list).sort().map((r) => `  ${JSON.stringify(r)}: ${JSON.stringify(list[r])}`).join(",\n")}\n}\n`);
