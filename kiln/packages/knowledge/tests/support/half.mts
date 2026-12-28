// A writer that is killed: base, its name. It says "in" when its turn begins, and "done" at the end of it.
import { nameInIndex } from "#knowledge/index-lines.ts";
import { commitUnitWork, inTurn, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
const [, , vault, me] = process.argv as string[], page = `pages/${me}.md`;
await inTurn(vault, async () => {
  process.stdout.write("in\n");
  await writeVaultFile(vault, page, `# ${me}\n`);
  await writeVaultFile(vault, "pages/common.md", `${await readVaultFile(vault, "pages/common.md")}- ${me}\n`);
  await nameInIndex(vault, page);
  await commitUnitWork(vault, me, [page, "pages/common.md", "index.md"], `page ${me}`);
});
process.stdout.write("done\n"); setInterval(() => {}, 1000);
