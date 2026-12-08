// Information-only notifications (r21, WEB-5, data-model.md §5, contracts/notifications.md). A preference,
// never an audit trail (Assumptions) — no catalog event, replaced wholesale on every call, idempotent.
import type { Services } from "./services.ts";
import type { NotifyPrefsDocData } from "./types.ts";

/** Replaces `person`'s preference set wholesale. Never refused — naming a gate key absent from any flow this
 * factory uses simply has no effect anywhere else (Edge Cases). */
export async function setNotifyPrefs(s: Services, person: string, notifyOn: readonly string[]): Promise<{ status: "applied" }> {
  await s.store.commit(async (tx) => {
    const doc = await tx.doc<NotifyPrefsDocData>("kiln.notify-prefs", person, {});
    doc.notifyOn = [...notifyOn];
  });
  return { status: "applied" };
}

/** `server/src/sse.ts`'s own read, at delivery time (research.md R6) — fresh every call, never cached stale. */
export async function notifyPrefsOf(s: Services, person: string): Promise<readonly string[]> {
  const doc = await s.store.snapshot<NotifyPrefsDocData>("kiln.notify-prefs", person);
  return doc?.notifyOn ?? [];
}
