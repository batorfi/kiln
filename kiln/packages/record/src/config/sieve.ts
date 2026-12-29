// r69 (specs/054-a-live-view-into-each-step, research R4): what looks like a key, taken out of a text that is shown or kept, also when the text comes in pieces.
import { findSecretLike } from "./secrets.ts";

export const LEFT_OUT = "[left out: it looks like a key]";
/** A text without the lines in which something looks like a key. */
export function sieved(text: string): { text: string; left?: true } {
  let left = false; const out = text.split("\n").map((l) => { if (!findSecretLike(l)) return l; left = true; return LEFT_OUT; }).join("\n");
  return left ? { text: out, left: true } : { text: out };
}
/** No key is longer. A text without spaces goes on after so many letters. */
const MOST_HELD = 500;
/** The same for a text that comes in pieces. The last word waits until it is over: half a key does not look like one. */
export class Sieve {
  private line = ""; private given = 0; private closed = false; left = false;
  add(piece: string): string {
    let out = ""; const parts = piece.split("\n");
    for (let i = 0; i < parts.length; i++) { this.line += parts[i]!; if (i < parts.length - 1) { out += `${this.upTo(this.line.length)}\n`; this.line = ""; this.given = 0; this.closed = false; } }
    const word = /\S*$/.exec(this.line)!.index; return out + this.upTo(this.line.length - word > MOST_HELD ? this.line.length : word);
  }
  end(): string { const out = this.upTo(this.line.length); this.line = ""; this.given = 0; this.closed = false; return out; }
  private upTo(n: number): string {
    if (this.closed) return ""; if (findSecretLike(this.line)) { this.closed = this.left = true; return LEFT_OUT; }
    const out = this.line.slice(this.given, n); this.given = Math.max(this.given, n); return out;
  }
}
