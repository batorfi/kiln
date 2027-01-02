// r32 T021 (FR-015, research R9): what is left at the host of the models, as the host says it. Asked with the key that the requests use, when a person sets up a model there, before a feature begins, and when they press "Ask again". Nothing of it is kept, and it never stops a feature.
// OpenRouter tells it in two ways: what was bought and used by the account (not every key may ask that), and what is left of the limit of this key. The other hosts do not tell it.
import { remoteProviderFor } from "./provider.ts";

export interface Credit {
  /** Dollars. Null: it was not told. */
  account: number | null;
  /** The limit of the key itself, where it has one. */
  key: { left: number; per: "today" | "this week" | "this month" | null } | null;
  /** The smaller one. Null: KILN does not know. */
  left: number | null;
  /** Why nothing is known. */
  why?: "silent" | "refused" | "no key";
}
const HOST = "openrouter.ai", PER: Record<string, NonNullable<Credit["key"]>["per"]> = { daily: "today", weekly: "this week", monthly: "this month" };
/** A test plays the host on this machine. No other address can be set, so a variable leads the key nowhere else. */
function base(env: NodeJS.ProcessEnv): string | null {
  const said = env.KILN_CREDIT_AT; if (said !== undefined && /^http:\/\/127\.0\.0\.1:\d+$/.test(said)) return said;
  const at = remoteProviderFor("openrouter").baseUrl, u = at !== undefined && URL.canParse(at) ? new URL(at) : null; return u?.protocol === "https:" && u.hostname === HOST && u.port === "" && u.username === "" ? at!.replace(/\/$/, "") : null; // where the requests of the factory go, and nowhere else
}
const number = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const cents = (n: number): number => Math.max(0, Math.floor(n * 100) / 100); // rounded down: it never says more than there is

type Got = { data: Record<string, unknown> } | "silent" | "refused";
async function ask(url: string, key: string, waitMs: number): Promise<Got> {
  try {
    const r = await fetch(url, { headers: { authorization: `Bearer ${key}`, "user-agent": "KILN" }, redirect: "error", credentials: "omit", signal: AbortSignal.timeout(waitMs) });
    if (r.status !== 200) { await r.body?.cancel(); return r.status === 401 || r.status === 403 ? "refused" : "silent"; }
    const text = await r.text(), x: unknown = text.length > 100_000 ? null : JSON.parse(text), data = typeof x === "object" && x !== null ? (x as { data?: unknown }).data : null; return typeof data === "object" && data !== null ? { data: data as Record<string, unknown> } : "silent";
  } catch { return "silent"; } // what went wrong is not passed on: it could name what was sent
}
export async function openRouterCredit(o: { env?: NodeJS.ProcessEnv; /** The name of the variable with the key. */ key?: string; waitMs?: number } = {}): Promise<Credit> {
  const env = o.env ?? process.env, key = env[o.key ?? "OPENROUTER_API_KEY"], none = { account: null, key: null, left: null }; if (!key) return { ...none, why: "no key" };
  const at = base(env); if (at === null) return { ...none, why: "silent" }; const wait = o.waitMs ?? 4000, [all, own] = await Promise.all([ask(`${at}/credits`, key, wait), ask(`${at}/key`, key, wait)]);
  const bought = typeof all === "object" ? number(all.data.total_credits) : null, used = typeof all === "object" ? number(all.data.total_usage) : null, account = bought === null || used === null ? null : cents(bought - used);
  const rest = typeof own === "object" ? number(own.data.limit_remaining) : null, mine = rest === null ? null : { left: cents(rest), per: PER[String((own as { data: Record<string, unknown> }).data.limit_reset)] ?? null };
  const left = account === null ? mine?.left ?? null : mine === null ? account : Math.min(account, mine.left); return { account, key: mine, left, ...(left === null ? { why: all === "refused" || own === "refused" ? "refused" as const : "silent" as const } : {}) };
}
