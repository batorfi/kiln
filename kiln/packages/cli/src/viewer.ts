// r68 T016 (FR-017, FR-018, research R5): for whom this command shows things. Null, as always: the person, who sees all. One command is one process, so this is said once, before the command runs. It stands in the few places through which factories, spaces, features and pages are listed.
import { resolve } from "node:path";
import { findSpace, listSpaces, type Home, type Space } from "#explore/space.ts";

export interface Viewer { client: string; /** Whether a factory or a space, by its store, may be shown. */ may(store: string): boolean; /** What was left out, each thing once. */ left: Set<string> }
let viewer: Viewer | null = null;
export const showTo = (v: Viewer | null): void => { viewer = v; };
export const shownTo = (): Viewer | null => viewer;
/** Of several, those that may be shown. The others are counted. */
export const mayShow = <T>(all: readonly T[], storeOf: (x: T) => string): T[] => (viewer === null ? [...all] : all.filter((x) => { const s = resolve(storeOf(x)), ok = viewer!.may(s); if (!ok) viewer!.left.add(`factory ${s}`); return ok; }));
/** The named space, or the only one, of those that may be shown. */
export async function spaceNamed(h: Home, name?: string): Promise<Space> {
  if (viewer === null) return findSpace(h, name); const all = mayShow(await listSpaces(h), (s) => s.store), one = name === undefined ? (all.length === 1 ? all[0] : undefined) : all.find((s) => s.name === name);
  if (!one) throw new NotShown(name === undefined && all.length > 1 ? `name one space: ${all.map((s) => s.name).join(", ")}` : `${name === undefined ? "there is no space" : "there is no such space"} that ${viewer.client} may ask about. The person can allow it in KILN under Models & policy, Other agents`); return findSpace(h, one.name);
}
/** It is about something restricted as a whole. */
export class NotShown extends Error {}
