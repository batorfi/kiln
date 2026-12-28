// The list of all pages, `index.md`. KILN keeps it: a keeper finds out from it what is there already, and did not add its own pages to it.
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { inTurn, readVaultFile, writeVaultFile } from "./vault.ts";

/** The list with a line for the page, or null when one names it already. A page that may not leave this machine is there by its name alone. */
export function withIndexLine(index: string, page: string, text: string): string | null {
  const name = page.replace(/^pages\//, "").replace(/\.md$/, "");
  if (index.includes(`[[${name}]]`) || index.includes(`[[${name}|`) || index.includes(`(${page})`) || index.includes(`(${name}.md)`)) return null;
  const title = isMarkedRestricted(text) ? name : /^# (.*)$/m.exec(text)?.[1]?.trim() || name;
  return `${index.replace(/\n*$/, "\n")}${/\n[-*] [^\n]*\n*$/.test(index) ? "" : "\n"}- [[${name}]]: ${title}\n`;
}
export const nameInIndex = (vaultPath: string, page: string): Promise<void> => inTurn(vaultPath, async () => {
  const text = await readVaultFile(vaultPath, page), index = text === undefined ? null : withIndexLine((await readVaultFile(vaultPath, "index.md")) ?? "# Index\n", page, text);
  if (index !== null) await writeVaultFile(vaultPath, "index.md", index);
});
