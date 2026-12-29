// r69 (specs/054-a-live-view-into-each-step, research R4): what looks like a key, taken out of a text that is shown or kept, also when the text comes in pieces.
import { findSecretLike } from "./secrets.ts";

export const LEFT_OUT = "[left out: it looks like a key]";
/** More than `findSecretLike` looks for, because here a line too many costs only that line: a private key, a line out of the middle of one, and a password or key that is given its value with `=` or in quotes. */
const BEGINS = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/, BARE = /^\s*[A-Za-z0-9+/]{60,}={0,2}\s*$/, NAMED = String.raw`[\w-]*(?:password|passwd|secret|api[_-]?key|access[_-]?key|token|credentials?)[\w-]*`;
const QUOTED = new RegExp(String.raw`(?:^|[^\w-])${NAMED}["']?\s*[:=]\s*(["'\`])(?!\$\{|env:|keychain:)[^"'\`\s]{8,}\1`, "i"), GIVEN = new RegExp(String.raw`^\s*(?:export\s+)?${NAMED}=(?!["']?(?:\$|env:|keychain:))\S{8,}\s*$`, "i");
const looks = (line: string): boolean => findSecretLike(line) !== null || BEGINS.test(line) || (BARE.test(line) && /[a-z]/.test(line) && /[A-Z]/.test(line) && /\d/.test(line)) || QUOTED.test(line) || GIVEN.test(line);
/** What can stand between the first and the last line of a private key. */
const inside = (line: string): boolean => /^\s*[A-Za-z0-9+/=]*\s*$/.test(line) || /^(Proc-Type|DEK-Info|Version|Comment): /.test(line), ENDS = /-----END [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/, opens = (line: string): boolean => BEGINS.test(line) && !ENDS.test(line);
/** The same lines, with `LEFT_OUT` in place of each that shows a part of a key. */
export function sievedLines(lines: readonly string[]): string[] {
  let open = false; return lines.map((l) => { if (open) { if (ENDS.test(l)) { open = false; return LEFT_OUT; } if (inside(l)) return LEFT_OUT; open = false; } if (!looks(l)) return l; open = opens(l); return LEFT_OUT; });
}
/** A text without the lines in which something looks like a key. */
export function sieved(text: string): { text: string; left?: true } {
  const was = text.split("\n"), out = sievedLines(was); return out.some((l, i) => l !== was[i]) ? { text: out.join("\n"), left: true } : { text };
}
/** No key is longer. A text without spaces goes on after so many letters. */
const MOST_HELD = 500;
/** The same for a text that comes in pieces. The last word waits until it is over: half a key does not look like one. */
export class Sieve {
  private line = ""; private given = 0; private closed = false; /** In the middle of a private key: a line is given only when it is over, and is none of it. */ private open = false; left = false;
  add(piece: string): string {
    let out = ""; const parts = piece.split("\n");
    for (let i = 0; i < parts.length; i++) { this.line += parts[i]!; if (i < parts.length - 1) { out += `${this.upTo(this.line.length, true)}\n`; this.next(); } }
    const word = /\S*$/.exec(this.line)!.index; return out + this.upTo(this.line.length - word > MOST_HELD ? this.line.length : word);
  }
  end(): string { const out = this.upTo(this.line.length, true); this.next(); this.open = false; return out; }
  private next(): void { this.open = this.open ? !ENDS.test(this.line) && inside(this.line) : opens(this.line); this.line = ""; this.given = 0; this.closed = false; }
  private upTo(n: number, over = false): string {
    if (this.closed) return ""; if (this.open && !over && (inside(this.line) || this.line.trimStart().startsWith("-"))) return ""; if (this.open ? ENDS.test(this.line) || inside(this.line) : looks(this.line)) { this.closed = this.left = true; return LEFT_OUT; }
    const out = this.line.slice(this.given, n); this.given = Math.max(this.given, n); return out;
  }
}
