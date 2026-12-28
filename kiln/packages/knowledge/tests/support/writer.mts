// Another process that writes pages, for the tests of a turn: base, its name, how many.
import { ensureVault, commitUnitWork, inTurn, writeVaultFile } from "#knowledge/vault.ts";
import { nameInIndex } from "#knowledge/index-lines.ts";
const [, , vault, me, n] = process.argv as string[];
await ensureVault(vault);
const bad: string[] = [];
await Promise.all(Array.from({ length: Number(n) }, async (_, i) => {
  const page = `pages/${me}-${i}.md`;
  try { await inTurn(vault, async () => { await writeVaultFile(vault, page, `# ${me} ${i}\n`); await nameInIndex(vault, page); await commitUnitWork(vault, `${me}-${i}`, [page, "index.md"], `page ${me}-${i}`); }); } catch (e) { bad.push(String((e as Error).message).slice(0, 200)); }
}));
console.log(JSON.stringify(bad));
