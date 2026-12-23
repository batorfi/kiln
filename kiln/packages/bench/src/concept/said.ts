// r59 (FR-022, asked for by the user after the first real session): is a suggestion what the person said themselves? KILN compares the words; what the model says of it is not looked at. Strict on purpose:
// a miss leaves "suggested", which is true of the wording, while a false match would put the model's idea in a person's mouth.
const FILLER = new Set("a an the and or but so that which who this these those it its is are was were be been being am i we you they them he she his her our your their my of to in on at by for from with as there here into onto about than then also just really very product system will would has have had do does did can could".split(" "));
/** Words that change what a sentence claims. Added or left out, it is not what they said. */
const CLAIMS = new Set("not only always every all any must should may might maybe perhaps some most often sometimes usually unless except without if think guess probably".split(" "));
const NOT = /^(?:no|not|never|none|nobody|nothing|neither|nor|cannot|\w+n't)$/;
const SAME = 0.85;
const FEWEST = 3;

const stem = (w: string): string => (w.length > 4 ? w.replace(/(?:ies|ing|ed|es|s|e|y)$/, "") : w);
const claims = (w: string): boolean => CLAIMS.has(w) || /\d/.test(w);
const tokens = (s: string): string[] => (s.toLowerCase().replaceAll("’", "'").match(/[\p{L}\p{N}]+(?:'[\p{L}]+)?/gu) ?? []).map((w) => (NOT.test(w) ? "not" : w)).filter((w) => !FILLER.has(w)).map((w) => (claims(w) ? w : stem(w)));

/** The words both have in the same order: their places in each. */
function common(a: string[], b: string[]): [number, number][] {
  const n = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) n[i][j] = a[i] === b[j] ? n[i + 1][j + 1] + 1 : Math.max(n[i + 1][j], n[i][j + 1]);
  const out: [number, number][] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) out.push([i++, j++]); else if (n[i + 1][j] >= n[i][j + 1]) i++; else j++;
  return out;
}
/** Whether `text` says, in nearly the same words and the same order, what one of these messages states. */
export function saidBefore(text: string, messages: string[]): boolean {
  const wanted = tokens(text);
  if (wanted.length < FEWEST) return false;
  return messages.some((m) => {
    const sentences = (m.match(/[^.!?\n]+[.!?]*/g) ?? []).filter((s) => !s.trim().endsWith("?")).map(tokens); // a question states nothing
    // read from each sentence on, so that a word said earlier about something else does not count as the beginning
    return sentences.some((_, at) => {
      const heard = sentences.slice(at).flat();
      const both = common(wanted, heard);
      if (both.length === 0 || both[0][1] >= sentences[at].length || both.length / wanted.length < SAME) return false;
      const last = both.at(-1)![1];
      if (last - both[0][1] + 1 > wanted.length * 1.5) return false; // put together from different things they said
      const [mine, theirs] = [new Set(both.map((x) => x[0])), new Set(both.map((x) => x[1]))];
      // a doubt or a limit anywhere in what they said counts, also before the first word that was kept: "I think …", "maybe …"
      let end = 0; // … and to the end of the sentence they stopped in: "only if …"
      for (const x of sentences.slice(at)) { end += x.length; if (end > last) break; }
      return !wanted.some((w, i) => claims(w) && !mine.has(i)) && !heard.slice(0, end).some((w, i) => claims(w) && !theirs.has(i));
    });
  });
}
