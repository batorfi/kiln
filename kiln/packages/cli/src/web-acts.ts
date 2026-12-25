// r61 T032 (FR-008, FR-009, FR-011): what the services behind the pages of a factory share: how a request is read, what is refused, and how a model is told of. Taken out of gate-service.ts when the Roadmap page got a service of its own.
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig, type ParsedConfig } from "#record/config/read.ts";
import { BodyTooLarge, readJsonBody, type IncomingMessage, type Route, type ServerResponse } from "#server/http.ts";
import { placeWord } from "#server/in-words.ts";
import { json } from "./concept-routes.ts";
import { Fault } from "./confirm.ts";
import { resolveModelFor } from "./real-workers.ts";
import { namesSomebody, NO_NAME } from "./web-operator.ts";

export type Fields = Record<string, unknown>;
export interface ModelSaid { model: string; place: string; price: string; left: boolean }
/** A model, as a person is told of it before it is asked. */
export function modelSaid(c: ParsedConfig, id: string): ModelSaid {
  const m = c.models.get(id), where = m ? modelLocalityOf(c, m) ?? "remote" : "remote", at = m?.provider ?? (m as { providers?: { name?: unknown }[] } | undefined)?.providers?.[0]?.name, cost = m?.cost as { input?: unknown; output?: unknown } | undefined, usd = (n: unknown): string => `$${(Number(n) * 1e6).toFixed(2)}`;
  return { model: id, place: where === "remote" && typeof at === "string" ? `elsewhere, at ${at}` : placeWord(where), left: where !== "local", price: where === "local" ? "nothing" : typeof cost?.input === "number" && typeof cost.output === "number" ? `${usd(cost.input)} for a million tokens read, ${usd(cost.output)} for a million written` : "KILN does not know its price" };
}
export function plannerIn(configDir: string, factoryId: string): { model: string } | { why: string } { try { const c = readConfig(configDir), id = resolveModelFor(c, "planner", factoryId); return id && c.models.has(id) ? { model: id } : { why: "no model is set for the planner. Choose one on Models & policy" }; } catch { return { why: "the settings of this workshop cannot be read" }; } }

export const only = (a: Fields, names: string[]): void => { const extra = Object.keys(a).filter((k) => k !== "act" && k !== "confirmed" && !names.includes(k)); if (extra.length > 0) throw new Fault(400, `KILN does not know ${extra[0]!.slice(0, 40)} here`); };
/** `missing`: what is said when it is needed and not there. */
export function text(a: Fields, name: string, most: number, needed: boolean, missing = `${name} is missing`): string | undefined {
  const v = a[name], no = (): Fault => new Fault(400, missing, { field: name }); if (v === undefined || v === "") { if (needed) throw no(); return undefined; }
  if (typeof v !== "string") throw new Fault(400, `${name} is a text`, { field: name }); if (v.length > most) throw new Fault(413, `the ${name} is too long: at most ${most} characters`, { field: name }); if (needed && v.trim() === "") throw no(); return v;
}
/** One key for one intention: the same one again is not a second act. */
export function key(a: Fields): string { const k = text(a, "key", 100, true)!; if (!/^[A-Za-z0-9-]{8,100}$/.test(k)) throw new Fault(400, "key is not one"); return `web:${k}`; }

export const query = (req: IncomingMessage, n: string): string => new URL(req.url ?? "/", "http://127.0.0.1").searchParams.get(n) ?? "";
const failed = (res: ServerResponse, e: unknown): void => { if (e instanceof Fault) return json(res, e.status, { error: e.message, ...e.more }); if (e instanceof BodyTooLarge) return json(res, 413, { error: "it is too large" }); if (e instanceof SyntaxError) return json(res, 400, { error: "KILN could not read this request" }); console.error(`note: a page could not be answered: ${(e as Error).message}`); json(res, 500, { error: "KILN could not do this. Its reason is in the terminal" }); };
export const look = (path: string, see: (req: IncomingMessage) => Promise<object>): Route => ({ path, handle: async (req, res) => { try { json(res, 200, await see(req)); } catch (e) { failed(res, e); } } });
export const act = (path: string, go: (a: Fields) => Promise<object>): Route => ({ path, method: "POST", handle: async (req, res) => { try { const a = await readJsonBody(req); if (typeof a !== "object" || a === null || Array.isArray(a)) throw new Fault(400, "KILN could not read this request"); if (namesSomebody(a)) throw new Fault(400, NO_NAME); json(res, 200, await go(a as Fields)); } catch (e) { failed(res, e); } } });
