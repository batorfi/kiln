// A store has one owner at a time. In `kiln init` two of our own processes want the same one: the roadmap step, and the worker that reads the first sources into the knowledge base. The second to come waits; before, it failed,
// the worker without a word, and a repository with a README had an empty knowledge base after setup (found 2026-12-24).
import { StoreOwned } from "#durable/types.ts";

export async function whenFree<T>(open: () => Promise<T>, o: { waitMs: number; everyMs?: number; waiting?: (owner: StoreOwned) => void; /** Left out: whoever has it. */ worthIt?: (owner: StoreOwned) => boolean }): Promise<T> {
  let told = false;
  for (const until = Date.now() + o.waitMs; ; await new Promise((r) => setTimeout(r, o.everyMs ?? 500))) {
    try { return await open(); } catch (e) {
      if (!(e instanceof StoreOwned) || Date.now() >= until || o.worthIt?.(e) === false) throw e;
      if (!told) o.waiting?.(e);
      told = true;
    }
  }
}
