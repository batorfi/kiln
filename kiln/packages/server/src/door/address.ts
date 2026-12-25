// r61 T005 (FR-005, research R2): the address of the front door, which stays the same when KILN is started again. Port and secret are kept in one file that only the person can read.
import { randomBytes } from "node:crypto";
import { chmodSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const ADDRESS_FILE = "front-door.json";
export interface Address { port: number | null; secret: string; /** The factory whose page was opened last. */ last: string | null }
const fresh = (): Address => ({ port: null, secret: randomBytes(32).toString("hex"), last: null });

/** What was kept. A file that is missing, damaged, not a file of its own or readable by others is not trusted: the person then gets a new address, and is told why. */
export function readAddress(dir: string): { address: Address; note: string | null } {
  const file = join(dir, ADDRESS_FILE);
  let stat;
  try { stat = lstatSync(file); } catch { return { address: fresh(), note: null }; }
  if (!stat.isFile() || (process.getuid && stat.uid !== process.getuid())) return { address: fresh(), note: "the kept address was not a file of yours, so KILN made a new one" };
  if ((stat.mode & 0o077) !== 0) return { address: fresh(), note: "others on this machine could read the kept address, so KILN made a new one" };
  try {
    const v = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    if (v.version !== 1 || !Number.isInteger(v.port) || (v.port as number) < 1024 || (v.port as number) > 65535 || typeof v.secret !== "string" || !/^[0-9a-f]{64}$/.test(v.secret)) throw new Error("not as KILN writes it");
    return { address: { port: v.port as number, secret: v.secret, last: typeof v.last === "string" ? v.last : null }, note: null };
  } catch { return { address: fresh(), note: "the kept address could not be read, so KILN made a new one" }; }
}
/** Whole or not at all, and never readable by others, not even for a moment. */
export function keepAddress(dir: string, a: Address): void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, ADDRESS_FILE), next = `${file}.${process.pid}.${randomBytes(4).toString("hex")}`;
  try { writeFileSync(next, `${JSON.stringify({ version: 1, port: a.port, secret: a.secret, last: a.last })}\n`, { mode: 0o600, flag: "wx" }); chmodSync(next, 0o600); renameSync(next, file); } finally { rmSync(next, { force: true }); }
}
/** Listens at the kept port. When another program has it, at a new one, which is kept from then on. `wanted` is the person's own choice, and then a taken port is an error. */
// The secret belongs to its port: whoever has the port later is, for a browser, the same place, and could read there what the browser kept for KILN. So a new port has a new secret.
export async function atKeptPort<T extends { port: number }>(dir: string, listen: (port: number, secret: string) => Promise<T>, wanted?: number): Promise<{ server: T; address: Address; notes: string[] }> {
  const { address, note } = readAddress(dir), notes = note ? [note] : [];
  if (wanted !== undefined && address.port !== null && wanted !== address.port) address.secret = fresh().secret;
  let server: T;
  try { server = await listen(wanted ?? address.port ?? 0, address.secret); }
  catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (wanted !== undefined || address.port === null || (code !== "EADDRINUSE" && code !== "EACCES")) throw e;
    notes.push(`another program uses port ${address.port}, so the address of KILN is a new one`);
    address.secret = fresh().secret;
    server = await listen(0, address.secret);
  }
  if (server.port !== address.port || note) { address.port = server.port; keepAddress(dir, address); }
  return { server, address, notes };
}
