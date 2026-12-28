// r56 T037 (contracts/knowledge.md): what the Knowledge screen may ask for, and with which fields. What is not here cannot be asked. T062 compares it with the commands of `kiln wiki`.
export type Kind = "text" | "text?" | "yes?" | "list?" | "many";
export type ActFields = Record<string, string>;
const fields = <T extends Record<string, Record<string, Kind>>>(x: T): T => x;
export const mayAsk = fields({
  ask: { text: "text", in: "list?" }, stop: { id: "text" }, forget: { id: "text" },
  draft: { id: "text", in: "text", name: "text" }, file: { id: "text", in: "text", name: "text", digest: "text" },
  settle: { finding: "text" }, link: { finding: "text", digest: "text", to: "text?", remove: "yes?" }, links: { findings: "many" }, unlink: { finding: "text" }, lint: { in: "text" },
  ingest: { in: "text", name: "text", text: "text", focus: "text?", restricted: "yes?", confirmed: "text?" },
  "from-feed": { item: "text", in: "text", name: "text?", restricted: "yes?", confirmed: "text?" },
  keep: { in: "text", name: "text", text: "text", restricted: "yes?" },
  revert: { id: "text", digest: "text" }, maturity: { in: "text", name: "text", to: "text", against: "text?" }, propose: { learning: "text" },
  // r64: a relation is named with the digest that was shown, `<key> <digest>`
  "accept-links": { in: "text", relations: "many" }, "turn-down-links": { in: "text", relations: "many" }, "bring-back-links": { in: "text", relations: "many" }, "remove-links": { in: "text", relations: "many" }, "undo-links": { in: "text", decision: "text" },
  "look-for-links": { in: "text", model: "text", most: "text", all: "yes?" }, "stop-look": { in: "text", look: "text" }, "go-on-look": { in: "text", look: "text", model: "text?", most: "text?" }, "leave-look": { in: "text", look: "text" }, "look-again": { id: "text" },
  "for-zed": { in: "text", digest: "text" }, // r44
  preview: { text: "text" }, save: { in: "text", name: "text", text: "text", digest: "text?", restricted: "yes?" },
});
