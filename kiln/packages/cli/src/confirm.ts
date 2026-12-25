// r61 T015 (FR-007, research R8): what cannot be taken back, leaves the machine, costs money or changes a right is asked twice. The first answer says what would happen. Only exactly that is done, and if it is something else by then, it is shown again.
import { digestOf } from "./bench-views.ts";

/** An answer that is not the one that was hoped for, with the sentence for the person. */
export class Fault extends Error { readonly status: number; readonly more: object; constructor(status: number, message: string, more: object = {}) { super(message); this.status = status; this.more = more; } }
export interface ToConfirm { /** For the person. */ seen: object; digest: string }
/** `of`: all that decides what would be done, also what the person is not shown. */
export async function twice<T>(a: { confirmed?: unknown }, seen: object, of: unknown, go: () => Promise<T>): Promise<T | ToConfirm> {
  const digest = digestOf(of);
  if (a.confirmed === undefined) return { seen, digest };
  if (a.confirmed !== digest) throw new Fault(409, "it would be something else now: look at it again", { seen, digest });
  return go();
}
