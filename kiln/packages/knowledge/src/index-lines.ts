// The list of all pages, `index.md`. KILN keeps it: a keeper finds out from it what is there already, and did not add its own pages to it.
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { inTurn, readVaultFile, writeVaultFile } from "./vault.ts";

/** Adds a line for the page, if none names it. A page that may not leave this machine is there by its name alone. */
export const nameInIndex = (vaultPath: string, page: string): Promise<void> => inTurn(vaultPath, async () => {
  const name = page.replace(/^pages\//, "").replace(/\.md$/, ""), index = (await readVaultFile(vaultPath, "index.md")) ?? "# Index\n", text = await readVaultFile(vaultPath, page);
  if (text === undefined || index.includes(`[[${name}]]`) || index.includes(`[[${name}|`) || index.includes(`(${page})`) || index.includes(`(${name}.md)`)) return;
  const title = isMarkedRestricted(text) ? name : /^# (.*)$/m.exec(text)?.[1]?.trim() || name;
  await writeVaultFile(vaultPath, "index.md", `${index.replace(/\n*$/, "\n")}${/\n[-*] [^\n]*\n*$/.test(index) ? "" : "\n"}- [[${name}]]: ${title}\n`);
});
