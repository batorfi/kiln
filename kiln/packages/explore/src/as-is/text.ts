// r60: a model's words as they may stand on a page: one line, nothing that a page would read as structure, no link and no secret.
import { visible } from "#bench/web.ts";
import { withholdSecrets } from "#scan/secrets.ts";

export const modelText = (v: unknown): string => (typeof v !== "string" ? "" : withholdSecrets(visible(v)).text.replace(/\[\[|\]\]/g, "").replace(/<!--|-->/g, "").replace(/\s+/g, " ").replace(/\s\^i\d+\s*$/, "").replace(/^\s*(?:#+|[-*+>|]|\d+[.)])\s+/, "").replace(/^\*Scope:/i, "Scope:").trim());
