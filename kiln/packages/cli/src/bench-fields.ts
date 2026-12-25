// r35 T039 (contracts/bench.md): what the Bench screen may ask for, by the terminal's own names, and with which fields. What is not here cannot be asked.
export type Kind = "text" | "text?" | "yes?" | "number" | "number?" | "list" | "list?";
export type ActFields = Record<string, never>;
const fields = <T extends Record<string, Record<string, Kind>>>(x: T): T => x;
const wishes = { notes: "list?", paths: "list?", web: "list?", noWeb: "yes?" } as const;
export const mayAsk = fields({
  "note add": { text: "text?", web: "text?", code: "text?", item: "text?", name: "text?", /** Of a file, as base64. */ file: "text?" },
  "note edit": { id: "text", text: "text", digest: "text" }, "note delete": { id: "text", digest: "text" }, "note clear": { id: "text" },
  "note promote": { notes: "list", to: "text" }, "note promote --edit": { id: "text", text: "text", digest: "text" }, "note promote --confirm": { id: "text", digest: "text" }, "note promote --cancel": { id: "text" },
  "note suggestions --accept": { id: "text" }, "note suggestions --dismiss": { id: "text" },
  "note ask": { text: "text" }, "note link": { id: "text", candidate: "text?", gate: "text?", off: "yes?" }, "note settings": { remoteKeeper: "yes?", suggestions: "yes?", folder: "text?", focus: "yes?", focusSeen: "yes?" },
  research: { text: "text", ...wishes }, "research plan": { id: "text", ...wishes }, "research confirm": { id: "text", digest: "text" }, "research cancel": { id: "text" }, "research follow-up": { id: "text", text: "text", ...wishes },
  "spike start": { question: "text", judgedBy: "text", minutes: "number?", name: "text?", for: "text?" },
  "spike ask": { id: "text", text: "text", confirmed: "text?" }, "spike steer": { id: "text", text: "text" },
  "spike run": { id: "text", text: "text", times: "number?", limit: "number?", env: "list?" },
  "spike allow": { id: "text", digest: "text", again: "yes?", /** Said once for each spike: the person reads every command. */ read: "yes?" }, "spike refuse": { id: "text", because: "text?" },
  "spike measure": { id: "text", name: "text", value: "text", unit: "text?", from: "text" }, "spike clear": { id: "text" },
  "spike extend": { id: "text", minutes: "number" }, "spike pause": { id: "text" }, "spike resume": { id: "text" }, "spike stop": { id: "text" },
  "spike conclude": { id: "text", answer: "text", noModel: "yes?", /** What is too large for the branch may go with the folder. */ leave: "yes?" }, "spike abandon": { id: "text", because: "text", leave: "yes?" }, "spike forget": { id: "text", confirmed: "text?" },
  "candidate propose": { id: "text?", name: "text", sentence: "text", assumes: "list?", from: "text?", confirmed: "text?" },
  "candidate evidence": { id: "text", page: "text", says: "text?", proves: "list?", confirmed: "text?" },
  "candidate edit": { id: "text", seen: "text", name: "text?", sentence: "text?", assumes: "list?", unproven: "list?", without: "list?", confirmed: "text?" },
  "candidate merge": { id: "text", into: "text", confirmed: "text?" }, "candidate to-roadmap": { id: "text", serves: "list?", confirmed: "text?" },
  "candidate to-team": { id: "text", confirmed: "text?" },
  "team tell": { text: "text" }, "team end": { id: "text" }, "team look": {}, "team share": { id: "text", confirmed: "text?" },
  "spike hand-on": { id: "text", to: "text", outputs: "yes?", /** Lines that were taken for a secret and are none. */ notSecret: "list?", confirmed: "text?" }, "spike take": { id: "text", minutes: "number?" },
  "candidate close": { id: "text", seen: "text", because: "text" }, "candidate reopen": { id: "text", seen: "text", because: "text" },
});
export type ActName = keyof typeof mayAsk;
/** Every field is one that the act has, of its kind; those it needs are there. */
export function faultIn(of: Record<string, Kind>, a: Record<string, unknown>): string | null {
  for (const [k, v] of Object.entries(a)) {
    if (!Object.hasOwn(of, k)) return `does not take "${k.slice(0, 40)}"`;
    const kind = of[k]!.replace("?", "");
    if (kind === "text" ? typeof v !== "string" : kind === "yes" ? typeof v !== "boolean" : kind === "number" ? !Number.isInteger(v) : !Array.isArray(v) || v.length > 100 || !v.every((s) => typeof s === "string")) return `takes "${k}" in another form`;
  }
  const none = Object.entries(of).find(([k, kind]) => !kind.endsWith("?") && (a[k] === undefined || (kind === "text" && k !== "text" && a[k] === "") || (kind === "list" && (a[k] as unknown[]).length === 0)));
  return none ? `needs "${none[0]}"` : null;
}
