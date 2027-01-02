// r32 T006 (FR-026, research R3): an archive that is the same for the same files: names in order, one time for all, nobody's name, no extras of a system.
import { gzipSync } from "node:zlib";

export interface Packed { path: string; data: Buffer; /** May be started. */ runs?: true }
const oct = (n: number, width: number): string => n.toString(8).padStart(width - 1, "0") + "\0";
function header(path: string, prefix: string, size: number, mode: number, at: number, type: string): Buffer {
  const b = Buffer.alloc(512); let i = 0; const put = (s: string, width: number): void => { b.write(s, i, width, "utf8"); i += width; };
  put(path, 100); put(oct(mode, 8), 8); put(oct(0, 8), 8); put(oct(0, 8), 8); put(oct(size, 12), 12); put(oct(at, 12), 12); put("        ", 8); put(type, 1); put("", 100); put("ustar\0", 6); put("00", 2); put("", 64); put(oct(0, 8), 8); put(oct(0, 8), 8); put(prefix, 155);
  b.write(`${b.reduce((n, x) => n + x, 0).toString(8).padStart(6, "0")}\0 `, 148, 8, "latin1"); return b;
}
const filled = (d: Buffer): Buffer => (d.length % 512 === 0 ? d : Buffer.concat([d, Buffer.alloc(512 - (d.length % 512))]));
/** The path in the two fields that the format has for it, or null. */
function split(path: string): [string, string] | null {
  if (Buffer.byteLength(path) <= 100) return [path, ""];
  for (let i = path.indexOf("/"); i !== -1; i = path.indexOf("/", i + 1)) if (Buffer.byteLength(path.slice(i + 1)) <= 100 && i <= 155 && Buffer.byteLength(path.slice(0, i)) <= 155) return [path.slice(i + 1), path.slice(0, i)];
  return null;
}
/** `at`: seconds. */
export function tar(files: readonly Packed[], at: number): Buffer {
  const out: Buffer[] = [];
  for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    if (!/^[^/\0][^\0]*$/.test(f.path) || f.path.split("/").some((p) => p === "" || p === "." || p === "..")) throw new Error(`"${f.path}" is no path for a package`);
    const s = split(f.path); if (!s) throw new Error(`the path ${f.path} is too long for a package`);
    out.push(header(s[0], s[1], f.data.length, f.runs ? 0o755 : 0o644, at, "0"), filled(f.data));
  }
  return Buffer.concat([...out, Buffer.alloc(1024)]);
}
export function tgz(files: readonly Packed[], at: number): Buffer { const b = gzipSync(tar(files, at), { level: 9 }); b[9] = 255; return b; } // the ninth byte would name the system it was made on
