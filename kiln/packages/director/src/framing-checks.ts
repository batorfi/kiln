// `packages/director/src/framing-checks.ts` (r29, research.md R1, spec FR-002..FR-008): pure, deterministic checks
// over the framing documents a person approves — the product brief, a drafted constitution, an experience
// charter and a design system. A hand-written document and a planner-drafted one pass the SAME checks (the
// spec's "approved by a person, whoever wrote the first draft" principle); a document with a fault is refused
// BEFORE approval, never silently fixed. No I/O, no model.

export const BRIEF_HEADINGS = ["Problem", "Users", "Outcomes", "Non-goals", "Constraints", "Quality attributes", "Success measures"] as const;
export const CHARTER_HEADINGS = ["Users", "Principles", "Journeys", "Screen map", "Voice", "Accessibility floor"] as const;
export const DESIGN_SYSTEM_HEADINGS = ["Foundations", "Tokens", "Core components", "Specimen page"] as const;
export const TOKEN_TIERS = ["primitive", "semantic", "component"] as const;

export interface FramingFault {
  code: string;
  detail: string;
}

/** `## Heading` / `### Heading` sections of a markdown document, keyed by lower-cased heading, body trimmed. */
export function sectionsOf(markdown: string): Map<string, string> {
  const out = new Map<string, string>();
  let current: string | undefined;
  let body: string[] = [];
  const flush = () => {
    if (current !== undefined) out.set(current, body.join("\n").trim());
  };
  for (const line of markdown.split("\n")) {
    const m = /^#{2,3}\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) {
      flush();
      current = m[1].trim().toLowerCase();
      body = [];
    } else if (current !== undefined) {
      body.push(line);
    }
  }
  flush();
  return out;
}

function requireHeadings(markdown: string, headings: readonly string[], what: string): FramingFault[] {
  const sections = sectionsOf(markdown);
  const faults: FramingFault[] = [];
  for (const h of headings) {
    const body = sections.get(h.toLowerCase());
    if (body === undefined) faults.push({ code: `${what}-missing-section`, detail: `the ${what} has no "${h}" section` });
    else if (body === "") faults.push({ code: `${what}-empty-section`, detail: `the ${what}'s "${h}" section is empty` });
  }
  return faults;
}

/** FR-002: the seven parts of a product brief, each present and non-empty. */
export function checkBrief(markdown: string): FramingFault[] {
  return requireHeadings(markdown, BRIEF_HEADINGS, "brief");
}

export interface DraftedPrinciple {
  text: string;
  citedFrom?: string;
}

/** FR-005: a drafted constitution is at least one principle, and every principle names where it came from. */
export function checkConstitutionPrinciples(principles: readonly DraftedPrinciple[]): FramingFault[] {
  if (principles.length === 0) return [{ code: "constitution-empty", detail: "a constitution needs at least one principle" }];
  const faults: FramingFault[] = [];
  principles.forEach((p, i) => {
    if (p.text.trim() === "") faults.push({ code: "constitution-empty-principle", detail: `principle ${i + 1} has no text` });
    if (!p.citedFrom || p.citedFrom.trim() === "") faults.push({ code: "constitution-uncited", detail: `principle ${i + 1} does not cite where it came from` });
  });
  return faults;
}

/** FR-006: the experience charter's required parts. */
export function checkCharter(markdown: string): FramingFault[] {
  return requireHeadings(markdown, CHARTER_HEADINGS, "charter");
}

/** FR-006: the design system's required parts, and all three token tiers named inside its Tokens section. */
export function checkDesignSystem(markdown: string): FramingFault[] {
  const faults = requireHeadings(markdown, DESIGN_SYSTEM_HEADINGS, "design-system");
  const tokens = sectionsOf(markdown).get("tokens");
  if (tokens) {
    for (const tier of TOKEN_TIERS) {
      if (!tokens.toLowerCase().includes(tier)) faults.push({ code: "design-system-missing-tier", detail: `the design system's Tokens section does not name the ${tier} tier` });
    }
  }
  return faults;
}

/** The unit's structured output (research.md R1) — `markdown` for a document, `citations` per constitution principle. */
export type FramingKind = "brief" | "constitution" | "charter" | "design-system" | "open-choices" | "decision-recommendation";
export const FRAMING_KINDS: readonly FramingKind[] = ["brief", "constitution", "charter", "design-system", "open-choices", "decision-recommendation"];
export interface FramingOutput {
  kind: FramingKind;
  markdown: string;
  citations: DraftedPrinciple[];
}

/** Runs the right check for a drafted output; `open-choices`/`decision-recommendation` are structural lists a person edits, so only non-emptiness is required. */
export function checkFramingOutput(out: FramingOutput): FramingFault[] {
  switch (out.kind) {
    case "brief":
      return checkBrief(out.markdown);
    case "constitution":
      return checkConstitutionPrinciples(out.citations);
    case "charter":
      return checkCharter(out.markdown);
    case "design-system":
      return checkDesignSystem(out.markdown);
    default:
      return out.markdown.trim() === "" ? [{ code: `${out.kind}-empty`, detail: `the ${out.kind} draft is empty` }] : [];
  }
}

const CITED = /^\*Cited from:\*\s*(.*)$/i;

/** The constitution as a person edits it: `### Principle N` blocks, each with its text and a `*Cited from:* <source>` line. */
export function renderPrinciples(principles: readonly DraftedPrinciple[]): string {
  return ["# Project Constitution", "", "## Core Principles", "", ...principles.flatMap((p, i) => [`### Principle ${i + 1}`, p.text, ...(p.citedFrom ? [`*Cited from:* ${p.citedFrom}`] : []), ""])].join("\n");
}

/** The inverse of `renderPrinciples` — what `kiln constitution approve` checks, so a hand-written constitution faces the same rule as a drafted one. */
export function parsePrinciples(markdown: string): DraftedPrinciple[] {
  const out: DraftedPrinciple[] = [];
  let current: { text: string[]; citedFrom?: string } | undefined;
  const flush = () => {
    if (current) out.push({ text: current.text.join("\n").trim(), ...(current.citedFrom !== undefined ? { citedFrom: current.citedFrom } : {}) });
  };
  for (const line of markdown.split("\n")) {
    if (/^###\s+/.test(line)) {
      flush();
      current = { text: [] };
    } else if (current) {
      const m = CITED.exec(line.trim());
      if (m) current.citedFrom = m[1].trim();
      else current.text.push(line);
    }
  }
  flush();
  return out;
}

export interface ParsedOpenChoice {
  choiceId: string;
  title: string;
  options: string[];
}

const CHOICE_SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;

/** The open-choices list as a person edits it: `## <choice-id>: <Title>` then one bullet per candidate option. A choice never carries a pre-selected option (spec FR-015/FR-042 — no starter templates). */
export function parseOpenChoices(markdown: string): { choices: ParsedOpenChoice[]; faults: FramingFault[] } {
  const choices: ParsedOpenChoice[] = [];
  const faults: FramingFault[] = [];
  let current: ParsedOpenChoice | undefined;
  for (const line of markdown.split("\n")) {
    const h = /^##\s+([^:]+?)\s*:\s*(.+?)\s*$/.exec(line);
    if (h) {
      current = { choiceId: h[1].trim(), title: h[2].trim(), options: [] };
      choices.push(current);
    } else if (current && /^[-*]\s+\S/.test(line.trim())) {
      current.options.push(line.trim().replace(/^[-*]\s+/, ""));
    }
  }
  if (choices.length === 0) faults.push({ code: "open-choices-none", detail: "the list names no choice (`## <choice-id>: <Title>` followed by its options)" });
  const seen = new Set<string>();
  for (const c of choices) {
    if (!CHOICE_SLUG.test(c.choiceId)) faults.push({ code: "open-choices-bad-id", detail: `"${c.choiceId}" is not a valid choice id (lower-case letters, digits and dashes)` });
    if (seen.has(c.choiceId)) faults.push({ code: "open-choices-duplicate", detail: `the choice "${c.choiceId}" is listed twice` });
    seen.add(c.choiceId);
    if (c.options.length === 0) faults.push({ code: "open-choices-no-options", detail: `the choice "${c.choiceId}" names no candidate option` });
  }
  return { choices, faults };
}
