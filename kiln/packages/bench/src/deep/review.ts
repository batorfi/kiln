// r67 (FR-020 to FR-023): what a person does with a research: starts it, answers, stops it and goes on, comments, writes their own words, asks for a revision, goes back. Nothing here asks a model.
import { findSecretLike } from "#record/config/secrets.ts";
import { missingIn, DeepError } from "./brief.ts";
import { kindOfPart, place } from "./page.ts";
import { readPlan } from "./plan.ts";
import { locate, oneForm, refsOf } from "./prose.ts";
import type { Comment, Deep, DeepRecords, Part, Version } from "./records.ts";

const at = (r: DeepRecords, id: string, state: Deep["state"], says: string): Deep => { const d = r.must(id); if (d.state !== state) throw new DeepError(says); return d; };
export function start(r: DeepRecords, id: string): Deep {
  const missing = missingIn(r.brief(id));
  if (missing.length > 0) throw new DeepError(`the brief does not say yet: ${missing.join(", ")}`);
  return r.move(id, "asking");
}
/** FR-007: another plan, in the person's own words. */
export function planAgain(r: DeepRecords, id: string, wish: string): Deep {
  at(r, id, "plan", "there is no plan that could be made again");
  const text = wish.trim().slice(0, 2_000);
  if (text === "") throw new DeepError("say what shall be different");
  if (findSecretLike(text)) throw new DeepError("it holds what looks like a password or a key: take it out before anything is sent");
  return r.together(() => { r.put(id, `plan/${r.plan(id)!.n + 1}`, "wish", text); return r.move(id, "planning"); });
}
/** What was found stays. The sessions of the step that runs are to be cancelled by the caller. */
export function stop(r: DeepRecords, id: string): Deep {
  const d = r.must(id);
  return d.state === "revising" ? r.move(id, "review") : r.move(id, "stopped", { why: "person", says: "you stopped it" });
}
/** The sections that nobody has looked into, because the limit was reached. */
export const openSections = (r: DeepRecords, id: string): number[] => { const p = r.approved(id); return p ? readPlan(p).sections.map((_s, i) => i + 1).filter((n) => r.step(id, `section/${n}`)?.state !== "done") : []; };
export function goOn(r: DeepRecords, id: string, mostUsd?: number): Deep {
  return r.together(() => {
    const d = r.must(id), limited = r.note(id, "limit", "reached") !== undefined;
    if (d.state !== "stopped" && !(d.state === "review" && limited && openSections(r, id).length > 0)) throw new DeepError(d.state === "review" ? "every section was researched: comment on what is missing" : `${id} is not stopped`);
    if (mostUsd !== undefined) r.raise(id, mostUsd); else if (d.state === "review") throw new DeepError(`the limit of $${d.limitUsd.toFixed(2)} is reached: name a higher one`);
    if (mostUsd !== undefined && limited) {
      r.forgetNote(id, "limit", "reached");
      for (const n of openSections(r, id)) { r.reopen(id, `section/${n}`); r.undoStep(id, `write/${n}`); }
      r.reopen(id, "read-again"); r.undoStep(id, "around"); r.undoStep(id, "meaning");
      return r.move(id, "researching");
    }
    return r.move(id, d.was!);
  });
}
/** The page from what is there: no other section is begun. */
export function writeNow(r: DeepRecords, id: string): Deep {
  return r.together(() => {
    const d = r.must(id);
    if (d.state !== "stopped" || d.was !== "researching") throw new DeepError("there is nothing to write a page from now");
    r.put(id, "limit", "reached", "a person");
    for (const s of r.steps(id)) { const n = Number(/^section\/(\d+)$/.exec(s.name)?.[1] ?? 0); if (n > 0 && s.state === "running") r.endStep(id, s.name, r.findings(id).some((f) => f.section === n && !f.dropped) ? "done" : "closed"); }
    return r.move(id, "researching");
  });
}

const partIn = (v: Version, part: string): Part => { const p = v.parts.find((x) => x.id === part); if (!p) throw new DeepError(`version ${v.n} has no part "${part.slice(0, 40)}"`); return p; };
export function comment(r: DeepRecords, id: string, c: { part: string; words?: string; text: string }): Comment {
  at(r, id, "review", "it cannot be commented on now"); const v = r.version(id)!, p = partIn(v, c.part), text = c.text.trim(), words = c.words?.replace(/\s+/g, " ").trim() || null;
  if (text === "" || text.length > 2_000) throw new DeepError("a comment has 1 to 2,000 characters");
  if (findSecretLike(text)) throw new DeepError("it holds what looks like a password or a key: take it out before anything is sent");
  if (words && !locate(p.text, words)) throw new DeepError("these words do not stand in this part");
  return r.addComment(id, { version: v.n, part: c.part, words, text });
}
/** A person's own words. An empty text takes the part out. `digest`: of the version that they saw. */
export function edit(r: DeepRecords, id: string, e: { part: string; text: string; digest: string }, by: string): Version {
  at(r, id, "review", "it cannot be changed now"); const v = r.version(id)!, p = partIn(v, e.part), text = oneForm(e.text.replace(/\r\n/g, "\n").trim());
  if (e.digest.length < 8 || !v.digest.startsWith(e.digest)) throw new DeepError("the page has changed: read it again");
  if (text.length > 20_000) throw new DeepError("a part has at most 20,000 characters");
  if (findSecretLike(text)) throw new DeepError("it holds what looks like a password or a key");
  const known = new Set(r.findings(id).filter((f) => !f.dropped).map((f) => f.n)), odd = refsOf(text).filter((n) => !known.has(n));
  if (odd.length > 0) throw new DeepError(`there is no finding F${odd.join(", F")}`);
  if (text === p.text) return v;
  if (text === "" && (place(p.id)[0] === "summary" || (kindOfPart(p.id) === "chapter" && place(p.id)[2] === 0))) throw new DeepError("the page needs this part: change it instead");
  const { conclusion: _c, weak: _w, passages, ...rest } = p, kept = (passages ?? []).filter((m) => locate(text, m.words));
  const next: Part = { ...rest, text, findings: refsOf(text), by: "person", ...(kept.length > 0 ? { passages: kept } : {}) };
  return r.addVersion(id, v.parts.flatMap((x) => (x.id !== p.id ? [x] : text === "" ? [] : [next])), by);
}
export function revise(r: DeepRecords, id: string): Deep {
  return r.together(() => {
    at(r, id, "review", "it cannot be revised now"); const open = r.comments(id, "open");
    if (open.length === 0) throw new DeepError("there is no comment: say first what is missing or wrong");
    const n = (r.note<number>(id, "revision", "now") ?? 0) + 1;
    r.put(id, "revision", "now", n); r.put(id, `revise/${n}`, "comments", open.map((c) => c.n));
    return r.move(id, "revising");
  });
}
/** An earlier version again, as a new one: nothing is lost. */
export function backTo(r: DeepRecords, id: string, n: number, by: string): Version {
  at(r, id, "review", "it cannot be changed now"); const v = r.version(id, n);
  if (!v) throw new DeepError(`there is no version ${n}`);
  return r.addVersion(id, v.parts, by, n);
}
/** What it means for the factory, written again from the pages in force. */
export function meaningAgain(r: DeepRecords, id: string): Deep {
  return r.together(() => { at(r, id, "review", "it cannot be written again now"); if (!r.brief(id).factory) throw new DeepError("this research is for no factory"); r.undoStep(id, "meaning"); return r.move(id, "writing"); });
}
