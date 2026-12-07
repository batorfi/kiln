// `packages/server/src/session.ts` (r19 T005/T009, research R3/R5, data-model.md §1, contracts/web-session.md):
// the per-store secret, and the check every request this row serves passes through first.
import { randomBytes } from "node:crypto";
import type { Tx } from "#durable/store.ts";
import type { CommandApi } from "#durable/types.ts";

export interface WebSession {
  secret: string;
  createdAt: number;
}

/**
 * Loads the store's own web-session secret, creating it if this is the first time the store is ever served
 * over HTTP. The key is unique PER CALL, not per store: this is internal bookkeeping (the document's own
 * `tx.doc(..., { })` "create from seed if absent" semantics are what actually make the secret persist or get
 * created), never an idempotent EXTERNAL request the command ledger needs to deduplicate — so it is never
 * expected to return `"repeat"`. Reused unmodified across every call: a restart against the SAME store always
 * reads the document already there; a different store has none yet and seeds its own (research R3,
 * Clarifications — "a restart reuses the secret; a different store gets its own").
 */
export async function loadOrCreateSecret(commands: CommandApi, now: () => number = Date.now): Promise<string> {
  const key = `web-session.ensure:${randomBytes(8).toString("hex")}`;
  const outcome = await commands.run(key, "web-session.ensure", {}, async (tx: Tx) => {
    const doc = await tx.doc<Partial<WebSession>>("kiln.web-session", "secret", {});
    if (typeof doc.secret !== "string" || doc.secret === "") {
      doc.secret = randomBytes(32).toString("hex");
      doc.createdAt = now();
    }
    return { secret: doc.secret };
  });
  if (outcome.status !== "applied") {
    throw new Error(`could not load or create the web session secret: ${JSON.stringify(outcome)}`);
  }
  return (outcome.result as { secret: string }).secret;
}

export interface SessionCheckRequest {
  /** The request's own `Host` header, if any. */
  host?: string;
  /** The request's own `Origin` header, if any. */
  origin?: string;
  /** The secret the request carried (however it was extracted — a query parameter, a cookie, or the r20 header). */
  secret?: string;
  /** r20 (FR-030, data-model.md §7, research.md R7): true when the secret arrived by a means a cross-site form/script cannot attach (a custom request header) — never ambiently, the way a cookie
   * is. Checked only for routes the server itself marks state-changing; a read-only route never looks at this field. */
  secretFromHeader?: boolean;
}

export type SessionCheckResult = { ok: true } | { ok: false };

/**
 * contracts/web-session.md: Host/Origin first, then the secret — both refusals shaped identically (FR-002/003),
 * so a wrong secret and a wrong Host look the same from outside (User Story 1 Acceptance Scenarios 2/3). Pure:
 * no I/O, testable with no server running at all.
 * `stateChanging` (r20, FR-029/030): when true, the secret arriving only as a cookie (never as the header) is
 * refused exactly the same generic way — a cross-site request can attach a cookie ambiently but cannot attach
 * the header, so this is the one additional rule a WRITE needs beyond what every read already required.
 */
export function checkRequest(req: SessionCheckRequest, secret: string, loopbackHosts: readonly string[] = ["localhost", "127.0.0.1", "[::1]"], stateChanging = false): SessionCheckResult {
  // A bracketed IPv6 literal ("[::1]:4100") has colons INSIDE the brackets too — splitting on every ":" (the
  // original approach) mangles it down to just "[". The port, if any, always comes after the closing "]".
  const hostnameOf = (value: string): string => {
    const v = value.replace(/^https?:\/\//, "").split("/")[0];
    if (v.startsWith("[")) return v.slice(0, v.indexOf("]") + 1 || v.length);
    return v.split(":")[0];
  };
  // `Host` is mandatory on every real HTTP/1.1 request (browser or otherwise) — its absence is itself refused,
  // never an exemption (spec Edge Cases). `Origin` is legitimately absent on a plain top-level navigation (not
  // every request is cross-origin or carries one); FR-003's own "(where present)" qualifier applies to it alone.
  if (typeof req.host !== "string" || !loopbackHosts.includes(hostnameOf(req.host))) return { ok: false };
  if (req.origin !== undefined && !loopbackHosts.includes(hostnameOf(req.origin))) return { ok: false };
  if (typeof req.secret !== "string" || req.secret === "" || req.secret !== secret) return { ok: false };
  if (stateChanging && !req.secretFromHeader) return { ok: false };
  return { ok: true };
}
