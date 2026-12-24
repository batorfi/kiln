// r59 T019 (FR-009, FR-019, FR-024, research.md R19): from ideas to prose — one section at a time, because small models have little room, and the opening last, when there is something to open.
import { inWords, IN_ONE_SENTENCE, OPEN_QUESTIONS, parseBlocks, SOURCES } from "#knowledge/concepts/blocks.ts";
import { sectionsOf } from "#knowledge/concepts/outline.ts";
import { originText } from "#knowledge/concepts/page.ts";
import type { OpenDraft } from "./draft.ts";
import type { Idea } from "./ideas.ts";

export interface WriteUpTurn { task: "write-up"; /** The section; "" is the opening. */ section: string }
/** r60: a picture stays where it is; only its sentence is told, among the rest. */
const live = (o: OpenDraft): Idea[] => { const pictures = new Set(parseBlocks(o.text).blocks.filter((b) => b.picture).map((b) => b.id)); return o.ideas.filter((i) => !i.removed && !pictures.has(i.id)); };

/** What to write, in this order. One section when it is named. */
export function sectionsToWrite(o: OpenDraft, named?: string): WriteUpTurn[] {
  const sections = [...new Set(live(o).map((i) => i.section))].filter((s) => s !== "" && !(o.draft.part === "prd" && !/^goals$/i.test(s))); // requirements are a list, not prose
  if (named !== undefined) {
    const at = /^(opening|beginning)$/i.test(named) ? "" : sections.find((s) => s.toLowerCase() === named.toLowerCase());
    if (at === undefined) throw new Error(`there is no section "${named}" with ideas in it. There ${sections.length === 1 ? "is" : "are"}: ${sections.map((s) => `"${s}"`).join(", ") || "none yet"}`);
    return [{ task: "write-up", section: at }];
  }
  return [...sections, ""].map((section) => ({ task: "write-up", section }));
}

/** Small models set the ideas one after another unless they are shown the difference. From another product, so that nothing of it is copied. */
const EXAMPLE = `How ideas become a text, from another product:
(This one describes how something works, so it has an example.)
Ideas: i1: Readers can return a book at any branch. / i2: A book returned elsewhere counts as returned at once. / i3: It may take three days to travel home.
Not like this, which only sets them side by side: "Readers can return a book at any branch. It counts as returned at once. It may take three days to travel home."
Like this: "Readers can return a book at whichever branch is closest. For the reader the matter ends there: the book counts as returned the moment it is handed in, even though it may take three days to travel back to its own shelf. Marta, who borrowed a book near her office and returns it near her home, owes nothing for those three days."`;
const idea = (i: Idea): string => `${i.id}: ${i.text.replace(/\s+/g, " ")}  (${i.origins.map(originText).join("; ")}${i.assumption ? "; an assumption" : ""})`;
const firstSentence = (s: string): string => /^.*?[.!?](?=\s|$)/.exec(s.replace(/\s+/g, " "))?.[0] ?? s.slice(0, 160);
/** The task for one section: its ideas in full, the others as their headings and first sentences. */
export function writeUpTask(o: OpenDraft, turn: WriteUpTurn, room: number, said: string[] = []): string {
  const mine = live(o).filter((i) => i.section === turn.section);
  const others = [...Map.groupBy(parseBlocks(o.text).blocks.filter((b) => b.section !== turn.section && ![OPEN_QUESTIONS, SOURCES].includes(b.section)), (b) => b.section)];
  const outline = { sections: sectionsOf([o.draft.part, ...o.draft.also]).map((x) => x.name) };
  const arrange = turn.section === "" && others.length === 0 && mine.length > 2;
  const whole = turn.section === "" || others.reduce((n, [, bs]) => n + bs.reduce((m, b) => m + inWords(b).length, 0), 0) < room / 2; // what is said elsewhere can only be left out by a model that sees it
  // a section just written up, though not accepted yet, is what the page will say: without it, each section of one run would tell the same story again
  const proposed = new Map(o.suggestions.filter((s) => s.op === "compose" && (s.section ?? "") !== turn.section).map((s) => [(s.section ?? "").toLowerCase(), s.paragraphs.map((p) => `${p.text}${p.ideas.length > 0 ? ` (carries ${p.ideas.join(", ")})` : ""}`).join(" / ")]));
  const rest = others.map(([name, bs]) => `${name || "The opening"}: ${proposed.get(name.toLowerCase()) ?? bs.map((b) => `${b.id ?? ""} ${whole ? inWords(b).replace(/\s+/g, " ") : firstSentence(inWords(b))}`.trim()).join(" / ")}`).join("\n").slice(0, Math.max(400, Math.floor(room / 2)));
  // sections that do not exist yet, for ideas that stand before the first heading and are not the opening's
  const missing = arrange || turn.section !== "" ? [] : outline.sections.filter((s) => s !== "How it connects" && !others.some(([name]) => name.toLowerCase() === s.toLowerCase()));
  const words = said.length > 0 ? [...said].reverse().join("\n").slice(0, Math.floor(room / 6)) : "";
  const form = (section: string): string => `{"op": "compose", "section": ${JSON.stringify(section)}, "paragraphs": [{"text": "one paragraph", "ideas": ["i1", "i2"]}], "reason": "what you changed in the order or the wording"}`;
  return [
    arrange
      ? `Write these ideas up as finished text. Give one "compose" for each section that has something to say, in this order: ${outline.sections.map((s) => `"${s}"`).join(", ")}. Give one more with the section "" for the opening paragraph, which gives the whole idea before the first heading.`
      : turn.section === ""
        ? `Write the opening: one paragraph of at most four sentences that gives a reader the whole idea before anything else. The details and examples stand below: leave them there. Say who it is for, what they can do and what the product promises them, resting on the whole page below. Name in "ideas" those it rests on, from the sections below too.${missing.length > 0 ? ` The page has no section ${missing.map((s) => `"${s}"`).join(", ")} yet. If an idea of the opening belongs in one of these, give one more "compose" for it. Write no other section: the rest is done.` : ""}` + ` Then give the whole concept in one sentence, as the "add" shown below: other pages show it beside the name, so it always has to be there.`
        : `Write the section "${turn.section}" up as finished text: connected paragraphs a reader can follow who was not in the conversation.`,
    `The ideas${turn.section ? ` of this section` : ""}:\n${mine.map(idea).join("\n") || "(none of its own yet)"}`,
    ...(words ? [`What the person said while working on it. Use it for the reasons behind these ideas, not to add new ones:\n<said>\n${words.replaceAll("</said", "<\\/said")}\n</said>`] : []),
    ...(rest ? [`The rest of the page${turn.section === "" ? "" : ". Each thing is said once on a page: leave out what stands here, and build on it instead"}:\n${rest}`] : []),
    [
      `Rules: say everything these ideas say, with their limits and doubts, and nothing they do not say: give no reason ("because", "therefore") that no idea gives. Keep a person's own good sentences. Under "ideas" name every idea a paragraph carries. ${/how it works/i.test(turn.section) || arrange ? "One short example with a named person, in the section on how it works, may show the behaviour; keep to a name the page already uses." : "Give no example and invent no person here: examples belong to the section on how it works."}`,
      "If an idea does not belong in this section, leave it out and tell the person which section it belongs in.",
      "Several ideas can go into one paragraph. Do not put a heading or an id into the text. An assumption is still called one.",
    ].join(" "),
    EXAMPLE,
    `Answer with one JSON object and nothing else:\n{"say": "one or two sentences to the person: what you did, and what the section still lacks", "proposals": [${arrange ? `${form(outline.sections[0] ?? "")}, ${form("")}` : form(turn.section)}${turn.section === "" ? `, {"op": "add", "section": ${JSON.stringify(IN_ONE_SENTENCE)}, "text": "the whole concept in one sentence", "reason": ""}` : ""}]}`,
  ].join("\n\n");
}
