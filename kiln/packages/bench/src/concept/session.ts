// r59 T018 (FR-010–FR-018, research.md R1, R12): one message to the concept-maker is one private session. Each is built afresh from the draft, the names of the other concepts and the conversation, to fit
// a small model's context; the reply becomes a message and open suggestions, once, however often the step is done.
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { OUTLINE, sectionsOf } from "#knowledge/concepts/outline.ts";
import { MAKER } from "#knowledge/concepts/page.ts";
import { runsElsewhere } from "#workers/conversation.ts";
import type { ModelChoice } from "../promote.ts";
import { CHARS_PER_TOKEN, SHARE } from "../research.ts";
import type { SessionHandler } from "../session-task.ts";
import type { ConceptMessage, Session } from "../store.ts";
import { readDraft, type Author, type OpenDraft } from "./draft.ts";
import { asTalk, parseReply } from "./reply.ts";
import { saidBefore } from "./said.ts";
import { writeUpTask, type WriteUpTurn } from "./write-up.ts";

export type Turn = { task: "talk" } | WriteUpTurn;
/** Another page of the set, as the concept-maker hears of it. */
export interface OtherConcept { name: string; title: string; sentence: string; /** Its approved text: requirements are drawn from it. */ text?: string }
export interface ConceptDeps extends Author {
  model(): ModelChoice;
  /** The model's context, in tokens. */
  contextOf(model: string): number;
  /** The rest of the set, and the names of other knowledge pages a link may use. */
  others(conceptId: string): Promise<{ concepts: OtherConcept[]; names: string[] }>;
  /** r56 (R1): its approved page is restricted. */
  restricted?(conceptId: string): Promise<boolean>;
}
/** Its name is what makes the session stop with `egress-blocked`. */
class StaysHere extends Error { override name = "EgressBlockedError"; }
export async function mayGo(restricted: ((id: string) => Promise<boolean>) | undefined, id: string, model: string): Promise<void> {
  if (runsElsewhere(model) && (await restricted?.(id))) throw new StaysHere(`"${id}" is restricted, and ${model} does not run on this machine`);
}
export const turnOf = (s: Session): Turn & { draftId: string } => {
  if (s.question === null) throw new Error("this conversation was deleted");
  return JSON.parse(s.question) as Turn & { draftId: string };
};

const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);
/** What stands in the material cannot end it, however the mark is written. */
export const guard = (s: string, tag: string): string => s.replace(new RegExp(`<(\\s*/\\s*${tag})`, "gi"), "<\\$1");
/** The draft with its ids. Too long for the model, the sections the person's message does not name are only their headings. */
export function draftFor(o: OpenDraft, about: string, room: number): string {
  if (o.text.length <= room) return o.text;
  const blocks = parseBlocks(o.text);
  const asked = about.toLowerCase();
  const names = ["", ...blocks.sections.map((s) => s.name)];
  const text = new Map(names.map((n) => [n, blocks.blocks.filter((b) => b.section === n).map((b) => `${b.kind === "item" ? "- " : ""}${b.text}${b.id ? ` ^${b.id}` : ""}`).join("\n\n")]));
  const wanted = (n: string): boolean => (n !== "" && asked.includes(n.toLowerCase())) || blocks.blocks.some((b) => b.section === n && b.id !== null && new RegExp(`\\b${b.id}\\b`).test(about));
  let left = room - names.join("").length;
  const whole = new Set<string>();
  for (const n of [...names.filter(wanted), ...names]) { const size = text.get(n)!.length; if (!whole.has(n) && size <= left) { whole.add(n); left -= size; } }
  return `# ${blocks.title}\n\n${names.map((n) => `${n ? `## ${n}\n\n` : ""}${whole.has(n) ? text.get(n) : `(not shown here for lack of room: ${blocks.blocks.filter((b) => b.section === n).length} statements. Ask the person to name this section if you need it)`}`).join("\n\n")}`;
}
/** The newest messages whole, as many as fit; older ones as one line. */
export function conversationFor(messages: ConceptMessage[], room: number): string {
  let left = room;
  const out: string[] = [];
  for (const m of [...messages].reverse()) {
    const who = m.from === "person" ? "Person" : "You";
    const full = `${who}: ${m.text}${m.detail.question ? `\n(you asked: ${m.detail.question.text})` : ""}`;
    const text = out.length === 0 || full.length <= left ? full : cut(full.replace(/\s+/g, " "), 120);
    if (out.length > 0 && text.length > left) break;
    out.unshift(text);
    left -= text.length;
  }
  return out.join("\n\n");
}

/** The concept-maker's file has rules for each of its four tasks: the first line of a message says which it is. */
export const taskLine = (task: "conversation" | "write-up" | "second opinion"): string => `Task: ${task}`;
/** FR-040, FR-041 */
const REQUIREMENTS = `Under "Requirements" each proposal is exactly one requirement in this form: **AREA** (Must) What the product does, in one sentence somebody can check. → [[concept-it-comes-from]]
AREA is a short name in capitals, such as CAP or SYNC; the same area keeps its name. Never write a number: the product gives it. The priority is Must, Should, Could or Won't. Draw requirements only from the approved concepts below and from what the person says, and link the concept. Under "Goals" every goal links [[vision]] or [[product-brief]].`;
/** FR-062: a size is proposed; the person decides. */
const SIZE = `This is the first page of a new product. Once its purpose is clear, and only once, say in "say" how large a concept set you would make and why: for something small, the vision and the brief on one page and a short PRD; for more, a page each and one concept for every area with behaviour of its own. The person decides.`;
function approvedText(concepts: OtherConcept[], room: number): string[] {
  const from = concepts.filter((c) => c.text);
  if (from.length === 0) return [];
  const each = Math.floor(room / from.length);
  return [`The approved concepts:\n${from.map((c) => `<concept name="${c.name}">\n${guard(cut(c.text!, each), "concept")}\n</concept>`).join("\n")}`];
}

const FORM = `Answer with one JSON object and nothing else. Leave out what you do not need:
{"say": "what you tell the person", "question": {"text": "one question", "why": "why the answer matters"},
 "proposals": [{"op": "add", "section": "Principles", "text": "one idea in complete sentences", "reason": "…", "assumption": false},
  {"op": "change", "idea": "i4", "text": "the new wording", "reason": "…"}, {"op": "remove", "idea": "i9", "reason": "…"},
  {"op": "picture", "kind": "system", "section": "How it works", "source": "flowchart TB\\n  a[\"Capture\"] --> b[\"Sync\"]", "sentence": "the same in one sentence", "reason": "…"}],
 "open": ["what is still undecided"], "tooDeep": "what belongs in a note for later instead"}
First an "add" for each thing the person has said that the draft does not say yet, in their own words, with the names and numbers; then an idea of your own only where the page has a gap: often none, three at most, and never a feature that it could also have. Requirements have no such limit. The draft changes only when the person accepts a proposal. An open question that should stand on the page is an "add" with the section "Open questions".`;
/** r60 (FR-040, FR-046): only when the person speaks of one, or the draft has one: it takes room that a small model needs. */
const PICTURES = `Pictures. Give one only when the person asks for it. It is text that KILN draws; you make no image. Name the building blocks as the pages and the vocabulary name them. To change a picture, give its id as "idea" and the whole new source. The kinds and their sources:
"system", how parts relate: flowchart TB, then lines such as  a["Capture"] --> b[("Kept on the phone")]  and  b -->|when online| c["Sync"]. Shapes: ["box"], ("round"), {"decision"}, [("store")].
"flow", who does what in turn: sequenceDiagram, then  participant P as Phone  and  P->>O: Send the note  and  Note over P: No signal.
"mockup", what a screen could be like: an outline, two spaces for each step inwards:
screen: Record a defect
  field: What is wrong?
  row:
    button: Save
    button: Add a photo
In a screen: heading, text, field, choice, button, picture, list (with item), row. Four screens at most.
"infographic", the idea on one page:
title: An inspection never waits
point: Record anywhere
  text: Basements have no signal.
steps: How a note travels
  step: The phone keeps it
Nothing else can be drawn: no styles, groups, links, addresses or HTML.`;
const WANTS_PICTURE = /\b(?:pictures?|draw(?:n|ing)?s?|diagrams?|charts?|sketch(?:es)?|visuals?|visuali[sz]\w*|mock-?\s?ups?|wireframes?|storyboards?|infographics?|illustrat\w*|flows?|screens?|show me)\b/i;

export function conceptHandler(d: ConceptDeps): SessionHandler {
  return {
    async prepare(session, progress) {
      const turn = turnOf(session);
      const { model } = d.model();
      const o = readDraft(d, turn.draftId);
      await mayGo(d.restricted, o.draft.name, model);
      const { concepts } = await d.others(o.draft.name);
      const outlines = [o.draft.part, ...o.draft.also].map((p) => OUTLINE[p]);
      const outline = { title: outlines.map((x) => x.title.toLowerCase()).join(" and "), answers: outlines.map((x) => x.answers).join("; "), sections: sectionsOf([o.draft.part, ...o.draft.also]).map((x) => x.name) };
      const room = Math.floor(d.contextOf(model) * CHARS_PER_TOKEN * SHARE);
      const names = concepts.map((c) => `- [[${c.name}]] ${c.title}: ${cut(c.sentence, 160)}`).join("\n");
      const messages = d.store.conceptMessages(o.draft.id);
      const now = messages.findLast((m) => m.from === "person")?.text ?? "";
      const head = [
        taskLine(turn.task === "write-up" ? "write-up" : "conversation"),
        `You are working with one person on ${o.draft.part === "doc" ? `the concept "${o.draft.name}"` : `the ${outline.title} of their product`}. This page answers: ${outline.answers}. Its sections: ${outline.sections.join(", ")}, Open questions.`,
        ...(o.draft.part === "prd" ? [REQUIREMENTS, ...approvedText(concepts, Math.floor(room / 3))] : []),
        ...(o.draft.part === "vision" && concepts.length === 0 ? [SIZE] : []),
        `The other pages of the concept set, which you can link to:\n${names ? cut(names, Math.floor(room / 5)) : "(none yet)"}`,
      ];
      const again = progress.answers > 0 ? ["Your last answer was not in the agreed form. Answer again: only the JSON object, with nothing before or after it."] : [];
      if (turn.task === "write-up") return { role: MAKER, model, brief: [...head, writeUpTask(o, turn, room, messages.filter((m) => m.from === "person" && m.text !== "").map((m) => m.text)), ...again].join("\n\n") };
      const waiting = o.suggestions.map((s) => `- ${s.op}${s.ideaId ? ` ${s.ideaId}` : ""}: ${cut((s.text || s.paragraphs.map((p) => p.text).join(" ")).replace(/\s+/g, " "), 140)}`).join("\n");
      return {
        role: MAKER, model,
        brief: [
          ...head, `<draft>\n${guard(draftFor(o, now, Math.floor(room / 2)), "draft")}\n</draft>\nEach statement ends with its id, such as ^i4.`,
          ...(waiting ? [`You suggested these before, and the person has not answered. Do not repeat them:\n${cut(waiting, 1200)}`] : []),
          `<conversation>\n${guard(conversationFor(messages, Math.floor(room / 4)), "conversation")}\n</conversation>\nAnswer the person's last message.`, ...(WANTS_PICTURE.test(now) || /^```(?:mermaid|kiln-)/m.test(o.text) ? [PICTURES] : []), FORM, ...again,
        ].join("\n\n"),
      };
    },
    async finish(session, answer, progress) {
      const turn = turnOf(session);
      const o = readDraft(d, turn.draftId);
      const { concepts, names } = await d.others(o.draft.name);
      const reply = parseReply(answer, { text: o.text, ideas: o.ideas, open: o.suggestions, names: [...concepts.map((c) => c.name), ...names, o.draft.name], ...(turn.task === "write-up" ? { writing: turn.section } : {}) });
      if (!reply && progress.answers === 0) return "again";
      const r = reply ?? asTalk(answer);
      const said = d.store.conceptMessages(o.draft.id).filter((m) => m.from === "person").map((m) => m.text);
      d.store.addReply(o.draft.id, session.id, { text: r.say, detail: r.detail }, r.suggestions.map((s) => (["add", "change"].includes(s.op) && s.citations.length === 0 && saidBefore(s.text, said) ? { ...s, yours: true } : s)));
    },
  };
}
