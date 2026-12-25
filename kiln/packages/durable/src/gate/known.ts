// r35 (FR-056, research.md R11): what is known about the features at a gate, read so that it can never hold the gate up.
import { plain } from "../canonical.ts";
import type { JSON } from "../types.ts";

const KNOWN_MS = 10_000;
/** What is known, or that it could not be read. */
export async function inTime(asked: Promise<JSON>, ms = KNOWN_MS): Promise<JSON> {
  let timer: NodeJS.Timeout | undefined;
  try { return plain(await Promise.race([asked, new Promise<JSON>((resolve) => { timer = setTimeout(() => resolve({ problem: "the evidence could not be read in time" }), ms); })])); } catch (e) { return { problem: `the evidence could not be read: ${(e as Error).message}` }; } finally { clearTimeout(timer); }
}
