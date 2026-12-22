// `packages/record/src/config/frontmatter.ts` (r29): one `key: value` scalar out of a document's front matter
// (between its first two `---` lines). Not a YAML parser — only the charter's and design system's `version:`
// is ever needed — shared by `durable`'s yardstick helper and `cli`'s charter port (both may import `record`).
export function frontmatterField(text: string, key: string): string | undefined {
  const end = text.indexOf("\n---", 4);
  const block = text.startsWith("---") && end !== -1 ? text.slice(0, end) : "";
  const line = block.split("\n").find((l) => l.trim().startsWith(`${key}:`));
  if (!line) return undefined;
  // strips a trailing `# comment` and surrounding whitespace
  return line.slice(line.indexOf(":") + 1).split("#")[0].trim() || undefined;
}
